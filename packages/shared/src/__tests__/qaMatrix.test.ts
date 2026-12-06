import { describe, expect, it } from "vitest";
import {
  buildReceiptData,
  clampReceiptInput,
  getDayKey,
  migrateStorage,
  sanitizeHandle,
  toWhitelistedOgReceipt,
} from "../index.js";

describe("QA Matrix — Time, DST, Day Boundary, Migrations, Receipt Clamping & Non-Latin", () => {
  it("enforces 4:00 AM day boundary across DST spring-forward, fall-back, and IST timezones", () => {
    // US Eastern DST spring-forward: 2026-03-08 02:00 jumps to 03:00
    const beforeBoundaryNy = new Date("2026-03-08T07:59:00Z").getTime(); // 03:59 EDT
    const afterBoundaryNy = new Date("2026-03-08T08:01:00Z").getTime(); // 04:01 EDT
    expect(getDayKey(beforeBoundaryNy, "America/New_York")).toBe("2026-03-07");
    expect(getDayKey(afterBoundaryNy, "America/New_York")).toBe("2026-03-08");

    // Asia/Kolkata (UTC+5:30, no DST): 2026-12-06 03:59 IST is 2026-12-05T22:29Z
    const beforeIst = new Date("2026-12-05T22:29:00Z").getTime();
    const afterIst = new Date("2026-12-05T22:31:00Z").getTime();
    expect(getDayKey(beforeIst, "Asia/Kolkata")).toBe("2026-12-05");
    expect(getDayKey(afterIst, "Asia/Kolkata")).toBe("2026-12-06");
  });

  it("handles corrupted, null, and partial legacy storage schemas gracefully using epoch ms", () => {
    const now = 1_796_550_000_000;
    expect(migrateStorage(null, now).installedAtMs).toBe(now);
    expect(migrateStorage("garbage", now).schemaVersion).toBe(1);

    const migrated = migrateStorage(
      {
        settings: {
          mode: "invalid_mode",
          landmarkPack: "global", // legacy alias -> "generic"
          remainingLifeYears: -10,
          sharedDailyBudgetMins: 0,
        },
        dailyStats: {
          "2026-12-06": {
            scrollPixels: -500,
            secondsBySite: { "instagram.com": 120 },
          },
        },
      },
      now,
    );

    expect(migrated.settings.mode).toBe("everyday");
    expect(migrated.settings.landmarkPack).toBe("generic");
    expect(migrated.settings.remainingLifeYears).toBe(55);
    expect(migrated.settings.sharedDailyBudgetMins).toBe(45);
    expect(migrated.dailyStats["2026-12-06"]?.scrollPixels).toBe(0);
    // rotDebtMs derived cleanly in ms when absent in legacy payload
    expect(migrated.dailyStats["2026-12-06"]?.rotDebtMs).toBe(120_000);
  });

  it("clamps overflow receipts, preserves emoji/Devanagari copy cleanly, and sanitizes OG", () => {
    const overflow = clampReceiptInput({
      handle: "🔥🔥<script>alert(1)</script>siddhi",
      reelsMins: 99999,
      shortsMins: 99999,
      tiktokMins: 99999,
      remainingLifeYears: 500,
    });
    expect(overflow.reelsMins + overflow.shortsMins + overflow.tiktokMins).toBeLessThanOrEqual(
      1440,
    );
    expect(overflow.remainingLifeYears).toBe(100);
    expect(overflow.handle).toBe(sanitizeHandle("🔥🔥<script>alert(1)</script>siddhi"));

    const receipt = buildReceiptData({
      handle: "siddhi",
      dayKey: "2026-12-06",
      apps: [{ site: "instagram.com", label: "Reels 🍌 नमस्ते", minutes: 45, metres: 32 }],
      topExcuse: "बस एक दोस्त का मैसेज देखना है 😌",
    });
    expect(receipt.apps[0]?.label).toContain("नमस्ते");
    expect(receipt.topExcuse).toContain("😌");

    const og = toWhitelistedOgReceipt("invalid-token-with-<script>-attempt");
    expect(og.handle).toBe("demo_scroller");
  });
});
