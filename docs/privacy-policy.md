# ScrollRot Privacy Policy (Draft)

_Last updated: 2026-12-06_

## Summary

**Zero browsing data leaves your device. Nothing is sent unless you explicitly create a Pact Link or share a receipt.**

ScrollRot is built as a local-first browser focus utility with a zero-account companion web app (`scrollrot.app`). We do not sell data, run ad trackers, or operate third-party behavioral profiles.

## 1. Browser Extension Data (`chrome.storage.local`)

All core extension data is stored **strictly locally** inside your browser via `chrome.storage.local`:

- Daily time-budget counters, approximate pixel/metre totals, rot debt, and emergency-pass state
- Rule toggles, Happy Hour schedules, tone preferences, and accessibility flags
- Local **Hall of Excuses** entries and **Saved for Later** links

**We never transmit, upload, or inspect**:

- Your browsing history or visited URLs
- Video titles, DMs, comments, search queries, or account handles
- Your Hall of Excuses text (unless you explicitly opt into _"Reveal my Friction Gate excuse ONLY if I break this Pact"_ on an active Pact)

## 2. Optional Server Features (Explicit User Opt-In Only)

Network requests happen **only** when you initiate them directly:

- **Accountability Pact Links (`POST /api/pact`)**: Stores only the chosen badge display name, Pact duration, optional stake text, pass/break/forfeit state, optional Group Pact member status, and an optional Discord/Slack webhook URL (validated against `discord.com` / `hooks.slack.com`). All Pact records live in Upstash Redis with a strict **24-hour TTL** and automatically self-destruct.
- **Shareable Receipts (`/r/[token]`, `/api/og`)**: Receipt links encode only numerical slider/daily summary totals into the URL fragment/path in your browser. Open Graph preview generation (`/api/og`) explicitly strips free-text excuses.
- **On-Device AI Roasts**: When enabled, ScrollRot uses only Chrome's local built-in `LanguageModel` API on your machine with an offline template fallback. Prompts never leave your device.
- **Uninstall Survey (`/uninstall`)**: On uninstall, Chrome opens `https://scrollrot.app/uninstall?cohort=48h|retained` containing **no user ID or browsing history**. Plausible/Umami records an event only if you explicitly click Submit.

## 3. Permissions Justification

- `storage`: Persist settings, stats, and Hall of Excuses locally.
- `alarms`: Run 1-minute stateless MV3 service worker checks (4 AM day rollover & optional Pact heartbeats).
- `idle`: Pause active timers when your computer is locked/idle.
- `host_permissions` (install-time): Minimal P0 social domains (`instagram.com`, `youtube.com`, `tiktok.com`) for surgical DOM hiding and the HUD pill.
- `optional_host_permissions` + `scripting`: P1 domains (`x.com`, `twitter.com`, `reddit.com`, `linkedin.com`, `facebook.com`) requested only when you explicitly toggle them on.

## 4. Data Deletion

You control 100% of your local data. Click **Delete All Data -> Confirm Wipe Everything** in the ScrollRot Dashboard or uninstall the extension to erase all local state immediately. Active Pact Links self-delete within 24 hours.
