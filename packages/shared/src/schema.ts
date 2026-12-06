import type {
  DailyStats,
  DayKey,
  EpochMs,
  FeatureFlags,
  ScrollRotSettings,
  ScrollRotStorageV1,
  SiteRuleConfig,
} from "./types.js";

export const CURRENT_SCHEMA_VERSION = 1 as const;
export const DEFAULT_REMAINING_LIFE_YEARS = 55;
export const DEFAULT_DAILY_LIMIT_MINS = 45;
export const DEFAULT_EMERGENCY_PASS_MS = 5 * 60 * 1000;

export function createDefaultSiteConfig(overrides: Partial<SiteRuleConfig> = {}): SiteRuleConfig {
  return {
    enabled: true,
    blockReels: true,
    blockExplore: true,
    blockShorts: true,
    blockHome: false,
    blockSuggestions: true,
    blockEndScreens: true,
    blockComments: false,
    singlePermalinkMode: true,
    dailyLimitMins: DEFAULT_DAILY_LIMIT_MINS,
    ...overrides,
  };
}

export function createDefaultFeatureFlags(overrides: Partial<FeatureFlags> = {}): FeatureFlags {
  return {
    p1Sites: true,
    receiptVsFriend: true,
    weeklySundayReceipt: true,
    happyHour: true,
    rottyMascot: true,
    curatedExcuseOfDay: true,
    yearlyWrapped: true,
    groupPacts: true,
    onDeviceAiRoasts: true,
    ...overrides,
  };
}

export function createDefaultSettings(): ScrollRotSettings {
  return {
    mode: "everyday",
    tone: "roast",
    hinglish: false,
    rotEnabled: true,
    frictionType: "excuse",
    strictMode: false,
    strictCooldownEndsAtMs: null,
    happyHour: [],
    landmarkPack: "auto",
    remainingLifeYears: DEFAULT_REMAINING_LIFE_YEARS,
    lifetimeBasis: "24h",
    hudTheme: "auto",
    hudPositions: {},
    topGoal: "",
    sharedDailyBudgetMins: DEFAULT_DAILY_LIMIT_MINS,
    optInVideoSlowdown: false,
    optInVideoAutoPause: false,
    lowVisionMode: false,
    soundEnabled: false,
    customBlockedPatterns: [],
    debugRotPercentOverride: null,
    featureFlags: createDefaultFeatureFlags(),
    sites: {
      "instagram.com": createDefaultSiteConfig({ blockShorts: false }),
      "youtube.com": createDefaultSiteConfig({ blockReels: false, blockExplore: false }),
      "tiktok.com": createDefaultSiteConfig({ blockShorts: false, blockHome: true }),
      // P1 sites default disabled until user grants runtime optional host permissions
      "x.com": createDefaultSiteConfig({
        enabled: false,
        blockReels: false,
        blockShorts: false,
        blockHome: true,
        blockExplore: true,
        blockSuggestions: true,
        blockEndScreens: false,
      }),
      "reddit.com": createDefaultSiteConfig({
        enabled: false,
        blockReels: false,
        blockShorts: false,
        blockHome: true,
        blockExplore: true,
        blockSuggestions: true,
        blockEndScreens: false,
      }),
      "linkedin.com": createDefaultSiteConfig({
        enabled: false,
        blockReels: false,
        blockShorts: false,
        blockExplore: false,
        blockHome: true,
        blockSuggestions: true,
        blockEndScreens: false,
      }),
      "facebook.com": createDefaultSiteConfig({
        enabled: false,
        blockReels: true,
        blockShorts: false,
        blockExplore: false,
        blockHome: false,
        blockSuggestions: true,
        blockEndScreens: false,
      }),
    },
  };
}

export function createEmptyDailyStats(now: EpochMs = Date.now()): DailyStats {
  return {
    scrollPixels: 0,
    itemsAdvanced: 0,
    secondsBySite: {},
    rotDebtMs: 0,
    lastActiveAtMs: null,
    blocksTriggered: 0,
    emergencyPassUsed: false,
    extensionsGranted: 0,
    lastUpdatedMs: now,
  };
}

export function createInitialStorage(now: EpochMs = Date.now()): ScrollRotStorageV1 {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    installedAtMs: now,
    onboardingCompleted: false,
    settings: createDefaultSettings(),
    dailyStats: {},
    hallOfExcuses: [],
    laterList: [],
    activePact: null,
    messageHistory: {
      lastShownIds: [],
      viewCounts: {},
      lastShownAtMs: {},
    },
    activeSession: {
      activeSite: null,
      activeTabId: null,
      lastHeartbeatMs: null,
      lastTickMs: null,
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Normalizes and migrates arbitrary persisted storage JSON into the latest
 * `ScrollRotStorageV1` shape. Never throws on partial or corrupted legacy shapes.
 */
export function migrateStorage(raw: unknown, now: EpochMs = Date.now()): ScrollRotStorageV1 {
  const base = createInitialStorage(now);
  if (!isRecord(raw)) {
    return base;
  }

  const rawSettings = isRecord(raw.settings) ? raw.settings : {};
  const defaults = base.settings;

  const rawSites = isRecord(rawSettings.sites) ? rawSettings.sites : {};
  const mergedSites: Record<string, SiteRuleConfig> = { ...defaults.sites };
  for (const [domain, cfg] of Object.entries(rawSites)) {
    if (isRecord(cfg)) {
      mergedSites[domain] = createDefaultSiteConfig(cfg);
    }
  }

  const rawFlags = isRecord(rawSettings.featureFlags) ? rawSettings.featureFlags : {};
  const featureFlags = createDefaultFeatureFlags({
    ...(typeof rawFlags.p1Sites === "boolean" ? { p1Sites: rawFlags.p1Sites } : {}),
    ...(typeof rawFlags.receiptVsFriend === "boolean"
      ? { receiptVsFriend: rawFlags.receiptVsFriend }
      : {}),
    ...(typeof rawFlags.weeklySundayReceipt === "boolean"
      ? { weeklySundayReceipt: rawFlags.weeklySundayReceipt }
      : {}),
    ...(typeof rawFlags.happyHour === "boolean" ? { happyHour: rawFlags.happyHour } : {}),
    ...(typeof rawFlags.rottyMascot === "boolean" ? { rottyMascot: rawFlags.rottyMascot } : {}),
    ...(typeof rawFlags.curatedExcuseOfDay === "boolean"
      ? { curatedExcuseOfDay: rawFlags.curatedExcuseOfDay }
      : {}),
    ...(typeof rawFlags.yearlyWrapped === "boolean"
      ? { yearlyWrapped: rawFlags.yearlyWrapped }
      : {}),
    ...(typeof rawFlags.groupPacts === "boolean" ? { groupPacts: rawFlags.groupPacts } : {}),
    ...(typeof rawFlags.onDeviceAiRoasts === "boolean"
      ? { onDeviceAiRoasts: rawFlags.onDeviceAiRoasts }
      : {}),
  });

  const settings: ScrollRotSettings = {
    mode: rawSettings.mode === "tech" ? "tech" : "everyday",
    tone:
      rawSettings.tone === "gentle" ||
      rawSettings.tone === "roast" ||
      rawSettings.tone === "nomercy" ||
      rawSettings.tone === "monk"
        ? rawSettings.tone
        : defaults.tone,
    hinglish: typeof rawSettings.hinglish === "boolean" ? rawSettings.hinglish : defaults.hinglish,
    rotEnabled:
      typeof rawSettings.rotEnabled === "boolean" ? rawSettings.rotEnabled : defaults.rotEnabled,
    frictionType:
      rawSettings.frictionType === "excuse" ||
      rawSettings.frictionType === "challenge" ||
      rawSettings.frictionType === "boredom"
        ? rawSettings.frictionType
        : defaults.frictionType,
    strictMode:
      typeof rawSettings.strictMode === "boolean" ? rawSettings.strictMode : defaults.strictMode,
    strictCooldownEndsAtMs:
      typeof rawSettings.strictCooldownEndsAtMs === "number" &&
      Number.isFinite(rawSettings.strictCooldownEndsAtMs)
        ? rawSettings.strictCooldownEndsAtMs
        : null,
    happyHour: Array.isArray(rawSettings.happyHour)
      ? (rawSettings.happyHour as ScrollRotSettings["happyHour"])
      : defaults.happyHour,
    landmarkPack:
      rawSettings.landmarkPack === "india" ||
      rawSettings.landmarkPack === "us" ||
      rawSettings.landmarkPack === "uk" ||
      rawSettings.landmarkPack === "generic" ||
      rawSettings.landmarkPack === "auto"
        ? rawSettings.landmarkPack
        : rawSettings.landmarkPack === "global"
          ? "generic"
          : defaults.landmarkPack,
    remainingLifeYears:
      typeof rawSettings.remainingLifeYears === "number" &&
      Number.isFinite(rawSettings.remainingLifeYears) &&
      rawSettings.remainingLifeYears > 0
        ? rawSettings.remainingLifeYears
        : defaults.remainingLifeYears,
    lifetimeBasis:
      rawSettings.lifetimeBasis === "16h_waking" ? "16h_waking" : defaults.lifetimeBasis,
    hudTheme:
      rawSettings.hudTheme === "dark" ||
      rawSettings.hudTheme === "light" ||
      rawSettings.hudTheme === "auto"
        ? rawSettings.hudTheme
        : defaults.hudTheme,
    hudPositions: isRecord(rawSettings.hudPositions)
      ? (rawSettings.hudPositions as ScrollRotSettings["hudPositions"])
      : defaults.hudPositions,
    topGoal: typeof rawSettings.topGoal === "string" ? rawSettings.topGoal.slice(0, 120) : "",
    sharedDailyBudgetMins:
      typeof rawSettings.sharedDailyBudgetMins === "number" &&
      Number.isFinite(rawSettings.sharedDailyBudgetMins) &&
      rawSettings.sharedDailyBudgetMins > 0
        ? rawSettings.sharedDailyBudgetMins
        : defaults.sharedDailyBudgetMins,
    optInVideoSlowdown: Boolean(rawSettings.optInVideoSlowdown),
    optInVideoAutoPause: Boolean(rawSettings.optInVideoAutoPause),
    lowVisionMode: Boolean(rawSettings.lowVisionMode),
    soundEnabled: Boolean(rawSettings.soundEnabled),
    customBlockedPatterns: Array.isArray(rawSettings.customBlockedPatterns)
      ? rawSettings.customBlockedPatterns
          .filter((p): p is string => typeof p === "string" && p.trim().length > 0)
          .slice(0, 50)
      : [],
    debugRotPercentOverride:
      typeof rawSettings.debugRotPercentOverride === "number" &&
      Number.isFinite(rawSettings.debugRotPercentOverride)
        ? Math.max(0, Math.min(200, rawSettings.debugRotPercentOverride))
        : null,
    featureFlags,
    sites: mergedSites,
  };

  const dailyStats: Record<DayKey, DailyStats> = {};
  if (isRecord(raw.dailyStats)) {
    for (const [dayKey, entry] of Object.entries(raw.dailyStats)) {
      if (isRecord(entry)) {
        const secondsBySite: Record<string, number> = {};
        if (isRecord(entry.secondsBySite)) {
          for (const [site, secs] of Object.entries(entry.secondsBySite)) {
            if (typeof secs === "number" && Number.isFinite(secs) && secs >= 0) {
              secondsBySite[site] = secs;
            }
          }
        }
        dailyStats[dayKey] = {
          scrollPixels:
            typeof entry.scrollPixels === "number" && Number.isFinite(entry.scrollPixels)
              ? Math.max(0, entry.scrollPixels)
              : 0,
          itemsAdvanced:
            typeof entry.itemsAdvanced === "number" && Number.isFinite(entry.itemsAdvanced)
              ? Math.max(0, entry.itemsAdvanced)
              : 0,
          secondsBySite,
          rotDebtMs:
            typeof entry.rotDebtMs === "number" && Number.isFinite(entry.rotDebtMs)
              ? Math.max(0, entry.rotDebtMs)
              : Object.values(secondsBySite).reduce((sum, s) => sum + s * 1000, 0),
          lastActiveAtMs:
            typeof entry.lastActiveAtMs === "number" && Number.isFinite(entry.lastActiveAtMs)
              ? entry.lastActiveAtMs
              : null,
          blocksTriggered:
            typeof entry.blocksTriggered === "number" && Number.isFinite(entry.blocksTriggered)
              ? Math.max(0, entry.blocksTriggered)
              : 0,
          emergencyPassUsed: Boolean(entry.emergencyPassUsed),
          emergencyPassExpiresAtMs:
            typeof entry.emergencyPassExpiresAtMs === "number" &&
            Number.isFinite(entry.emergencyPassExpiresAtMs)
              ? entry.emergencyPassExpiresAtMs
              : null,
          extensionsGranted:
            typeof entry.extensionsGranted === "number" && Number.isFinite(entry.extensionsGranted)
              ? Math.max(0, entry.extensionsGranted)
              : 0,
          extensionBonusMs:
            typeof entry.extensionBonusMs === "number" && Number.isFinite(entry.extensionBonusMs)
              ? Math.max(0, entry.extensionBonusMs)
              : 0,
          lastUpdatedMs:
            typeof entry.lastUpdatedMs === "number" && Number.isFinite(entry.lastUpdatedMs)
              ? entry.lastUpdatedMs
              : now,
        };
      }
    }
  }

  const rawMsgHistory = isRecord(raw.messageHistory) ? raw.messageHistory : {};
  const rawSession = isRecord(raw.activeSession) ? raw.activeSession : {};

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    installedAtMs:
      typeof raw.installedAtMs === "number" && Number.isFinite(raw.installedAtMs)
        ? raw.installedAtMs
        : now,
    onboardingCompleted: Boolean(raw.onboardingCompleted),
    settings,
    dailyStats,
    hallOfExcuses: Array.isArray(raw.hallOfExcuses)
      ? (raw.hallOfExcuses as ScrollRotStorageV1["hallOfExcuses"])
      : [],
    laterList: Array.isArray(raw.laterList)
      ? (raw.laterList as ScrollRotStorageV1["laterList"])
      : [],
    activePact: isRecord(raw.activePact)
      ? (raw.activePact as unknown as ScrollRotStorageV1["activePact"])
      : null,
    messageHistory: {
      lastShownIds: Array.isArray(rawMsgHistory.lastShownIds)
        ? rawMsgHistory.lastShownIds.filter((id): id is string => typeof id === "string")
        : [],
      viewCounts: isRecord(rawMsgHistory.viewCounts)
        ? (rawMsgHistory.viewCounts as Record<string, number>)
        : {},
      lastShownAtMs: isRecord(rawMsgHistory.lastShownAtMs)
        ? (rawMsgHistory.lastShownAtMs as Record<string, number>)
        : {},
    },
    activeSession: {
      activeSite: typeof rawSession.activeSite === "string" ? rawSession.activeSite : null,
      activeTabId: typeof rawSession.activeTabId === "number" ? rawSession.activeTabId : null,
      lastHeartbeatMs:
        typeof rawSession.lastHeartbeatMs === "number" &&
        Number.isFinite(rawSession.lastHeartbeatMs)
          ? rawSession.lastHeartbeatMs
          : null,
      lastTickMs:
        typeof rawSession.lastTickMs === "number" && Number.isFinite(rawSession.lastTickMs)
          ? rawSession.lastTickMs
          : null,
    },
  };
}
