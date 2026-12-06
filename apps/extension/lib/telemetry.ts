import { pixelsToMetres } from "@scrollrot/shared";
import type { SurfaceType } from "./rotEngine.js";

export const USER_SCROLL_WINDOW_MS = 500;
export const MAX_SINGLE_SCROLL_DELTA_PX = 2500;
export const SHORT_FORM_ITEM_COOLDOWN_MS = 700;
export const LONG_FEED_PIXELS_PER_ITEM = 800;

interface ScrollCoords {
  top: number;
  left: number;
}

export interface TelemetrySnapshot {
  totalPixelsToday: number;
  approxMetresToday: number;
  itemsAdvancedToday: number;
}

export class TelemetryTracker {
  private readonly positions = new WeakMap<object, ScrollCoords>();
  private lastUserInputMs = -Infinity;
  private lastShortFormAdvanceMs = -Infinity;
  private lastShortFormItemKey: string | null = null;

  private basePixelsToday: number;
  private baseItemsToday: number;
  private pendingPixels = 0;
  private pendingItems = 0;
  private feedPixelAccumulator = 0;

  constructor(initialPixelsToday = 0, initialItemsToday = 0) {
    this.basePixelsToday = Math.max(0, initialPixelsToday);
    this.baseItemsToday = Math.max(0, initialItemsToday);
  }

  syncExternalBaseline(totalPixelsToday: number, totalItemsToday: number): void {
    this.basePixelsToday = Math.max(this.basePixelsToday, totalPixelsToday);
    this.baseItemsToday = Math.max(this.baseItemsToday, totalItemsToday);
  }

  markUserScrollInput(nowMs: number): void {
    this.lastUserInputMs = nowMs;
  }

  recordScrollDelta(
    scrollerKey: object,
    top: number,
    left: number,
    nowMs: number,
    surfaceType: SurfaceType,
  ): { accepted: boolean; deltaPixels: number } {
    const prev = this.positions.get(scrollerKey);
    this.positions.set(scrollerKey, { top, left });

    // First observation establishes baseline only (ignores initial scroll restoration).
    if (!prev) {
      return { accepted: false, deltaPixels: 0 };
    }

    const dy = Math.abs(top - prev.top);
    const dx = Math.abs(left - prev.left);
    const rawDelta = Math.round(dy + dx * 0.5);

    if (rawDelta <= 0) {
      return { accepted: false, deltaPixels: 0 };
    }

    // Ignore programmatic scrolls (autoplay advance, scrollIntoView, layout shifts)
    if (nowMs - this.lastUserInputMs > USER_SCROLL_WINDOW_MS) {
      return { accepted: false, deltaPixels: 0 };
    }

    // Ignore extreme single-frame restoration jumps
    if (dy > MAX_SINGLE_SCROLL_DELTA_PX) {
      return { accepted: false, deltaPixels: 0 };
    }

    this.pendingPixels += rawDelta;
    this.basePixelsToday += rawDelta;

    if (surfaceType === "long-feed") {
      this.feedPixelAccumulator += rawDelta;
      while (this.feedPixelAccumulator >= LONG_FEED_PIXELS_PER_ITEM) {
        this.feedPixelAccumulator -= LONG_FEED_PIXELS_PER_ITEM;
        this.pendingItems += 1;
        this.baseItemsToday += 1;
      }
    }

    return { accepted: true, deltaPixels: rawDelta };
  }

  /**
   * Counts discrete short-form item transitions (Reels, Shorts, TikToks) with
   * key deduplication and cooldown so momentum gestures don't over-count.
   */
  recordShortFormAdvance(itemKey: string | null, nowMs: number): boolean {
    if (itemKey && itemKey === this.lastShortFormItemKey) {
      return false;
    }
    if (!itemKey && nowMs - this.lastShortFormAdvanceMs < SHORT_FORM_ITEM_COOLDOWN_MS) {
      return false;
    }

    if (itemKey) {
      this.lastShortFormItemKey = itemKey;
    }
    this.lastShortFormAdvanceMs = nowMs;
    this.pendingItems += 1;
    this.baseItemsToday += 1;
    return true;
  }

  consumePendingDeltas(): { deltaPixels: number; deltaItems: number } {
    const deltaPixels = this.pendingPixels;
    const deltaItems = this.pendingItems;
    this.pendingPixels = 0;
    this.pendingItems = 0;
    return { deltaPixels, deltaItems };
  }

  getSnapshot(): TelemetrySnapshot {
    return {
      totalPixelsToday: this.basePixelsToday,
      approxMetresToday: pixelsToMetres(this.basePixelsToday),
      itemsAdvancedToday: this.baseItemsToday,
    };
  }
}

function readScrollerPosition(
  target: EventTarget | null,
  doc: Document,
): {
  key: object;
  top: number;
  left: number;
} | null {
  if (!target) {
    return null;
  }
  if (target === doc || target === doc.documentElement || target === doc.body) {
    const scrollingEl = doc.scrollingElement ?? doc.documentElement;
    if (!scrollingEl) return null;
    return {
      key: doc,
      top: scrollingEl.scrollTop || window.scrollY || 0,
      left: scrollingEl.scrollLeft || window.scrollX || 0,
    };
  }
  if (target instanceof Element) {
    return {
      key: target,
      top: target.scrollTop,
      left: target.scrollLeft,
    };
  }
  return null;
}

const SCROLL_KEYS = new Set([
  "ArrowDown",
  "ArrowUp",
  "PageDown",
  "PageUp",
  "Space",
  " ",
  "Home",
  "End",
  "j",
  "k",
]);

/**
 * Attaches capture-phase scroll + passive user-intent listeners and schedules
 * at most one UI callback per animation frame (`requestAnimationFrame`).
 */
export function attachTelemetryListeners(options: {
  win: Window;
  doc: Document;
  tracker: TelemetryTracker;
  getSurfaceType: () => SurfaceType;
  onUpdate: (snapshot: TelemetrySnapshot) => void;
}): () => void {
  const { win, doc, tracker, getSurfaceType, onUpdate } = options;

  let rafId: number | null = null;
  const scheduleRender = () => {
    if (rafId !== null) return;
    rafId = win.requestAnimationFrame(() => {
      rafId = null;
      onUpdate(tracker.getSnapshot());
    });
  };

  const onUserInput = () => {
    tracker.markUserScrollInput(Date.now());
  };

  const onWheel = (ev: WheelEvent) => {
    tracker.markUserScrollInput(Date.now());
    if (getSurfaceType() === "short-form" && Math.abs(ev.deltaY) >= 40) {
      if (tracker.recordShortFormAdvance(null, Date.now())) {
        scheduleRender();
      }
    }
  };

  const onKeyDown = (ev: KeyboardEvent) => {
    if (!SCROLL_KEYS.has(ev.key)) return;
    tracker.markUserScrollInput(Date.now());
    if (getSurfaceType() === "short-form" && (ev.key === "ArrowDown" || ev.key === "j")) {
      if (tracker.recordShortFormAdvance(null, Date.now())) {
        scheduleRender();
      }
    }
  };

  const onCaptureScroll = (ev: Event) => {
    const pos = readScrollerPosition(ev.target, doc);
    if (!pos) return;
    const { accepted } = tracker.recordScrollDelta(
      pos.key,
      pos.top,
      pos.left,
      Date.now(),
      getSurfaceType(),
    );
    if (accepted) {
      scheduleRender();
    }
  };

  const passiveCapture: AddEventListenerOptions = { capture: true, passive: true };
  doc.addEventListener("scroll", onCaptureScroll, passiveCapture);
  win.addEventListener("wheel", onWheel, passiveCapture);
  win.addEventListener("touchmove", onUserInput, passiveCapture);
  win.addEventListener("pointerdown", onUserInput, passiveCapture);
  win.addEventListener("keydown", onKeyDown, passiveCapture);

  return () => {
    if (rafId !== null) {
      win.cancelAnimationFrame(rafId);
    }
    doc.removeEventListener("scroll", onCaptureScroll, { capture: true });
    win.removeEventListener("wheel", onWheel, { capture: true });
    win.removeEventListener("touchmove", onUserInput, { capture: true });
    win.removeEventListener("pointerdown", onUserInput, { capture: true });
    win.removeEventListener("keydown", onKeyDown, { capture: true });
  };
}
