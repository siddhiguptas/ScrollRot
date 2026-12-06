import { createDefaultSiteConfig } from "@scrollrot/shared";
import { describe, expect, it, vi } from "vitest";
import { buildBlockerCss } from "../blocker.js";
import { syncP1DynamicContentScriptsWithReport } from "../p1Permissions.js";
import { evaluateUrlDecision, normalizeSiteDomain } from "../urlRules.js";

describe("P1 Sites URL rules & Surgical Blocker (X, Reddit/old.reddit, LinkedIn, Facebook)", () => {
  const rules = createDefaultSiteConfig({
    enabled: true,
    blockHome: true,
    blockExplore: true,
    blockSuggestions: true,
    blockReels: true,
    singlePermalinkMode: true,
  });

  it("normalizes all P1 hosts including twitter.com and old.reddit.com", () => {
    expect(normalizeSiteDomain("x.com")).toBe("x.com");
    expect(normalizeSiteDomain("twitter.com")).toBe("x.com");
    expect(normalizeSiteDomain("www.reddit.com")).toBe("reddit.com");
    expect(normalizeSiteDomain("old.reddit.com")).toBe("reddit.com");
    expect(normalizeSiteDomain("www.linkedin.com")).toBe("linkedin.com");
    expect(normalizeSiteDomain("m.facebook.com")).toBe("facebook.com");
  });

  it("X hides For You & Trending via CSS without auto-clicking and preserves DMs/Search/Bookmarks", () => {
    const home = evaluateUrlDecision("https://x.com/home", rules)!;
    expect(home.site).toBe("x.com");
    expect(home.route).toBe("home");
    expect(home.redirectTo).toBeNull();
    expect(home.blockMainSurface).toBe(false);

    const css = buildBlockerCss("x.com", rules, { emergencyPassActive: false, isPermalink: false });
    expect(css).toContain("[role='tablist']");
    expect(css).toContain("[data-testid='primaryColumn']");
    expect(css).toContain("[data-testid='trend']");
    expect(css).toContain("[data-testid='UserCell']");

    expect(evaluateUrlDecision("https://x.com/messages", rules)?.blockMainSurface).toBe(false);
    expect(evaluateUrlDecision("https://x.com/i/bookmarks", rules)?.blockMainSurface).toBe(false);
    expect(evaluateUrlDecision("https://x.com/search?q=vitest", rules)?.blockMainSurface).toBe(
      false,
    );
    expect(evaluateUrlDecision("https://x.com/explore", rules)?.blockMainSurface).toBe(true);
  });

  it("Reddit & old.reddit strip r/popular, r/all, and home feed while preserving subreddits and Google-to-Reddit threads", () => {
    expect(evaluateUrlDecision("https://www.reddit.com/", rules)?.blockMainSurface).toBe(true);
    expect(evaluateUrlDecision("https://old.reddit.com/", rules)?.blockMainSurface).toBe(true);
    expect(evaluateUrlDecision("https://www.reddit.com/r/popular/", rules)?.blockMainSurface).toBe(
      true,
    );
    expect(evaluateUrlDecision("https://old.reddit.com/r/all", rules)?.blockMainSurface).toBe(true);

    // Preserved destinations
    expect(
      evaluateUrlDecision("https://www.reddit.com/r/typescript/", rules)?.blockMainSurface,
    ).toBe(false);
    const thread = evaluateUrlDecision(
      "https://old.reddit.com/r/programming/comments/abc123/some_bug/",
      rules,
    )!;
    expect(thread.isPermalink).toBe(true);
    expect(thread.blockMainSurface).toBe(false);

    const redditCss = buildBlockerCss("reddit.com", rules, {
      emergencyPassActive: false,
      isPermalink: false,
    });
    expect(redditCss).toContain("#siteTable");
    expect(redditCss).toContain("shreddit-feed");
  });

  it("LinkedIn replaces home feed with a focus quote while preserving Jobs, Messaging, Notifications, and Profiles", () => {
    const home = evaluateUrlDecision("https://www.linkedin.com/feed/", rules)!;
    expect(home.blockMainSurface).toBe(true);
    expect(home.blockReason).toContain("Focus Quote");

    expect(evaluateUrlDecision("https://www.linkedin.com/jobs/", rules)?.blockMainSurface).toBe(
      false,
    );
    expect(
      evaluateUrlDecision("https://www.linkedin.com/messaging/", rules)?.blockMainSurface,
    ).toBe(false);
    expect(
      evaluateUrlDecision("https://www.linkedin.com/notifications/", rules)?.blockMainSurface,
    ).toBe(false);
    expect(
      evaluateUrlDecision("https://www.linkedin.com/in/siddhi/", rules)?.blockMainSurface,
    ).toBe(false);
  });

  it("Facebook strips Reels feeds and respects Single-Permalink Mode while preserving Messenger and Groups", () => {
    expect(evaluateUrlDecision("https://www.facebook.com/reels/", rules)?.blockMainSurface).toBe(
      true,
    );
    expect(evaluateUrlDecision("https://www.facebook.com/reel/123456", rules)?.isPermalink).toBe(
      true,
    );
    expect(
      evaluateUrlDecision("https://www.facebook.com/messages/t/123", rules)?.blockMainSurface,
    ).toBe(false);
    expect(
      evaluateUrlDecision("https://www.facebook.com/groups/react", rules)?.blockMainSurface,
    ).toBe(false);
  });

  it("registers P1 runtime script and injects already-open matching tabs immediately", async () => {
    const events: string[] = [];
    const registerContentScripts = vi.fn((scripts: Array<{ js: string[]; matches: string[] }>) => {
      events.push(`register:${scripts.map((s) => s.matches.join(",")).join(";")}`);
      return Promise.resolve();
    });
    const unregisterContentScripts = vi.fn(() => {
      events.push("unregister");
      return Promise.resolve();
    });
    const executeScript = vi.fn(
      ({ target, files }: { target: { tabId: number }; files: string[] }) => {
        events.push(`exec:${target.tabId}:${files.join(",")}`);
        return Promise.resolve([]);
      },
    );
    const query = vi.fn(() => Promise.resolve([{ id: 42 }, { id: 99 }]));

    const report = await syncP1DynamicContentScriptsWithReport({
      featureEnabled: true,
      enabledSites: { "x.com": true, "reddit.com": false },
      injectOpenTabs: true,
      getGrantedStatuses: () =>
        Promise.resolve({
          "x.com": true,
          "reddit.com": false,
          "linkedin.com": false,
          "facebook.com": false,
        }),
      scriptingApi: {
        registerContentScripts,
        unregisterContentScripts,
        executeScript,
      },
      tabsApi: { query },
    });

    expect(report.matches).toEqual(["*://*.x.com/*", "*://*.twitter.com/*"]);
    expect(report.injectedTabIds).toEqual([42, 99]);
    expect(registerContentScripts).toHaveBeenCalledWith([
      expect.objectContaining({
        js: ["p1-sites.js"],
        matches: ["*://*.x.com/*", "*://*.twitter.com/*"],
      }),
    ]);
    expect(executeScript).toHaveBeenCalledWith({
      target: { tabId: 42 },
      files: ["p1-sites.js"],
    });
  });

  it("serializes concurrent P1 sync calls so permissions.onAdded does not clobber enabled settings", async () => {
    const callOrder: string[] = [];
    let registeredMatches: string[] = [];

    const grantedStatuses = () =>
      Promise.resolve({
        "x.com": true,
        "reddit.com": false,
        "linkedin.com": false,
        "facebook.com": false,
      });

    const scriptingApi = {
      unregisterContentScripts: vi.fn(async () => {
        await new Promise((r) => setTimeout(r, 15));
        callOrder.push("unregister");
        registeredMatches = [];
      }),
      registerContentScripts: vi.fn((scripts: Array<{ matches: string[] }>) => {
        callOrder.push(`register:${scripts[0]?.matches.join(",") ?? ""}`);
        registeredMatches = scripts[0]?.matches ?? [];
        return Promise.resolve();
      }),
      executeScript: vi.fn(() => Promise.resolve([])),
    };

    // First call simulates permissions.onAdded firing before enabled flag saved;
    // second call fires concurrently once settings save enabled: true.
    const [first, second] = await Promise.all([
      syncP1DynamicContentScriptsWithReport({
        featureEnabled: true,
        enabledSites: { "x.com": false },
        getGrantedStatuses: grantedStatuses,
        scriptingApi,
      }),
      syncP1DynamicContentScriptsWithReport({
        featureEnabled: true,
        enabledSites: { "x.com": true },
        injectOpenTabs: true,
        getGrantedStatuses: grantedStatuses,
        scriptingApi,
        tabsApi: { query: () => Promise.resolve([{ id: 7 }]) },
      }),
    ]);

    expect(first.matches).toEqual([]);
    expect(second.matches).toEqual(["*://*.x.com/*", "*://*.twitter.com/*"]);
    expect(registeredMatches).toEqual(["*://*.x.com/*", "*://*.twitter.com/*"]);
    expect(callOrder).toEqual([
      "unregister",
      "unregister",
      "register:*://*.x.com/*,*://*.twitter.com/*",
    ]);
  });
});
