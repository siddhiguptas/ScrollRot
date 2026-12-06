import { describe, expect, it, vi } from "vitest";
import { createDefaultSiteConfig } from "@scrollrot/shared";
import {
  BLOCKED_CARD_HOST_ID,
  BLOCKER_STYLE_ID,
  attachSpaNavigationWatcher,
  buildBlockerCss,
  enforceMediaHygiene,
  injectBlockerStyle,
  mountBlockedCard,
  startSurgicalBlocker,
  type NavigationAwareWindow,
} from "../blocker.js";
import { runSelectorHealthCheck } from "../selectorHealth.js";
import selectorsJson from "../selectors.json" with { type: "json" };

describe("selectors.json structural invariants", () => {
  it("never uses obfuscated class names or localized aria-label/title attributes", () => {
    const serialized = JSON.stringify(selectorsJson.sites);
    expect(serialized).not.toMatch(/aria-label/i);
    expect(serialized).not.toMatch(/\[title=/i);
    // Spot-check against short random hash classes like .x1lliihq or .css-1dbjc4n
    expect(serialized).not.toMatch(/\.(?:x[0-9a-z]{5,}|css-[0-9a-z]+)/i);
  });
});

describe("buildBlockerCss and document_start injection", () => {
  it("generates static CSS per user toggle and yields during Emergency Pass", () => {
    const ytRules = createDefaultSiteConfig({
      blockShorts: true,
      blockHome: false,
      blockSuggestions: true,
      blockEndScreens: true,
      blockComments: false,
    });

    const css = buildBlockerCss("youtube.com", ytRules, {
      emergencyPassActive: false,
      isPermalink: false,
    });
    expect(css).toContain("ytd-reel-shelf-renderer");
    expect(css).toContain("#secondary #related");
    expect(css).toContain(".ytp-ce-element");
    expect(css).not.toContain("#comments");
    expect(css).not.toContain("page-subtype='home'");

    const passCss = buildBlockerCss("youtube.com", ytRules, {
      emergencyPassActive: true,
      isPermalink: false,
    });
    expect(passCss).toBe("");
  });

  it("injects style into documentElement at document_start before document.body exists", () => {
    const doc = document.implementation.createHTMLDocument("early");
    doc.body?.remove();
    expect(doc.body).toBeNull();

    const style = injectBlockerStyle(doc, "a[href^='/shorts'] { display: none !important; }");
    expect(doc.getElementById(BLOCKER_STYLE_ID)).toBe(style);
    expect(doc.documentElement.contains(style)).toBe(true);
  });
});

describe("Locale test matrix (en, hi, es, ar, ja)", () => {
  const LOCALES = [
    {
      lang: "en",
      reelsLabel: "Reels",
      exploreLabel: "Explore",
      shortsLabel: "Shorts",
      forYouLabel: "For You",
    },
    {
      lang: "hi",
      reelsLabel: "रील्स",
      exploreLabel: "एक्सप्लोर",
      shortsLabel: "शॉर्ट्स",
      forYouLabel: "आपके लिए",
    },
    {
      lang: "es",
      reelsLabel: "Reels",
      exploreLabel: "Explorar",
      shortsLabel: "Shorts",
      forYouLabel: "Para ti",
    },
    {
      lang: "ar",
      reelsLabel: "ريلز",
      exploreLabel: "استكشاف",
      shortsLabel: "شورتس",
      forYouLabel: "لك",
    },
    {
      lang: "ja",
      reelsLabel: "リール",
      exploreLabel: "発見",
      shortsLabel: "ショート",
      forYouLabel: "おすすめ",
    },
  ] as const;

  it.each(LOCALES)(
    "matches Instagram, YouTube, and TikTok selectors in $lang regardless of localized aria-labels",
    ({ lang, reelsLabel, exploreLabel, shortsLabel, forYouLabel }) => {
      document.documentElement.lang = lang;

      // Instagram nav + home
      document.body.innerHTML = `
        <nav>
          <a href="/reels/" aria-label="${reelsLabel}">${reelsLabel}</a>
          <a href="/explore/" aria-label="${exploreLabel}">${exploreLabel}</a>
          <a href="/direct/inbox/" aria-label="DM">DM</a>
        </nav>
        <main role="main">
          <div><article><a href="/reel/ABC123/">reel</a></article></div>
        </main>
      `;
      document.documentElement.setAttribute("data-sr-route", "home");
      const igHealth = runSelectorHealthCheck(document, "instagram.com", "home");
      expect(igHealth.matchedGroups).toContain("reelsNav");
      expect(igHealth.matchedGroups).toContain("exploreNav");
      expect(igHealth.matchedGroups).toContain("homeFeed");

      // YouTube Shorts shelf + Up Next + End screen
      document.body.innerHTML = `
        <ytd-guide-entry-renderer>
          <a href="/shorts" aria-label="${shortsLabel}">${shortsLabel}</a>
        </ytd-guide-entry-renderer>
        <ytd-reel-shelf-renderer></ytd-reel-shelf-renderer>
        <ytd-watch-flexy>
          <div id="secondary"><div id="related"></div></div>
          <div class="ytp-ce-element"></div>
        </ytd-watch-flexy>
      `;
      const ytHealth = runSelectorHealthCheck(document, "youtube.com", "watch");
      expect(ytHealth.matchedGroups).toContain("shortsNav");
      expect(ytHealth.matchedGroups).toContain("shortsShelf");
      expect(ytHealth.matchedGroups).toContain("upNextSidebar");
      expect(ytHealth.matchedGroups).toContain("endScreen");

      // TikTok For You
      document.body.innerHTML = `
        <nav><a href="/foryou" aria-label="${forYouLabel}">${forYouLabel}</a></nav>
        <main><div data-e2e="recommend-list-item-container"></div></main>
      `;
      document.documentElement.setAttribute("data-sr-route", "foryou");
      const ttHealth = runSelectorHealthCheck(document, "tiktok.com", "foryou");
      expect(ttHealth.matchedGroups).toContain("forYouNav");
      expect(ttHealth.matchedGroups).toContain("forYouFeed");
    },
  );
});

describe("SPA navigation fallback (Firefox without Navigation API)", () => {
  it("detects URL changes via popstate and yt-navigate-finish without window.navigation", () => {
    const listeners = new Map<string, Set<EventListener>>();
    const mockLoc = {
      href: "https://www.youtube.com/",
      replace: vi.fn(),
    };

    const fakeWin: NavigationAwareWindow = {
      location: mockLoc,
      addEventListener: ((type: string, cb: EventListener) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(cb);
      }) as Window["addEventListener"],
      removeEventListener: ((type: string, cb: EventListener) => {
        listeners.get(type)?.delete(cb);
      }) as Window["removeEventListener"],
      // navigation intentionally omitted (Firefox)
    };

    const onNavigate = vi.fn();
    const detach = attachSpaNavigationWatcher(fakeWin, document, onNavigate);

    mockLoc.href = "https://www.youtube.com/shorts/dQw4w9WgXcQ";
    for (const cb of listeners.get("yt-navigate-finish") ?? []) {
      cb(new Event("yt-navigate-finish"));
    }
    expect(onNavigate).toHaveBeenCalledWith("https://www.youtube.com/shorts/dQw4w9WgXcQ");

    mockLoc.href = "https://www.youtube.com/feed/subscriptions";
    for (const cb of listeners.get("popstate") ?? []) {
      cb(new Event("popstate"));
    }
    expect(onNavigate).toHaveBeenCalledWith("https://www.youtube.com/feed/subscriptions");

    detach();
  });
});

describe("Single-Permalink hygiene and Blocked Card + Emergency Pass", () => {
  it("disables YouTube autonav and video loop on single-permalink playback", () => {
    document.body.innerHTML = `
      <button data-tooltip-target-id="ytp-autonav-toggle-button" aria-checked="true"></button>
      <video loop></video>
    `;
    const btn = document.querySelector("button")!;
    const clickSpy = vi.spyOn(btn, "click");
    const video = document.querySelector("video")!;
    video.loop = true;

    const rules = createDefaultSiteConfig({ singlePermalinkMode: true });
    enforceMediaHygiene(
      document,
      "youtube.com",
      rules,
      {
        site: "youtube.com",
        route: "watch",
        isMobileHost: false,
        isPermalink: true,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      },
      false,
    );

    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(video.loop).toBe(false);
  });

  it("mounts Shadow-DOM blocked card and clears it when Emergency Pass is granted", async () => {
    document.body.innerHTML = "<main role='main'></main>";
    let passUsed = false;
    let passActive = false;

    const loc = {
      href: "https://www.instagram.com/reels/",
      replace: vi.fn(),
    };
    const fakeWin: NavigationAwareWindow = {
      location: loc,
      addEventListener: window.addEventListener.bind(window),
      removeEventListener: window.removeEventListener.bind(window),
    };

    const controller = startSurgicalBlocker({
      win: fakeWin,
      doc: document,
      site: "instagram.com",
      getState: () => ({
        rules: createDefaultSiteConfig({ blockReels: true }),
        emergencyPassActive: passActive,
        emergencyPassUsedToday: passUsed,
      }),
      onUseEmergencyPass: () => {
        passUsed = true;
        passActive = true;
      },
    });

    const cardHost = document.getElementById(BLOCKED_CARD_HOST_ID);
    expect(cardHost).not.toBeNull();
    const passBtn = cardHost?.shadowRoot?.querySelector("button");
    expect(passBtn?.disabled).toBe(false);

    passBtn?.click();
    await Promise.resolve();
    expect(passUsed).toBe(true);
    expect(document.getElementById(BLOCKED_CARD_HOST_ID)).toBeNull();

    controller.destroy();
  });

  it("renders disabled Emergency Pass button when already used today", () => {
    document.body.innerHTML = "";
    const host = mountBlockedCard(document, {
      site: "tiktok.com",
      reason: "TikTok For You feed stripped",
      emergencyPassUsedToday: true,
      onUseEmergencyPass: vi.fn(),
    });
    const btn = host?.shadowRoot?.querySelector("button");
    expect(btn?.disabled).toBe(true);
    expect(btn?.textContent).toContain("used today");
  });
});
