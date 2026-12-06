import {
  getLocalWallClockParts,
  type EpochMs,
  type ExcuseEntry,
  type IntentTag,
} from "@scrollrot/shared";

export const BOREDOM_TAX_DURATION_MS = 15_000;
export const STRICT_DISABLE_COOLDOWN_MS = 60_000;
export const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export interface IntentBudgetSpec {
  tag: IntentTag;
  label: string;
  budgetMins: number;
}

export const INTENT_TAG_BUDGETS: readonly IntentBudgetSpec[] = [
  { tag: "dm", label: "DM / reply to a friend", budgetMins: 5 },
  { tag: "tutorial", label: "Tutorial / lecture", budgetMins: 10 },
  { tag: "reference", label: "Work / design reference", budgetMins: 5 },
  { tag: "bored", label: "Just bored (honest)", budgetMins: 3 },
  { tag: "other", label: "Something else", budgetMins: 5 },
] as const;

export function getIntentBudgetMins(tag: IntentTag, isExtension = false): number {
  const found = INTENT_TAG_BUDGETS.find((item) => item.tag === tag);
  const mins = found?.budgetMins ?? 5;
  return isExtension ? Math.min(5, mins) : mins;
}

export interface ExcuseValidationResult {
  ok: boolean;
  normalized: string;
  reasonCode?:
    "too_short" | "too_few_words" | "repeated_chars" | "repeated_words" | "keyboard_mash";
  rejectionCopy?: string;
}

const KEYBOARD_MASH_RE = /(?:asdf|qwer|zxcv|hjkl|uiop|sdfg|jklm|rewq|vcxz|lkjh|asdfg|qwerty)/i;
const CONSONANT_RUN_RE = /[bcdfghjklmnpqrstvwxyz]{5,}/i;
const REPEATED_CHAR_RE = /(.)\1{3,}/u;
const LETTER_RE = /\p{L}/u;

/**
 * Validates user excuse / mission text for Gate 1:
 * - Minimum length (>= 10 chars) and word count (default >= 3 words, escalated >= 5)
 * - Rejects repeated characters ("aaaa..."), repeated words ("test test test"), and keyboard mash
 * - Supports Unicode letters (Hindi/Hinglish/Spanish/etc.)
 */
export function validateExcuseText(rawText: string, minWords = 3): ExcuseValidationResult {
  const normalized = rawText.trim().replace(/\s+/g, " ");

  if (!normalized || normalized.length < 10) {
    return {
      ok: false,
      normalized,
      reasonCode: "too_short",
      rejectionCopy:
        "Almost! Give me a real sentence (at least 10 characters) and I'll let you in.",
    };
  }

  if (REPEATED_CHAR_RE.test(normalized)) {
    return {
      ok: false,
      normalized,
      reasonCode: "repeated_chars",
      rejectionCopy: `Nice try, '${normalized.slice(0, 12)}' is not a mission. 😌`,
    };
  }

  const words = normalized.split(" ").filter((w) => LETTER_RE.test(w));
  if (words.length < minWords) {
    return {
      ok: false,
      normalized,
      reasonCode: "too_few_words",
      rejectionCopy: `That's ${words.length} word${words.length === 1 ? "" : "s"}, not a mission. Give me at least ${minWords} words.`,
    };
  }

  const lowerWords = words.map((w) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""));
  const uniqueWords = new Set(lowerWords.filter(Boolean));
  if (uniqueWords.size <= 1 || uniqueWords.size / lowerWords.length < 0.5) {
    return {
      ok: false,
      normalized,
      reasonCode: "repeated_words",
      rejectionCopy: "Repeating the same word doesn't count as a plan. Convince me. 👀",
    };
  }

  const lettersOnly = normalized.replace(/[^\p{L}]/gu, "").toLowerCase();
  const uniqueLetters = new Set(lettersOnly);
  if (
    KEYBOARD_MASH_RE.test(normalized) ||
    CONSONANT_RUN_RE.test(normalized) ||
    (lettersOnly.length >= 8 && uniqueLetters.size < 4)
  ) {
    return {
      ok: false,
      normalized,
      reasonCode: "keyboard_mash",
      rejectionCopy: "Keyboard mash detected. Take one breath and tell me the real reason.",
    };
  }

  return { ok: true, normalized };
}

export type MicroChallengeKind = "math" | "typing" | "dsa";

export interface MicroChallenge {
  id: string;
  kind: MicroChallengeKind;
  prompt: string;
  choices?: readonly string[];
  expectedAnswer: string;
  minElapsedMs: number;
}

const MATH_BANK: ReadonlyArray<{ prompt: string; answer: string }> = [
  { prompt: "Mental math: 17 × 6 + 9 = ?", answer: "111" },
  { prompt: "Mental math: 14 × 8 - 12 = ?", answer: "100" },
  { prompt: "Mental math: 93 - 38 + 15 = ?", answer: "70" },
  { prompt: "Mental math: 13 × 7 + 19 = ?", answer: "110" },
];

const DSA_BANK: ReadonlyArray<{
  prompt: string;
  choices: readonly string[];
  answer: string;
}> = [
  {
    prompt: "CS Flashcard: Worst-case time complexity of QuickSort?",
    choices: ["O(n log n)", "O(n^2)", "O(n)", "O(log n)"],
    answer: "O(n^2)",
  },
  {
    prompt: "CS Flashcard: Which data structure drives Breadth-First Search (BFS)?",
    choices: ["Stack", "Queue", "Priority Queue", "Trie"],
    answer: "Queue",
  },
  {
    prompt: "CS Flashcard: Lookup time in a balanced AVL tree?",
    choices: ["O(1)", "O(log n)", "O(n)", "O(n^2)"],
    answer: "O(log n)",
  },
  {
    prompt: "CS Flashcard: HTTP status code for Too Many Requests?",
    choices: ["401", "403", "429", "503"],
    answer: "429",
  },
];

const TYPING_PROMPTS: readonly string[] = [
  "I am opening this tab on purpose and leaving when done.",
  "Five focused minutes only, then back to what matters.",
];

export function createMicroChallenge(kind: MicroChallengeKind, seed = 0): MicroChallenge {
  const idx = Math.abs(Math.floor(seed));
  if (kind === "math") {
    const item = MATH_BANK[idx % MATH_BANK.length]!;
    return {
      id: `math-${idx % MATH_BANK.length}`,
      kind: "math",
      prompt: item.prompt,
      expectedAnswer: item.answer,
      minElapsedMs: 1200,
    };
  }
  if (kind === "dsa") {
    const item = DSA_BANK[idx % DSA_BANK.length]!;
    return {
      id: `dsa-${idx % DSA_BANK.length}`,
      kind: "dsa",
      prompt: item.prompt,
      choices: item.choices,
      expectedAnswer: item.answer,
      minElapsedMs: 800,
    };
  }
  const sentence = TYPING_PROMPTS[idx % TYPING_PROMPTS.length]!;
  return {
    id: `typing-${idx % TYPING_PROMPTS.length}`,
    kind: "typing",
    prompt: sentence,
    expectedAnswer: sentence,
    minElapsedMs: 2500,
  };
}

function typingAccuracy(target: string, actual: string): number {
  const cleanTarget = target.trim();
  const cleanActual = actual.trim();
  if (!cleanTarget || !cleanActual) return 0;
  const maxLen = Math.max(cleanTarget.length, cleanActual.length);
  let matches = 0;
  for (let i = 0; i < Math.min(cleanTarget.length, cleanActual.length); i++) {
    if (cleanTarget[i] === cleanActual[i]) {
      matches += 1;
    }
  }
  return matches / maxLen;
}

export function verifyMicroChallengeAnswer(
  challenge: MicroChallenge,
  rawAnswer: string,
  elapsedMs: number,
): { ok: boolean; feedback: string } {
  if (elapsedMs < challenge.minElapsedMs) {
    return {
      ok: false,
      feedback: "Too fast — read the challenge carefully instead of pasting.",
    };
  }

  if (challenge.kind === "typing") {
    const acc = typingAccuracy(challenge.expectedAnswer, rawAnswer);
    if (acc < 0.9) {
      return {
        ok: false,
        feedback: `Typing accuracy ${Math.round(acc * 100)}% (need at least 90%).`,
      };
    }
    return { ok: true, feedback: "Clean typing. 5 minutes unlocked." };
  }

  const normalizedActual = rawAnswer.trim().toLowerCase().replace(/\s+/g, "");
  const normalizedExpected = challenge.expectedAnswer.trim().toLowerCase().replace(/\s+/g, "");
  const altSquared = normalizedExpected === "o(n^2)" && normalizedActual === "o(n²)";

  if (normalizedActual === normalizedExpected || altSquared) {
    return { ok: true, feedback: "Correct. 5 minutes unlocked." };
  }

  return { ok: false, feedback: "Not quite — give it another shot." };
}

export interface BoredomTaxStep {
  heldMs: number;
  progressPercent: number;
  completed: boolean;
  wasReset: boolean;
}

export class BoredomTaxTimer {
  private heldMs = 0;
  readonly durationMs: number;

  constructor(durationMs: number = BOREDOM_TAX_DURATION_MS) {
    this.durationMs = Math.max(1000, durationMs);
  }

  step(deltaMs: number, isActiveHold: boolean, isTabVisible: boolean): BoredomTaxStep {
    const safeDelta = Math.max(0, Number.isFinite(deltaMs) ? deltaMs : 0);
    if (!isTabVisible || !isActiveHold) {
      const wasReset = this.heldMs > 0;
      this.heldMs = 0;
      return { heldMs: 0, progressPercent: 0, completed: false, wasReset };
    }

    this.heldMs = Math.min(this.durationMs, this.heldMs + safeDelta);
    const progressPercent = Math.round((this.heldMs / this.durationMs) * 100);
    return {
      heldMs: this.heldMs,
      progressPercent,
      completed: this.heldMs >= this.durationMs,
      wasReset: false,
    };
  }

  reset(): void {
    this.heldMs = 0;
  }
}

export function getBreathingPhaseLabel(heldMs: number): string {
  const sec = Math.floor(heldMs / 1000);
  if (sec < 4) return `Inhale slowly… (${4 - sec}s)`;
  if (sec < 8) return `Hold gently… (${8 - sec}s)`;
  return `Exhale slowly… (${Math.max(1, 15 - sec)}s)`;
}

export interface ReplaceAlternative {
  id: "later" | "stretch" | "text_friend" | "top_goal";
  title: string;
  description: string;
}

export function getReplaceAlternatives(topGoal?: string): ReplaceAlternative[] {
  const goalText = topGoal?.trim();
  return [
    {
      id: "later",
      title: "Save to Later List",
      description: "Bookmark this link locally and open it intentionally later.",
    },
    {
      id: "stretch",
      title: "2-Minute Stretch",
      description: "Drop shoulders, stand up, drink water, rest your eyes.",
    },
    {
      id: "text_friend",
      title: "Text One Friend",
      description: "Send a real message instead of watching strangers' highlights.",
    },
    {
      id: "top_goal",
      title: goalText ? `Back to: ${goalText}` : "Top Focus Goal",
      description: goalText
        ? "Return to the thing you actually care about today."
        : "Set a top goal in Dashboard so ScrollRot can remind you here.",
    },
  ];
}

export interface WeeklyMirrorSummary {
  totalEntries: number;
  totalMinutesGranted: number;
  topSite: string | null;
  topExcuse: string | null;
  mirrorLines: string[];
  insightLine: string;
}

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

function formatMirrorTimestamp(ts: EpochMs, tz?: string): string {
  const p = getLocalWallClockParts(ts, tz);
  const weekdayIndex = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
  const weekday = WEEKDAYS[weekdayIndex] ?? "Today";
  const period = p.hour >= 12 ? "PM" : "AM";
  const hour12 = p.hour % 12 === 0 ? 12 : p.hour % 12;
  const minStr = String(p.minute).padStart(2, "0");
  return `${weekday} ${hour12}:${minStr} ${period}`;
}

/**
 * Summarizes the local-only Hall of Excuses over the past 7 days into a
 * gentle "brutal mirror" + pattern insight. Never syncs off-device.
 */
export function summarizeHallOfExcuses(
  entries: readonly ExcuseEntry[],
  nowMs: EpochMs = Date.now(),
  tz?: string,
): WeeklyMirrorSummary {
  const cutoff = nowMs - WEEK_MS;
  const recent = entries.filter((e) => e.ts >= cutoff && e.ts <= nowMs).sort((a, b) => b.ts - a.ts);

  if (recent.length === 0) {
    return {
      totalEntries: 0,
      totalMinutesGranted: 0,
      topSite: null,
      topExcuse: null,
      mirrorLines: [],
      insightLine: "No excuses logged this week. Clean focus streak.",
    };
  }

  const siteCounts = new Map<string, number>();
  const lateBoredBySite = new Map<string, number>();
  let totalMinutesGranted = 0;

  for (const entry of recent) {
    siteCounts.set(entry.site, (siteCounts.get(entry.site) ?? 0) + 1);
    totalMinutesGranted += entry.grantedMins ?? 5;

    const hour = getLocalWallClockParts(entry.ts, tz).hour;
    const isLate = hour >= 23 || hour < 4;
    if (isLate && entry.intentTag === "bored") {
      lateBoredBySite.set(entry.site, (lateBoredBySite.get(entry.site) ?? 0) + 1);
    }
  }

  let topSite: string | null = null;
  let maxSiteCount = 0;
  for (const [site, count] of siteCounts.entries()) {
    if (count > maxSiteCount) {
      topSite = site;
      maxSiteCount = count;
    }
  }

  const mirrorLines = recent
    .slice(0, 5)
    .map((e) => `${formatMirrorTimestamp(e.ts, tz)}: '${e.text}'`);

  let topLateSite: string | null = null;
  let maxLateCount = 0;
  for (const [site, count] of lateBoredBySite.entries()) {
    if (count > maxLateCount) {
      topLateSite = site;
      maxLateCount = count;
    }
  }

  const insightLine =
    topLateSite && maxLateCount >= 2
      ? `Pattern: you tend to open ${topLateSite} after 11 PM when 'bored' (${maxLateCount}x this week).`
      : `You logged ${recent.length} excuse${recent.length === 1 ? "" : "s"} this week (${totalMinutesGranted}m unlocked), mostly on ${topSite}.`;

  return {
    totalEntries: recent.length,
    totalMinutesGranted,
    topSite,
    topExcuse: recent[0]?.text ?? null,
    mirrorLines,
    insightLine,
  };
}

/**
 * Tracks 60 seconds of visible-tab cooldown before strict mode can be turned off.
 * Framed honestly as a speed bump — users remain in full control of their device.
 */
export class VisibleCooldownTracker {
  private accumulatedVisibleMs = 0;
  readonly requiredMs: number;

  constructor(requiredMs: number = STRICT_DISABLE_COOLDOWN_MS) {
    this.requiredMs = Math.max(1000, requiredMs);
  }

  tick(
    deltaMs: number,
    isTabVisible: boolean,
  ): {
    remainingSeconds: number;
    unlocked: boolean;
  } {
    if (isTabVisible && deltaMs > 0) {
      this.accumulatedVisibleMs = Math.min(this.requiredMs, this.accumulatedVisibleMs + deltaMs);
    }
    const remainingMs = Math.max(0, this.requiredMs - this.accumulatedVisibleMs);
    return {
      remainingSeconds: Math.ceil(remainingMs / 1000),
      unlocked: remainingMs === 0,
    };
  }
}
