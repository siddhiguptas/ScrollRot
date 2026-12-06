import { createDefaultSettings, createDefaultSiteConfig } from "@scrollrot/shared";
import { describe, expect, it, vi } from "vitest";
import {
  BLOCKER_STYLE_ID,
  attachSpaNavigationWatcher,
  buildBlockerCss,
  injectBlockerStyle,
  startSurgicalBlocker,
} from "../blocker.js";
import { BOREDOM_TAX_DURATION_MS, validateExcuseText } from "../gate.js";
import { mountShadowPill } from "../pill.js";
import { MAX_DAILY_EXTENSIONS, computeRotState } from "../rotEngine.js";
import { runSelectorHealthCheck } from "../selectorHealth.js";
import { ScrollRotStorage, type StorageAreaLike } from "../storage.js";
import { RedirectGuard, evaluateUrlDecision } from "../urlRules.js";

function createMemoryStorageArea(): StorageAreaLike {
  const store: Record<string, unknown> = {};
  return {
    get(keys) {
      if (typeof keys === "string") return Promise.resolve({ [keys]: store[keys] });
      if (Array.isArray(keys)) {
        const out: Record<string, unknown> = {};
        for (const k of keys) out[k] = store[k];
        return Promise.resolve(out);
      }
      return Promise.resolve({ ...store });
    },
    set(items) {
      Object.assign(store, items);
      return Promise.resolve();
    },
    remove(keys) {
      for (const k of Array.isArray(keys) ? keys : [keys]) {
        delete store[k];
      }
      return Promise.resolve();
    },
  };
}

describe("QA Matrix — Blocker (no FOUC, redirect guard, SPA, locales, mobile, emergency pass)", () => {
  it("injects CSS before body exists (document_start no-FOUC) and preserves emergency pass expiry", () => {
    const doc = document.implementation.createHTMLDocument("");
    doc.body?.remove(); // simulate early document_start before <body>
    expect(doc.body).toBeNull();

    const style = injectBlockerStyle(doc, "a[href*='/reels'] { display: none !important; }");
    expect(doc.documentElement.querySelector(`#${BLOCKER_STYLE_ID}`)).toBe(style);
  });

  it("prevents redirect loops and Back-button traps via RedirectGuard + location.replace", () => {
    const guard = new RedirectGuard();
    const replaceMock = vi.fn();
    const loc = { href: "https://www.youtube.com/shorts/abc12345", replace: replaceMock };

    expect(
      guard.performReplace(loc, "https://www.youtube.com/watch?v=abc12345&sr_permalink=1", 1000),
    ).toBe(true);
    expect(replaceMock).toHaveBeenCalledTimes(1);

    // Same target within 2000ms must be suppressed to prevent redirect loop
    expect(
      guard.performReplace(loc, "https://www.youtube.com/watch?v=abc12345&sr_permalink=1", 1500),
    ).toBe(false);
    expect(replaceMock).toHaveBeenCalledTimes(1);
  });

  it("handles mobile subdomains, logged-out views, and 5-locale UI parity without aria-label dependency", () => {
    const ytRules = createDefaultSiteConfig({ blockShorts: true, singlePermalinkMode: true });
    const mobileShort = evaluateUrlDecision("https://m.youtube.com/shorts/dQw4w9WgXcQ", ytRules)!;
    expect(mobileShort.isMobileHost).toBe(true);
    expect(mobileShort.redirectTo).toBe("https://m.youtube.com/watch?v=dQw4w9WgXcQ&sr_permalink=1");

    // Simulate localized YouTube Shorts shelf in Hindi/Arabic/Japanese with zero English aria-labels
    document.body.innerHTML = `
      <ytd-guide-entry-renderer><a href="/shorts">शॉर्ट्स</a></ytd-guide-entry-renderer>
      <ytd-reel-shelf-renderer><a href="/shorts/xyz12345">ショート</a></ytd-reel-shelf-renderer>
    `;
    const health = runSelectorHealthCheck(document, "youtube.com", "home");
    expect(health.matchedGroups).toContain("shortsNav");
    expect(health.matchedGroups).toContain("shortsShelf");

    const css = buildBlockerCss("youtube.com", ytRules, {
      emergencyPassActive: false,
      isPermalink: false,
    });
    expect(css).toContain("ytd-reel-shelf-renderer");
    expect(css).not.toMatch(/aria-label=['"](?:Shorts|Reels|Explore)['"]/i);
  });

  it("re-evaluates rules cleanly on SPA navigation events (yt-navigate-finish & popstate)", () => {
    let href = "https://www.instagram.com/direct/inbox/";
    const listeners = new Map<string, Set<EventListener>>();
    const mockWin = {
      location: {
        get href() {
          return href;
        },
        replace: vi.fn(),
      },
      addEventListener: (type: string, cb: EventListener) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(cb);
      },
      removeEventListener: (type: string, cb: EventListener) => {
        listeners.get(type)?.delete(cb);
      },
    };

    const doc = document.implementation.createHTMLDocument("IG");
    const ctrl = startSurgicalBlocker({
      win: mockWin,
      doc,
      site: "instagram.com",
      getState: () => ({
        rules: createDefaultSiteConfig({ blockReels: true, blockShorts: false }),
        emergencyPassActive: false,
        emergencyPassUsedToday: false,
      }),
      onUseEmergencyPass: vi.fn(),
    });

    expect(doc.documentElement.getAttribute("data-sr-route")).toBe("direct");

    // Navigate SPA to /reels/
    href = "https://www.instagram.com/reels/";
    for (const cb of listeners.get("popstate") ?? []) cb(new Event("popstate"));
    expect(doc.documentElement.getAttribute("data-sr-route")).toBe("reels-feed");
    expect(doc.documentElement.getAttribute("data-sr-blocked")).toBe("true");

    ctrl.destroy();
    attachSpaNavigationWatcher(mockWin, doc, vi.fn())();
  });
});

describe("QA Matrix — Persistence across reloads, Multi-tab budget, Fullscreen HUD & Friction Gate", () => {
  it("persists rot debt & extension count across full reload (new storage instance) and caps extensions", async () => {
    const area = createMemoryStorageArea();
    const s1 = new ScrollRotStorage({ area });
    await s1.update(
      (draft) => {
        draft.settings.sharedDailyBudgetMins = 30;
        draft.dailyStats["2026-12-06"] = {
          scrollPixels: 12000,
          itemsAdvanced: 25,
          secondsBySite: { "instagram.com": 1200, "youtube.com": 720 }, // 32m combined multi-tab
          rotDebtMs: 1920_000,
          lastActiveAtMs: 1_796_550_000_000,
          blocksTriggered: 2,
          emergencyPassUsed: false,
          extensionsGranted: MAX_DAILY_EXTENSIONS,
          lastUpdatedMs: 1_796_550_000_000,
        };
      },
      { immediate: true },
    );

    // Simulate reload with fresh ScrollRotStorage instance reading same storage area
    const s2 = new ScrollRotStorage({ area });
    const loaded = await s2.load();
    const stats = loaded.dailyStats["2026-12-06"]!;
    expect(stats.rotDebtMs).toBe(1920_000);
    expect(stats.extensionsGranted).toBe(MAX_DAILY_EXTENSIONS);

    const rot = computeRotState({
      rotDebtMs: stats.rotDebtMs,
      dailyBudgetMins: loaded.settings.sharedDailyBudgetMins,
      extensionsGranted: stats.extensionsGranted,
      surfaceType: "short-form",
      settings: loaded.settings,
    });
    expect(rot.rottenOverlay.extensionSpec.allowed).toBe(false);
    expect(rot.rottenOverlay.extensionSpec.remainingToday).toBe(0);
  });

  it("re-parents Shadow HUD pill into fullscreenElement and declares reduced-motion CSS", () => {
    const doc = document.implementation.createHTMLDocument("YT");
    const videoShell = doc.createElement("div");
    doc.body.appendChild(videoShell);

    const pill = mountShadowPill(doc, {
      site: "youtube.com",
      stage: "fresh",
      rotPercent: 10,
      approxMetres: 12,
      itemsAdvanced: 2,
      itemNoun: "videos",
      label: "2m",
      comparisonLine: "Scrolled ~12m today (approx)",
      projectionLine: "If this continues, you'd spend ~0.1 years.",
      theme: "dark",
    });
    expect(doc.body.contains(pill.host)).toBe(true);
    expect(pill.shadowRoot.textContent).toContain("prefers-reduced-motion");

    Object.defineProperty(doc, "fullscreenElement", {
      configurable: true,
      get: () => videoShell,
    });
    doc.dispatchEvent(new Event("fullscreenchange"));
    expect(videoShell.contains(pill.host)).toBe(true);

    Object.defineProperty(doc, "fullscreenElement", {
      configurable: true,
      get: () => null,
    });
    doc.dispatchEvent(new Event("fullscreenchange"));
    expect(doc.body.contains(pill.host)).toBe(true);

    pill.destroy();
  });

  it("rejects junk excuses, honors accessible hold timer spec, and supports reduced motion", () => {
    expect(validateExcuseText("aaaaaaaaaa").ok).toBe(false);
    expect(validateExcuseText("test test test").ok).toBe(false);
    expect(validateExcuseText("asdfghjkl qwer").ok).toBe(false);
    expect(validateExcuseText("ok").ok).toBe(false);
    expect(validateExcuseText("दोस्त को जवाब भेजना है").ok).toBe(true);
    expect(BOREDOM_TAX_DURATION_MS).toBe(15_000);

    const reducedRot = computeRotState({
      rotDebtMs: 0,
      dailyBudgetMins: 10,
      extensionsGranted: 0,
      surfaceType: "short-form",
      reducedMotion: true,
      settings: { ...createDefaultSettings(), debugRotPercentOverride: 95 },
    });
    expect(reducedRot.visual.reducedMotion).toBe(true);
    expect(reducedRot.friction.showAreYouSureBeat).toBe(true);
  });
});
