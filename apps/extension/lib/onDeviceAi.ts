import { isCareHours, type EpochMs, type ToneMode } from "@scrollrot/shared";

export interface BuiltInLanguageModelSession {
  prompt(input: string): Promise<string>;
  destroy?: () => void;
}

export interface BuiltInLanguageModelExpectedIo {
  type: "text";
  languages: string[];
}

export interface BuiltInLanguageModelOptions {
  expectedInputs?: BuiltInLanguageModelExpectedIo[];
  expectedOutputs?: BuiltInLanguageModelExpectedIo[];
  initialPrompts?: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  systemPrompt?: string;
  temperature?: number;
  topK?: number;
}

export interface BuiltInLanguageModelRuntime {
  availability?: (
    opts?: Pick<BuiltInLanguageModelOptions, "expectedInputs" | "expectedOutputs">,
  ) => Promise<"readily" | "available" | "after-download" | "downloadable" | "no" | "unavailable">;
  capabilities?: () => Promise<{ available: "readily" | "no" | "after-download" }>;
  create?: (opts?: BuiltInLanguageModelOptions) => Promise<BuiltInLanguageModelSession>;
}

const DEFAULT_MODEL_IO: Pick<BuiltInLanguageModelOptions, "expectedInputs" | "expectedOutputs"> = {
  expectedInputs: [{ type: "text", languages: ["en"] }],
  expectedOutputs: [{ type: "text", languages: ["en"] }],
};

export interface OnDeviceRoastInput {
  excuseText: string;
  tone: ToneMode;
  hinglish: boolean;
  site: string;
  nowMs?: EpochMs;
  tz?: string;
  runtime?: BuiltInLanguageModelRuntime | null;
  timeoutMs?: number;
}

export interface OnDeviceRoastResult {
  reply: string;
  source: "chrome_builtin_ai" | "local_fallback";
  aiAvailable: boolean;
  effectiveTone: ToneMode;
}

function getGlobalPromptRuntime(): BuiltInLanguageModelRuntime | null {
  const g = globalThis as unknown as {
    LanguageModel?: BuiltInLanguageModelRuntime;
    ai?: { languageModel?: BuiltInLanguageModelRuntime };
  };
  return g.LanguageModel ?? g.ai?.languageModel ?? null;
}

export async function detectBuiltInAiAvailability(
  runtime: BuiltInLanguageModelRuntime | null = getGlobalPromptRuntime(),
): Promise<boolean> {
  if (!runtime || typeof runtime.create !== "function") {
    return false;
  }
  try {
    if (typeof runtime.availability === "function") {
      const status = await runtime.availability(DEFAULT_MODEL_IO);
      return status === "readily" || status === "available";
    }
    if (typeof runtime.capabilities === "function") {
      const caps = await runtime.capabilities();
      return caps.available === "readily";
    }
    return false;
  } catch {
    return false;
  }
}

export function buildLocalFallbackExcuseRoast(options: {
  excuseText: string;
  tone: ToneMode;
  hinglish: boolean;
  site: string;
}): string {
  const lower = options.excuseText.toLowerCase();
  const shortExcuse = options.excuseText.trim().slice(0, 48);

  if (options.tone === "monk") {
    return "Notice the impulse, complete only the named task, and return cleanly.";
  }

  if (options.tone === "gentle") {
    return options.hinglish
      ? `"${shortExcuse}" theek hai — bas kaam khatam karke close kar dena.`
      : `Totally fair — wrap up "${shortExcuse}" cleanly and close the tab when done.`;
  }

  if (lower.includes("friend") || lower.includes("dm") || lower.includes("reply")) {
    return options.hinglish
      ? `"${shortExcuse}" — reply bhej ke bhaag jaa, explore feed trap hai.`
      : `Reply to them and get out before the algorithm adopts you.`;
  }

  if (
    lower.includes("work") ||
    lower.includes("research") ||
    lower.includes("study") ||
    lower.includes("tutorial")
  ) {
    return options.hinglish
      ? `"${shortExcuse}" ke naam pe 15 reels mat dekh lena.`
      : `If "${shortExcuse}" turns into three unrelated tabs, you owe yourself a walk.`;
  }

  if (options.tone === "nomercy") {
    return options.hinglish
      ? `"${shortExcuse}" classic bahaana hai. Timer chal raha hai.`
      : `"${shortExcuse}" sounds like the algorithm typing for you. Clock is ticking.`;
  }

  return options.hinglish
    ? `"${shortExcuse}" — 5 min baad sach batana kaam hua ya reels jeet gayi.`
    : `"${shortExcuse}" — iconic excuse for ${options.site}. Finish the mission and bail.`;
}

/**
 * Generates a short 1-sentence reaction to a Friction Gate excuse using
 * Chrome's on-device Prompt API (`LanguageModel`) when ready, falling back
 * immediately to deterministic local humor on unsupported browsers/timeouts.
 * Never transmits excuse text over the network.
 */
export async function generateOnDeviceExcuseRoast(
  input: OnDeviceRoastInput,
): Promise<OnDeviceRoastResult> {
  const nowMs = input.nowMs ?? Date.now();
  const careHours = isCareHours(nowMs, input.tz);
  const effectiveTone: ToneMode =
    careHours && (input.tone === "roast" || input.tone === "nomercy") ? "gentle" : input.tone;

  const cleanExcuse = input.excuseText.trim().slice(0, 140) || "just checking quickly";
  const runtime = input.runtime === undefined ? getGlobalPromptRuntime() : input.runtime;
  const available = await detectBuiltInAiAvailability(runtime);

  if (!available || !runtime?.create) {
    return {
      reply: buildLocalFallbackExcuseRoast({
        excuseText: cleanExcuse,
        tone: effectiveTone,
        hinglish: input.hinglish,
        site: input.site,
      }),
      source: "local_fallback",
      aiAvailable: false,
      effectiveTone,
    };
  }

  const systemPrompt =
    effectiveTone === "gentle"
      ? "You are ScrollRot, a kind calm focus buddy. Write 1 short supportive sentence reacting to the user's excuse without guilt."
      : input.hinglish
        ? "You are ScrollRot, a funny Gen Z Hinglish focus buddy. Write 1 short witty sentence reacting to the user's excuse and reminding them to close the tab after."
        : "You are ScrollRot, a friendly witty focus buddy. Write 1 short playful sentence teasing the user's excuse without insulting their worth, reminding them to finish and close the tab.";

  const timeoutMs = input.timeoutMs ?? 1200;
  let session: BuiltInLanguageModelSession | null = null;
  try {
    session = await runtime.create({
      ...DEFAULT_MODEL_IO,
      initialPrompts: [{ role: "system", content: systemPrompt }],
      systemPrompt,
      temperature: 0.7,
      topK: 3,
    });
    const aiReply = await Promise.race([
      session.prompt(`Site: ${input.site}\nExcuse: ${cleanExcuse}`),
      new Promise<string>((_resolve, reject) => {
        setTimeout(() => reject(new Error("AI timeout")), timeoutMs);
      }),
    ]);

    const normalized = aiReply.replace(/\s+/g, " ").trim().slice(0, 180);
    if (!normalized) {
      throw new Error("Empty AI reply");
    }

    return {
      reply: normalized,
      source: "chrome_builtin_ai",
      aiAvailable: true,
      effectiveTone,
    };
  } catch {
    return {
      reply: buildLocalFallbackExcuseRoast({
        excuseText: cleanExcuse,
        tone: effectiveTone,
        hinglish: input.hinglish,
        site: input.site,
      }),
      source: "local_fallback",
      aiAvailable: available,
      effectiveTone,
    };
  } finally {
    session?.destroy?.();
  }
}
