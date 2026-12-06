import { describe, expect, it, vi } from "vitest";
import { detectBuiltInAiAvailability, generateOnDeviceExcuseRoast } from "../onDeviceAi.js";

describe("On-Device AI Excuse Roaster with fallback", () => {
  it("falls back immediately to deterministic local humor when Chrome Built-in AI is unavailable", async () => {
    const available = await detectBuiltInAiAvailability(null);
    expect(available).toBe(false);

    const res = await generateOnDeviceExcuseRoast({
      excuseText: "Checking a friend DM quickly",
      tone: "roast",
      hinglish: false,
      site: "instagram.com",
      nowMs: new Date("2026-12-06T14:00:00Z").getTime(),
      tz: "UTC",
      runtime: null,
    });

    expect(res.source).toBe("local_fallback");
    expect(res.aiAvailable).toBe(false);
    expect(res.reply.length).toBeGreaterThan(10);
  });

  it("uses Chrome built-in LanguageModel when available and applies 1 AM care override", async () => {
    const promptMock = vi.fn(() =>
      Promise.resolve("Finish your reply and close Instagram right after."),
    );
    const destroyMock = vi.fn();

    const availabilityMock = vi.fn(() => Promise.resolve("readily" as const));
    const createMock = vi.fn(() =>
      Promise.resolve({
        prompt: promptMock,
        destroy: destroyMock,
      }),
    );

    const runtime = {
      availability: availabilityMock,
      create: createMock,
    };

    const res = await generateOnDeviceExcuseRoast({
      excuseText: "Too tired to sleep, need 5 mins",
      tone: "nomercy",
      hinglish: false,
      site: "instagram.com",
      nowMs: new Date("2026-12-06T01:30:00Z").getTime(),
      tz: "UTC",
      runtime,
    });

    expect(res.source).toBe("chrome_builtin_ai");
    expect(res.effectiveTone).toBe("gentle");
    expect(res.reply).toContain("close Instagram");
    expect(availabilityMock).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedOutputs: [{ type: "text", languages: ["en"] }],
      }),
    );
    expect(createMock).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedOutputs: [{ type: "text", languages: ["en"] }],
      }),
    );
    expect(promptMock).toHaveBeenCalledTimes(1);
    expect(destroyMock).toHaveBeenCalledTimes(1);
  });
});
