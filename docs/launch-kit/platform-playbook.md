# ScrollRot Platform Playbook & Post Drafts

**Core Rule**: **Stagger launches** across days rather than one simultaneous blitz so you can triage feedback, push selector fixes, and keep server/review response calm.

---

## Ranked Viral Loops

1. **Receipt Share (`#MyScrollReceipt`, /r/[token])**: High-contrast dark & paper PNG cards (roast mode OR bragging `"Reclaimed 11.4h"` mode). Zero extension required—anyone on mobile can make one from Screen Time sliders in 10 seconds.
2. **Receipt vs Friend (`/vs`)**: Head-to-head receipt challenge link (`"Beat my 38m"`), natural two-sided sharing in group chats and X replies.
3. **Accountability Pact Links (`/pact/<id>`)**: Temporary 24h Upstash Redis badge + Discord/Slack webhook + optional WhatsApp roast ping when someone breaks a locked session.
4. **Sunday Weekly Receipt & Wrapped (`/wrapped`)**: Weekly Sunday cadence keeps active users re-sharing clean streaks or losses every weekend.

---

## 1. Hacker News (`Show HN`) — _Engineering Story First_

> **Rules**: Never ask for upvotes. Lead straight with `https://scrollrot.app` (where anyone can experience the 5-second **Try the Rot** CSS demo without installing anything) + link GitHub MIT repo in first comment. Stay active in comments for 4+ hours.

### Title Variants

- **Variant A (Recommended)**: `Show HN: ScrollRot – Instead of hard-blocking, it visually rots social feeds (MV3)`
- **Variant B**: `Show HN: ScrollRot – Local-first MV3 focus utility with DOM stripping & UI decay`

### First Comment (Maker Story)

```text
Hey HN — I built ScrollRot because every site blocker put me in the same loop: install aggressively on Monday, hit a legitimate DM or Google-to-Reddit thread on Tuesday, disable the extension, and uninstall it by Wednesday.

Two technical decisions drove the architecture:

1. Progressive UI Rot + Navigation Beats (not wheel hijacking):
Allowed sites don't hard-crash at budget zero. From 60–85% the page drains linearly to greyscale (`backdrop-filter` on a fixed GPU-composited overlay so we never filter `<html>` and break `position: fixed`). From 85–100% it adds subtle blur (skipped cleanly in low-vision mode). Crucially, we do NOT dampen `wheel` events on short-form snap scrollers (which feels broken on trackpads/momentum); instead we add a growing delay on next-navigation beats (`1s -> 2s -> 4s`).

2. Resilient MV3 & Strict Local-First State:
- Zero `setInterval` in the service worker; elapsed time uses `EpochMs` deltas + `chrome.alarms` + `chrome.idle` + active `<video>` checks.
- Structural CSS / `href` selectors injected at `document_start` (zero obfuscated CSS hashes, zero localized `aria-label`s, single-permalink mode preserved).
- Optional P1 sites (X, Reddit/old.reddit, LinkedIn, Facebook Reels) stay out of install-time `host_permissions` and register dynamically via `browser.scripting.registerContentScripts` only when enabled.

No emails, no accounts, MIT-licensed core. For visitors on mobile who can't install Chrome extensions, there's an interactive 5-second CSS rot demo + a stateless thermal receipt generator on the landing page (`https://scrollrot.app`). Happy to critique/break selectors together!
```

---

## 2. X / Twitter — _Video Clip + Receipt PNG + Link in Reply_

> **Format**: Attach the **25s Receipt-Printing video clip** (OR **Dark Receipt PNG**) natively to the root tweet. NEVER drop external links in the root tweet—put `scrollrot.app` + Web Store link in the **first reply** immediately after posting.

### Draft A — Roast / Viral Meme Hook (With 25s Video)

```text
stopped using hard site blockers and built an extension that physically ROTS YouTube Shorts & Reels while you scroll 💀

past 60% budget -> colour drains out
past 85% -> thumb gets heavy
at 100% -> prints a thermal receipt of your doomscroll damage 🧾

drop yours with #MyScrollReceipt + tag 3 friends who fail this
```

- **Reply 1**:
  `try the 5-second rot demo or generate your receipt (no install / works on mobile): https://scrollrot.app`

### Draft B — Placement Prep / Tech Mode Hook (With Receipt PNG)

```text
"just opening IG to reply to one friend"

11:48 PM thermal receipt says 84 metres scrolled — longer than the Qutub Minar (~2 LeetCode Mediums gone) 💀

built a zero-tracking extension + receipt printer so at least your distraction comes with honest telemetry 🧾👇
```

- **Reply 1**:
  `open-source + zero data leaves your browser: https://scrollrot.app`

### Draft C — Receipt vs Friend Challenge

```text
think your screen time is clean? put your receipt next to mine in 10 seconds: https://scrollrot.app/vs

loser owes chai ☕ #MyScrollReceipt
```

---

## 3. LinkedIn — _Positive Reclaimed Hours + Self-Aware Feed Hider_

> **Format**: Native square/vertical Receipt PNG (Paper Light or Reclaimed green stamp) OR the 25s demo video uploaded natively. Put link in first comment or end CTA depending on current LinkedIn reach test.

### Draft A — "I Built This & Reclaimed My Mornings"

```text
Most productivity tools make you feel guilty by throwing brick walls over entire websites. You get annoyed by Day 2 and uninstall them.

So I built ScrollRot—a 100% local-first browser extension with the opposite philosophy: don't block the whole site, just strip the infinite feed and keep DMs, Jobs, and search open.

And if you do wander into short-form video, the page slowly drains to black-and-white as your daily timer runs down—then prints a thermal "Reclaimed Hours" receipt when you stay under budget.

Funny meta twist: one of our beta options literally replaces the LinkedIn Home feed with a single calm focus quote while keeping Messages, Jobs, and Profiles untouched. (Yes, even as I post this update!)

My favorite part: zero user accounts, zero browsing tracking, and mobile users can generate a receipt card on scrollrot.app without installing anything.

Would you print the Roast receipt—or only share the Reclaimed Hours one?
```

- **First Comment**: `Interactive 5-second demo + open-source repo -> https://scrollrot.app`

### Draft B — Builder Engineering Takeaways (Zero Fluff)

```text
3 engineering lessons from building a focus extension people actually keep installed past Week 1:

1) Hard-blocking fails on false positives. Keeping friend-sent permalinks & Google-to-Reddit threads working beats total lockouts every time.
2) Never hijack wheel scroll on snap feeds. Trackpad momentum turns laggy instantly—slowing navigation actions instead preserves ergonomics while adding real friction.
3) Never ask for broad host permissions upfront. Ship core sites cleanly, request optional domains at runtime only if toggled on.

Built with TypeScript, WXT (MV3 across Chrome + Firefox), and Next.js. Try the browser-only rot demo here: https://scrollrot.app
```

---

## 4. Reddit — _Subreddit-Specific Guardrails_

> **CRITICAL SUBREDDIT RULE CHECK**:
> Always read the sidebar/pinned rules immediately before posting. **`r/getdisciplined`** and **`r/nosurf`** heavily restrict self-promotion/app links and will auto-remove promotional pitches—do **NOT** cold-pitch there unless discussing habits authentically without dropping promo links!
> Focus launch posts on tool/dev-friendly subs: **`r/chrome_extensions`**, **`r/browsers`**, **`r/webdev`** (Showoff Saturday!), and **`r/productivity`** (follow self-promo flair/day rules). **Share the engineering & utility cleanly; never sound like ad copy.**

### `r/chrome_extensions` / `r/browsers` Draft

- **Title**: `Built a local-first MV3 extension that drains colour from short-form feeds instead of hard-blocking them (Chrome & Firefox, MIT)`
- **Body**:
  ```text
  I got tired of installing site blockers, hitting one legitimate link or DM, disabling them, and forgetting to turn them back on.

  I put together ScrollRot (Chrome + Firefox MV3, open source MIT) with a few small twists:
  - Keeps search, DMs, subscriptions, and single friend-sent permalinks open while CSS-stripping Shorts/Reels/Explore at document_start (no layout flash).
  - Instead of hard-blocking when your daily budget hits 60%->100%, it gradually fades the feed to greyscale, blurs lightly (optional/off in low-vision mode), and adds a pause before switching videos.
  - Extra domains (X, Reddit + old.reddit, LinkedIn, FB Reels) use optional_host_permissions requested at runtime only if you enable them.
  - Zero telemetry leaves the browser unless you explicitly copy a stateless receipt link or spin up a temporary Pact timer.

  Repo + architecture notes: <GitHub link>
  No-install browser demo (so you don't even have to install to test the fade): https://scrollrot.app

  If anyone tests on Firefox or breaks a selector on a regional layout, PRs / feedback on broken DOM structures are super welcome!
  ```

### `r/webdev` (Showoff Saturday) Draft

- **Title**: `[Showoff Saturday] Built a progressive CSS/MV3 "rot engine" + stateless Canvas/Edge Thermal Receipt generator`
- **Body**: Focus on why filtering `<html>` breaks fixed elements (fixed `backdrop-filter` overlay solution), DST-safe 4 AM day rollovers, virtualized feed scroll capture, and `html-to-image` iOS Safari double-render + `<canvas>` fallback. Link repo + `scrollrot.app`.

### `r/productivity` Draft (Value-First Discussion)

- **Title**: `Why replacing "for-you" feeds while keeping search/DMs open worked way better for me than total blockers (open-source tool inside)`
- **Body**: Share practical workflow changes first (Single-Permalink Mode, Scheduled weekend Happy Hour so breaks don't trigger binge guilt, "Replace don't just remove" alternatives like Save for Later), then mention ScrollRot unobtrusively at the bottom.

---

## 5. Product Hunt (`Tue – Thu`, 12:01 AM PST)

- **Tagline (<= 60 chars)**: `Focus extension that rots feeds & prints doomscroll receipts` _(60 chars)_
- **Short Pitch**: `Stop rage-uninstalling blockers. ScrollRot strips infinite feeds while keeping DMs/search intact, visibly rots short video past your budget, and prints shareable thermal receipts.`
- **Topics**: `Productivity`, `Chrome Extensions`, `Developer Tools`, `Open Source`
- **Gallery Order**:
  1. 25s Hero Demo Video (`scrollrot-hero-25s.mp4`)
  2. Screenshot 1 (Progressive Rot + HUD)
  3. Screenshot 2 (Thermal Receipt Printing)
  4. Screenshot 3 (Surgical Feed Strip / Single-Permalink)
  5. Screenshot 4 (Accountability Pact & Heatmap)

### Maker Comment (Post at Launch +1 min)

```text
Hey Product Hunt! 👋

Every blocker I tried pushed me into the same 48-hour cycle: block everything on Monday -> hit one friend-sent link or legitimate DM on Tuesday -> disable blocker -> never re-enable.

So I built ScrollRot around a friendlier, weirder idea:
1) Surgical DOM stripping: keep Search, DMs, Subscriptions, and single permalinks open; remove algorithmic feeds before paint.
2) Visual Rot instead of hard brick walls: colour drains out at 60%, light blur + hesitation kick in at 85%, and at 100% it asks gently what your mission actually is.
3) Receipts & Pacts: print a `#MyScrollReceipt` (roast OR reclaimed-hours mode), challenge a friend at `/vs`, or generate a 24h self-destructing Pact link.

100% local-first privacy—zero accounts, zero browsing data leaves your browser. If you're browsing PH from your phone, try scrolling the 5-second interactive demo right on scrollrot.app!
```
