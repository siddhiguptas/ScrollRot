import type { SiteRuleConfig } from "@scrollrot/shared";
import type { SupportedBlockerSite } from "./selectorHealth.js";

export type RouteKind =
  | "home"
  | "reels-feed"
  | "explore"
  | "popular"
  | "all"
  | "foryou"
  | "shorts"
  | "watch"
  | "search"
  | "subscriptions"
  | "history"
  | "playlist"
  | "direct"
  | "profile"
  | "permalink"
  | "auth"
  | "other";

export interface UrlDecision {
  site: SupportedBlockerSite;
  route: RouteKind;
  isMobileHost: boolean;
  isPermalink: boolean;
  redirectTo: string | null;
  blockMainSurface: boolean;
  blockReason: string | null;
}

const YOUTUBE_SHORT_RE = /^\/shorts\/([A-Za-z0-9_-]{6,20})\/?$/;
const YOUTUBE_SHORTS_ROOT_RE = /^\/shorts\/?$/;
const IG_PERMALINK_RE = /^\/(?:reel|reels|p|tv)\/([A-Za-z0-9_-]+)\/?$/;
const IG_REELS_FEED_RE = /^\/reels\/?$/;
const IG_EXPLORE_RE = /^\/explore(?:\/.*)?$/;
const IG_DIRECT_RE = /^\/direct(?:\/.*)?$/;
const IG_ACCOUNTS_RE = /^\/accounts(?:\/.*)?$/;
const TIKTOK_VIDEO_PERMALINK_RE = /^\/@[^/]+\/video\/\d+\/?$/;
const TIKTOK_V_PERMALINK_RE = /^\/v\/\d+(?:\.html)?\/?$/;
const TIKTOK_PROFILE_RE = /^\/@[^/]+\/?$/;
const X_STATUS_RE = /^\/[A-Za-z0-9_]{1,32}\/status\/\d+/;
const REDDIT_COMMENTS_RE = /^\/r\/[^/]+\/comments\//i;
const REDDIT_POPULAR_RE = /^\/r\/popular(?:\/.*)?$/i;
const REDDIT_ALL_RE = /^\/r\/all(?:\/.*)?$/i;
const FB_REEL_PERMALINK_RE = /^\/reel\/[^/]+\/?$/i;
const FB_REELS_FEED_RE = /^\/reels?(?:\/.*)?$/i;

export function normalizeSiteDomain(hostname: string): SupportedBlockerSite | null {
  const host = hostname.toLowerCase();
  if (host === "instagram.com" || host.endsWith(".instagram.com")) {
    return "instagram.com";
  }
  if (
    host === "youtube.com" ||
    host.endsWith(".youtube.com") ||
    host === "youtube-nocookie.com" ||
    host.endsWith(".youtube-nocookie.com")
  ) {
    return "youtube.com";
  }
  if (host === "tiktok.com" || host.endsWith(".tiktok.com")) {
    return "tiktok.com";
  }
  if (
    host === "x.com" ||
    host.endsWith(".x.com") ||
    host === "twitter.com" ||
    host.endsWith(".twitter.com")
  ) {
    return "x.com";
  }
  if (host === "reddit.com" || host.endsWith(".reddit.com")) {
    return "reddit.com";
  }
  if (host === "linkedin.com" || host.endsWith(".linkedin.com")) {
    return "linkedin.com";
  }
  if (host === "facebook.com" || host.endsWith(".facebook.com") || host === "fb.watch") {
    return "facebook.com";
  }
  return null;
}

function isMobileSubdomain(hostname: string): boolean {
  return hostname.toLowerCase().startsWith("m.");
}

function buildYouTubeWatchUrl(parsed: URL, videoId: string, singlePermalinkMode: boolean): string {
  const target = new URL(`${parsed.origin}/watch`);
  target.searchParams.set("v", videoId);

  const t = parsed.searchParams.get("t") ?? parsed.searchParams.get("start");
  if (t && /^[0-9smh]+$/i.test(t)) {
    target.searchParams.set("t", t);
  }

  const list = parsed.searchParams.get("list");
  if (list && /^[A-Za-z0-9_-]+$/.test(list)) {
    target.searchParams.set("list", list);
  }

  if (singlePermalinkMode) {
    target.searchParams.set("sr_permalink", "1");
  }

  return target.toString();
}

export function evaluateUrlDecision(
  rawUrl: string,
  rules: SiteRuleConfig,
  options: { emergencyPassActive?: boolean } = {},
): UrlDecision | null {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return null;
  }

  const site = normalizeSiteDomain(parsed.hostname);
  if (!site) {
    return null;
  }

  const isMobileHost = isMobileSubdomain(parsed.hostname);
  const emergencyPassActive = Boolean(options.emergencyPassActive);
  const activeBlocking = rules.enabled && !emergencyPassActive;
  const path = parsed.pathname;

  if (site === "youtube.com") {
    const shortMatch = YOUTUBE_SHORT_RE.exec(path);
    if (shortMatch) {
      const videoId = shortMatch[1]!;
      const redirectTo =
        activeBlocking && rules.blockShorts
          ? buildYouTubeWatchUrl(parsed, videoId, rules.singlePermalinkMode)
          : null;
      return {
        site,
        route: "shorts",
        isMobileHost,
        isPermalink: rules.singlePermalinkMode,
        redirectTo,
        blockMainSurface: activeBlocking && rules.blockShorts && redirectTo === null,
        blockReason:
          activeBlocking && rules.blockShorts ? "Shorts redirected to standard player" : null,
      };
    }

    if (YOUTUBE_SHORTS_ROOT_RE.test(path)) {
      const redirectTo =
        activeBlocking && rules.blockShorts ? `${parsed.origin}/feed/subscriptions` : null;
      return {
        site,
        route: "shorts",
        isMobileHost,
        isPermalink: false,
        redirectTo,
        blockMainSurface: activeBlocking && rules.blockShorts,
        blockReason: activeBlocking && rules.blockShorts ? "Shorts feed stripped" : null,
      };
    }

    if (path === "/watch") {
      const isPermalink =
        rules.singlePermalinkMode && parsed.searchParams.get("sr_permalink") === "1";
      return {
        site,
        route: "watch",
        isMobileHost,
        isPermalink,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      };
    }

    if (path === "/" || path === "") {
      return {
        site,
        route: "home",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: activeBlocking && rules.blockHome,
        blockReason:
          activeBlocking && rules.blockHome ? "YouTube Home recommendations stripped" : null,
      };
    }

    if (path.startsWith("/results")) {
      return {
        site,
        route: "search",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      };
    }

    if (path.startsWith("/feed/subscriptions")) {
      return {
        site,
        route: "subscriptions",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      };
    }

    if (path.startsWith("/feed/history")) {
      return {
        site,
        route: "history",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      };
    }

    if (path.startsWith("/playlist")) {
      return {
        site,
        route: "playlist",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      };
    }

    if (
      path.startsWith("/@") ||
      path.startsWith("/channel/") ||
      path.startsWith("/c/") ||
      path.startsWith("/user/")
    ) {
      return {
        site,
        route: "profile",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      };
    }

    return {
      site,
      route: "other",
      isMobileHost,
      isPermalink: false,
      redirectTo: null,
      blockMainSurface: false,
      blockReason: null,
    };
  }

  if (site === "instagram.com") {
    if (IG_DIRECT_RE.test(path)) {
      return {
        site,
        route: "direct",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      };
    }

    if (IG_ACCOUNTS_RE.test(path)) {
      return {
        site,
        route: "auth",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      };
    }

    if (IG_PERMALINK_RE.test(path)) {
      const allowSingle = rules.singlePermalinkMode;
      const shouldBlock = activeBlocking && rules.blockReels && !allowSingle;
      return {
        site,
        route: allowSingle ? "permalink" : "reels-feed",
        isMobileHost,
        isPermalink: allowSingle,
        redirectTo: null,
        blockMainSurface: shouldBlock,
        blockReason: shouldBlock ? "Instagram Reels blocked" : null,
      };
    }

    if (IG_REELS_FEED_RE.test(path)) {
      return {
        site,
        route: "reels-feed",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: activeBlocking && rules.blockReels,
        blockReason: activeBlocking && rules.blockReels ? "Instagram Reels feed stripped" : null,
      };
    }

    if (IG_EXPLORE_RE.test(path)) {
      return {
        site,
        route: "explore",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: activeBlocking && rules.blockExplore,
        blockReason: activeBlocking && rules.blockExplore ? "Instagram Explore stripped" : null,
      };
    }

    if (path === "/" || path === "") {
      return {
        site,
        route: "home",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: activeBlocking && rules.blockHome,
        blockReason: activeBlocking && rules.blockHome ? "Instagram Home feed stripped" : null,
      };
    }

    return {
      site,
      route: "profile",
      isMobileHost,
      isPermalink: false,
      redirectTo: null,
      blockMainSurface: false,
      blockReason: null,
    };
  }

  if (site === "x.com") {
    if (path.startsWith("/messages")) {
      return {
        site,
        route: "direct",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      };
    }
    if (path.startsWith("/search")) {
      return {
        site,
        route: "search",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      };
    }
    if (path.startsWith("/i/bookmarks")) {
      return {
        site,
        route: "other",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      };
    }
    if (X_STATUS_RE.test(path)) {
      return {
        site,
        route: "permalink",
        isMobileHost,
        isPermalink: rules.singlePermalinkMode,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      };
    }
    if (path.startsWith("/explore") || path.startsWith("/i/trends")) {
      return {
        site,
        route: "explore",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: activeBlocking && rules.blockExplore,
        blockReason: activeBlocking && rules.blockExplore ? "X Trending / Explore stripped" : null,
      };
    }
    if (path === "/" || path === "" || path.startsWith("/home")) {
      // Never auto-click For You -> Following; CSS hides For You & trending sidebars safely
      return {
        site,
        route: "home",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      };
    }
    return {
      site,
      route: "profile",
      isMobileHost,
      isPermalink: false,
      redirectTo: null,
      blockMainSurface: false,
      blockReason: null,
    };
  }

  if (site === "reddit.com") {
    if (REDDIT_COMMENTS_RE.test(path)) {
      return {
        site,
        route: "permalink",
        isMobileHost,
        isPermalink: true,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      };
    }
    if (path.startsWith("/search")) {
      return {
        site,
        route: "search",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      };
    }
    if (REDDIT_POPULAR_RE.test(path)) {
      return {
        site,
        route: "popular",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: activeBlocking && rules.blockExplore,
        blockReason: activeBlocking && rules.blockExplore ? "Reddit r/popular stripped" : null,
      };
    }
    if (REDDIT_ALL_RE.test(path)) {
      return {
        site,
        route: "all",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: activeBlocking && rules.blockExplore,
        blockReason: activeBlocking && rules.blockExplore ? "Reddit r/all stripped" : null,
      };
    }
    if (path === "/" || path === "") {
      return {
        site,
        route: "home",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: activeBlocking && rules.blockHome,
        blockReason:
          activeBlocking && rules.blockHome ? "Reddit Home infinite feed stripped" : null,
      };
    }
    return {
      site,
      route: "other",
      isMobileHost,
      isPermalink: false,
      redirectTo: null,
      blockMainSurface: false,
      blockReason: null,
    };
  }

  if (site === "linkedin.com") {
    if (path.startsWith("/messaging")) {
      return {
        site,
        route: "direct",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      };
    }
    if (path.startsWith("/search")) {
      return {
        site,
        route: "search",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      };
    }
    if (path === "/" || path === "" || path === "/feed" || path.startsWith("/feed/")) {
      return {
        site,
        route: "home",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: activeBlocking && rules.blockHome,
        blockReason:
          activeBlocking && rules.blockHome ? "Focus Quote: LinkedIn Home Feed Replaced" : null,
      };
    }
    return {
      site,
      route: "other",
      isMobileHost,
      isPermalink: false,
      redirectTo: null,
      blockMainSurface: false,
      blockReason: null,
    };
  }

  if (site === "facebook.com") {
    if (path.startsWith("/messages")) {
      return {
        site,
        route: "direct",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: false,
        blockReason: null,
      };
    }
    if (FB_REEL_PERMALINK_RE.test(path)) {
      const allowSingle = rules.singlePermalinkMode;
      const shouldBlock = activeBlocking && rules.blockReels && !allowSingle;
      return {
        site,
        route: allowSingle ? "permalink" : "reels-feed",
        isMobileHost,
        isPermalink: allowSingle,
        redirectTo: null,
        blockMainSurface: shouldBlock,
        blockReason: shouldBlock ? "Facebook Reels blocked" : null,
      };
    }
    if (FB_REELS_FEED_RE.test(path)) {
      return {
        site,
        route: "reels-feed",
        isMobileHost,
        isPermalink: false,
        redirectTo: null,
        blockMainSurface: activeBlocking && rules.blockReels,
        blockReason: activeBlocking && rules.blockReels ? "Facebook Reels feed stripped" : null,
      };
    }
    return {
      site,
      route: "home",
      isMobileHost,
      isPermalink: false,
      redirectTo: null,
      blockMainSurface: false,
      blockReason: null,
    };
  }

  // TikTok
  if (TIKTOK_VIDEO_PERMALINK_RE.test(path) || TIKTOK_V_PERMALINK_RE.test(path)) {
    return {
      site,
      route: "permalink",
      isMobileHost,
      isPermalink: rules.singlePermalinkMode,
      redirectTo: null,
      blockMainSurface: false,
      blockReason: null,
    };
  }

  if (path.startsWith("/search")) {
    return {
      site,
      route: "search",
      isMobileHost,
      isPermalink: false,
      redirectTo: null,
      blockMainSurface: false,
      blockReason: null,
    };
  }

  if (path.startsWith("/explore") || path.startsWith("/live")) {
    return {
      site,
      route: "explore",
      isMobileHost,
      isPermalink: false,
      redirectTo: null,
      blockMainSurface: activeBlocking && rules.blockExplore,
      blockReason: activeBlocking && rules.blockExplore ? "TikTok Explore/Live stripped" : null,
    };
  }

  if (path.startsWith("/foryou")) {
    return {
      site,
      route: "foryou",
      isMobileHost,
      isPermalink: false,
      redirectTo: null,
      blockMainSurface: activeBlocking && rules.blockHome,
      blockReason: activeBlocking && rules.blockHome ? "TikTok For You feed stripped" : null,
    };
  }

  if (path === "/" || path === "") {
    return {
      site,
      route: "home",
      isMobileHost,
      isPermalink: false,
      redirectTo: null,
      blockMainSurface: activeBlocking && rules.blockHome,
      blockReason: activeBlocking && rules.blockHome ? "TikTok For You feed stripped" : null,
    };
  }

  if (TIKTOK_PROFILE_RE.test(path)) {
    return {
      site,
      route: "profile",
      isMobileHost,
      isPermalink: false,
      redirectTo: null,
      blockMainSurface: false,
      blockReason: null,
    };
  }

  return {
    site,
    route: "other",
    isMobileHost,
    isPermalink: false,
    redirectTo: null,
    blockMainSurface: false,
    blockReason: null,
  };
}

/**
 * Performs a safe `location.replace` redirect with an in-memory loop guard so
 * Back-button history traps and duplicate redirects cannot happen.
 */
export class RedirectGuard {
  private lastRedirectTarget: string | null = null;
  private lastRedirectAtMs = 0;

  shouldRedirect(
    currentUrl: string,
    targetUrl: string | null,
    nowMs: number = Date.now(),
  ): boolean {
    if (!targetUrl || currentUrl === targetUrl) {
      return false;
    }
    if (this.lastRedirectTarget === targetUrl && nowMs - this.lastRedirectAtMs < 2000) {
      return false;
    }
    return true;
  }

  performReplace(
    loc: Pick<Location, "href" | "replace">,
    targetUrl: string | null,
    nowMs: number = Date.now(),
  ): boolean {
    if (!this.shouldRedirect(loc.href, targetUrl, nowMs)) {
      return false;
    }
    this.lastRedirectTarget = targetUrl!;
    this.lastRedirectAtMs = nowMs;
    loc.replace(targetUrl!);
    return true;
  }
}
