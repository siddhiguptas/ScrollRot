import { browser } from "wxt/browser";
import type { P1BlockerSite } from "./selectorHealth.js";

export const P1_DYNAMIC_SCRIPT_ID = "scrollrot-p1-sites";

export const P1_SITE_ORIGINS: Record<P1BlockerSite, string[]> = {
  "x.com": ["*://*.x.com/*", "*://*.twitter.com/*"],
  "reddit.com": ["*://*.reddit.com/*"],
  "linkedin.com": ["*://*.linkedin.com/*"],
  "facebook.com": ["*://*.facebook.com/*"],
};

export interface P1SiteMeta {
  site: P1BlockerSite;
  title: string;
  stripped: string;
  preserved: string;
}

export const P1_SITE_CATALOG: readonly P1SiteMeta[] = [
  {
    site: "x.com",
    title: "X (Twitter)",
    stripped: "'For You' tab, Trending sidebar, and Who to follow (never switches tabs for you)",
    preserved: "Search, DMs, Bookmarks, Following feed, single posts",
  },
  {
    site: "reddit.com",
    title: "Reddit & old.reddit",
    stripped: "r/popular, r/all, and the endless home feed (including old.reddit)",
    preserved: "Specific subreddits, search, and direct Google threads",
  },
  {
    site: "linkedin.com",
    title: "LinkedIn",
    stripped: "Home feed & News rail (replaced with a calm focus reminder)",
    preserved: "Jobs, Messaging, Notifications, Profiles, Search",
  },
  {
    site: "facebook.com",
    title: "Facebook Reels",
    stripped: "Reels tabs and Reels boxes inside the feed",
    preserved: "Messenger, Groups, Marketplace, Events, Profiles",
  },
];

export async function hasP1SitePermission(site: P1BlockerSite): Promise<boolean> {
  try {
    return await browser.permissions.contains({ origins: P1_SITE_ORIGINS[site] });
  } catch {
    return false;
  }
}

export async function requestP1SitePermission(site: P1BlockerSite): Promise<boolean> {
  try {
    return await browser.permissions.request({ origins: P1_SITE_ORIGINS[site] });
  } catch {
    return false;
  }
}

export async function getGrantedP1SitesStatus(): Promise<Record<P1BlockerSite, boolean>> {
  const [x, reddit, linkedin, facebook] = await Promise.all([
    hasP1SitePermission("x.com"),
    hasP1SitePermission("reddit.com"),
    hasP1SitePermission("linkedin.com"),
    hasP1SitePermission("facebook.com"),
  ]);
  return {
    "x.com": x,
    "reddit.com": reddit,
    "linkedin.com": linkedin,
    "facebook.com": facebook,
  };
}

export interface P1SyncReport {
  matches: string[];
  injectedTabIds: number[];
}

interface ScriptingLike {
  registerContentScripts?: (
    scripts: Array<{
      id: string;
      js: string[];
      matches: string[];
      runAt?: "document_start" | "document_end" | "document_idle";
      persistAcrossSessions?: boolean;
    }>,
  ) => Promise<void>;
  unregisterContentScripts?: (filter: { ids: string[] }) => Promise<void>;
  executeScript?: (injection: { target: { tabId: number }; files: string[] }) => Promise<unknown>;
}

interface TabsLike {
  query?: (queryInfo: { url: string | string[] }) => Promise<Array<{ id?: number }>>;
}

let p1SyncMutex: Promise<unknown> = Promise.resolve();

function enqueueP1Sync<T>(work: () => Promise<T>): Promise<T> {
  const next = p1SyncMutex.then(work, work);
  p1SyncMutex = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

/**
 * Registers/unregisters the dynamic runtime P1 content script based on
 * currently granted optional host permissions and the `p1Sites` feature flag,
 * and optionally injects into already-open matching tabs.
 */
export async function syncP1DynamicContentScriptsWithReport(options?: {
  featureEnabled?: boolean;
  enabledSites?: Partial<Record<P1BlockerSite, boolean>>;
  injectOpenTabs?: boolean;
  scriptingApi?: ScriptingLike;
  tabsApi?: TabsLike;
  getGrantedStatuses?: () => Promise<Record<P1BlockerSite, boolean>>;
}): Promise<P1SyncReport> {
  return enqueueP1Sync(async () => {
    const scriptingApi = options?.scriptingApi ?? (browser.scripting as ScriptingLike | undefined);
    if (!scriptingApi?.registerContentScripts) {
      return { matches: [], injectedTabIds: [] };
    }

    try {
      await scriptingApi.unregisterContentScripts?.({ ids: [P1_DYNAMIC_SCRIPT_ID] });
    } catch {
      // Not registered yet; ignore
    }

    if (options?.featureEnabled === false) {
      return { matches: [], injectedTabIds: [] };
    }

    const statuses = await (options?.getGrantedStatuses ?? getGrantedP1SitesStatus)();
    const matches: string[] = [];
    for (const meta of P1_SITE_CATALOG) {
      const granted = statuses[meta.site];
      const enabledInSettings = options?.enabledSites?.[meta.site] ?? true;
      if (granted && enabledInSettings) {
        matches.push(...P1_SITE_ORIGINS[meta.site]);
      }
    }

    if (matches.length === 0) {
      return { matches: [], injectedTabIds: [] };
    }

    try {
      await scriptingApi.registerContentScripts([
        {
          id: P1_DYNAMIC_SCRIPT_ID,
          js: ["p1-sites.js"],
          matches,
          runAt: "document_start",
          persistAcrossSessions: true,
        },
      ]);
    } catch {
      // Ignore if browser rejects dynamic registration in test/restricted context
    }

    const injectedTabIds: number[] = [];
    const tabsApi = options?.tabsApi ?? (browser.tabs as TabsLike | undefined);
    if (options?.injectOpenTabs && tabsApi?.query && scriptingApi.executeScript) {
      try {
        const tabs = await tabsApi.query({ url: matches });
        for (const tab of tabs) {
          if (typeof tab.id !== "number") continue;
          try {
            await scriptingApi.executeScript({
              target: { tabId: tab.id },
              files: ["p1-sites.js"],
            });
            injectedTabIds.push(tab.id);
          } catch {
            // Skip tabs that cannot be scripted (e.g. chrome-error:// or closed tab)
          }
        }
      } catch {
        // Ignore query failures in test/restricted context
      }
    }

    return { matches, injectedTabIds };
  });
}

export async function syncP1DynamicContentScripts(options?: {
  featureEnabled?: boolean;
  enabledSites?: Partial<Record<P1BlockerSite, boolean>>;
  injectOpenTabs?: boolean;
}): Promise<string[]> {
  const report = await syncP1DynamicContentScriptsWithReport(options);
  return report.matches;
}
