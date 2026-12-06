# Contributing to ScrollRot

Thank you for helping keep ScrollRot fast, polite, local-first, and resilient to social platform DOM changes!

## Fixing Broken Selectors (5-Minute Guide)

Social platforms frequently update obfuscated CSS class names and A/B test new layouts. Most selector fixes require editing **only** [`apps/extension/lib/selectors.json`](apps/extension/lib/selectors.json) (plus [`apps/extension/lib/blocker.ts`](apps/extension/lib/blocker.ts) or [`apps/extension/lib/urlRules.ts`](apps/extension/lib/urlRules.ts) when routes change).

### Strict Selector Rules (Required for PR Approval)

1. **NEVER use obfuscated class names** (e.g., `.x1lliihq`, `.css-1dbjc4n`). They break on every deploy and vary across A/B buckets.
2. **NEVER rely on localized `aria-label` strings** (e.g., `[aria-label="Home"]` or `[aria-label="Shorts"]`). They fail immediately in Hindi, Spanish, Arabic, Japanese, etc.
3. **DO target structural markup, `href` patterns, and semantic attributes**:
   - `a[href^='/shorts']`, `a[href*='/reel/']`, `a[href='/r/popular']`
   - Custom elements & semantic roles (`ytd-reel-shelf-renderer`, `shreddit-feed`, `main[role='main']`, `[role='tablist']`)
   - Explicit test/structural attributes (`[data-testid='trend']`, `[data-e2e='recommend-list-item-container']`, `html[data-sr-route='home']`)
4. **Preserve Utility**: Never block DMs, Search, Profiles, Jobs, Bookmarks, or Single-Permalink links (`singlePermalinkMode`).
5. **Do Not Auto-Click Tabs**: On platforms like X (`"For You"` vs `"Following"`), hide the algorithmic trap cleanly without issuing synthetic `.click()` calls that hijack user state.

### Workflow to Submit a Selector Fix

1. **Identify the DOM element** in DevTools on the broken site and inspect its enclosing semantic parent (`ytd-rich-section-renderer`, `main[role='main']`, `[data-testid=...]`, or `href`).
2. **Add the fallback selector** as an additional entry in the appropriate array inside [`apps/extension/lib/selectors.json`](apps/extension/lib/selectors.json) rather than deleting older working selectors (older selectors preserve coverage across rolled-back A/B cohorts).
3. **Add or update a regression fixture test** in:
   - [`apps/extension/lib/__tests__/blocker.test.ts`](apps/extension/lib/__tests__/blocker.test.ts) (P0 sites & multi-locale DOM fixtures)
   - [`apps/extension/lib/__tests__/p1Sites.test.ts`](apps/extension/lib/__tests__/p1Sites.test.ts) (X, Reddit/`old.reddit`, LinkedIn, Facebook Reels)
4. **Verify locally before opening your PR**:

```bash
pnpm install
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

## Privacy & Ethics Bar for All PRs

- **Zero background network calls**: All telemetry, budgets, and excuses stay strictly in `chrome.storage.local` unless explicitly initiated by a user action (Pact creation or Receipt link).
- **Zero medical claims**: Keep copy playful, supportive, and grounded. Never add addiction/diagnostic claims.
- **No bypasses of user intent without opt-in**: Keep video auto-pause/slowdown off by default and include reduced-motion / low-vision accessibility support for visual changes.
