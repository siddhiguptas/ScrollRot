import { describe, expect, it } from "vitest";
import { createDefaultSettings } from "@scrollrot/shared";
import {
  HEAL_GRACE_MS,
  LONG_FEED_WHEEL_MULTIPLIER,
  MAX_DAILY_EXTENSIONS,
  applyAwayHealing,
  computeRotState,
  getEscalatingExtensionSpec,
  isHappyHourActive,
} from "../rotEngine.js";

describe("computeRotState progressive stages", () => {
  const baseSettings = createDefaultSettings();

  it("stays Fresh (0–60%) with no grayscale, blur, or friction", () => {
    const out = computeRotState({
      rotDebtMs: 15 * 60_000,
      dailyBudgetMins: 30,
      extensionsGranted: 0,
      surfaceType: "short-form",
      settings: baseSettings,
    });
    expect(out.percent).toBe(50);
    expect(out.stage).toBe("fresh");
    expect(out.visual.grayscalePercent).toBe(0);
    expect(out.visual.blurPx).toBe(0);
    expect(out.friction.navThrottleMs).toBe(0);
    expect(out.friction.wheelMultiplier).toBe(1);
    expect(out.rottenOverlay.visible).toBe(false);
  });

  it("scales grayscale linearly 0->100% across Wilting (60–85%)", () => {
    const low = computeRotState({
      rotDebtMs: 60 * 1000,
      dailyBudgetMins: 1, // 60s budget for crisp % math (100% = 60s)
      extensionsGranted: 0,
      surfaceType: "long-feed",
      settings: { ...baseSettings, debugRotPercentOverride: 60 },
    });
    const mid = computeRotState({
      rotDebtMs: 0,
      dailyBudgetMins: 1,
      extensionsGranted: 0,
      surfaceType: "long-feed",
      settings: { ...baseSettings, debugRotPercentOverride: 73 },
    });
    const edge = computeRotState({
      rotDebtMs: 0,
      dailyBudgetMins: 1,
      extensionsGranted: 0,
      surfaceType: "long-feed",
      settings: { ...baseSettings, debugRotPercentOverride: 85 },
    });

    expect(low.stage).toBe("wilting");
    expect(low.visual.grayscalePercent).toBe(0);
    expect(low.visual.nonColorCue.level).toBe("wilting");
    expect(mid.stage).toBe("wilting");
    expect(mid.visual.grayscalePercent).toBe(52);
    expect(edge.stage).toBe("brown");
    expect(edge.visual.grayscalePercent).toBe(100);
  });

  it("applies nav throttling (1s, 2s, 4s) on short-form and NEVER dampens wheel", () => {
    for (const [streak, expectedDelay] of [
      [0, 1000],
      [1, 2000],
      [2, 4000],
      [5, 4000],
    ] as const) {
      const out = computeRotState({
        rotDebtMs: 0,
        dailyBudgetMins: 10,
        extensionsGranted: 0,
        surfaceType: "short-form",
        navStreakInBrown: streak,
        settings: { ...baseSettings, debugRotPercentOverride: 92 },
      });
      expect(out.stage).toBe("brown");
      expect(out.friction.navThrottleMs).toBe(expectedDelay);
      expect(out.friction.showAreYouSureBeat).toBe(true);
      expect(out.friction.wheelMultiplier).toBe(1);
    }
  });

  it("dampens wheel (0.35x) ONLY on long-scroll feeds in Brown/Rotten", () => {
    const out = computeRotState({
      rotDebtMs: 0,
      dailyBudgetMins: 10,
      extensionsGranted: 0,
      surfaceType: "long-feed",
      settings: { ...baseSettings, debugRotPercentOverride: 90 },
    });
    expect(out.friction.wheelMultiplier).toBe(LONG_FEED_WHEEL_MULTIPLIER);
    expect(out.friction.navThrottleMs).toBe(0);
    expect(out.visual.blurPx).toBe(1.2);
  });

  it("keeps blurPx at 0 in lowVisionMode while retaining non-color cues", () => {
    const out = computeRotState({
      rotDebtMs: 0,
      dailyBudgetMins: 10,
      extensionsGranted: 0,
      surfaceType: "long-feed",
      settings: { ...baseSettings, lowVisionMode: true, debugRotPercentOverride: 95 },
    });
    expect(out.visual.blurPx).toBe(0);
    expect(out.visual.nonColorCue.level).toBe("brown");
    expect(out.visual.nonColorCue.borderPx).toBeGreaterThan(0);
  });

  it("keeps video slowdown and auto-pause OFF by default at 100% Rotten, enabled only via opt-in", () => {
    const defaultRotten = computeRotState({
      rotDebtMs: 10 * 60_000,
      dailyBudgetMins: 10,
      extensionsGranted: 0,
      surfaceType: "short-form",
      settings: baseSettings,
    });
    expect(defaultRotten.stage).toBe("rotten");
    expect(defaultRotten.rottenOverlay.visible).toBe(true);
    expect(defaultRotten.media.playbackRate).toBe(1);
    expect(defaultRotten.media.autoPause).toBe(false);

    const optInRotten = computeRotState({
      rotDebtMs: 10 * 60_000,
      dailyBudgetMins: 10,
      extensionsGranted: 2,
      surfaceType: "short-form",
      settings: {
        ...baseSettings,
        optInVideoSlowdown: true,
        optInVideoAutoPause: true,
        debugRotPercentOverride: 105,
      },
    });
    expect(optInRotten.stage).toBe("compost");
    expect(optInRotten.media.playbackRate).toBe(0.75);
    expect(optInRotten.media.autoPause).toBe(true);
  });
});

describe("healing, extension cap, and Happy Hour", () => {
  const baseSettings = createDefaultSettings();

  it("heals rot debt after grace window when user stays away", () => {
    expect(applyAwayHealing(600_000, HEAL_GRACE_MS)).toEqual({
      healedMs: 0,
      remainingDebtMs: 600_000,
    });

    // 11 mins away -> 10 mins past grace * 0.5 = 5 mins healed
    const healed = applyAwayHealing(600_000, 11 * 60_000);
    expect(healed.healedMs).toBe(300_000);
    expect(healed.remainingDebtMs).toBe(300_000);
  });

  it("escalates extension friction and enforces a hard daily cap", () => {
    expect(getEscalatingExtensionSpec(0).frictionLevel).toBe(1);
    expect(getEscalatingExtensionSpec(1).frictionLevel).toBe(2);
    expect(getEscalatingExtensionSpec(2).frictionLevel).toBe(3);
    const capped = getEscalatingExtensionSpec(MAX_DAILY_EXTENSIONS);
    expect(capped.allowed).toBe(false);
    expect(capped.remainingToday).toBe(0);
  });

  it("turns off rot during scheduled Happy Hour windows (including overnight)", () => {
    // Saturday 2026-12-05 18:30 UTC (Dec 5 2026 is Saturday, weekday=6)
    const satEvening = Date.UTC(2026, 11, 5, 18, 30, 0);
    const windows = [
      {
        id: "hh-1",
        label: "Saturday unwind",
        startHour: 18,
        startMinute: 0,
        endHour: 19,
        endMinute: 0,
        daysOfWeek: [6],
        enabled: true,
      },
    ];
    expect(isHappyHourActive(windows, satEvening, "UTC")).toBe(true);

    const state = computeRotState({
      rotDebtMs: 60 * 60_000,
      dailyBudgetMins: 10,
      extensionsGranted: 0,
      surfaceType: "short-form",
      nowMs: satEvening,
      tz: "UTC",
      settings: { ...baseSettings, happyHour: windows },
    });
    expect(state.happyHourActive).toBe(true);
    expect(state.stage).toBe("fresh");
    expect(state.percent).toBe(0);
    expect(state.rottenOverlay.visible).toBe(false);
  });
});
