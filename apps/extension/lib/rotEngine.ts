import {
  getLocalWallClockParts,
  getRotStage,
  type EpochMs,
  type FeatureFlags,
  type HappyHourWindow,
  type RotStage,
  type ScrollRotSettings,
} from "@scrollrot/shared";

export const HEAL_GRACE_MS = 60_000;
export const HEAL_RATE = 0.5;
export const EXTENSION_GRANT_MS = 5 * 60 * 1000;
export const MAX_DAILY_EXTENSIONS = 3;
export const SHORT_FORM_THROTTLE_STEPS_MS = [1000, 2000, 4000] as const;
export const LONG_FEED_WHEEL_MULTIPLIER = 0.35;

export type SurfaceType = "short-form" | "long-feed" | "neutral";

export interface RotVisualState {
  percent: number;
  stage: RotStage;
  grayscalePercent: number;
  blurPx: number;
}

export interface ExtensionSpec {
  allowed: boolean;
  grantedToday: number;
  maxDaily: number;
  remainingToday: number;
  frictionLevel: 1 | 2 | 3 | null;
  promptHint: string;
}

export interface RotEngineInput {
  rotDebtMs: number;
  awayMs?: number;
  dailyBudgetMins: number;
  extensionsGranted: number;
  extensionBonusMs?: number;
  surfaceType: SurfaceType;
  navStreakInBrown?: number;
  nowMs?: EpochMs;
  tz?: string;
  reducedMotion?: boolean;
  settings: Pick<
    ScrollRotSettings,
    | "rotEnabled"
    | "happyHour"
    | "optInVideoSlowdown"
    | "optInVideoAutoPause"
    | "lowVisionMode"
    | "debugRotPercentOverride"
  > & {
    featureFlags?: Pick<FeatureFlags, "happyHour">;
  };
}

export interface RotEngineOutput {
  rotEnabled: boolean;
  happyHourActive: boolean;
  healedMs: number;
  effectiveDebtMs: number;
  effectiveBudgetMs: number;
  percent: number;
  stage: RotStage;
  visual: {
    grayscalePercent: number;
    blurPx: number;
    reducedMotion: boolean;
    lowVisionMode: boolean;
    nonColorCue: {
      level: "none" | "wilting" | "brown" | "rotten" | "compost";
      borderPx: number;
      badgeText: string;
    };
  };
  friction: {
    navThrottleMs: number;
    wheelMultiplier: number;
    showAreYouSureBeat: boolean;
  };
  rottenOverlay: {
    visible: boolean;
    primaryActionLabel: "Close tab";
    extensionSpec: ExtensionSpec;
  };
  media: {
    playbackRate: number;
    autoPause: boolean;
  };
}

/**
 * Legacy-compatible helper for quick percentage/stage calculation.
 */
export function computeRotVisualState(
  activeSecondsToday: number,
  dailyLimitMins: number,
  extensionsGranted = 0,
): RotVisualState {
  const limitSeconds = Math.max(60, dailyLimitMins * 60);
  const percent = Math.max(0, Math.round((activeSecondsToday / limitSeconds) * 100));
  const stage = getRotStage(percent, extensionsGranted);

  let grayscalePercent = 0;
  if (percent >= 85) {
    grayscalePercent = 100;
  } else if (percent > 60) {
    grayscalePercent = Math.round(((percent - 60) / 25) * 100);
  }

  let blurPx = 0;
  if (percent >= 100) {
    blurPx = 2;
  } else if (percent >= 85) {
    blurPx = Math.round((0.8 + ((percent - 85) / 15) * 1.2) * 100) / 100;
  }

  return { percent, stage, grayscalePercent, blurPx };
}

/**
 * Computes rot debt recovery after staying away longer than `HEAL_GRACE_MS`.
 */
export function applyAwayHealing(
  rotDebtMs: number,
  awayMs: number,
): { healedMs: number; remainingDebtMs: number } {
  const safeDebt = Math.max(0, Number.isFinite(rotDebtMs) ? rotDebtMs : 0);
  const safeAway = Math.max(0, Number.isFinite(awayMs) ? awayMs : 0);
  if (safeAway <= HEAL_GRACE_MS || safeDebt === 0) {
    return { healedMs: 0, remainingDebtMs: safeDebt };
  }
  const healedMs = Math.min(safeDebt, Math.round((safeAway - HEAL_GRACE_MS) * HEAL_RATE));
  return {
    healedMs,
    remainingDebtMs: Math.max(0, safeDebt - healedMs),
  };
}

/**
 * Checks whether any enabled Happy Hour window covers `nowMs` in `tz`.
 * Uses wall-clock calendar weekday so DST never shifts window matching.
 */
export function isHappyHourActive(
  windows: readonly HappyHourWindow[],
  nowMs: EpochMs = Date.now(),
  tz?: string,
): boolean {
  if (windows.length === 0) {
    return false;
  }

  const parts = getLocalWallClockParts(nowMs, tz);
  const weekday = new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
  const prevWeekday = (weekday + 6) % 7;
  const nowMinutes = parts.hour * 60 + parts.minute;

  for (const win of windows) {
    if (!win.enabled) {
      continue;
    }
    const startMinutes = win.startHour * 60 + win.startMinute;
    const endMinutes = win.endHour * 60 + win.endMinute;
    const dayAllowed = (day: number) => win.daysOfWeek.length === 0 || win.daysOfWeek.includes(day);

    if (startMinutes <= endMinutes) {
      if (dayAllowed(weekday) && nowMinutes >= startMinutes && nowMinutes < endMinutes) {
        return true;
      }
    } else {
      // Overnight window (e.g. 23:00 -> 01:00)
      if (
        (dayAllowed(weekday) && nowMinutes >= startMinutes) ||
        (dayAllowed(prevWeekday) && nowMinutes < endMinutes)
      ) {
        return true;
      }
    }
  }

  return false;
}

export function getEscalatingExtensionSpec(extensionsGranted: number): ExtensionSpec {
  const granted = Math.max(0, Math.floor(extensionsGranted));
  if (granted >= MAX_DAILY_EXTENSIONS) {
    return {
      allowed: false,
      grantedToday: granted,
      maxDaily: MAX_DAILY_EXTENSIONS,
      remainingToday: 0,
      frictionLevel: null,
      promptHint: `Daily extension cap (${MAX_DAILY_EXTENSIONS}/${MAX_DAILY_EXTENSIONS}) reached`,
    };
  }
  const remainingToday = MAX_DAILY_EXTENSIONS - granted;
  if (granted === 0) {
    return {
      allowed: true,
      grantedToday: granted,
      maxDaily: MAX_DAILY_EXTENSIONS,
      remainingToday,
      frictionLevel: 1,
      promptHint: "Tell me your mission to earn 5 more minutes.",
    };
  }
  if (granted === 1) {
    return {
      allowed: true,
      grantedToday: granted,
      maxDaily: MAX_DAILY_EXTENSIONS,
      remainingToday,
      frictionLevel: 2,
      promptHint: "Second request today — this one needs a better story.",
    };
  }
  return {
    allowed: true,
    grantedToday: granted,
    maxDaily: MAX_DAILY_EXTENSIONS,
    remainingToday,
    frictionLevel: 3,
    promptHint: "Final extension today — longer challenge required.",
  };
}

/**
 * Pure Progressive UI Rot state machine.
 */
export function computeRotState(input: RotEngineInput): RotEngineOutput {
  const nowMs = input.nowMs ?? Date.now();
  const reducedMotion = Boolean(input.reducedMotion);
  const lowVisionMode = Boolean(input.settings.lowVisionMode);
  const happyHourEnabled = input.settings.featureFlags?.happyHour ?? true;
  const happyHourActive =
    happyHourEnabled && isHappyHourActive(input.settings.happyHour, nowMs, input.tz);
  const rotEnabled = input.settings.rotEnabled;

  const baseBudgetMs = Math.max(60_000, input.dailyBudgetMins * 60_000);
  const grantedExtensions = Math.max(0, Math.floor(input.extensionsGranted));
  const bonusMs =
    typeof input.extensionBonusMs === "number" && input.extensionBonusMs > 0
      ? input.extensionBonusMs
      : grantedExtensions * EXTENSION_GRANT_MS;
  const effectiveBudgetMs = baseBudgetMs + bonusMs;

  const { healedMs, remainingDebtMs } = applyAwayHealing(input.rotDebtMs, input.awayMs ?? 0);
  const extensionSpec = getEscalatingExtensionSpec(grantedExtensions);

  const debugOverride = input.settings.debugRotPercentOverride;
  const hasDebugOverride = typeof debugOverride === "number" && Number.isFinite(debugOverride);

  if ((!rotEnabled || happyHourActive) && !hasDebugOverride) {
    return {
      rotEnabled,
      happyHourActive,
      healedMs,
      effectiveDebtMs: remainingDebtMs,
      effectiveBudgetMs,
      percent: 0,
      stage: "fresh",
      visual: {
        grayscalePercent: 0,
        blurPx: 0,
        reducedMotion,
        lowVisionMode,
        nonColorCue: {
          level: "none",
          borderPx: 0,
          badgeText: happyHourActive ? "Happy Hour · Rot Off" : "Rot Paused",
        },
      },
      friction: {
        navThrottleMs: 0,
        wheelMultiplier: 1,
        showAreYouSureBeat: false,
      },
      rottenOverlay: {
        visible: false,
        primaryActionLabel: "Close tab",
        extensionSpec,
      },
      media: {
        playbackRate: 1,
        autoPause: false,
      },
    };
  }

  const rawPercent = hasDebugOverride
    ? Math.max(0, Math.round(debugOverride))
    : Math.max(0, Math.round((remainingDebtMs / effectiveBudgetMs) * 100));

  const stage = getRotStage(rawPercent, grantedExtensions);

  let grayscalePercent = 0;
  if (rawPercent >= 85) {
    grayscalePercent = 100;
  } else if (rawPercent > 60) {
    grayscalePercent = Math.round(((rawPercent - 60) / 25) * 100);
  }

  let blurPx = 0;
  if (!lowVisionMode) {
    if (rawPercent >= 100) {
      blurPx = 2;
    } else if (rawPercent >= 85) {
      blurPx = Math.round((0.8 + ((rawPercent - 85) / 15) * 1.2) * 100) / 100;
    }
  }

  const navStepIndex = Math.min(
    SHORT_FORM_THROTTLE_STEPS_MS.length - 1,
    Math.max(0, Math.floor(input.navStreakInBrown ?? 0)),
  );
  const inBrownOrRotten = rawPercent >= 85;
  const navThrottleMs =
    inBrownOrRotten && input.surfaceType === "short-form"
      ? SHORT_FORM_THROTTLE_STEPS_MS[navStepIndex]!
      : 0;
  const wheelMultiplier =
    inBrownOrRotten && input.surfaceType === "long-feed" ? LONG_FEED_WHEEL_MULTIPLIER : 1;

  const isRottenOrCompost = rawPercent >= 100;

  const badgeTextByStage: Record<RotStage, string> = {
    fresh: "Fresh",
    wilting: "Wilting · Color Drain",
    brown: lowVisionMode ? "Brown · High-Contrast Drag" : "Brown · Heavy Drag",
    rotten: "Rotten · Budget Done",
    compost: "Compost · Repeated Override",
  };

  return {
    rotEnabled,
    happyHourActive: false,
    healedMs,
    effectiveDebtMs: remainingDebtMs,
    effectiveBudgetMs,
    percent: rawPercent,
    stage,
    visual: {
      grayscalePercent,
      blurPx,
      reducedMotion,
      lowVisionMode,
      nonColorCue: {
        level: stage === "fresh" ? "none" : stage,
        borderPx: stage === "fresh" ? 0 : stage === "wilting" ? 2 : 4,
        badgeText: badgeTextByStage[stage],
      },
    },
    friction: {
      navThrottleMs,
      wheelMultiplier,
      showAreYouSureBeat: navThrottleMs > 0,
    },
    rottenOverlay: {
      visible: isRottenOrCompost,
      primaryActionLabel: "Close tab",
      extensionSpec,
    },
    media: {
      playbackRate: isRottenOrCompost && input.settings.optInVideoSlowdown ? 0.75 : 1,
      autoPause: isRottenOrCompost && input.settings.optInVideoAutoPause,
    },
  };
}
