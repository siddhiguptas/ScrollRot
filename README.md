# ScrollRot 🍌

> **Don't hard-block sites. Watch algorithmic feeds physically rot while useful tools stay open.**

**ScrollRot** is a 100% local-first browser extension (**Manifest V3** for Chrome, Brave, Edge, Arc, and Firefox) paired with a zero-account, mobile-friendly companion web app (`scrollrot.app`) that turns daily scroll telemetry into shareable **Thermal Receipts** (`#MyScrollReceipt`).

<!-- Drop recorded demo assets into docs/launch-kit/media/ before public launch -->
<!-- ![ScrollRot 25s Demo: YouTube Shorts drains to grayscale, slows down, and prints your Thermal Receipt](./docs/launch-kit/media/scrollrot-demo.gif) -->

---

## Why ScrollRot Is Different

Most blockers trap users in an install -> rage-uninstall loop by hard-blocking entire websites. ScrollRot takes three distinct approaches:

1. **Surgical DOM Stripping (`document_start`)** — Strips Reels, Shorts, Explore, `r/popular`, and For You traps while preserving Search, DMs, Bookmarks, Subscriptions, Jobs, Google-to-Reddit threads, and friend-sent permalinks (**Single-Permalink Mode**).
2. **Progressive UI Rot Engine** — As your shared daily budget depletes:
   - **0–60% 🥬 Fresh**: Clean utility + draggable Shadow-DOM Scroll-to-Life pill (`~84m · Qutub Minar: 73m`).
   - **60–85% 🥀 Wilting**: Linear grayscale drain (`0% -> 100%`).
   - **85–100% 🍌 Brown**: GPU-safe `backdrop-filter` blur (`0.8px -> 2px`), gentle scroll resistance on long feeds, and growing navigation beat (`1s -> 2s -> 4s`) on short-form feeds without breaking snap-scroll.
   - **100%+ 🧟 Rotten / 🪦 Compost**: Calm primary `"Close tab"` prompt + opt-in Intent & Excuse Gate, Mental Math/DSA challenge, or Boredom Tax (plus guided breathing alternative).
3. **Thermal Receipt Generator & Accountability Pacts** — Export a shareable 9:16 or 16:9 **Thermal Receipt** (or positive **Reclaimed Time Receipt** / **Sunday Weekly Receipt** / **ScrollRot Wrapped**), duel friends at `/vs`, or arm an ephemeral Upstash-Redis **Pact Link** (`/pact/<id>`) with 5-minute sleep grace.

---

## Architecture

```mermaid
flowchart LR
  CS["Content Scripts (P0 Static + P1 Runtime Optional)"] -->|"Visibility Heartbeat (ms) + Shadow DOM HUD"| BG["MV3 Service Worker (Stateless)"]
  BG -->|"chrome.alarms + Delta Math"| ST[("chrome.storage.local (Schema v1)")]
  UI["Popup / Dashboard / Onboarding (Preact)"] <-->|"Debounced & Migrated"| ST
  UI -->|"Explicit Share Only (URL Token)"| WEB["apps/web (Next.js App Router)"]
  WEB -->|"Stateless Receipt PNG"| OG["/api/og"]
  WEB -->|"Opt-in Ephemeral Pact (24h TTL)"| REDIS[("Upstash Redis")]
```

### Engineering Guardrails

- **100% Local-First**: Zero browsing history, video titles, or local excuses ever touch a server unless you explicitly generate an opt-in Pact Link or click share.
- **Stateless MV3 Service Worker**: Zero `setInterval`; elapsed active time uses millisecond timestamps, `chrome.idle` + active `<video>` checks, and `chrome.alarms`.
- **DST-Safe 4:00 AM Logical Day Boundary**: Night owls past midnight stay on the same logical day until `04:00` local time via calendar arithmetic (`getDayKey`).
- **Least-Privilege Runtime Permissions**: Install-time `host_permissions` cover only P0 sites (`instagram.com`, `youtube.com`, `tiktok.com`). P1 sites (`x.com`, `reddit.com` / `old.reddit.com`, `linkedin.com`, `facebook.com`) live in `optional_host_permissions` and are registered dynamically at runtime only when enabled.

---

## Folder Map

```text
ScrollRot/
├── apps/
│   ├── extension/   # WXT + Preact + TypeScript + Tailwind MV3 extension
│   │   ├── entrypoints/
│   │   │   ├── background.ts       # Stateless worker, alarms, dynamic P1 scripts, 48h cohort URL
│   │   │   ├── content/            # P0 static scripts (instagram, youtube, tiktok)
│   │   │   ├── p1-sites.ts         # Unlisted runtime script for P1 optional permissions
│   │   │   ├── popup/              # 360x480 toolbar popup + quick toggles
│   │   │   ├── dashboard/          # Stats, Heatmap, Receipt, Weekly/Wrapped, Pacts, Feature Flags
│   │   │   ├── onboarding/         # 60-second setup + live rot preview
│   │   │   └── options/, uninstall/, design-system/
│   │   └── lib/                    # selectors.json, blocker, urlRules, rotEngine, telemetry, gate, messages, onDeviceAi
│   └── web/         # Next.js 16 App Router companion app
│       └── app/
│           ├── page.tsx            # / ("Try the Rot" interactive 5s demo + Curated Excuse)
│           ├── r/[token]/          # Stateless Receipt Builder & iOS-safe PNG export
│           ├── vs/                 # Head-to-head Receipt vs Friend
│           ├── wrapped/            # Sunday Weekly Receipt & Yearly ScrollRot Wrapped
│           ├── pact/[id]/          # Ephemeral solo & group Focus Pacts
│           ├── get/                # Smart Web Store CTA / Mobile Web Share + QR
│           ├── uninstall/          # 10-second exit reason check-in
│           └── api/                # /api/og, /api/health, /api/pact/*
├── packages/
│   └── shared/      # Pure domain core: types, schema, time, receipt, landmarks, receiptToken, pact, wrapped, curatedExcuses
└── docs/            # QA matrix, privacy policy, launch kit, architecture notes
```

---

## Local Development

### Prerequisites

- Node.js `>= 22`
- pnpm `>= 10`

### Commands

```bash
pnpm install

# Build Chrome extension, shared core, and Next.js web app
pnpm build

# Build Firefox MV3 bundle
pnpm --filter @scrollrot/extension build:firefox

# Run full test suites (shared + extension + web)
pnpm test

# Format, typecheck, and lint
pnpm format
pnpm typecheck
pnpm lint

# Dev servers
pnpm dev:ext          # Chrome MV3 hot reload
pnpm dev:ext:firefox  # Firefox MV3 hot reload
pnpm dev:web          # Next.js web app at localhost:3000
```

### Launch & Operations Docs

- [Chrome Web Store & AMO Listing](docs/launch-kit/chrome-web-store-listing.md)
- [25s Demo Video & Vertical Cut Shot List](docs/launch-kit/demo-video-shot-list.md)
- [Platform Playbook (HN, X, LinkedIn, Reddit, Product Hunt)](docs/launch-kit/platform-playbook.md)
- [Creator Seeding Outreach Templates](docs/launch-kit/creator-outreach.md)
- [Launch Timeline, Metrics & Launch-Day Checklist](docs/launch-kit/launch-calendar-and-checklist.md)
- [Privacy Policy](docs/privacy-policy.md) · [QA Bug List](docs/qa-bug-list.md) · [Release Checklist](docs/release-checklist.md)

---

## Contributing & License

Broken layout on a social site? Read [CONTRIBUTING.md](CONTRIBUTING.md) for the structural selector workflow and run `pnpm test` before opening a PR.

Licensed under the [MIT License](LICENSE).
