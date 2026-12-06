# Web App Launch, Lighthouse & Vercel Checklist

## 1. Architecture & Performance Guarantees

- **Zero Database for Receipts**: `/r/[token]` and `/vs?a=...&b=...` encode all receipt state into URL path/query tokens (max ~250 bytes).
- **Edge OG Caching**: `/api/og` runs on the Edge runtime with `Cache-Control: public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800` and renders only whitelisted numeric/rank/sanitized-handle fields (free-text excuses are stripped from public OG previews).
- **Static Landing & Get Pages**: `/` and `/get` export `dynamic = "force-static"` with CSS-only animated cards (zero real video assets) for fast low-end Android / 3G loads.
- **iOS Safari PNG Export**: `exportReceiptPng` awaits `document.fonts.ready`, performs a double `toPng` pass to avoid iOS Safari's blank first render, and falls back deterministically to `<canvas>` 2D drawing if serialization fails.

## 2. Lighthouse Audit Checklist (Target Scores before Public Launch)

Run against production build (`pnpm --filter @scrollrot/web start` or Vercel preview):

| Route                       | Performance Target | Accessibility Target | Best Practices | SEO |
| --------------------------- | ------------------ | -------------------- | -------------- | --- |
| `/` ("Try the Rot")         | >= 95              | 100                  | 100            | 100 |
| `/r/demo` (Receipt Builder) | >= 90              | 100                  | 100            | 100 |
| `/vs` (Receipt vs Friend)   | >= 95              | 100                  | 100            | 100 |
| `/get` (Smart Install / QR) | >= 95              | 100                  | 100            | 100 |

### Verification Commands

```bash
pnpm --filter @scrollrot/web build
pnpm --filter @scrollrot/web start
# Then run Chrome DevTools Lighthouse or:
# npx lighthouse http://localhost:3000 --only-categories=performance,accessibility,best-practices,seo
```

## 3. Hosting & Plan Terms Note

- **Vercel Terms Check**: Before adding any paid tier, sponsorships, or monetization links on `scrollrot.app`, verify current Vercel Hobby vs. Pro commercial-use terms (or deploy static routes + edge OG on a plan matching your monetization status).
- **Web Analytics Only**: Optional Plausible/Umami script on `apps/web` tracks aggregate funnel metrics (`try_rot_completed`, `receipt_generated`, `receipt_png_downloaded`, `receipt_shared`, `get_clicked`); zero analytics or cookies live inside the browser extension.
