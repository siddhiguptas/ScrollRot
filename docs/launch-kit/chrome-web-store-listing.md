# Chrome Web Store & Firefox AMO Listing Copy

> **Store Compliance Guardrails Applied**
>
> - Zero third-party brand trademarks in the extension name (`Instagram`, `YouTube`, `TikTok`, `X`, `Reddit`, `LinkedIn`, `Facebook` NEVER appear in the title).
> - Screenshots & promo tiles use neutral/original mock feeds ("Works on social feeds") with zero platform brand logos.
> - Zero health/medical claims (`"cures addiction"`, `"rewires brain"`, `"diagnoses"` are prohibited).

---

## Listing Metadata

- **Name (max 45 chars)**: `ScrollRot — Break the Loop` _(26 chars)_
- **Short Summary (max 132 chars)**: `Surgical feed stripper and visual rot timer that slows doomscrolling without hard-blocking. Works on social feeds locally.` _(121 chars)_
- **Category**: `Productivity`
- **Language**: `English`
- **Visibility (Dec 13–Jan 3 Beta)**: `Unlisted` _(flip to `Public` on Jan 4 after selector tuning & beta feedback)_

---

## Full Store Description

```text
Stop hard-blocking entire websites only to uninstall your blocker two days later.

ScrollRot works on social feeds in a calmer, funnier way: it surgically hides infinite-scroll traps (short-video feeds, Explore grids, recommendations) while keeping DMs, Search, Subscriptions, Bookmarks, Jobs, and friend-sent links intact.

As your daily focus budget runs down, allowed feeds physically rot instead of crashing your tab:
- 🥬 Fresh (0–60%): Clean browsing with a draggable Scroll-to-Life pill ("Scrolled ~84m today · Qutub Minar: 73m").
- 🥀 Wilting (60–85%): Colour drains smoothly to greyscale.
- 🍌 Brown (85–100%): Gentle blur + a brief "are you sure?" pause between next actions (no broken snap-scroll).
- 🧟 Rotten (100%+): Big "Close tab" prompt + friendly Friction Gate (3-word mission, quick mental math, DSA flashcard, or 15s hold).

OTHER TOOLS VS. SCROLLROT
✓ Single-Permalink Mode: Watch one friend-sent video cleanly with autoplay & next-up recommendations stripped.
✓ Scroll Happy Hour: Schedule guilt-free guiltless breaks (e.g., Saturday 6–7 PM).
✓ Thermal Receipt Generator: Print a shareable dark or paper receipt of your minutes scrolled—or your hours reclaimed.
✓ Tone Dial: Pick Gentle Friend, Roast Me (default), Monk, or Hinglish—and between 1–4 AM, ScrollRot automatically softens to Gentle care lines.
✓ Accessibility Built-In: Low-vision mode (replaces blur with crisp borders), prefers-reduced-motion support, and keyboard/breath alternatives.

100% LOCAL-FIRST PRIVACY
Zero browsing data leaves your device. Nothing is ever sent to any server unless you explicitly generate a 24-hour Accountability Pact Link or tap share on a Receipt.

(Not a medical or diagnostic tool—just a friendly focus utility.)
```

---

## Single-Purpose & Permission Justifications (Reviewer Tab)

- **Single Purpose**: Helps users stay intentional on distracting websites by surgically stripping infinite-scroll feeds and tracking daily visual time budgets locally on-device.
- **`storage`**: Stores user toggles, daily counters, Happy Hour windows, and local Hall of Excuses in `chrome.storage.local`.
- **`alarms`**: Wakes the stateless MV3 service worker once per minute for 4:00 AM day boundaries and stale session cleanup.
- **`idle`**: Pauses active budget countdowns when the computer is idle/locked (unless actively watching video).
- **`host_permissions` (P0)**: Minimal access to the 3 primary short-video web surfaces so `document_start` CSS prevents flash-of-feed before paint.
- **`optional_host_permissions` + `scripting` (P1)**: Requested ONLY at runtime if the user explicitly toggles on secondary work/social feeds in Settings.
- **Privacy Policy URL**: Link directly to hosted copy of [`docs/privacy-policy.md`](../privacy-policy.md).

---

## 5 Crisp Store Screenshots (`1280x800` PNG, Zero Platform Logos)

> Frame every screenshot in a clean Neo-Brutalist `#111111` / `#FAF9F6` canvas with bold `#FAF9F6` callout badges. Never include real user DMs, real creator faces, or platform brand logos.

1. **Screenshot 1 — The Signature Hook (Progressive Rot + Shadow HUD)**
   - **Visual**: Side-by-side split of an original mock short-video card (`5s -> Fresh -> 85% Greyscale Brown`) with the compact `140px` -> `268px` HUD pill expanded: `"🥬 74% · ~84m today (Qutub Minar: 73m)"`.
   - **Headline**: `Feeds visibly rot as your budget runs out`
   - **Subhead**: `Works on social feeds without hard-blocking DMs or search`
2. **Screenshot 2 — Thermal Receipt Printing Moment**
   - **Visual**: ScrollRot Dashboard / Receipt Modal showing crisp dark & paper serrated Thermal Receipts (`#MyScrollReceipt`, Rank tier badge `Senior Reel Analyst`, `"If this continues: ~4.6 years (24h basis)"`).
   - **Headline**: `Print your doomscroll receipt in 1 click`
   - **Subhead**: `Share your scroll roast—or brag about reclaimed hours`
3. **Screenshot 3 — Surgical DOM Stripping (Before / After)**
   - **Visual**: Clean schematic UI mockup: `"Short-video feeds & Explore stripped -> Search, DMs & Single Friend Links kept open"`, plus 1-click popup toggles.
   - **Headline**: `Strip the feed. Keep the messages.`
   - **Subhead**: `Open friend-sent links in calm Single-Permalink Mode`
4. **Screenshot 4 — Friendly Friction Gate & Replace Suggestions**
   - **Visual**: Shadow-DOM Friction Gate modal asking `"What's the mission?"` with Intent tags (`DM 5m`, `Tutorial 10m`, `Just bored 3m`) and `"Replace, don't remove"` buttons (`Save for later`, `Walk 2 mins`).
   - **Headline**: `Friendly friction instead of rage-blocking`
   - **Subhead**: `100% local Hall of Excuses + Happy Hour scheduling`
5. **Screenshot 5 — Privacy & Accessibility Guarantee**
   - **Visual**: Dashboard Settings & Focus Heatmap showing GitHub-style clean-day grid, Tone Dial (`Gentle` / `Roast me` / `Monk` / `Hinglish`), Low-vision toggle, and `"Zero browsing data leaves your device"` badge.
   - **Headline**: `Zero accounts. 100% local-first.`
   - **Subhead**: `Accessibility built in + P1 sites optional at runtime`
