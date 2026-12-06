import selectorsJson from "./selectors.json" with { type: "json" };

export type P0BlockerSite = "instagram.com" | "youtube.com" | "tiktok.com";
export type P1BlockerSite = "x.com" | "reddit.com" | "linkedin.com" | "facebook.com";
export type SupportedBlockerSite = P0BlockerSite | P1BlockerSite;

export const P0_SITES: readonly P0BlockerSite[] = ["instagram.com", "youtube.com", "tiktok.com"];

export const P1_SITES: readonly P1BlockerSite[] = [
  "x.com",
  "reddit.com",
  "linkedin.com",
  "facebook.com",
];

export type SelectorSchema = typeof selectorsJson;

export interface SelectorMatchEntry {
  group: string;
  selector: string;
  matchCount: number;
}

export interface SelectorHealthReport {
  site: SupportedBlockerSite;
  route: string;
  checkedAtMs: number;
  entries: SelectorMatchEntry[];
  matchedGroups: string[];
  zeroMatchGroups: string[];
}

export function getSelectorsForSite(site: SupportedBlockerSite): Record<string, string[]> {
  return selectorsJson.sites[site];
}

/**
 * Evaluates all configured selector groups for `site` against `doc` and reports
 * per-selector match counts without recording any page URLs, text, or PII.
 */
export function runSelectorHealthCheck(
  doc: Document,
  site: SupportedBlockerSite,
  route: string,
  nowMs: number = Date.now(),
): SelectorHealthReport {
  const groups = getSelectorsForSite(site);
  const entries: SelectorMatchEntry[] = [];
  const matchedGroups: string[] = [];
  const zeroMatchGroups: string[] = [];

  for (const [group, selectorList] of Object.entries(groups)) {
    let groupTotal = 0;
    for (const selector of selectorList) {
      let count: number;
      try {
        count = doc.querySelectorAll(selector).length;
      } catch {
        // Fallback if a host/jsdom engine rejects :has() or a specific pseudo-class
        count = 0;
      }
      groupTotal += count;
      entries.push({ group, selector, matchCount: count });
    }
    if (groupTotal > 0) {
      matchedGroups.push(group);
    } else {
      zeroMatchGroups.push(group);
    }
  }

  return {
    site,
    route,
    checkedAtMs: nowMs,
    entries,
    matchedGroups,
    zeroMatchGroups,
  };
}
