import type { SurfaceType } from "./rotEngine.js";
import type { SupportedBlockerSite } from "./selectorHealth.js";
import type { RouteKind } from "./urlRules.js";

export interface SiteRotAdapter {
  site: SupportedBlockerSite;
  classifySurface(route: RouteKind): SurfaceType;
  isShortFormNextKey(ev: KeyboardEvent): boolean;
  isShortFormNextClick(target: EventTarget | null): boolean;
}

function closestAnchorHref(target: EventTarget | null): string | null {
  if (!(target instanceof Element)) {
    return null;
  }
  const anchor = target.closest("a[href]");
  return anchor?.getAttribute("href") ?? null;
}

export function getSiteRotAdapter(site: SupportedBlockerSite): SiteRotAdapter {
  if (site === "instagram.com") {
    return {
      site,
      classifySurface(route) {
        if (route === "reels-feed" || route === "permalink") return "short-form";
        if (route === "direct" || route === "auth") return "neutral";
        return "long-feed";
      },
      isShortFormNextKey(ev) {
        return ev.key === "ArrowDown" || ev.key === "ArrowRight" || ev.key === "j";
      },
      isShortFormNextClick(target) {
        const href = closestAnchorHref(target);
        return Boolean(href && (href.includes("/reel/") || href.includes("/reels/")));
      },
    };
  }

  if (site === "youtube.com") {
    return {
      site,
      classifySurface(route) {
        if (route === "shorts") return "short-form";
        if (route === "watch" || route === "playlist") return "neutral";
        return "long-feed";
      },
      isShortFormNextKey(ev) {
        return ev.key === "ArrowDown" || ev.key === "j";
      },
      isShortFormNextClick(target) {
        const href = closestAnchorHref(target);
        if (href && href.startsWith("/shorts/")) {
          return true;
        }
        if (target instanceof Element) {
          return Boolean(
            target.closest("#navigation-button-down button, ytd-reel-video-renderer button"),
          );
        }
        return false;
      },
    };
  }

  if (site === "tiktok.com" || site === "facebook.com") {
    return {
      site,
      classifySurface(route) {
        if (
          route === "reels-feed" ||
          route === "permalink" ||
          (site === "tiktok.com" && (route === "home" || route === "foryou"))
        ) {
          return "short-form";
        }
        if (route === "other" || route === "direct") return "neutral";
        return "long-feed";
      },
      isShortFormNextKey(ev) {
        return ev.key === "ArrowDown" || ev.key === "j";
      },
      isShortFormNextClick(target) {
        const href = closestAnchorHref(target);
        if (href && (href.includes("/video/") || href.includes("/reel"))) {
          return true;
        }
        if (target instanceof Element) {
          return Boolean(target.closest("[data-e2e='arrow-right'], button[data-e2e='feed-next']"));
        }
        return false;
      },
    };
  }

  // P1 feed-based platforms: x.com, reddit.com, linkedin.com
  return {
    site,
    classifySurface(route) {
      if (route === "direct" || route === "search" || route === "permalink" || route === "auth") {
        return "neutral";
      }
      return "long-feed";
    },
    isShortFormNextKey() {
      return false;
    },
    isShortFormNextClick() {
      return false;
    },
  };
}
