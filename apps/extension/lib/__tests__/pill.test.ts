import { describe, expect, it } from "vitest";
import { computeToolbarIconPalette } from "../badgeIcon.js";
import { PILL_HOST_ID, clampHudPosition, mountShadowPill } from "../pill.js";

describe("mountShadowPill (Live Scroll-to-Life HUD)", () => {
  it("renders Rotty SVG, metres, items, comparisons, and dark/light themes in px-only Shadow DOM", () => {
    document.body.innerHTML = "";
    const mounted = mountShadowPill(document, {
      site: "instagram.com",
      stage: "fresh",
      rotPercent: 12,
      approxMetres: 84.3,
      itemsAdvanced: 21,
      itemNoun: "Reels/posts",
      label: "12m",
      comparisonLine: "Scrolled ~84.3m today (approx · Qutub Minar: 73m)",
      projectionLine: "If this continues, you'd spend ~0.5 years on short-form video.",
      theme: "dark",
    });

    const host = document.getElementById(PILL_HOST_ID);
    expect(host).not.toBeNull();
    expect(host?.shadowRoot).toBe(mounted.shadowRoot);

    const styleEl = mounted.shadowRoot.querySelector("style");
    expect(styleEl?.textContent).toContain(":host");
    expect(styleEl?.textContent).toContain("all: initial");
    expect(styleEl?.textContent).toContain("width: 140px");
    expect(styleEl?.textContent).not.toMatch(/\b\d+rem\b/);

    expect(mounted.shadowRoot.querySelector("svg")).not.toBeNull();
    expect(mounted.shadowRoot.textContent).toContain("~84m");
    expect(mounted.shadowRoot.textContent).toContain("12%");
    expect(mounted.shadowRoot.textContent).toContain("21 Reels/posts");
    expect(mounted.shadowRoot.textContent).toContain("Qutub Minar: 73m");

    // Stage change triggers bounce + light theme switches data-theme
    mounted.update({
      site: "instagram.com",
      stage: "wilting",
      rotPercent: 68,
      approxMetres: 120,
      itemsAdvanced: 34,
      itemNoun: "Reels/posts",
      label: "18m",
      comparisonLine: "Scrolled ~120m today",
      projectionLine: "If this continues...",
      theme: "light",
    });
    const wrap = mounted.shadowRoot.querySelector(".sr-wrap");
    expect(wrap?.getAttribute("data-theme")).toBe("light");
    expect(wrap?.classList.contains("sr-bounce")).toBe(true);
    expect(mounted.shadowRoot.textContent).toContain("68%");

    mounted.destroy();
    expect(document.getElementById(PILL_HOST_ID)).toBeNull();
  });

  it("clamps dragged HUD positions safely inside viewport margins", () => {
    expect(clampHudPosition({ x: -50, y: -10 }, 1280, 720)).toEqual({ x: 12, y: 12 });
    expect(clampHudPosition({ x: 5000, y: 5000 }, 1280, 720)).toEqual({
      x: 1280 - 140 - 12,
      y: 720 - 38 - 12,
    });
  });

  it("re-parents HUD into fullscreenElement on fullscreenchange", () => {
    document.body.innerHTML = `<div id="fs-player"></div>`;
    const player = document.getElementById("fs-player")!;
    const mounted = mountShadowPill(document, {
      site: "youtube.com",
      stage: "fresh",
      rotPercent: 5,
      approxMetres: 10,
      itemsAdvanced: 2,
      itemNoun: "videos",
      label: "2m",
      comparisonLine: "Scrolled ~10m",
      projectionLine: "If this continues...",
      theme: "dark",
    });

    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => player,
    });
    document.dispatchEvent(new Event("fullscreenchange"));
    expect(mounted.host.parentElement).toBe(player);

    Object.defineProperty(document, "fullscreenElement", {
      configurable: true,
      get: () => null,
    });
    document.dispatchEvent(new Event("fullscreenchange"));
    expect(mounted.host.parentElement).toBe(document.body);

    mounted.destroy();
  });
});

describe("computeToolbarIconPalette", () => {
  it("decays icon colors from vibrant to muted grey to vermilion across stages", () => {
    const fresh = computeToolbarIconPalette(10, "fresh");
    const wilting = computeToolbarIconPalette(75, "wilting");
    const rotten = computeToolbarIconPalette(105, "rotten");

    expect(fresh.badgeColor).toBe("#16A34A");
    expect(wilting.badgeColor).toBe("#CA8A04");
    expect(rotten.badgeColor).toBe("#FF3B30");
    expect(rotten.badgeText).toBe("105%");
  });
});
