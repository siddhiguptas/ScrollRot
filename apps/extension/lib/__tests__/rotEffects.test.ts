import { describe, expect, it, vi } from "vitest";
import { createDefaultSettings } from "@scrollrot/shared";
import {
  NAV_BEAT_HOST_ID,
  ROT_OVERLAY_ID,
  ROTTEN_MODAL_HOST_ID,
  createRotEffectsController,
} from "../rotEffects.js";
import { computeRotState } from "../rotEngine.js";
import { getSiteRotAdapter } from "../siteAdapters.js";

describe("siteAdapters surface classification", () => {
  it("classifies short-form vs long-feed vs neutral surfaces accurately", () => {
    const ig = getSiteRotAdapter("instagram.com");
    expect(ig.classifySurface("reels-feed")).toBe("short-form");
    expect(ig.classifySurface("home")).toBe("long-feed");
    expect(ig.classifySurface("direct")).toBe("neutral");

    const yt = getSiteRotAdapter("youtube.com");
    expect(yt.classifySurface("shorts")).toBe("short-form");
    expect(yt.classifySurface("home")).toBe("long-feed");
    expect(yt.classifySurface("watch")).toBe("neutral");

    const tt = getSiteRotAdapter("tiktok.com");
    expect(tt.classifySurface("foryou")).toBe("short-form");
    expect(tt.classifySurface("search")).toBe("long-feed");
  });
});

describe("rotEffects DOM application and friction", () => {
  const baseSettings = createDefaultSettings();

  it("never sets filter on <html> and removes overlay cleanly when Fresh", () => {
    document.body.innerHTML = "<main>Feed</main>";
    const controller = createRotEffectsController({
      win: window,
      doc: document,
      adapter: getSiteRotAdapter("instagram.com"),
      onCloseTab: vi.fn(),
      onRequestExtension: vi.fn(),
      onNavStreakIncrement: vi.fn(),
    });

    const brown = computeRotState({
      rotDebtMs: 0,
      dailyBudgetMins: 10,
      extensionsGranted: 0,
      surfaceType: "long-feed",
      settings: { ...baseSettings, debugRotPercentOverride: 90 },
    });
    controller.update(brown);

    expect(document.documentElement.style.filter).toBe("");
    const overlay = document.getElementById(ROT_OVERLAY_ID);
    expect(overlay).not.toBeNull();
    expect(overlay?.style.position).toBe("fixed");
    expect(overlay?.style.pointerEvents).toBe("none");
    expect(overlay?.style.backdropFilter).toContain("grayscale(100%)");
    expect(overlay?.style.backdropFilter).toContain("blur(1.2px)");

    // Return to Fresh -> overlay removed for 0% idle overhead
    const fresh = computeRotState({
      rotDebtMs: 0,
      dailyBudgetMins: 10,
      extensionsGranted: 0,
      surfaceType: "long-feed",
      settings: { ...baseSettings, debugRotPercentOverride: 20 },
    });
    controller.update(fresh);
    expect(document.getElementById(ROT_OVERLAY_ID)).toBeNull();

    controller.destroy();
  });

  it("throttles short-form navigation keys with 'Are you sure?' beat and leaves wheel untouched", () => {
    vi.useFakeTimers();
    try {
      document.body.innerHTML = "<main></main>";
      const onStreak = vi.fn();
      const controller = createRotEffectsController({
        win: window,
        doc: document,
        adapter: getSiteRotAdapter("youtube.com"),
        onCloseTab: vi.fn(),
        onRequestExtension: vi.fn(),
        onNavStreakIncrement: onStreak,
      });

      const brownShort = computeRotState({
        rotDebtMs: 0,
        dailyBudgetMins: 10,
        extensionsGranted: 0,
        surfaceType: "short-form",
        navStreakInBrown: 0,
        settings: { ...baseSettings, debugRotPercentOverride: 92 },
      });
      controller.update(brownShort);

      // Wheel is NOT dampened on short-form
      const wheelEv = new WheelEvent("wheel", { deltaY: 120, cancelable: true });
      window.dispatchEvent(wheelEv);
      expect(wheelEv.defaultPrevented).toBe(false);

      // ArrowDown is throttled with "Are you sure?" beat
      const keyEv = new KeyboardEvent("keydown", { key: "ArrowDown", cancelable: true });
      document.dispatchEvent(keyEv);
      expect(keyEv.defaultPrevented).toBe(true);
      expect(onStreak).toHaveBeenCalledTimes(1);
      expect(document.getElementById(NAV_BEAT_HOST_ID)).not.toBeNull();

      vi.advanceTimersByTime(1050);
      expect(document.getElementById(NAV_BEAT_HOST_ID)).toBeNull();

      controller.destroy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("dampens wheel (0.35x) on long-scroll feeds in Brown stage", () => {
    document.body.innerHTML = "<main></main>";
    const scrollSpy = vi.spyOn(window, "scrollBy").mockImplementation(() => {});

    const controller = createRotEffectsController({
      win: window,
      doc: document,
      adapter: getSiteRotAdapter("instagram.com"),
      onCloseTab: vi.fn(),
      onRequestExtension: vi.fn(),
      onNavStreakIncrement: vi.fn(),
    });

    const brownFeed = computeRotState({
      rotDebtMs: 0,
      dailyBudgetMins: 10,
      extensionsGranted: 0,
      surfaceType: "long-feed",
      settings: { ...baseSettings, debugRotPercentOverride: 90 },
    });
    controller.update(brownFeed);

    const wheelEv = new WheelEvent("wheel", { deltaY: 100, deltaX: 0, cancelable: true });
    window.dispatchEvent(wheelEv);
    expect(wheelEv.defaultPrevented).toBe(true);
    expect(scrollSpy).toHaveBeenCalledWith({ left: 0, top: 35, behavior: "auto" });

    scrollSpy.mockRestore();
    controller.destroy();
  });

  it("renders Rotten modal with Close tab and capped Give me 5 more buttons", () => {
    document.body.innerHTML = "<main></main>";
    const onClose = vi.fn();
    const onExt = vi.fn();

    const controller = createRotEffectsController({
      win: window,
      doc: document,
      adapter: getSiteRotAdapter("tiktok.com"),
      onCloseTab: onClose,
      onRequestExtension: onExt,
      onNavStreakIncrement: vi.fn(),
    });

    const rotten = computeRotState({
      rotDebtMs: 0,
      dailyBudgetMins: 10,
      extensionsGranted: 3,
      surfaceType: "short-form",
      settings: { ...baseSettings, debugRotPercentOverride: 105 },
    });
    controller.update(rotten);

    const modalHost = document.getElementById(ROTTEN_MODAL_HOST_ID);
    expect(modalHost).not.toBeNull();
    const buttons = modalHost?.shadowRoot?.querySelectorAll("button");
    expect(buttons?.length).toBe(2);
    expect(buttons?.[0]?.textContent).toBe("Close tab");
    expect(buttons?.[1]?.disabled).toBe(true);

    buttons?.[0]?.click();
    expect(onClose).toHaveBeenCalledTimes(1);

    controller.destroy();
  });
});
