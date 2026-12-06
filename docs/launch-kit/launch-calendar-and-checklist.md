# ScrollRot Staggered Launch Timeline, Metrics & Launch-Day Checklist

**Current Date**: **December 6, 2026**
**Principle**: Stagger rollouts and avoid the **Dec 24 – Jan 1 dead zone**; catch New Year focus/detox momentum **Jan 4–7, 2027**.

---

## 1. Master Timeline (`2026-12-06` to `2027-01-07`)

| Window                                             | Milestone & Concrete Scope                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Gate Before Moving On                                                                                                              |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| **Dec 6 – Dec 13**                                 | **Extension Core Lockdown (P0)**: Verify IG Reels/Explore, YouTube Shorts/Home/Up Next, TikTok For You, Progressive UI Rot Engine, Intent & Excuse Gate, Shadow HUD Pill, Tone Dial + Hinglish. Record **25s hero demo** + **9:16 vertical cut** + export README GIF.                                                                                                                                                                                                                                                              | All unit + edge-matrix tests pass (`pnpm test`), `build` + `build:firefox` green, verified crisp 25s clip ending on receipt print. |
| **Dec 13 – Dec 20**                                | **Companion Web App + Unlisted Beta Submit**: Deploy `scrollrot.app` (`/`, `/r/[token]`, `/vs`, `/wrapped`, `/pact/[id]`, `/get`, `/uninstall`), configure Plausible/Umami + Upstash Redis TTL env vars, capture 5 compliant CWS screenshots, submit **Unlisted** extension to Chrome Web Store _(budget 2–4+ business days for CWS review)_.                                                                                                                                                                                      | Live `/api/og` verified on target domain, iOS Safari PNG export verified on real device, Unlisted CWS listing approved.            |
| **Dec 20 – Jan 3** _(Skip launching Dec 24–Jan 1)_ | **Private Beta & Creator Seeding (30–100 users)**: Distribute Unlisted CWS link to 30–100 beta testers + 10–20 seeded creators. Ship fast selector hotfixes for any layout drift, monitor `?cohort=48h` uninstall reasons on `/uninstall`, collect real Receipts & testimonials. Turn on P1 optional sites (`x.com`, `reddit.com`/`old.reddit`, `linkedin.com`, `facebook.com`) behind flags cleanly.                                                                                                                              | 48h uninstall rate stabilized, broken selectors patched, 5+ verified creator/beta receipt assets ready.                            |
| **Jan 4 – Jan 7** _(Staggered Public Launch)_      | **Day 1 (Mon Jan 4)**: Flip CWS from `Unlisted` -> `Public`. Publish `Show HN` + Open-Source GitHub announcement.<br>**Day 2 (Tue Jan 5)**: Product Hunt launch (12:01 AM PST) + creator seeding wave on X (`#MyScrollReceipt` clip + link in reply).<br>**Day 3 (Wed Jan 6)**: LinkedIn ("Reclaimed hours" + "I replaced my LinkedIn feed" angle) + `r/chrome_extensions` / `r/productivity`.<br>**Day 4 (Thu Jan 7)**: Vertical 9:16 cuts (IG Reels, YT Shorts) + Reddit `r/browsers` + Sunday Weekly Receipt teaser for Jan 10. | Zero critical incidents, live response SLA < 30 mins per platform window.                                                          |

---

## 2. North-Star & Health Metrics

| Metric                               | Source (Privacy-Preserving)                                                           | Launch Target                              | Watch / Trigger Action                                                                        |
| ------------------------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------- |
| **Receipt Share / Download Rate**    | Plausible / Umami (`receipt_png_downloaded` + `receipt_shared` / `receipt_generated`) | **>= 25%** of web builders export or share | If `< 15%`, inspect iOS Safari export fallback & simplify 9:16 CTA copy.                      |
| **Onboarding Completion**            | Opt-in web funnel (`onboarding_completed`) & local welcome flow checks                | **>= 75%** reach Step 4                    | Trim steps or improve live Debug Rot Scrubber speed if drop-off spikes.                       |
| **Day-7 Retention**                  | Chrome Web Store Developer Dashboard active weekly users vs installs                  | **>= 35%** D7 active                       | Check tone escalation—users disabling strict mode -> tune default gentle copy.                |
| **48-Hour Uninstall Rate & Reasons** | CWS uninstall curve + `scrollrot.app/uninstall?cohort=48h` (`uninstall_feedback`)     | **< 20%** within 48h                       | If `"Broke a site"` > 15%, prioritize `selectors.json` hotfix PR immediately.                 |
| **Chrome Web Store Rating**          | Chrome Web Store public listing reviews                                               | **>= 4.6 ★**                               | Keep opt-in auto-pause OFF by default; respond quickly to any review mentioning false blocks. |

---

## 3. Launch-Day Tactical Checklist

- [ ] **T-12h**: Verify `https://scrollrot.app/api/health` returns `200`, `UPSTASH_REDIS_REST_URL` & `TOKEN` active in prod (24h Pact TTL test round-trip passes), `/api/og?t=demo` returns crisp PNG under 500ms.
- [ ] **T-2h**: Confirm Chrome Web Store visibility changed from `Unlisted` -> `Public` and Firefox AMO listing live on `/get`.
- [ ] **T-0**: Publish single channel for today's staggered slot (never spam two high-attention feeds simultaneously). Put URL cleanly in first X/LinkedIn reply as specified in playbook.
- [ ] **T+15m**: Smoke-test from clean mobile Safari/Chrome in incognito: open `/`, scroll 5s `Try the Rot`, tap `/r/demo` -> Download 9:16 PNG, test `/vs`, test `/wrapped`.
- [ ] **T+1h – T+4h**: Reply candidly to every technical question on HN/Reddit (especially selector trade-offs, local-first guarantee, and accessibility choices).
- [ ] **T+24h**: Review Plausible/Umami funnel + `cohort=48h` uninstall reasons + GitHub Issues before triggering Day 2's next staggered platform wave.
