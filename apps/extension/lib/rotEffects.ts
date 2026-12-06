import type { RotEngineOutput } from "./rotEngine.js";
import type { SiteRotAdapter } from "./siteAdapters.js";

export const ROT_OVERLAY_ID = "scrollrot-rot-overlay";
export const NAV_BEAT_HOST_ID = "scrollrot-nav-beat";
export const ROTTEN_MODAL_HOST_ID = "scrollrot-rotten-modal";

const ROTTEN_MODAL_CSS = `
  :host {
    all: initial;
    position: fixed;
    inset: 0;
    z-index: 2147483646;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 20px;
    background: rgba(17, 17, 17, 0.9);
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    color: #FAF9F6;
  }

  .sr-modal {
    box-sizing: border-box;
    width: 100%;
    max-width: 420px;
    background: #111111;
    border: 2px solid #FAF9F6;
    border-radius: 8px;
    box-shadow: 6px 6px 0px #000000;
    padding: 24px;
  }

  .sr-stage {
    font-size: 12px;
    line-height: 16px;
    text-transform: uppercase;
    letter-spacing: 1px;
    color: #FCA5A5;
    margin: 0 0 8px 0;
  }

  .sr-title {
    font-size: 20px;
    line-height: 26px;
    font-weight: 700;
    margin: 0 0 8px 0;
    color: #FAF9F6;
  }

  .sr-copy {
    font-size: 13px;
    line-height: 20px;
    color: #D4D4D8;
    margin: 0 0 18px 0;
  }

  .sr-actions {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }

  .sr-btn-primary {
    box-sizing: border-box;
    width: 100%;
    padding: 12px 16px;
    font-family: inherit;
    font-size: 14px;
    line-height: 20px;
    font-weight: 700;
    background: #B91C1C;
    color: #FFFFFF;
    border: 2px solid #FAF9F6;
    border-radius: 6px;
    cursor: pointer;
  }

  .sr-btn-secondary {
    box-sizing: border-box;
    width: 100%;
    padding: 10px 14px;
    font-family: inherit;
    font-size: 12px;
    line-height: 18px;
    font-weight: 700;
    background: #18181B;
    color: #FAF9F6;
    border: 2px solid #52525B;
    border-radius: 6px;
    cursor: pointer;
  }

  .sr-btn-secondary:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .sr-btn-primary:focus-visible,
  .sr-btn-secondary:focus-visible {
    outline: 2px solid #FAF9F6;
    outline-offset: 2px;
  }
`;

const NAV_BEAT_CSS = `
  :host {
    all: initial;
    position: fixed;
    left: 50%;
    bottom: 64px;
    transform: translateX(-50%);
    z-index: 2147483645;
    font-family: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  }

  .sr-beat {
    box-sizing: border-box;
    padding: 10px 16px;
    background: #111111;
    color: #FAF9F6;
    border: 2px solid #F97316;
    border-radius: 8px;
    box-shadow: 4px 4px 0px #000000;
    font-size: 12px;
    line-height: 18px;
    font-weight: 700;
    opacity: 1;
    transition: opacity 180ms ease;
  }

  @media (prefers-reduced-motion: reduce) {
    .sr-beat {
      transition: none;
    }
  }
`;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

function findScrollableAncestor(target: EventTarget | null): Element | null {
  let node = target instanceof Element ? target : null;
  while (node && node !== node.ownerDocument.documentElement) {
    const style = window.getComputedStyle(node);
    const overflowY = style.overflowY;
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) {
      return node;
    }
    node = node.parentElement;
  }
  return null;
}

/**
 * Applies CSS visual decay via a fixed `backdrop-filter` overlay (NEVER filters <html>),
 * plus non-color borders for accessibility.
 */
export function applyRotVisualOverlay(doc: Document, state: RotEngineOutput): void {
  const { grayscalePercent, blurPx, nonColorCue } = state.visual;
  const needsOverlay = grayscalePercent > 0 || blurPx > 0 || nonColorCue.borderPx > 0;

  const existing = doc.getElementById(ROT_OVERLAY_ID);
  if (!needsOverlay) {
    existing?.remove();
    return;
  }

  const parent = doc.body ?? doc.documentElement;
  if (!parent) {
    return;
  }

  const overlay = existing ?? doc.createElement("div");
  if (!existing) {
    overlay.id = ROT_OVERLAY_ID;
    overlay.setAttribute("aria-hidden", "true");
    parent.appendChild(overlay);
  }

  const filters: string[] = [];
  if (grayscalePercent > 0) filters.push(`grayscale(${grayscalePercent}%)`);
  if (blurPx > 0) filters.push(`blur(${blurPx}px)`);
  const filterValue = filters.join(" ") || "none";

  overlay.style.position = "fixed";
  overlay.style.inset = "0";
  overlay.style.pointerEvents = "none";
  overlay.style.zIndex = "2147483644";
  overlay.style.backdropFilter = filterValue;
  (overlay.style as unknown as Record<string, string>).webkitBackdropFilter = filterValue;
  overlay.style.boxSizing = "border-box";
  overlay.style.border =
    nonColorCue.borderPx > 0
      ? `${nonColorCue.borderPx}px dashed ${state.percent >= 100 ? "#FF3B30" : "#F97316"}`
      : "none";
}

export function applyRotMediaEffects(doc: Document, state: RotEngineOutput): void {
  const videos = doc.querySelectorAll("video");
  for (const video of videos) {
    if (state.media.autoPause && !video.paused) {
      video.pause();
    }
    if (video.playbackRate !== state.media.playbackRate) {
      video.playbackRate = state.media.playbackRate;
    }
  }
}

export interface RotEffectsController {
  update(
    state: RotEngineOutput,
    meta?: { rottenMessage?: { text: string; exit: string } | null },
  ): void;
  destroy(): void;
}

export function createRotEffectsController(options: {
  win: Window;
  doc: Document;
  adapter: SiteRotAdapter;
  onCloseTab: () => void;
  onRequestExtension: () => Promise<void> | void;
  onNavStreakIncrement: () => void;
}): RotEffectsController {
  const { win, doc, adapter, onCloseTab, onRequestExtension, onNavStreakIncrement } = options;

  let currentState: RotEngineOutput | null = null;
  let wheelAttached = false;
  let navAttached = false;
  let cooldownUntilMs = 0;
  let beatTimer: ReturnType<typeof setTimeout> | null = null;

  const showAreYouSureBeat = (delayMs: number) => {
    const parent = doc.body ?? doc.documentElement;
    if (!parent) return;

    let host = doc.getElementById(NAV_BEAT_HOST_ID);
    if (!host) {
      host = doc.createElement("div");
      host.id = NAV_BEAT_HOST_ID;
      host.attachShadow({ mode: "open" });
      parent.appendChild(host);
    }

    const shadow = host.shadowRoot!;
    shadow.innerHTML = "";
    const style = doc.createElement("style");
    style.textContent = NAV_BEAT_CSS;
    const msg = doc.createElement("div");
    msg.className = "sr-beat";
    msg.setAttribute("role", "status");
    msg.textContent = `🍌 Are you sure? Next reel unlocked in ${(delayMs / 1000).toFixed(0)}s`;
    shadow.append(style, msg);

    if (beatTimer !== null) clearTimeout(beatTimer);
    beatTimer = setTimeout(() => {
      beatTimer = null;
      doc.getElementById(NAV_BEAT_HOST_ID)?.remove();
    }, delayMs);
  };

  // Long-feed wheel dampening ONLY (never attached on short-form Reels/Shorts/TikTok)
  const onWheel = (ev: WheelEvent) => {
    const mult = currentState?.friction.wheelMultiplier ?? 1;
    if (mult >= 1 || ev.ctrlKey || !ev.cancelable) {
      return;
    }
    ev.preventDefault();
    const scrollable = findScrollableAncestor(ev.target);
    const dx = ev.deltaX * mult;
    const dy = ev.deltaY * mult;
    if (scrollable) {
      scrollable.scrollBy({ left: dx, top: dy, behavior: "auto" });
    } else {
      win.scrollBy({ left: dx, top: dy, behavior: "auto" });
    }
  };

  const handleShortFormNextAttempt = (ev: Event) => {
    const throttleMs = currentState?.friction.navThrottleMs ?? 0;
    if (throttleMs <= 0) {
      return;
    }
    const now = Date.now();
    if (now < cooldownUntilMs) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
      return;
    }
    // Start a gentle cooldown beat before the next skip passes freely
    cooldownUntilMs = now + throttleMs;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    showAreYouSureBeat(throttleMs);
    onNavStreakIncrement();
  };

  const onKeyDown = (ev: KeyboardEvent) => {
    if (isEditableElement(ev.target)) return;
    if (adapter.isShortFormNextKey(ev)) {
      handleShortFormNextAttempt(ev);
    }
  };

  const onClick = (ev: MouseEvent) => {
    if (adapter.isShortFormNextClick(ev.target)) {
      handleShortFormNextAttempt(ev);
    }
  };

  const syncListeners = (state: RotEngineOutput) => {
    const wantWheel = state.friction.wheelMultiplier < 1;
    if (wantWheel && !wheelAttached) {
      win.addEventListener("wheel", onWheel, { passive: false, capture: true });
      wheelAttached = true;
    } else if (!wantWheel && wheelAttached) {
      win.removeEventListener("wheel", onWheel, { capture: true });
      wheelAttached = false;
    }

    const wantNav = state.friction.navThrottleMs > 0;
    if (wantNav && !navAttached) {
      doc.addEventListener("keydown", onKeyDown, { capture: true });
      doc.addEventListener("click", onClick, { capture: true });
      navAttached = true;
    } else if (!wantNav && navAttached) {
      doc.removeEventListener("keydown", onKeyDown, { capture: true });
      doc.removeEventListener("click", onClick, { capture: true });
      navAttached = false;
    }
  };

  let currentMeta: { rottenMessage?: { text: string; exit: string } | null } = {};

  const syncRottenModal = (state: RotEngineOutput) => {
    if (!state.rottenOverlay.visible) {
      doc.getElementById(ROTTEN_MODAL_HOST_ID)?.remove();
      return;
    }

    const parent = doc.body ?? doc.documentElement;
    if (!parent) return;

    let host = doc.getElementById(ROTTEN_MODAL_HOST_ID);
    if (!host) {
      host = doc.createElement("div");
      host.id = ROTTEN_MODAL_HOST_ID;
      host.attachShadow({ mode: "open" });
      parent.appendChild(host);
    }

    const shadow = host.shadowRoot!;
    shadow.innerHTML = "";

    const style = doc.createElement("style");
    style.textContent = ROTTEN_MODAL_CSS;

    const modal = doc.createElement("section");
    modal.className = "sr-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-label", "ScrollRot daily budget reached");

    const stageLabel = doc.createElement("p");
    stageLabel.className = "sr-stage";
    stageLabel.textContent =
      state.stage === "compost"
        ? `🪦 COMPOST · ${state.percent}%`
        : `🧟 ROTTEN · ${state.percent}%`;

    const title = doc.createElement("h2");
    title.className = "sr-title";
    title.textContent =
      currentMeta.rottenMessage?.text ??
      (state.stage === "compost"
        ? "RIP your afternoon. Repeated overrides."
        : "Your feed has rotted. Your plans are still fresh.");

    const copy = doc.createElement("p");
    copy.className = "sr-copy";
    copy.textContent = currentMeta.rottenMessage?.exit
      ? `${state.rottenOverlay.extensionSpec.promptHint} · Exit idea: ${currentMeta.rottenMessage.exit}`
      : state.rottenOverlay.extensionSpec.promptHint;

    const actions = doc.createElement("div");
    actions.className = "sr-actions";

    const closeBtn = doc.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "sr-btn-primary";
    closeBtn.textContent = state.rottenOverlay.primaryActionLabel;
    closeBtn.addEventListener("click", onCloseTab);

    const extBtn = doc.createElement("button");
    extBtn.type = "button";
    extBtn.className = "sr-btn-secondary";
    const ext = state.rottenOverlay.extensionSpec;
    extBtn.disabled = !ext.allowed;
    extBtn.textContent = ext.allowed
      ? `Give me 5 more (${ext.remainingToday} left today)`
      : `Daily extensions used (${ext.maxDaily}/${ext.maxDaily})`;
    extBtn.addEventListener("click", () => {
      void onRequestExtension();
    });

    actions.append(closeBtn, extBtn);
    modal.append(stageLabel, title, copy, actions);
    shadow.append(style, modal);
  };

  return {
    update(state, meta) {
      currentState = state;
      currentMeta = meta ?? {};
      applyRotVisualOverlay(doc, state);
      applyRotMediaEffects(doc, state);
      syncListeners(state);
      syncRottenModal(state);
    },
    destroy() {
      if (beatTimer !== null) clearTimeout(beatTimer);
      if (wheelAttached) {
        win.removeEventListener("wheel", onWheel, { capture: true });
      }
      if (navAttached) {
        doc.removeEventListener("keydown", onKeyDown, { capture: true });
        doc.removeEventListener("click", onClick, { capture: true });
      }
      doc.getElementById(ROT_OVERLAY_ID)?.remove();
      doc.getElementById(NAV_BEAT_HOST_ID)?.remove();
      doc.getElementById(ROTTEN_MODAL_HOST_ID)?.remove();
    },
  };
}
