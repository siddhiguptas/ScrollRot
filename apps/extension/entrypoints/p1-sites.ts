import { defineUnlistedScript } from "wxt/utils/define-unlisted-script";
import { startDummySitePill } from "../lib/contentRunner.js";
import { normalizeSiteDomain } from "../lib/urlRules.js";

/**
 * Runtime-registered content script for P1 sites (X, Reddit/old.reddit, LinkedIn, Facebook Reels).
 * Built as an unlisted script so optional host permissions are NEVER requested at install time.
 */
export default defineUnlistedScript(() => {
  if (typeof window === "undefined") return;
  const site = normalizeSiteDomain(window.location.hostname);
  if (
    site === "x.com" ||
    site === "reddit.com" ||
    site === "linkedin.com" ||
    site === "facebook.com"
  ) {
    void startDummySitePill(site);
  }
});
