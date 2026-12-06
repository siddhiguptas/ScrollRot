# ScrollRot Release Checklist (Chrome Web Store Unlisted Beta -> Public Launch)

## 1. Chrome Web Store Compliance

- [x] Extension name contains zero third-party trademarks: `"ScrollRot — Break the Loop"` (`apps/extension/wxt.config.ts`).
- [ ] Store screenshots & promo tiles contain zero Instagram, YouTube, TikTok, X, Reddit, LinkedIn, or Facebook brand logos/UI chrome; copy reads **"Works on social feeds"**.
- [x] Zero medical/health claims (`"cures addiction"`, `"rewires brain"`, `"diagnoses"` verified absent across `messages.json` and UI copy).
- [x] Single-purpose declaration drafted: _"Help users stay focused on social websites by stripping algorithmic feeds and tracking daily visual time budgets locally."_
- [x] Host permissions justified cleanly:
  - Install-time (`host_permissions`): only P0 domains (`*://*.instagram.com/*`, `*://*.youtube.com/*`, `*://*.tiktok.com/*`).
  - Runtime-optional (`optional_host_permissions`): P1 domains (`x.com`, `twitter.com`, `reddit.com`, `linkedin.com`, `facebook.com`) requested only via `browser.permissions.request` when toggled on by the user.
- [x] `storage`, `alarms`, `idle`, and `scripting` permissions each justified for local storage, MV3 stateless alarms, active-time pause, and optional P1 dynamic scripts.
- [x] Publish privacy policy URL (`/privacy` or repo [privacy-policy.md](privacy-policy.md)) stating explicitly: _"Zero browsing data leaves your device. Nothing is sent unless you explicitly create a Pact Link or share a receipt."_

## 2. QA, Accessibility & Performance Gates

- [ ] Run full automated gate on release commit: `pnpm format; pnpm typecheck; pnpm lint; pnpm test; pnpm build; pnpm --filter @scrollrot/extension build:firefox`.
- [ ] Verify manual keyboard-only navigation (`Tab`, `Shift+Tab`, `Escape`) on Popup, Dashboard, Friction Gate modal, and `/r/demo`.
- [ ] Spot-check dark/paper Contrast (WCAG AA >= 4.5:1 body text) and `prefers-reduced-motion: reduce` + Low-Vision mode (`0px` blur).
- [ ] Smoke-test Chrome DevTools Performance tab on an infinite scroll feed: verify ~<1% idle CPU, zero layout thrash inside scroll handlers, GPU-composited `backdrop-filter`.
- [ ] Smoke-test `/`, `/r/demo`, `/vs`, `/wrapped`, and `/get` on throttled 3G / low-end Android viewport (`360px` wide) and iOS Safari PNG export fallback.

## 3. Staged Rollout Plan

1. **Unlisted Beta Submission (Expect 2–4+ day CWS review delay)**:
   - Publish to Chrome Web Store as **Unlisted** first.
   - Ship with P1/P2 feature flags verified in [schema.ts](packages/shared/src/schema.ts) and [featureFlags.ts](apps/web/lib/featureFlags.ts).
   - Provide reviewer test instructions in CWS dashboard covering Demo/Debug Rot scrubber + Consent modal for Pact Links.
2. **Beta Telemetry & Funnel Review (First 48h–7d)**:
   - Track Plausible/Umami funnels (`try_rot_completed`, `receipt_generated`, `receipt_png_downloaded`, `receipt_shared`, `vs_opened`, `get_clicked`, `uninstall_feedback` with `cohort=48h`).
   - Monitor CWS Developer Dashboard for install->D7 retention, 48h uninstall reasons, and store rating before flipping visibility from **Unlisted** to **Public**.
3. **Public Launch Day**:
   - Flip CWS listing to **Public** and enable Firefox AMO MV3 + Edge Add-ons submissions in parallel.
