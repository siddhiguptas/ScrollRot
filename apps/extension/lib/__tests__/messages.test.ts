import { describe, expect, it } from "vitest";
import type { MessageHistory } from "@scrollrot/shared";
import {
  DECAY_VIEW_THRESHOLD,
  MESSAGE_PACK,
  getEscalationStageForSession,
  getTimeOfDayBucket,
  interpolateMessage,
  pickMessage,
  recordMessageShown,
  resolveEffectiveTone,
} from "../messages.js";

function emptyHistory(): MessageHistory {
  return { lastShownIds: [], viewCounts: {}, lastShownAtMs: {} };
}

describe("messages.json pack invariants", () => {
  it("contains 150+ unique lines with graceful exits and zero medical claims", () => {
    expect(MESSAGE_PACK.length).toBeGreaterThanOrEqual(150);

    const ids = new Set(MESSAGE_PACK.map((m) => m.id));
    expect(ids.size).toBe(MESSAGE_PACK.length);

    for (const line of MESSAGE_PACK) {
      expect(line.text.trim().length).toBeGreaterThan(0);
      expect(line.text).not.toMatch(/rewires your brain|cures addiction|diagnose/i);
      if (line.tone === "roast" || line.tone === "nomercy") {
        expect(line.exit && line.exit.trim().length > 0).toBe(true);
      }
    }
  });
});

describe("pickMessage non-repeat, decay, and interpolation", () => {
  it("never picks the same line twice in a row when pool size > 1", () => {
    let history = emptyHistory();
    const dayTime = Date.UTC(2026, 11, 6, 14, 0, 0);

    let prevId: string | null = null;
    for (let i = 0; i < 12; i++) {
      const picked = pickMessage({
        stage: "checkin",
        tone: "roast",
        hinglish: false,
        history,
        nowMs: dayTime,
        tz: "UTC",
        mins: 12,
        rng: () => 0, // always pick index 0 -> forces non-repeat logic to rotate!
      });
      expect(picked.line.id).not.toBe(prevId);
      prevId = picked.line.id;
      history = recordMessageShown(history, picked.line.id, dayTime + i * 1000);
    }
  });

  it("deprioritizes lines seen 3+ times until fresh lines are exhausted", () => {
    const dayTime = Date.UTC(2026, 11, 6, 14, 0, 0);
    const firstPick = pickMessage({
      stage: "wilting",
      tone: "roast",
      hinglish: false,
      history: emptyHistory(),
      nowMs: dayTime,
      tz: "UTC",
      rng: () => 0,
    });

    const history: MessageHistory = {
      lastShownIds: [],
      viewCounts: { [firstPick.line.id]: DECAY_VIEW_THRESHOLD },
      lastShownAtMs: {},
    };

    const nextPick = pickMessage({
      stage: "wilting",
      tone: "roast",
      hinglish: false,
      history,
      nowMs: dayTime,
      tz: "UTC",
      rng: () => 0,
    });

    expect(nextPick.line.id).not.toBe(firstPick.line.id);
    expect(nextPick.decayedFallbackUsed).toBe(false);
  });

  it("interpolates variables and resolves localized landmarks safely", () => {
    const out = interpolateMessage(
      "You've scrolled {metres}m ({landmark}) on {site} for {mins}m.",
      { metres: 84, site: "instagram.com", mins: 32 },
      Date.UTC(2026, 11, 6, 14, 0, 0),
      "Asia/Kolkata",
      "india",
    );
    expect(out).toBe("You've scrolled 84m (Qutub Minar) on instagram.com for 32m.");
  });
});

describe("time-of-day care override, Hinglish, and escalation ladder", () => {
  it("drops nomercy/roast to gentle care mode after 1 AM (01:00–03:59)", () => {
    const lateNight = Date.UTC(2026, 11, 6, 2, 15, 0); // 02:15 UTC
    expect(getTimeOfDayBucket(lateNight, "UTC")).toBe("after_1am");

    const resolved = resolveEffectiveTone("nomercy", lateNight, "UTC");
    expect(resolved).toEqual({ effectiveTone: "gentle", careOverrideActive: true });

    const picked = pickMessage({
      stage: "mid",
      tone: "nomercy",
      hinglish: false,
      history: emptyHistory(),
      nowMs: lateNight,
      tz: "UTC",
    });
    expect(picked.careOverrideActive).toBe(true);
    expect(picked.effectiveTone).toBe("gentle");
    expect(picked.line.timeOfDay).toBe("after_1am");
  });

  it("picks Hinglish lines when hinglish toggle is enabled", () => {
    const picked = pickMessage({
      stage: "rotten",
      tone: "roast",
      hinglish: true,
      history: emptyHistory(),
      nowMs: Date.UTC(2026, 11, 6, 15, 0, 0),
      tz: "UTC",
      vars: { site: "instagram.com" },
    });
    expect(picked.line.lang).toBe("hinglish");
  });

  it("maps session minutes and rot % onto the escalation ladder", () => {
    expect(getEscalationStageForSession(5, 10, 0)).toBe("checkin");
    expect(getEscalationStageForSession(20, 40, 0)).toBe("mid");
    expect(getEscalationStageForSession(30, 65, 0)).toBe("wilting");
    expect(getEscalationStageForSession(40, 90, 0)).toBe("brown");
    expect(getEscalationStageForSession(45, 100, 0)).toBe("rotten");
    expect(getEscalationStageForSession(60, 110, 2)).toBe("compost");
  });
});
