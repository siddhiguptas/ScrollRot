import type { SiteRuleConfig } from "@scrollrot/shared";
import { getSelectorsForSite, type SupportedBlockerSite } from "./selectorHealth.js";
import { RedirectGuard, evaluateUrlDecision, type UrlDecision } from "./urlRules.js";

export const BLOCKER_STYLE_ID = "scrollrot-blocker-style";
export const BLOCKED_CARD_HOST_ID = "scrollrot-blocked-card";

export interface BlockerBuildOptions {
  emergencyPassActive: boolean;
  isPermalink: boolean;
}

/**
 * Generates static CSS injected at `document_start` from `selectors.json`.
 * Uses `display: none !important` and `:has()` rules so blocked surfaces never flash.
 */
export function buildBlockerCss(
  site: SupportedBlockerSite,
  rules: SiteRuleConfig,
  options: BlockerBuildOptions,
): string {
  if (!rules.enabled || options.emergencyPassActive) {
    return "";
  }

  const groups = getSelectorsForSite(site);
  const selectorsToHide: string[] = [];

  if (site === "instagram.com") {
    if (rules.blockReels) {
      selectorsToHide.push(...(groups.reelsNav ?? []), ...(groups.reelsFeed ?? []));
    }
    if (rules.blockExplore) {
      selectorsToHide.push(...(groups.exploreNav ?? []), ...(groups.exploreFeed ?? []));
    }
    if (rules.blockHome) {
      selectorsToHide.push(...(groups.homeFeed ?? []));
    }
    if (rules.blockSuggestions) {
      selectorsToHide.push(...(groups.suggestedPosts ?? []));
    }
    if (options.isPermalink) {
      selectorsToHide.push(...(groups.permalinkSuggestions ?? []));
    }
  } else if (site === "youtube.com") {
    if (rules.blockShorts) {
      selectorsToHide.push(...(groups.shortsNav ?? []), ...(groups.shortsShelf ?? []));
    }
    if (rules.blockHome) {
      selectorsToHide.push(...(groups.homeFeed ?? []));
    }
    if (rules.blockSuggestions || options.isPermalink) {
      selectorsToHide.push(...(groups.upNextSidebar ?? []));
    }
    if (rules.blockEndScreens || options.isPermalink) {
      selectorsToHide.push(...(groups.endScreen ?? []));
    }
    if (rules.blockComments) {
      selectorsToHide.push(...(groups.comments ?? []));
    }
  } else if (site === "tiktok.com") {
    if (rules.blockHome) {
      selectorsToHide.push(...(groups.forYouNav ?? []), ...(groups.forYouFeed ?? []));
    }
    if (rules.blockExplore) {
      selectorsToHide.push(...(groups.exploreNav ?? []), ...(groups.exploreFeed ?? []));
    }
    if (options.isPermalink) {
      selectorsToHide.push(...(groups.permalinkSuggestions ?? []));
    }
  } else if (site === "x.com") {
    if (rules.blockHome) {
      selectorsToHide.push(...(groups.forYouTab ?? []), ...(groups.forYouFeed ?? []));
    }
    if (rules.blockExplore) {
      selectorsToHide.push(...(groups.trendingSidebar ?? []));
    }
    if (rules.blockSuggestions) {
      selectorsToHide.push(...(groups.whoToFollowSidebar ?? []));
    }
  } else if (site === "reddit.com") {
    if (rules.blockExplore) {
      selectorsToHide.push(...(groups.navTraps ?? []), ...(groups.popularAndAll ?? []));
    }
    if (rules.blockHome) {
      selectorsToHide.push(...(groups.homeFeed ?? []));
    }
  } else if (site === "linkedin.com") {
    if (rules.blockHome) {
      selectorsToHide.push(...(groups.homeFeed ?? []));
    }
    if (rules.blockSuggestions) {
      selectorsToHide.push(...(groups.newsSidebar ?? []));
    }
  } else if (site === "facebook.com") {
    if (rules.blockReels) {
      selectorsToHide.push(
        ...(groups.reelsNav ?? []),
        ...(groups.reelsFeed ?? []),
        ...(groups.reelsShelf ?? []),
      );
    }
  }

  const unique = Array.from(new Set(selectorsToHide)).filter(Boolean);
  if (unique.length === 0) {
    return "";
  }

  return `${unique.join(",\n")} {\n  display: none !important;\n  visibility: hidden !important;\n  pointer-events: none !important;\n}\n`;
}

export function injectBlockerStyle(doc: Document, css: string): HTMLStyleElement {
  let styleEl = doc.getElementById(BLOCKER_STYLE_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = doc.createElement("style");
    styleEl.id = BLOCKER_STYLE_ID;
    const mountTarget = doc.head ?? doc.documentElement;
    mountTarget?.appendChild(styleEl);
  }
  if (styleEl.textContent !== css) {
    styleEl.textContent = css;
  }
  return styleEl;
}

export function syncRouteAttributes(doc: Document, decision: UrlDecision): void {
  const root = doc.documentElement;
  if (!root) {
    return;
  }
  root.setAttribute("data-sr-site", decision.site);
  root.setAttribute("data-sr-route", decision.route);
  root.setAttribute("data-sr-permalink", String(decision.isPermalink));
  root.setAttribute("data-sr-blocked", String(decision.blockMainSurface));
}

/**
 * Prevents background audio or autoplay-next leaks inside hidden containers
 * or during Single-Permalink Mode.
 */
export function enforceMediaHygiene(
  doc: Document,
  site: SupportedBlockerSite,
  rules: SiteRuleConfig,
  decision: UrlDecision,
  emergencyPassActive: boolean,
): void {
  if (!rules.enabled || emergencyPassActive) {
    return;
  }

  // Pause videos inside blocked surfaces so audio never plays behind display:none
  if (decision.blockMainSurface) {
    const videos = doc.querySelectorAll("video");
    for (const video of videos) {
      if (!video.paused) {
        video.pause();
      }
      video.muted = true;
    }
    return;
  }

  // Disable YouTube autoplay-next in Single-Permalink Mode or when suggestions are stripped
  if (site === "youtube.com" && (decision.isPermalink || rules.blockSuggestions)) {
    const autoNavBtn = doc.querySelector<HTMLButtonElement>(
      "button[data-tooltip-target-id='ytp-autonav-toggle-button'][aria-checked='true']",
    );
    if (autoNavBtn) {
      autoNavBtn.click();
    }
  }

  // Disable loop on single-permalink videos so one reel ends naturally instead of replaying endlessly
  if (decision.isPermalink) {
    const permalinkVideos = doc.querySelectorAll("video");
    for (const video of permalinkVideos) {
      if (video.loop) {
        video.loop = false;
      }
    }
  }
}

export interface BlockedCardOptions {
  site: SupportedBlockerSite;
  reason: string;
  emergencyPassUsedToday: boolean;
  onUseEmergencyPass: () => void;
}

const BLOCKED_CARD_CSS = `
  :host {
    all: initial;
    position: fixed;
    inset: 0;
    z-index: 2147483640;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    background: rgba(17, 17, 17, 0.94);
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    color: #FAF9F6;
  }

  .sr-card {
    box-sizing: border-box;
    width: 100%;
    max-width: 440px;
    background: #111111;
    border: 2px solid #FAF9F6;
    border-radius: 8px;
    box-shadow: 6px 6px 0px #000000;
    padding: 24px;
  }

  .sr-tag {
    display: inline-block;
    font-size: 11px;
    line-height: 16px;
    text-transform: uppercase;
    letter-spacing: 1px;
    color: #A1A1AA;
    margin-bottom: 8px;
  }

  .sr-title {
    margin: 0 0 8px 0;
    font-size: 20px;
    line-height: 26px;
    font-weight: 700;
    color: #FAF9F6;
  }

  .sr-body {
    margin: 0 0 18px 0;
    font-size: 13px;
    line-height: 20px;
    color: #D4D4D8;
  }

  .sr-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }

  .sr-btn {
    box-sizing: border-box;
    padding: 10px 14px;
    font-family: inherit;
    font-size: 12px;
    line-height: 16px;
    font-weight: 700;
    border-radius: 6px;
    cursor: pointer;
    text-decoration: none;
    border: 2px solid #FAF9F6;
  }

  .sr-btn-primary {
    background: #FAF9F6;
    color: #111111;
  }

  .sr-btn-secondary {
    background: #18181B;
    color: #FAF9F6;
  }

  .sr-btn-pass {
    background: #B91C1C;
    border-color: #B91C1C;
    color: #FFFFFF;
  }

  .sr-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .sr-btn:focus-visible {
    outline: 2px solid #FF3B30;
    outline-offset: 2px;
  }
`;

function getPreservedLinks(site: SupportedBlockerSite): Array<{ label: string; href: string }> {
  if (site === "instagram.com") {
    return [
      { label: "Open DMs", href: "https://www.instagram.com/direct/inbox/" },
      { label: "Home", href: "https://www.instagram.com/" },
    ];
  }
  if (site === "youtube.com") {
    return [
      { label: "Subscriptions", href: "https://www.youtube.com/feed/subscriptions" },
      { label: "Watch History", href: "https://www.youtube.com/feed/history" },
    ];
  }
  if (site === "x.com") {
    return [
      { label: "Bookmarks", href: "https://x.com/i/bookmarks" },
      { label: "Messages", href: "https://x.com/messages" },
    ];
  }
  if (site === "reddit.com") {
    return [{ label: "Search Reddit", href: "https://www.reddit.com/search" }];
  }
  if (site === "linkedin.com") {
    return [
      { label: "Jobs", href: "https://www.linkedin.com/jobs/" },
      { label: "Messaging", href: "https://www.linkedin.com/messaging/" },
      { label: "Notifications", href: "https://www.linkedin.com/notifications/" },
    ];
  }
  if (site === "facebook.com") {
    return [
      { label: "Messenger", href: "https://www.facebook.com/messages/" },
      { label: "Groups", href: "https://www.facebook.com/groups/" },
    ];
  }
  return [{ label: "Search TikTok", href: "https://www.tiktok.com/search" }];
}

export function mountBlockedCard(doc: Document, opts: BlockedCardOptions): HTMLElement | null {
  const mountParent = doc.body ?? doc.documentElement;
  if (!mountParent) {
    return null;
  }

  let host = doc.getElementById(BLOCKED_CARD_HOST_ID);
  if (!host) {
    host = doc.createElement("div");
    host.id = BLOCKED_CARD_HOST_ID;
    host.attachShadow({ mode: "open" });
    mountParent.appendChild(host);
  }

  const shadow = host.shadowRoot!;
  shadow.innerHTML = "";

  const style = doc.createElement("style");
  style.textContent = BLOCKED_CARD_CSS;

  const card = doc.createElement("section");
  card.className = "sr-card";
  card.setAttribute("role", "region");
  card.setAttribute("aria-label", "ScrollRot blocked feed notice");

  const tag = doc.createElement("span");
  tag.className = "sr-tag";
  tag.textContent = `ScrollRot · ${opts.site}`;

  const title = doc.createElement("h2");
  title.className = "sr-title";
  title.textContent = opts.reason;

  const body = doc.createElement("p");
  body.className = "sr-body";
  body.textContent =
    opts.site === "linkedin.com"
      ? "Do the work you came for, check your messages, and close the tab. Jobs, Messaging, Notifications, and Profiles still work."
      : "Feed hidden to help you stay focused. Messages, search, profiles, and links sent by friends still work.";

  const actions = doc.createElement("div");
  actions.className = "sr-actions";

  for (const link of getPreservedLinks(opts.site)) {
    const a = doc.createElement("a");
    a.className = "sr-btn sr-btn-primary";
    a.href = link.href;
    a.textContent = link.label;
    actions.appendChild(a);
  }

  const passBtn = doc.createElement("button");
  passBtn.type = "button";
  passBtn.className = opts.emergencyPassUsedToday
    ? "sr-btn sr-btn-secondary"
    : "sr-btn sr-btn-pass";
  passBtn.disabled = opts.emergencyPassUsedToday;
  passBtn.textContent = opts.emergencyPassUsedToday
    ? "Emergency Pass used today"
    : "Emergency Pass (5 min · 1/day)";
  passBtn.addEventListener("click", opts.onUseEmergencyPass);
  actions.appendChild(passBtn);

  card.append(tag, title, body, actions);
  shadow.append(style, card);
  return host;
}

export function unmountBlockedCard(doc: Document): void {
  doc.getElementById(BLOCKED_CARD_HOST_ID)?.remove();
}

export interface NavigationAwareWindow {
  location: Pick<Location, "href" | "replace">;
  addEventListener: Window["addEventListener"];
  removeEventListener: Window["removeEventListener"];
  navigation?: {
    addEventListener: (type: "navigate", cb: () => void) => void;
    removeEventListener: (type: "navigate", cb: () => void) => void;
  };
}

/**
 * Watches SPA navigation across Chromium (Navigation API + yt-navigate-finish + popstate)
 * and Firefox (yt-navigate-finish + popstate + throttled MutationObserver URL check).
 * Zero setInterval polling.
 */
export function attachSpaNavigationWatcher(
  win: NavigationAwareWindow,
  doc: Document,
  onNavigate: (newUrl: string) => void,
): () => void {
  let lastUrl = win.location.href;
  let throttleTimer: ReturnType<typeof setTimeout> | null = null;
  let mutationTimer: ReturnType<typeof setTimeout> | null = null;

  const checkUrlChange = () => {
    const current = win.location.href;
    if (current !== lastUrl) {
      lastUrl = current;
      onNavigate(current);
    }
  };

  const scheduleNavigateCheck = () => {
    if (throttleTimer !== null) {
      return;
    }
    throttleTimer = setTimeout(() => {
      throttleTimer = null;
      checkUrlChange();
    }, 30);
  };

  const onYtNavigate = () => checkUrlChange();
  const onPopState = () => checkUrlChange();
  const onNavApi = () => scheduleNavigateCheck();

  win.addEventListener("yt-navigate-finish", onYtNavigate);
  win.addEventListener("popstate", onPopState);

  const hasNavApi =
    typeof win.navigation !== "undefined" && typeof win.navigation?.addEventListener === "function";
  if (hasNavApi) {
    win.navigation!.addEventListener("navigate", onNavApi);
  }

  const MutationObs = typeof MutationObserver !== "undefined" ? MutationObserver : null;
  let observer: MutationObserver | null = null;

  if (MutationObs && doc.documentElement) {
    observer = new MutationObs(() => {
      if (mutationTimer !== null) {
        return;
      }
      mutationTimer = setTimeout(() => {
        mutationTimer = null;
        checkUrlChange();
      }, 150);
    });
    observer.observe(doc.documentElement, { childList: true, subtree: true });
  }

  return () => {
    if (throttleTimer !== null) clearTimeout(throttleTimer);
    if (mutationTimer !== null) clearTimeout(mutationTimer);
    win.removeEventListener("yt-navigate-finish", onYtNavigate);
    win.removeEventListener("popstate", onPopState);
    if (hasNavApi) {
      win.navigation!.removeEventListener("navigate", onNavApi);
    }
    observer?.disconnect();
  };
}

export interface BlockerController {
  evaluateCurrentPage(): UrlDecision | null;
  destroy(): void;
}

export function startSurgicalBlocker(options: {
  win: NavigationAwareWindow;
  doc: Document;
  site: SupportedBlockerSite;
  getState: () => {
    rules: SiteRuleConfig;
    emergencyPassActive: boolean;
    emergencyPassUsedToday: boolean;
  };
  onBlockedSurface?: (decision: UrlDecision) => void;
  onUseEmergencyPass: () => Promise<void> | void;
}): BlockerController {
  const { win, doc, site, getState, onBlockedSurface, onUseEmergencyPass } = options;
  const redirectGuard = new RedirectGuard();

  const evaluateCurrentPage = (): UrlDecision | null => {
    const { rules, emergencyPassActive, emergencyPassUsedToday } = getState();
    const decision = evaluateUrlDecision(win.location.href, rules, {
      emergencyPassActive,
    });
    if (!decision) {
      return null;
    }

    syncRouteAttributes(doc, decision);

    if (decision.redirectTo) {
      const redirected = redirectGuard.performReplace(win.location, decision.redirectTo);
      if (redirected) {
        return decision;
      }
    }

    const css = buildBlockerCss(site, rules, {
      emergencyPassActive,
      isPermalink: decision.isPermalink,
    });
    injectBlockerStyle(doc, css);
    enforceMediaHygiene(doc, site, rules, decision, emergencyPassActive);

    if (decision.blockMainSurface && decision.blockReason) {
      onBlockedSurface?.(decision);
      mountBlockedCard(doc, {
        site,
        reason: decision.blockReason,
        emergencyPassUsedToday,
        onUseEmergencyPass: () => {
          void Promise.resolve(onUseEmergencyPass()).then(() => {
            evaluateCurrentPage();
          });
        },
      });
    } else {
      unmountBlockedCard(doc);
    }

    return decision;
  };

  // Run immediately at document_start before first paint
  evaluateCurrentPage();

  const onReady = () => {
    evaluateCurrentPage();
  };
  if (doc.readyState === "loading") {
    doc.addEventListener("DOMContentLoaded", onReady, { once: true });
  }

  let hygieneTimer: ReturnType<typeof setTimeout> | null = null;
  const MutationObs = typeof MutationObserver !== "undefined" ? MutationObserver : null;
  let domObserver: MutationObserver | null = null;

  if (MutationObs && doc.documentElement) {
    domObserver = new MutationObs(() => {
      if (hygieneTimer !== null) {
        return;
      }
      hygieneTimer = setTimeout(() => {
        hygieneTimer = null;
        const { rules, emergencyPassActive } = getState();
        const decision = evaluateUrlDecision(win.location.href, rules, {
          emergencyPassActive,
        });
        if (decision) {
          enforceMediaHygiene(doc, site, rules, decision, emergencyPassActive);
        }
      }, 180);
    });
    domObserver.observe(doc.documentElement, { childList: true, subtree: true });
  }

  const detachSpa = attachSpaNavigationWatcher(win, doc, () => {
    evaluateCurrentPage();
  });

  return {
    evaluateCurrentPage,
    destroy() {
      if (hygieneTimer !== null) clearTimeout(hygieneTimer);
      doc.removeEventListener("DOMContentLoaded", onReady);
      domObserver?.disconnect();
      detachSpa();
      unmountBlockedCard(doc);
    },
  };
}
