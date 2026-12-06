import type { HudPosition, RotStage } from "@scrollrot/shared";
import { createRottySvg } from "./rotty.js";

export const PILL_HOST_ID = "scrollrot-pill-host";
const SAFE_MARGIN_PX = 12;
const PILL_WIDTH_PX = 140;
const PILL_MIN_HEIGHT_PX = 38;

export interface PillViewModel {
  site: string;
  stage: RotStage;
  rotPercent: number;
  approxMetres: number;
  itemsAdvanced: number;
  itemNoun: string;
  label: string;
  comparisonLine: string;
  projectionLine: string;
  theme: "dark" | "light";
  position?: HudPosition | null;
}

const STAGE_META: Record<
  RotStage,
  { emoji: string; title: string; darkAccent: string; lightAccent: string }
> = {
  fresh: { emoji: "🥬", title: "Fresh", darkAccent: "#22C55E", lightAccent: "#15803D" },
  wilting: { emoji: "🥀", title: "Wilting", darkAccent: "#EAB308", lightAccent: "#A16207" },
  brown: { emoji: "🍌", title: "Brown", darkAccent: "#F97316", lightAccent: "#C2410C" },
  rotten: { emoji: "🧟", title: "Rotten", darkAccent: "#FF3B30", lightAccent: "#B91C1C" },
  compost: { emoji: "🪦", title: "Compost", darkAccent: "#C084FC", lightAccent: "#7E22CE" },
};

const PILL_STYLES = `
  :host {
    all: initial;
    position: fixed;
    right: 16px;
    bottom: 16px;
    z-index: 2147483647;
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    font-size: 12px;
    line-height: 16px;
    pointer-events: auto;
    touch-action: none;
  }

  .sr-wrap {
    box-sizing: border-box;
    width: 140px;
    border-radius: 8px;
    border: 2px solid #FAF9F6;
    background: #111111;
    color: #FAF9F6;
    box-shadow: 3px 3px 0px #000000;
    transition: width 160ms ease, background-color 140ms ease;
    overflow: hidden;
  }

  .sr-wrap[data-theme="light"] {
    background: #FAF9F6;
    color: #111111;
    border-color: #111111;
    box-shadow: 3px 3px 0px #111111;
  }

  .sr-wrap:hover,
  .sr-wrap:focus-within,
  .sr-wrap[data-expanded="true"] {
    width: 268px;
  }

  @keyframes sr-pill-bounce {
    0% { transform: scale(1); }
    35% { transform: scale(1.07); }
    70% { transform: scale(0.97); }
    100% { transform: scale(1); }
  }

  .sr-wrap.sr-bounce {
    animation: sr-pill-bounce 240ms ease-out;
  }

  @media (prefers-reduced-motion: reduce) {
    .sr-wrap,
    .sr-wrap.sr-bounce {
      transition: none !important;
      animation: none !important;
    }
  }

  .sr-head {
    box-sizing: border-box;
    width: 100%;
    min-height: 38px;
    padding: 6px 8px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    background: transparent;
    border: 0;
    color: inherit;
    font: inherit;
    cursor: grab;
    user-select: none;
    text-align: left;
  }

  .sr-head:active {
    cursor: grabbing;
  }

  .sr-head:focus-visible {
    outline: 2px solid #FF3B30;
    outline-offset: -2px;
  }

  .sr-left {
    display: flex;
    align-items: center;
    gap: 5px;
    min-width: 0;
    white-space: nowrap;
  }

  .sr-rotty {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 20px;
    height: 20px;
    flex-shrink: 0;
  }

  .sr-metres {
    font-weight: 700;
    font-size: 12px;
    line-height: 16px;
  }

  .sr-pct {
    font-weight: 700;
    font-size: 11px;
    line-height: 16px;
    padding: 1px 5px;
    border-radius: 4px;
    background: rgba(128, 128, 128, 0.18);
    flex-shrink: 0;
  }

  .sr-drawer {
    display: none;
    padding: 0 10px 10px 10px;
    border-top: 1px dashed rgba(161, 161, 170, 0.45);
    font-size: 11px;
    line-height: 16px;
  }

  .sr-wrap:hover .sr-drawer,
  .sr-wrap:focus-within .sr-drawer,
  .sr-wrap[data-expanded="true"] .sr-drawer {
    display: block;
  }

  .sr-row {
    display: flex;
    justify-content: space-between;
    gap: 8px;
    margin-top: 6px;
    font-weight: 700;
  }

  .sr-line {
    margin: 6px 0 0 0;
    font-size: 11px;
    line-height: 15px;
    opacity: 0.9;
  }

  .sr-proj {
    margin: 6px 0 0 0;
    font-size: 10px;
    line-height: 14px;
    opacity: 0.78;
  }

  @media (prefers-reduced-motion: reduce) {
    .sr-wrap,
    .sr-wrap.sr-bounce {
      transition: none;
      animation: none;
    }
  }
`;

export function clampHudPosition(
  pos: HudPosition,
  viewportWidth: number,
  viewportHeight: number,
): HudPosition {
  const maxX = Math.max(SAFE_MARGIN_PX, viewportWidth - PILL_WIDTH_PX - SAFE_MARGIN_PX);
  const maxY = Math.max(SAFE_MARGIN_PX, viewportHeight - PILL_MIN_HEIGHT_PX - SAFE_MARGIN_PX);
  return {
    x: Math.round(Math.max(SAFE_MARGIN_PX, Math.min(maxX, pos.x))),
    y: Math.round(Math.max(SAFE_MARGIN_PX, Math.min(maxY, pos.y))),
  };
}

export interface MountedShadowPill {
  host: HTMLElement;
  shadowRoot: ShadowRoot;
  update(vm: PillViewModel): void;
  destroy(): void;
}

export interface MountShadowPillOptions {
  onPositionChange?: (pos: HudPosition) => void;
}

/**
 * Mounts the draggable, expandable Shadow-DOM Scroll-to-Life HUD pill using `px` units only
 * and `:host { all: initial }`. Re-parents on `fullscreenchange`.
 */
export function mountShadowPill(
  doc: Document,
  initial: PillViewModel,
  options: MountShadowPillOptions = {},
): MountedShadowPill {
  const existing = doc.getElementById(PILL_HOST_ID);
  if (existing) {
    existing.remove();
  }

  const host = doc.createElement("div");
  host.id = PILL_HOST_ID;
  host.setAttribute("data-scrollrot", "pill");

  const shadowRoot = host.attachShadow({ mode: "open" });

  const style = doc.createElement("style");
  style.textContent = PILL_STYLES;

  const wrap = doc.createElement("div");
  wrap.className = "sr-wrap";
  wrap.setAttribute("data-theme", initial.theme);

  const head = doc.createElement("button");
  head.type = "button";
  head.className = "sr-head";
  head.setAttribute("aria-label", "ScrollRot live telemetry pill (drag to move, click to expand)");

  const left = doc.createElement("span");
  left.className = "sr-left";

  const rottyBox = doc.createElement("span");
  rottyBox.className = "sr-rotty";

  const emojiEl = doc.createElement("span");
  emojiEl.setAttribute("aria-hidden", "true");

  const metresEl = doc.createElement("span");
  metresEl.className = "sr-metres";

  const pctEl = doc.createElement("span");
  pctEl.className = "sr-pct";

  left.append(rottyBox, emojiEl, metresEl);
  head.append(left, pctEl);

  const drawer = doc.createElement("div");
  drawer.className = "sr-drawer";

  const topRow = doc.createElement("div");
  topRow.className = "sr-row";
  const stageTitleEl = doc.createElement("span");
  const itemsEl = doc.createElement("span");
  topRow.append(stageTitleEl, itemsEl);

  const compEl = doc.createElement("p");
  compEl.className = "sr-line";

  const projEl = doc.createElement("p");
  projEl.className = "sr-proj";

  drawer.append(topRow, compEl, projEl);
  wrap.append(head, drawer);
  shadowRoot.append(style, wrap);

  const applyPosition = (pos: HudPosition | null | undefined) => {
    if (!pos) return;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 720;
    const clamped = clampHudPosition(pos, vw, vh);
    host.style.left = `${clamped.x}px`;
    host.style.top = `${clamped.y}px`;
    host.style.right = "auto";
    host.style.bottom = "auto";
  };

  let lastStage: RotStage | null = null;
  let lastRottyStage: RotStage | null = null;
  let bounceTimer: ReturnType<typeof setTimeout> | null = null;
  let expandedByTap = false;

  const update = (vm: PillViewModel) => {
    const meta = STAGE_META[vm.stage];
    wrap.setAttribute("data-theme", vm.theme);

    if (lastRottyStage !== vm.stage) {
      rottyBox.replaceChildren(createRottySvg(doc, vm.stage, 20));
      lastRottyStage = vm.stage;
    }

    if (lastStage !== null && lastStage !== vm.stage) {
      wrap.classList.remove("sr-bounce");
      void wrap.offsetWidth;
      wrap.classList.add("sr-bounce");
      if (bounceTimer !== null) clearTimeout(bounceTimer);
      bounceTimer = setTimeout(() => {
        wrap.classList.remove("sr-bounce");
      }, 280);
    }
    lastStage = vm.stage;

    emojiEl.textContent = meta.emoji;
    metresEl.textContent = `~${Math.round(vm.approxMetres)}m`;
    pctEl.textContent = `${Math.max(0, Math.round(vm.rotPercent))}%`;
    pctEl.style.color = vm.theme === "light" ? meta.lightAccent : meta.darkAccent;

    stageTitleEl.textContent = `${meta.title} · ${vm.label}`;
    itemsEl.textContent = `${vm.itemsAdvanced} ${vm.itemNoun}`;
    compEl.textContent = vm.comparisonLine;
    projEl.textContent = vm.projectionLine;

    if (vm.position) {
      applyPosition(vm.position);
    }
  };

  // Dragging with click-vs-drag threshold
  let dragging = false;
  let movedBeyondThreshold = false;
  let startX = 0;
  let startY = 0;
  let originLeft = 0;
  let originTop = 0;

  const onPointerDown = (ev: PointerEvent) => {
    if (ev.button !== 0 && ev.pointerType === "mouse") return;
    dragging = true;
    movedBeyondThreshold = false;
    startX = ev.clientX;
    startY = ev.clientY;
    const rect = host.getBoundingClientRect();
    originLeft = rect.left;
    originTop = rect.top;
    head.setPointerCapture?.(ev.pointerId);
  };

  const onPointerMove = (ev: PointerEvent) => {
    if (!dragging) return;
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    if (!movedBeyondThreshold && Math.hypot(dx, dy) > 5) {
      movedBeyondThreshold = true;
    }
    if (movedBeyondThreshold) {
      applyPosition({ x: originLeft + dx, y: originTop + dy });
    }
  };

  const onPointerUp = (ev: PointerEvent) => {
    if (!dragging) return;
    dragging = false;
    head.releasePointerCapture?.(ev.pointerId);

    if (movedBeyondThreshold) {
      const rect = host.getBoundingClientRect();
      const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
      const vh = typeof window !== "undefined" ? window.innerHeight : 720;
      const clamped = clampHudPosition({ x: rect.left, y: rect.top }, vw, vh);
      applyPosition(clamped);
      options.onPositionChange?.(clamped);
    } else {
      expandedByTap = !expandedByTap;
      wrap.setAttribute("data-expanded", String(expandedByTap));
    }
  };

  const attachToTarget = () => {
    const target = doc.fullscreenElement ?? doc.body ?? doc.documentElement;
    if (target && host.parentElement !== target) {
      target.appendChild(host);
    }
  };

  const onFullscreenChange = () => {
    attachToTarget();
  };

  const onResize = () => {
    if (host.style.left && host.style.top) {
      applyPosition({
        x: Number.parseFloat(host.style.left),
        y: Number.parseFloat(host.style.top),
      });
    }
  };

  head.addEventListener("pointerdown", onPointerDown);
  head.addEventListener("pointermove", onPointerMove);
  head.addEventListener("pointerup", onPointerUp);
  doc.addEventListener("fullscreenchange", onFullscreenChange);
  if (typeof window !== "undefined") {
    window.addEventListener("resize", onResize, { passive: true });
  }

  update(initial);
  attachToTarget();

  return {
    host,
    shadowRoot,
    update,
    destroy() {
      if (bounceTimer !== null) clearTimeout(bounceTimer);
      head.removeEventListener("pointerdown", onPointerDown);
      head.removeEventListener("pointermove", onPointerMove);
      head.removeEventListener("pointerup", onPointerUp);
      doc.removeEventListener("fullscreenchange", onFullscreenChange);
      if (typeof window !== "undefined") {
        window.removeEventListener("resize", onResize);
      }
      host.remove();
    },
  };
}
