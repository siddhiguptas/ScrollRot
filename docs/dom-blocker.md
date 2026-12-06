# Surgical DOM Blocker — Assumptions & Manual QA Checklist

## 1. Site DOM Assumptions (and How We Mitigate Fragility)

All selectors live strictly in [selectors.json](file:///c:/Users/siddh/OneDrive/Desktop/ScrollRot/apps/extension/lib/selectors.json) so site DOM updates require only a JSON edit with zero logic changes. We **never** rely on obfuscated utility class names (`.x1lliihq`, `.css-*`) or localized `aria-label` / `title` strings.

### Instagram (`instagram.com`, `m.instagram.com`)

- **Assumed stable patterns**:
  - Navigation links keep structural `href` prefixes (`/reels`, `/explore`, `/direct/`).
  - Main content container uses `main[role="main"]` (desktop and mobile web).
  - Permalink URLs follow `/reel/<id>/`, `/reels/<id>/`, `/p/<id>/`, `/tv/<id>/`, while the Reels infinite feed is `/reels/` (no ID).
- **Suggested posts caveat**: Because Instagram obfuscates feed-card class names and localizes `"Suggested for you"`, our structural Home selector (`article:has(a[href*='/reel/'])` on `data-sr-route="home"`) targets reel-injected cards in the home feed while leaving standard photo/friend posts untouched unless `blockHome` is enabled. Logged-out users on `/reel/<id>/` may hit Instagram's own login wall overlay, which ScrollRot does not bypass.

### YouTube (`youtube.com`, `m.youtube.com`, `youtube-nocookie.com`)

- **Assumed stable patterns**:
  - Custom web components remain semantic: `ytd-reel-shelf-renderer`, `ytd-rich-shelf-renderer[is-shorts]`, `ytd-browse[page-subtype="home"]`, `ytd-watch-flexy`, `#secondary #related`, `ytd-comments#comments`, and mobile equivalents (`ytm-reel-shelf-renderer`, `ytm-pivot-bar-item-renderer`, `ytm-watch`, `ytm-comment-section-renderer`).
  - Playlist sidebar on `/watch?v=...&list=...` is a sibling (`#secondary #playlist`) of `#secondary #related`, so Playlists stay visible when `Up Next` is stripped.
  - Player end-screen cards and autonav toggle keep YouTube's internal `.ytp-ce-element`, `.ytp-endscreen-content`, and `button[data-tooltip-target-id="ytp-autonav-toggle-button"]` identifiers.
- **Shorts redirect assumption**: Opening `/shorts/<id>` (including `?si=...&feature=share` from WhatsApp/Google) redirects via `location.replace` to `/watch?v=<id>&sr_permalink=1` on the same origin (`www.` or `m.`). `/shorts/` with no ID redirects to `/feed/subscriptions`.

### TikTok (`tiktok.com`, `m.tiktok.com`)

- **Assumed stable patterns**:
  - Routes `/`, `/foryou`, `/explore`, `/live`, `/search`, `/@<user>`, and `/@<user>/video/<id>` (plus `/v/<id>`).
  - Structural `data-e2e` hooks (`recommend-list-item-container`, `feed-video`, `explore-item-list`, `detail-recommend-list`, `related-videos`, `browse-video`).
- **Shortlink caveat**: TikTok share shortlinks (`vt.tiktok.com` / `/t/<shortcode>`) redirect server-side to `/@<user>/video/<id>`, where Single-Permalink Mode engages automatically once landed.

---

## 2. Manual QA Checklist (Chrome, Brave, Edge, Arc, Firefox)

### Flash & SPA Navigation

- [ ] Hard-refresh `https://www.instagram.com/reels/` and `https://www.instagram.com/explore/`: blocked card appears with **zero** visible flash of Reels/Explore content.
- [ ] Click DMs (`/direct/inbox/`), Search, and a profile (`/@nasa/`): all load normally.
- [ ] On YouTube Home (`/`), click Shorts in the sidebar or open `https://www.youtube.com/shorts/dQw4w9WgXcQ?feature=share`: URL immediately replaces to `/watch?v=dQw4w9WgXcQ&sr_permalink=1`.
- [ ] Press browser **Back** button after a `/shorts/` redirect: returns to previous page cleanly (no redirect loop trap).
- [ ] Verify SPA navigation in **Firefox** (which has no `window.navigation` API): clicking from Home -> Subscriptions -> Watch -> Search applies/removes rules accurately.

### Single-Permalink Mode

- [ ] Open a friend's shared IG Reel (`/reel/<id>/`): plays that single reel with no suggested-reels grid below.
- [ ] Open a redirected YT Short (`/watch?v=<id>&sr_permalink=1`): plays video, hides Up Next + End screens, turns Autoplay-Next OFF.
- [ ] Open a shared TikTok video (`/@user/video/<id>`): plays video cleanly with no recommended sidebar/feed.

### Preserved Utility & Toggles

- [ ] YouTube lecture `/watch?v=<id>` with `blockComments` OFF: comments and playlists remain visible while Up Next & Shorts stay hidden.
- [ ] Toggle each checkbox in the extension popup: open tabs update immediately without reload.

### Emergency Pass & Mobile/Logged-Out

- [ ] Click **Emergency Pass (5 min · 1/day)** on a blocked card: surface unlocks immediately for 5 minutes and `dailyStats[dayKey].emergencyPassUsed` is `true`.
- [ ] Revisit a blocked surface on the same day after expiry: Emergency Pass button is disabled (`"Emergency Pass used today"`).
- [ ] Test logged-out browsing and mobile-emulated `m.youtube.com` / `m.instagram.com` / `m.tiktok.com`.
- [ ] Switch browser/site language to Hindi (`hi`) and Spanish (`es`): all blocks and redirects still trigger identically.
