/** Milliseconds since Unix epoch (UTC). All timestamps in ScrollRot use ms. */
export type EpochMs = number;

/** ScrollRot logical day key in YYYY-MM-DD format (rolls over at 04:00 local time). */
export type DayKey = string;

export type AppMode = "everyday" | "tech";

export type ToneMode = "gentle" | "roast" | "nomercy" | "monk";

export type FrictionType = "excuse" | "challenge" | "boredom";

export type RotStage = "fresh" | "wilting" | "brown" | "rotten" | "compost";

export type LandmarkPack = "auto" | "india" | "us" | "uk" | "generic";

export type LifetimeBasis = "24h" | "16h_waking";

export type HudTheme = "auto" | "dark" | "light";

export type IntentTag = "dm" | "tutorial" | "reference" | "bored" | "other";

export interface LaterItem {
  id: string;
  ts: EpochMs;
  site: string;
  label: string;
  url?: string;
}

export interface HudPosition {
  x: number;
  y: number;
}

export type TimeOfDayBucket = "any" | "morning" | "work" | "evening" | "late_night" | "after_1am";

export type MessageLanguage = "en" | "hinglish";

export interface HappyHourWindow {
  id: string;
  label: string;
  startHour: number;
  startMinute: number;
  endHour: number;
  endMinute: number;
  /** 0 = Sunday .. 6 = Saturday */
  daysOfWeek: number[];
  enabled: boolean;
}

export interface SiteRuleConfig {
  enabled: boolean;
  blockReels: boolean;
  blockExplore: boolean;
  blockShorts: boolean;
  blockHome: boolean;
  blockSuggestions: boolean;
  blockEndScreens: boolean;
  blockComments: boolean;
  singlePermalinkMode: boolean;
  dailyLimitMins: number;
}

export interface FeatureFlags {
  /** P1: Optional-permission site blockers (X, Reddit/old.reddit, LinkedIn, Facebook Reels) */
  p1Sites: boolean;
  /** P1: Head-to-head receipt comparison (/vs) */
  receiptVsFriend: boolean;
  /** P1: Sunday Weekly Receipt summary */
  weeklySundayReceipt: boolean;
  /** P1: Scheduled Scroll Happy Hour */
  happyHour: boolean;
  /** P1: Rotty SVG mascot expression system */
  rottyMascot: boolean;
  /** P2: Hand-curated Excuse of the Day (replaces unmoderated public wall) */
  curatedExcuseOfDay: boolean;
  /** P2: Annual ScrollRot Wrapped summary */
  yearlyWrapped: boolean;
  /** P2: Multi-member Group Pacts */
  groupPacts: boolean;
  /** P2: On-device Chrome built-in AI excuse roaster (with local fallback) */
  onDeviceAiRoasts: boolean;
}

export interface ScrollRotSettings {
  mode: AppMode;
  tone: ToneMode;
  hinglish: boolean;
  rotEnabled: boolean;
  frictionType: FrictionType;
  strictMode: boolean;
  strictCooldownEndsAtMs: EpochMs | null;
  happyHour: HappyHourWindow[];
  landmarkPack: LandmarkPack;
  remainingLifeYears: number;
  lifetimeBasis: LifetimeBasis;
  hudTheme: HudTheme;
  hudPositions: Record<string, HudPosition>;
  topGoal: string;
  sharedDailyBudgetMins: number;
  optInVideoSlowdown: boolean;
  optInVideoAutoPause: boolean;
  lowVisionMode: boolean;
  soundEnabled: boolean;
  customBlockedPatterns: string[];
  debugRotPercentOverride: number | null;
  featureFlags: FeatureFlags;
  sites: Record<string, SiteRuleConfig>;
}

export interface DailyStats {
  scrollPixels: number;
  itemsAdvanced: number;
  secondsBySite: Record<string, number>;
  rotDebtMs: number;
  lastActiveAtMs?: EpochMs | null;
  blocksTriggered: number;
  emergencyPassUsed: boolean;
  emergencyPassExpiresAtMs?: EpochMs | null;
  extensionsGranted: number;
  extensionBonusMs?: number;
  lastUpdatedMs: EpochMs;
}

export interface ExcuseEntry {
  id: string;
  ts: EpochMs;
  site: string;
  text: string;
  mission: string;
  intentTag?: string;
  grantedMins?: number;
}

export interface ActivePact {
  pactId: string;
  ownerToken: string;
  endsAt: EpochMs;
  broken: boolean;
  brokenAt?: EpochMs;
  forfeited?: boolean;
  forfeitedAt?: EpochMs;
  stake?: string;
  displayName?: string;
  heartbeatEnabled?: boolean;
  shareExcuseConsent?: boolean;
  lastHeartbeatSentMs?: EpochMs | null;
  graceWindowMs?: number;
  webBaseUrl?: string;
}

export interface MessageHistory {
  lastShownIds: string[];
  viewCounts: Record<string, number>;
  lastShownAtMs: Record<string, EpochMs>;
}

export interface ActiveSessionState {
  activeSite: string | null;
  activeTabId: number | null;
  lastHeartbeatMs: EpochMs | null;
  lastTickMs: EpochMs | null;
}

export interface ScrollRotStorageV1 {
  schemaVersion: 1;
  installedAtMs: EpochMs;
  onboardingCompleted: boolean;
  settings: ScrollRotSettings;
  dailyStats: Record<DayKey, DailyStats>;
  hallOfExcuses: ExcuseEntry[];
  laterList: LaterItem[];
  activePact: ActivePact | null;
  messageHistory: MessageHistory;
  activeSession: ActiveSessionState;
}

export type ScrollRotStorage = ScrollRotStorageV1;

export type MessageStage =
  | RotStage
  | "checkin"
  | "mid"
  | "excuse_prompt"
  | "excuse_reject"
  | "excuse_accept"
  | "excuse_extend"
  | "positive"
  | "special";

export interface MessagePackLine {
  id: string;
  stage: MessageStage;
  tone: ToneMode | "any";
  lang: MessageLanguage;
  timeOfDay: TimeOfDayBucket;
  text: string;
  vars: string[];
  exit?: string;
  minMins?: number;
}

export type RankTierId =
  | "clean_monk"
  | "dopamine_intern"
  | "reel_associate"
  | "senior_reel_analyst"
  | "vp_of_autoplay"
  | "chief_doomscroll_officer";

export interface RankTier {
  id: RankTierId;
  title: string;
  minDailyMins: number;
  badge: string;
  tagline: string;
}

export interface ReceiptAppBreakdown {
  site: string;
  label: string;
  minutes: number;
  metres: number;
}

export interface ReceiptData {
  handle: string;
  dayKey: DayKey;
  apps: ReceiptAppBreakdown[];
  totalMinutes: number;
  totalMetres: number;
  projectedYearsLost: number;
  remainingLifeYears: number;
  rank: RankTier;
  topExcuse?: string;
  reclaimedMinutes?: number;
}
