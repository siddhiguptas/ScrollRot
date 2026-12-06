# Progressive UI Rot Engine — Performance & QA Test Plan

## 1. Performance Budget (< ~1% Idle CPU)

### Architectural Safeguards

1. **Zero `setInterval` in MV3 Service Worker**: [background.ts](file:///c:/Users/siddh/OneDrive/Desktop/ScrollRot/apps/extension/entrypoints/background.ts) uses persisted millisecond timestamps (`lastTickMs`, `lastActiveAtMs`), `browser.alarms` (1/min), and `browser.idle.queryState(60)`.
2. **Passive Throttled Listeners**: Interaction detection (`pointerdown`, `keydown`, `wheel`, `touchstart`) in [contentRunner.ts](file:///c:/Users/siddh/OneDrive/Desktop/ScrollRot/apps/extension/lib/contentRunner.ts) uses `{ passive: true, capture: true }` and skips writes if `< 2000ms` since last record.
3. **Zero Overlay in Fresh Stage (0–60%)**: `#scrollrot-rot-overlay` is not even attached to the DOM during `Fresh` (`0–60%`), eliminating compositor `backdrop-filter` cost completely for the first 60% of the budget.
4. **No `<html>` Filter**: Visual decay uses `#scrollrot-rot-overlay` (`position: fixed; inset: 0; pointer-events: none; backdrop-filter: ...`) so `position: fixed` elements and viewport scroll containers never suffer layout/containing-block thrashing.
5. **Conditional Non-Passive Wheel Listener**: The `0.35x` `wheel` listener is attached **only** on `long-feed` surfaces at `>= 85%` rot and is **never** attached on short-form Reels/Shorts/TikTok.

### Profiling Procedure (Chrome DevTools Performance + Task Manager)

1. **Idle CPU Check**:
   - Open YouTube watch page / Instagram DMs (`Fresh 0–60%`).
   - Open Chrome Task Manager (`Shift+Esc`) and DevTools Performance profiler; record 30 seconds idle.
   - **Pass criterion**: Extension service worker CPU ~`0.0%`; content script Scripting time `< 2ms` across 30s (`< 0.1%` CPU).
2. **Backdrop-Filter GPU Check (60–100% on Video)**:
   - Open Popup -> **Debug Rot %** -> scrub slider to `75%` (Wilting) and `95%` (Brown) during 1080p video playback.
   - Verify DevTools Rendering -> **Frame Rendering Stats**: frame drops stay below 5% on integrated GPU; toggle **Low-vision mode (no blur)** to verify `blurPx === 0` drops GPU fragment cost further.
3. **SPA Leak Check**:
   - Navigate 25 times across YouTube Home -> Watch -> Search -> Subscriptions (`yt-navigate-finish`).
   - Take heap snapshot before and after in DevTools Memory tab; verify listener count and `#scrollrot-rot-overlay` / `#scrollrot-pill-host` stay at `<= 1` instance.

---

## 2. Input & Accessibility Verification Matrix

| Scenario                                                      | Expected Behaviour                                                                                                             | Known Honest Limits                                                                        |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| **Short-form Brown (`85–99%`)** (`Reels`, `Shorts`, `TikTok`) | Wheel momentum untouched (`1x`). `ArrowDown` / `j` / Next button throttled `1s -> 2s -> 4s` with `"Are you sure?"` beat.       | Rapid touch swipes on mobile web are not wheel-dampened.                                   |
| **Long-feed Brown (`85–99%`)** (IG Home, YT Home)             | `wheel` scaled `0.35x` via `preventDefault()` + `scrollBy`; tested with mouse wheel, precision trackpad, and nested scrollers. | Keyboard (`PageDown`/`Space`), scrollbar drag, and touch swipe can bypass wheel dampening. |
| **`prefers-reduced-motion: reduce`**                          | Fade transitions on pill and `"Are you sure?"` beat disabled (`transition: none`).                                             | —                                                                                          |
| **Low-vision mode**                                           | `blurPx` forced to `0`; high-contrast dashed border + stage badge remain active.                                               | —                                                                                          |
| **Color-blindness**                                           | Dashed border frame + text badge (`Wilting`, `Brown`, `Rotten`) complement grayscale.                                          | —                                                                                          |
| **Happy Hour active**                                         | Rot drops immediately to `0% Fresh`; overlay, throttle, and modal removed.                                                     | —                                                                                          |
| **Incognito off**                                             | Popup displays explicit reminder banner to enable `"Allow in Incognito"`.                                                      | Browser forbids extensions from enabling incognito programmatically.                       |
