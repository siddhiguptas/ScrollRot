import { describe, expect, it } from "vitest";
import { CURRENT_SCHEMA_VERSION, createInitialStorage, migrateStorage } from "../schema.js";
import {
  buildReceiptData,
  getRankTier,
  getRotStage,
  pixelsToMetres,
  projectLifetimeYears,
} from "../receipt.js";

describe("schema and migrations", () => {
  it("creates valid v1 storage with defaults", () => {
    const now = 1796540000000;
    const state = createInitialStorage(now);
    expect(state.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(state.installedAtMs).toBe(now);
    expect(state.settings.tone).toBe("roast");
    expect(state.settings.sites["instagram.com"]?.blockReels).toBe(true);
    expect(state.settings.sites["youtube.com"]?.blockShorts).toBe(true);
  });

  it("migrates corrupted or partial storage without throwing", () => {
    const now = 1796540000000;
    expect(migrateStorage(null, now).schemaVersion).toBe(1);
    expect(migrateStorage("garbage", now).settings.mode).toBe("everyday");

    const migrated = migrateStorage(
      {
        schemaVersion: 0,
        settings: {
          mode: "tech",
          tone: "invalid_tone",
          remainingLifeYears: -5,
          sites: {
            "instagram.com": { dailyLimitMins: 20 },
          },
        },
        dailyStats: {
          "2026-12-06": {
            scrollPixels: -100,
            itemsAdvanced: 14,
            secondsBySite: { "instagram.com": 300, bad: -5 },
          },
        },
      },
      now,
    );

    expect(migrated.schemaVersion).toBe(1);
    expect(migrated.settings.mode).toBe("tech");
    expect(migrated.settings.tone).toBe("roast");
    expect(migrated.settings.remainingLifeYears).toBe(55);
    expect(migrated.settings.sites["instagram.com"]?.dailyLimitMins).toBe(20);
    expect(migrated.settings.sites["instagram.com"]?.blockReels).toBe(true);
    expect(migrated.dailyStats["2026-12-06"]?.scrollPixels).toBe(0);
    expect(migrated.dailyStats["2026-12-06"]?.itemsAdvanced).toBe(14);
    expect(migrated.dailyStats["2026-12-06"]?.secondsBySite).toEqual({
      "instagram.com": 300,
    });
  });
});

describe("receipt and rot math", () => {
  it("converts CSS pixels to metres accurately", () => {
    expect(pixelsToMetres(0)).toBe(0);
    expect(pixelsToMetres(-50)).toBe(0);
    // 9600 px = 100 inches = 2.54 metres -> rounded to 2.5m
    expect(pixelsToMetres(9600)).toBe(2.5);
  });

  it("projects lifetime years and assigns rank tiers and rot stages", () => {
    expect(projectLifetimeYears(120, 55)).toBe(4.6);
    expect(getRankTier(0).id).toBe("clean_monk");
    expect(getRankTier(95).id).toBe("senior_reel_analyst");
    expect(getRankTier(300).id).toBe("chief_doomscroll_officer");

    expect(getRotStage(40)).toBe("fresh");
    expect(getRotStage(60)).toBe("wilting");
    expect(getRotStage(85)).toBe("brown");
    expect(getRotStage(100, 0)).toBe("rotten");
    expect(getRotStage(100, 2)).toBe("compost");
  });

  it("clamps receipt inputs safely", () => {
    const receipt = buildReceiptData({
      handle: "  siddhi_builds_things_with_a_very_long_name  ",
      dayKey: "2026-12-06",
      apps: [{ site: "instagram.com", label: "Reels", minutes: 9999, metres: -3 }],
    });
    expect(receipt.handle.length).toBeLessThanOrEqual(32);
    expect(receipt.totalMinutes).toBe(1440);
    expect(receipt.totalMetres).toBe(0);
  });
});
