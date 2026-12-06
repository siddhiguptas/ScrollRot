import { describe, expect, it, vi } from "vitest";
import { createDefaultSiteConfig } from "@scrollrot/shared";
import { RedirectGuard, evaluateUrlDecision, normalizeSiteDomain } from "../urlRules.js";

describe("normalizeSiteDomain", () => {
  it("normalizes desktop, mobile, and nocookie subdomains", () => {
    expect(normalizeSiteDomain("www.instagram.com")).toBe("instagram.com");
    expect(normalizeSiteDomain("m.instagram.com")).toBe("instagram.com");
    expect(normalizeSiteDomain("m.youtube.com")).toBe("youtube.com");
    expect(normalizeSiteDomain("www.youtube-nocookie.com")).toBe("youtube.com");
    expect(normalizeSiteDomain("m.tiktok.com")).toBe("tiktok.com");
    expect(normalizeSiteDomain("example.com")).toBeNull();
  });
});

describe("YouTube URL rules and Shorts redirects", () => {
  const ytRules = createDefaultSiteConfig({
    blockReels: false,
    blockExplore: false,
    blockShorts: true,
    blockHome: true,
    blockSuggestions: true,
    singlePermalinkMode: true,
  });

  it("redirects /shorts/ID (including Google/WhatsApp tracking params) to /watch?v=ID with sr_permalink=1", () => {
    const decision = evaluateUrlDecision(
      "https://www.youtube.com/shorts/dQw4w9WgXcQ?feature=share&si=abc123&t=42s",
      ytRules,
    );
    expect(decision?.route).toBe("shorts");
    expect(decision?.isPermalink).toBe(true);
    expect(decision?.redirectTo).toBe(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s&sr_permalink=1",
    );
  });

  it("keeps mobile m.youtube.com origin when redirecting /shorts/ID", () => {
    const decision = evaluateUrlDecision("https://m.youtube.com/shorts/abc_123-XY", ytRules);
    expect(decision?.isMobileHost).toBe(true);
    expect(decision?.redirectTo).toBe("https://m.youtube.com/watch?v=abc_123-XY&sr_permalink=1");
  });

  it("redirects /shorts root (no ID) to /feed/subscriptions without loop", () => {
    const rootDecision = evaluateUrlDecision("https://www.youtube.com/shorts/", ytRules);
    expect(rootDecision?.redirectTo).toBe("https://www.youtube.com/feed/subscriptions");

    const subsDecision = evaluateUrlDecision("https://www.youtube.com/feed/subscriptions", ytRules);
    expect(subsDecision?.redirectTo).toBeNull();
    expect(subsDecision?.blockMainSurface).toBe(false);
  });

  it("preserves Search, Subscriptions, Playlists, Watch History, and Watch pages", () => {
    for (const url of [
      "https://www.youtube.com/results?search_query=dsa",
      "https://www.youtube.com/feed/subscriptions",
      "https://www.youtube.com/feed/history",
      "https://www.youtube.com/playlist?list=PL123",
      "https://www.youtube.com/watch?v=abc123",
    ]) {
      const d = evaluateUrlDecision(url, ytRules);
      expect(d?.redirectTo).toBeNull();
      expect(d?.blockMainSurface).toBe(false);
    }
  });

  it("yields all redirects and blocks while Emergency Pass is active", () => {
    const decision = evaluateUrlDecision("https://www.youtube.com/shorts/dQw4w9WgXcQ", ytRules, {
      emergencyPassActive: true,
    });
    expect(decision?.redirectTo).toBeNull();
    expect(decision?.blockMainSurface).toBe(false);
  });
});

describe("Instagram URL rules and Single-Permalink Mode", () => {
  const igRules = createDefaultSiteConfig({
    blockReels: true,
    blockExplore: true,
    blockHome: false,
    singlePermalinkMode: true,
  });

  it("strips /reels/ feed and /explore/ while preserving DMs and profiles", () => {
    expect(evaluateUrlDecision("https://www.instagram.com/reels/", igRules)?.blockMainSurface).toBe(
      true,
    );
    expect(
      evaluateUrlDecision("https://www.instagram.com/explore/", igRules)?.blockMainSurface,
    ).toBe(true);
    expect(
      evaluateUrlDecision("https://www.instagram.com/direct/inbox/", igRules)?.blockMainSurface,
    ).toBe(false);
    expect(evaluateUrlDecision("https://www.instagram.com/nasa/", igRules)?.blockMainSurface).toBe(
      false,
    );
  });

  it("allows friend-sent /reel/ID and /reels/ID in Single-Permalink Mode", () => {
    const reelLink = evaluateUrlDecision("https://www.instagram.com/reel/Cx9AbCd1234/", igRules);
    expect(reelLink?.route).toBe("permalink");
    expect(reelLink?.isPermalink).toBe(true);
    expect(reelLink?.blockMainSurface).toBe(false);

    const reelsItemLink = evaluateUrlDecision(
      "https://m.instagram.com/reels/Cx9AbCd1234/?igsh=xyz",
      igRules,
    );
    expect(reelsItemLink?.route).toBe("permalink");
    expect(reelsItemLink?.isPermalink).toBe(true);
    expect(reelsItemLink?.blockMainSurface).toBe(false);
  });
});

describe("TikTok URL rules", () => {
  const ttRules = createDefaultSiteConfig({
    blockHome: true,
    blockExplore: true,
    singlePermalinkMode: true,
  });

  it("strips For You (/) and /explore while preserving search, profiles, and video permalinks", () => {
    expect(evaluateUrlDecision("https://www.tiktok.com/", ttRules)?.blockMainSurface).toBe(true);
    expect(evaluateUrlDecision("https://www.tiktok.com/foryou", ttRules)?.blockMainSurface).toBe(
      true,
    );
    expect(evaluateUrlDecision("https://www.tiktok.com/explore", ttRules)?.blockMainSurface).toBe(
      true,
    );

    expect(
      evaluateUrlDecision("https://www.tiktok.com/search?q=typescript", ttRules)?.blockMainSurface,
    ).toBe(false);
    expect(evaluateUrlDecision("https://www.tiktok.com/@openai", ttRules)?.blockMainSurface).toBe(
      false,
    );

    const permalink = evaluateUrlDecision(
      "https://www.tiktok.com/@creator/video/7345678901234567890",
      ttRules,
    );
    expect(permalink?.route).toBe("permalink");
    expect(permalink?.isPermalink).toBe(true);
    expect(permalink?.blockMainSurface).toBe(false);
  });
});

describe("RedirectGuard", () => {
  it("uses location.replace and blocks rapid duplicate redirect loops", () => {
    const guard = new RedirectGuard();
    const replace = vi.fn();
    const loc = { href: "https://www.youtube.com/shorts/abc123", replace };

    expect(
      guard.performReplace(loc, "https://www.youtube.com/watch?v=abc123&sr_permalink=1", 1000),
    ).toBe(true);
    expect(replace).toHaveBeenCalledTimes(1);

    // Same target within 2s cooldown is suppressed
    expect(
      guard.performReplace(loc, "https://www.youtube.com/watch?v=abc123&sr_permalink=1", 1500),
    ).toBe(false);
    // Already on target URL is suppressed
    expect(
      guard.performReplace(
        { href: "https://www.youtube.com/watch?v=abc123&sr_permalink=1", replace },
        "https://www.youtube.com/watch?v=abc123&sr_permalink=1",
        5000,
      ),
    ).toBe(false);
  });
});
