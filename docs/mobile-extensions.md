# ScrollRot Mobile Extensions (P2 Roadmap: Firefox Android & Safari iOS)

## Shared Core Reuse

ScrollRot's core domain logic (`@scrollrot/shared`, `urlRules.ts`, `blocker.ts`, `rotEngine.ts`, `telemetry.ts`, `gate.ts`, `messages.ts`) already avoids Node-only APIs and adapts cleanly to mobile layouts:

- Mobile subdomains (`m.youtube.com`, `m.facebook.com`, mobile Instagram/Reddit viewports) are already handled by `selectors.json` and `urlRules.ts`.
- Shadow-DOM Pill and Friction Gate work cleanly with touch/pointer events and accessible hold-to-unlock alternatives.

## 1. Firefox Android (`gecko_android`)

- WXT already targets Firefox MV3 (`pnpm --filter @scrollrot/extension build:firefox`) with `data_collection_permissions: { required: ["none"] }`.
- Touch targets on `Pill` (`min-width: 140px`, draggable pointer events) and `Modal` work inside Firefox for Android (`strict_min_version: 121.0`).
- Verification checklist before AMO submission:
  1. Keep `optional_host_permissions` for P1 sites (`x.com`, `reddit.com`, `linkedin.com`, `facebook.com`).
  2. Verify `chrome.idle` / `browser.idle` fallback when unsupported on Android (already wrapped in `.catch(() => "active")` inside `background.ts`).

## 2. Safari iOS / iPadOS Web Extension

- Wrap `.output/safari-mv3` (generated via `wxt build -b safari`) inside Apple's `xcrun safari-web-extension-converter` Xcode template.
- Platform adjustments required at packaging time:
  - Replace `browser.idle` checks gracefully (handled via existing promise rejection fallback).
  - Prompt iOS users clearly inside `/onboarding` to grant site access inside **Settings -> Safari -> Extensions -> ScrollRot**.
  - `OffscreenCanvas` dynamic badge fallback: keep graceful try/catch fallback (already in `badgeIcon.ts`).
