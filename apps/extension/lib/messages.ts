import {
  getLocalWallClockParts,
  isCareHours,
  pickLandmark,
  type EpochMs,
  type LandmarkPack,
  type MessageHistory,
  type MessageLanguage,
  type MessagePackLine,
  type MessageStage,
  type RotStage,
  type TimeOfDayBucket,
  type ToneMode,
} from "@scrollrot/shared";
import rawMessages from "./messages.json" with { type: "json" };

export const DECAY_VIEW_THRESHOLD = 3;
export const MAX_HISTORY_IDS = 50;

export const MESSAGE_PACK: readonly MessagePackLine[] = rawMessages as MessagePackLine[];

export interface MessageTemplateVars {
  mins: number;
  reels: number;
  metres: number;
  site: string;
  landmark: string;
  hour: string;
  hours: number;
  n: number;
  excuse: string;
}

export interface PickMessageOptions {
  stage: MessageStage;
  tone: ToneMode;
  hinglish: boolean;
  history: MessageHistory;
  nowMs?: EpochMs;
  tz?: string;
  mins?: number;
  landmarkPack?: LandmarkPack;
  vars?: Partial<MessageTemplateVars>;
  rng?: () => number;
}

export interface PickedMessageResult {
  line: MessagePackLine;
  text: string;
  exit: string;
  effectiveTone: ToneMode;
  careOverrideActive: boolean;
  timeOfDay: TimeOfDayBucket;
  decayedFallbackUsed: boolean;
}

export function getTimeOfDayBucket(nowMs: EpochMs = Date.now(), tz?: string): TimeOfDayBucket {
  const { hour } = getLocalWallClockParts(nowMs, tz);
  if (hour >= 1 && hour < 4) return "after_1am";
  if (hour >= 4 && hour < 7) return "morning";
  if (hour >= 7 && hour < 18) return "work";
  if (hour >= 18 && hour < 23) return "evening";
  return "late_night";
}

/**
 * Care guardrail: between 1:00 AM and 3:59 AM local time, savage/roast modes
 * automatically drop to "gentle" care lines.
 */
export function resolveEffectiveTone(
  configuredTone: ToneMode,
  nowMs: EpochMs = Date.now(),
  tz?: string,
): { effectiveTone: ToneMode; careOverrideActive: boolean } {
  if (isCareHours(nowMs, tz) && (configuredTone === "nomercy" || configuredTone === "roast")) {
    return { effectiveTone: "gentle", careOverrideActive: true };
  }
  return { effectiveTone: configuredTone, careOverrideActive: false };
}

export function getEscalationStageForSession(
  mins: number,
  rotPercent: number,
  extensionsGranted = 0,
): MessageStage {
  if (rotPercent >= 100) {
    return extensionsGranted >= 2 ? "compost" : "rotten";
  }
  if (rotPercent >= 85) return "brown";
  if (rotPercent >= 60) return "wilting";
  if (mins >= 15) return "mid";
  return "checkin";
}

function formatHourLabel(nowMs: EpochMs, tz?: string): string {
  const { hour, minute } = getLocalWallClockParts(nowMs, tz);
  const period = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:${String(minute).padStart(2, "0")} ${period}`;
}

export function interpolateMessage(
  template: string,
  vars: Partial<MessageTemplateVars> = {},
  nowMs: EpochMs = Date.now(),
  tz?: string,
  landmarkPack: LandmarkPack = "auto",
): string {
  const metres = typeof vars.metres === "number" && Number.isFinite(vars.metres) ? vars.metres : 0;
  const resolvedLandmark = vars.landmark?.trim() || pickLandmark(metres, landmarkPack, tz).name;

  const safeMap: Record<keyof MessageTemplateVars, string> = {
    mins: String(Math.max(0, Math.round(vars.mins ?? 0))),
    reels: String(Math.max(0, Math.round(vars.reels ?? 0))),
    metres: String(Math.max(0, Math.round(metres * 10) / 10)),
    site: vars.site?.trim() || "this feed",
    landmark: resolvedLandmark,
    hour: vars.hour?.trim() || formatHourLabel(nowMs, tz),
    hours: String(Math.max(0, Math.round((vars.hours ?? 0) * 10) / 10)),
    n: String(Math.max(0, Math.round(vars.n ?? 0))),
    excuse: vars.excuse?.trim() || "just checking one thing",
  };

  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key: string) => {
    if (key in safeMap) {
      return safeMap[key as keyof MessageTemplateVars];
    }
    return match;
  });
}

function filterCandidatePool(
  stage: MessageStage,
  effectiveTone: ToneMode,
  lang: MessageLanguage,
  timeOfDay: TimeOfDayBucket,
  mins: number,
): MessagePackLine[] {
  const stageMatches = MESSAGE_PACK.filter(
    (m) => m.stage === stage && (m.minMins === undefined || mins >= m.minMins),
  );

  // Language preference
  const langMatches = stageMatches.filter((m) => m.lang === lang);
  const byLang = langMatches.length > 0 ? langMatches : stageMatches.filter((m) => m.lang === "en");

  // Tone match (exact tone or "any")
  const toneMatches = byLang.filter((m) => m.tone === effectiveTone || m.tone === "any");
  const byTone =
    toneMatches.length > 0
      ? toneMatches
      : byLang.filter((m) => m.tone === "gentle" || m.tone === "any");
  const basePool = byTone.length > 0 ? byTone : byLang;

  // Time-of-day filtering: after 1 AM prefers care lines explicitly tagged `after_1am`
  if (timeOfDay === "after_1am") {
    const afterOnePool = basePool.filter((m) => m.timeOfDay === "after_1am");
    if (afterOnePool.length > 0) {
      return afterOnePool;
    }
  }

  const timeMatched = basePool.filter((m) => m.timeOfDay === timeOfDay || m.timeOfDay === "any");
  return timeMatched.length > 0 ? timeMatched : basePool;
}

export function pickMessage(options: PickMessageOptions): PickedMessageResult {
  const nowMs = options.nowMs ?? Date.now();
  const mins = options.mins ?? options.vars?.mins ?? 0;
  const rng = options.rng ?? Math.random;
  const timeOfDay = getTimeOfDayBucket(nowMs, options.tz);
  const { effectiveTone, careOverrideActive } = resolveEffectiveTone(
    options.tone,
    nowMs,
    options.tz,
  );
  const preferredLang: MessageLanguage = options.hinglish ? "hinglish" : "en";

  let pool = filterCandidatePool(options.stage, effectiveTone, preferredLang, timeOfDay, mins);

  if (pool.length === 0) {
    pool = filterCandidatePool("checkin", effectiveTone, preferredLang, timeOfDay, mins);
  }
  if (pool.length === 0) {
    pool = [MESSAGE_PACK[0]!];
  }

  const lastShownId = options.history.lastShownIds[options.history.lastShownIds.length - 1] ?? null;

  // Never repeat the exact same line twice in a row when alternatives exist
  const withoutImmediateRepeat =
    pool.length > 1 && lastShownId ? pool.filter((m) => m.id !== lastShownId) : pool;

  // Prefer unseen / <3-view lines (banner-blindness decay)
  const freshTier = withoutImmediateRepeat.filter(
    (m) => (options.history.viewCounts[m.id] ?? 0) < DECAY_VIEW_THRESHOLD,
  );

  const decayedFallbackUsed = freshTier.length === 0;
  const finalPool = freshTier.length > 0 ? freshTier : withoutImmediateRepeat;

  const idx = Math.min(finalPool.length - 1, Math.floor(Math.max(0, rng()) * finalPool.length));
  const chosen = finalPool[idx] ?? pool[0]!;

  const text = interpolateMessage(
    chosen.text,
    { mins, ...options.vars },
    nowMs,
    options.tz,
    options.landmarkPack ?? "auto",
  );

  return {
    line: chosen,
    text,
    exit: chosen.exit ?? "Close the tab",
    effectiveTone,
    careOverrideActive,
    timeOfDay,
    decayedFallbackUsed,
  };
}

export function recordMessageShown(
  history: MessageHistory,
  lineId: string,
  nowMs: EpochMs = Date.now(),
): MessageHistory {
  const nextIds = [...history.lastShownIds, lineId].slice(-MAX_HISTORY_IDS);
  return {
    lastShownIds: nextIds,
    viewCounts: {
      ...history.viewCounts,
      [lineId]: (history.viewCounts[lineId] ?? 0) + 1,
    },
    lastShownAtMs: {
      ...history.lastShownAtMs,
      [lineId]: nowMs,
    },
  };
}

/** Convenience list helper for the Dashboard Message Preview workbench. */
export function listMessagesForPreview(
  stage: MessageStage,
  tone: ToneMode,
  hinglish: boolean,
): MessagePackLine[] {
  const lang: MessageLanguage = hinglish ? "hinglish" : "en";
  const exact = MESSAGE_PACK.filter(
    (m) => m.stage === stage && (m.tone === tone || m.tone === "any") && m.lang === lang,
  );
  if (exact.length > 0) {
    return exact;
  }
  return MESSAGE_PACK.filter((m) => m.stage === stage && (m.tone === tone || m.tone === "any"));
}

/** Legacy helper preserved for backwards compatibility. */
export function pickSeedMessage(
  stage: RotStage,
  tone: ToneMode,
  lang: MessageLanguage,
): MessagePackLine {
  return (
    MESSAGE_PACK.find((m) => m.stage === stage && m.tone === tone && m.lang === lang) ??
    MESSAGE_PACK.find((m) => m.lang === lang) ??
    MESSAGE_PACK[0]!
  );
}
