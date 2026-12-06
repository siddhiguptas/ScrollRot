import { describe, expect, it } from "vitest";
import {
  CURATED_EXCUSES,
  CURATED_WALL_POLICY,
  buildWeeklySummary,
  buildYearlyWrapped,
  createDefaultFeatureFlags,
  createEmptyDailyStats,
  getCuratedExcuseOfDay,
  migrateStorage,
} from "../index.js";

describe("Feature Flags (P1 & P2 independent toggles)", () => {
  it("provides sane defaults and merges partial persisted flag overrides", () => {
    const flags = createDefaultFeatureFlags({ yearlyWrapped: false, p1Sites: false });
    expect(flags.p1Sites).toBe(false);
    expect(flags.yearlyWrapped).toBe(false);
    expect(flags.happyHour).toBe(true);

    const migrated = migrateStorage({
      settings: {
        featureFlags: { groupPacts: false, onDeviceAiRoasts: false },
      },
    });
    expect(migrated.settings.featureFlags.groupPacts).toBe(false);
    expect(migrated.settings.featureFlags.onDeviceAiRoasts).toBe(false);
    expect(migrated.settings.featureFlags.weeklySundayReceipt).toBe(true);
  });
});

describe("Curated Excuse of the Day", () => {
  it("returns deterministic pre-moderated daily excuses instead of unmoderated public wall", () => {
    expect(CURATED_WALL_POLICY).toContain("replaced at launch");
    expect(CURATED_EXCUSES.length).toBeGreaterThanOrEqual(8);
    const a = getCuratedExcuseOfDay("2026-12-06");
    const b = getCuratedExcuseOfDay("2026-12-06");
    expect(a.id).toBe(b.id);
    expect(a.text.length).toBeGreaterThan(10);
    expect(a.roastReply.length).toBeGreaterThan(10);
  });
});

describe("Weekly Sunday Receipt & Yearly ScrollRot Wrapped", () => {
  it("computes 7-day weekly summary and annual Wrapped metrics accurately", () => {
    // 2026-12-06 is a Sunday
    const sundayNoonMs = new Date("2026-12-06T12:00:00Z").getTime();
    const dailyStats = {
      "2026-12-01": {
        ...createEmptyDailyStats(sundayNoonMs),
        secondsBySite: { "instagram.com": 1800 }, // 30m <= 45m budget (clean)
        scrollPixels: 96 * 3937, // ~100m
        blocksTriggered: 3,
      },
      "2026-12-02": {
        ...createEmptyDailyStats(sundayNoonMs),
        secondsBySite: { "instagram.com": 5400 }, // 90m > 45m
        scrollPixels: 96 * 7874, // ~200m
        extensionsGranted: 1,
        blocksTriggered: 5,
      },
      "2026-12-03": {
        ...createEmptyDailyStats(sundayNoonMs),
        secondsBySite: { "youtube.com": 900 }, // 15m <= 45m (clean)
        scrollPixels: 96 * 1000,
        blocksTriggered: 2,
      },
    };

    const lateNightTs = new Date("2026-12-02T23:45:00Z").getTime();
    const excuses = [
      {
        id: "e1",
        ts: lateNightTs,
        site: "instagram.com",
        text: "Looking up a recipe",
        mission: "Looking up a recipe",
      },
    ];

    const weekly = buildWeeklySummary(dailyStats, excuses, 45, sundayNoonMs, "UTC");
    expect(weekly.isSunday).toBe(true);
    expect(weekly.cleanDays).toBe(2);
    expect(weekly.totalMinutes).toBe(135);
    expect(weekly.topSite).toBe("instagram.com");
    expect(weekly.blocksTriggered).toBe(10);

    const wrapped = buildYearlyWrapped(dailyStats, excuses, 45, 2026, 55, "UTC");
    expect(wrapped.year).toBe(2026);
    expect(wrapped.daysTracked).toBe(3);
    expect(wrapped.longestCleanStreakDays).toBe(1);
    expect(wrapped.topExcuse).toBe("Looking up a recipe");
    expect(wrapped.shareSummaryText).toContain("ScrollRot Wrapped 2026");
  });
});
