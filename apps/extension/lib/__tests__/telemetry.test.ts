import { describe, expect, it, vi } from "vitest";
import {
  formatEverydayComparison,
  formatLifetimeProjection,
  formatTechComparison,
  pixelsToMetres,
  resolveLandmarkPack,
} from "@scrollrot/shared";
import {
  LONG_FEED_PIXELS_PER_ITEM,
  MAX_SINGLE_SCROLL_DELTA_PX,
  TelemetryTracker,
  attachTelemetryListeners,
} from "../telemetry.js";

describe("TelemetryTracker (capture scroll, programmatic filter, items)", () => {
  it("ignores initial baseline & programmatic scrolls without recent user input", () => {
    const tracker = new TelemetryTracker(0, 0);
    const scroller = {};

    // First scroll establishes baseline only
    expect(tracker.recordScrollDelta(scroller, 200, 0, 1000, "long-feed")).toEqual({
      accepted: false,
      deltaPixels: 0,
    });

    // Programmatic scroll (no markUserScrollInput) is ignored
    expect(tracker.recordScrollDelta(scroller, 600, 0, 2000, "long-feed")).toEqual({
      accepted: false,
      deltaPixels: 0,
    });
    expect(tracker.getSnapshot().totalPixelsToday).toBe(0);

    // User wheel input followed within 500ms is counted
    tracker.markUserScrollInput(2500);
    expect(tracker.recordScrollDelta(scroller, 1000, 0, 2700, "long-feed")).toEqual({
      accepted: true,
      deltaPixels: 400,
    });
    expect(tracker.getSnapshot().totalPixelsToday).toBe(400);
  });

  it("ignores extreme single-frame restoration jumps (>2500px)", () => {
    const tracker = new TelemetryTracker(0, 0);
    const scroller = {};
    tracker.recordScrollDelta(scroller, 0, 0, 1000, "long-feed");
    tracker.markUserScrollInput(1100);

    const res = tracker.recordScrollDelta(
      scroller,
      MAX_SINGLE_SCROLL_DELTA_PX + 500,
      0,
      1200,
      "long-feed",
    );
    expect(res.accepted).toBe(false);
    expect(tracker.getSnapshot().totalPixelsToday).toBe(0);
  });

  it("counts long-feed items per 800px and deduplicates/cooldowns short-form items", () => {
    const tracker = new TelemetryTracker(0, 0);
    const scroller = {};
    tracker.recordScrollDelta(scroller, 0, 0, 1000, "long-feed");
    tracker.markUserScrollInput(1100);
    tracker.recordScrollDelta(scroller, LONG_FEED_PIXELS_PER_ITEM * 2 + 100, 0, 1200, "long-feed");
    expect(tracker.getSnapshot().itemsAdvancedToday).toBe(2);

    // Short-form ID deduplication
    expect(tracker.recordShortFormAdvance("reel-1", 2000)).toBe(true);
    expect(tracker.recordShortFormAdvance("reel-1", 2100)).toBe(false);
    expect(tracker.recordShortFormAdvance("reel-2", 2200)).toBe(true);

    // Short-form wheel cooldown
    expect(tracker.recordShortFormAdvance(null, 3000)).toBe(true);
    expect(tracker.recordShortFormAdvance(null, 3200)).toBe(false);
    expect(tracker.recordShortFormAdvance(null, 3800)).toBe(true);

    expect(tracker.consumePendingDeltas()).toEqual({
      deltaPixels: LONG_FEED_PIXELS_PER_ITEM * 2 + 100,
      deltaItems: 6,
    });
    expect(tracker.consumePendingDeltas()).toEqual({ deltaPixels: 0, deltaItems: 0 });
  });

  it("captures scroll events on nested virtualized containers via capture phase", () => {
    const rafMock = vi
      .spyOn(window, "requestAnimationFrame")
      .mockImplementation((cb: FrameRequestCallback) => {
        cb(0);
        return 1;
      });

    try {
      document.body.innerHTML = `<div id="virtual-feed" style="overflow:auto;height:300px"></div>`;
      const feed = document.getElementById("virtual-feed")!;
      const tracker = new TelemetryTracker(0, 0);
      const onUpdate = vi.fn();

      const detach = attachTelemetryListeners({
        win: window,
        doc: document,
        tracker,
        getSurfaceType: () => "short-form",
        onUpdate,
      });

      // Simulate user wheel + virtualized scroller scroll
      window.dispatchEvent(new WheelEvent("wheel", { deltaY: 120 }));
      feed.scrollTop = 0;
      feed.dispatchEvent(new Event("scroll")); // baseline
      feed.scrollTop = 960;
      feed.dispatchEvent(new Event("scroll"));

      expect(tracker.getSnapshot().totalPixelsToday).toBe(960);
      expect(tracker.getSnapshot().approxMetresToday).toBe(pixelsToMetres(960));
      expect(tracker.getSnapshot().itemsAdvancedToday).toBe(1);
      expect(onUpdate).toHaveBeenCalled();

      detach();
    } finally {
      rafMock.mockRestore();
    }
  });
});

describe("Landmark packs, Tech mode, and Lifetime projections", () => {
  it("resolves localized landmark packs and labels Everyday comparisons as approx", () => {
    expect(resolveLandmarkPack("auto", "Asia/Kolkata")).toBe("india");
    expect(resolveLandmarkPack("auto", "America/New_York")).toBe("us");
    expect(resolveLandmarkPack("auto", "Europe/London")).toBe("uk");
    expect(resolveLandmarkPack("auto", "UTC")).toBe("generic");

    const indiaLine = formatEverydayComparison(84, "india");
    expect(indiaLine).toContain("84m");
    expect(indiaLine).toContain("Qutub Minar: 73m");
    expect(indiaLine.toLowerCase()).toContain("approx");

    const usLine = formatEverydayComparison(95, "us");
    expect(usLine).toContain("Statue of Liberty: 93m");

    const ukLine = formatEverydayComparison(98, "uk");
    expect(ukLine).toContain("Big Ben: 96m");

    const genericLine = formatEverydayComparison(320, "generic");
    expect(genericLine).toContain("Eiffel Tower: 330m");
  });

  it("formats Tech/Builder equivalents and explicit-basis Lifetime projections", () => {
    expect(formatTechComparison(47)).toContain("2 LeetCode Mediums");

    const proj24 = formatLifetimeProjection({
      dailyAverageMinutes: 120,
      remainingLifeYears: 55,
      basis: "24h",
    });
    expect(proj24.years).toBe(4.6);
    expect(proj24.assumptionString).toContain("24h day");
    expect(proj24.headline).toContain("If this continues");

    const proj16 = formatLifetimeProjection({
      dailyAverageMinutes: 120,
      remainingLifeYears: 55,
      basis: "16h_waking",
    });
    expect(proj16.years).toBe(6.9);
    expect(proj16.assumptionString).toContain("16h waking day");
  });
});
