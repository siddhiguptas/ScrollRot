# Demo Video Shot List (25s Hero Cut + 9:16 Vertical Cut)

**Core Rule**: Zero long talking-head intros. Open straight into motion, end on the **Thermal Receipt printing animation + mechanical printer sound** (the single most screen-recordable viral frame).

---

## Asset 1: 25-Second Hero Cut (`1920x1080` 16:9, 60fps -> X, HN/LinkedIn/PH, README GIF)

Use **Dashboard -> Onboarding / Debug Rot Scrubber** (or live YouTube Shorts with an ordinary original/Creative Commons landscape clip; blur distracting thumbnails if recording live!).

| Timecode                     | Visual Action                                                                                                                                                                                                                                                        | On-Screen Text / Audio Cue                                                                                                                                        |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **0:00 – 0:04**              | Browser opens a Shorts feed; bottom-right ScrollRot HUD Pill starts glowing **`🥬 18% · ~12m`**. Quick crisp swipe/scroll through 2 short clips cleanly.                                                                                                             | Caption top: _"Don't hard-block sites."_ Crisp UI pop.                                                                                                            |
| **0:04 – 0:10**              | Scrub budget / cross **65% -> 82%** (`Wilting 🥀`). Colours visibly drain smoothly to monochrome black-and-white as HUD pill bounces and ticks **`~84m (Qutub Minar: 73m)`**.                                                                                        | Caption: _"Watch your feed physically lose colour."_ Subtle low-hum / fade cue.                                                                                   |
| **0:10 – 0:16**              | Hit **92%** (`Brown 🍌`) -> **100%** (`Rotten 🧟`). Screen blurs (`1.8px`), navigation beat hesitates (`"Are you sure?"`), and dark Neo-Brutalist card slides in with big `"Close tab"` + `"Need 5 more?"`.                                                          | Caption: _"Scroll gets heavy. Never breaks snap-scroll."_                                                                                                         |
| **0:16 – 0:23** _(THE STAR)_ | Cursor clicks `"Close tab"` -> Toolbar Popup / Dashboard opens -> taps red **`Print My Receipt`** button. **Thermal receipt prints smoothly out with serrated top/bottom + crisp mechanical printer buzz (`soundEnabled: true`)** + optional reverse-confetti burst! | Sound: Authentic thermal printer burst (`sr-animate-print`). Receipt displays `@handle`, `94m scrolled (~4.6 yrs if this continues)`, Rank `Senior Reel Analyst`. |
| **0:23 – 0:25**              | Crisp end card switches between Dark & Paper Receipt PNGs (`9:16` Story card preview). Bottom watermark: `scrollrot.app — Break the loop (No account needed)`.                                                                                                       | End beat: Beat drop / clean chime.                                                                                                                                |

---

## Asset 2: 18-Second Vertical Cut (`1080x1920` 9:16 -> IG Reels, YouTube Shorts, TikTok, WhatsApp Status)

Mobile viewers scroll fast; make captions bold JetBrains Mono at top-third (above platform caption chrome).

| Timecode        | Frame Content                                                                                                                                                             | Hook Overlay                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| **0:00 – 0:03** | Split screen / mobile web preview of **`Try the Rot`** at `scrollrot.app`. Thumb swipes fake feed card.                                                                   | `"Wait what happens if you scroll this for 5 seconds 💀"` |
| **0:03 – 0:09** | Feed drains to B&W (`78%`), lags (`94%`), flashes live Scroll-to-Life receipt overlay.                                                                                    | `"It doesn't block you. It ROTS."`                        |
| **0:09 – 0:16** | Full-bleed serrated **Thermal Receipt printing animation** + mechanical print sound (`89 min Reels -> Qutub Minar: 73m`). Toggle `Roast` -> `Reclaimed` positive receipt. | `"Built a Doomscroll Receipt Printer 🧾"`                 |
| **0:16 – 0:18** | Quick tap on **`scrollrot.app/r/demo`** (shows iOS PNG Save / Share Sheet popping up).                                                                                    | `"Make yours in 10s -> scrollrot.app"`                    |

---

## Recording & README GIF Pipeline

1. **Screen Record**: OBS / Screen Studio at `1920x1080 @ 60fps` on crisp `125%` browser zoom so HUD text (`140px -> 268px`) is legible on Twitter/X feeds even unexpanded.
2. **Audio**: Toggle **Sound ON** in ScrollRot Dashboard -> Settings for the recording so `playThermalPrintSound` + `playCleanDayChime` trigger live!
3. **Export Loopable README GIF** (`<= 5 MB`, `960px` wide):
   ```bash
   ffmpeg -i scrollrot-hero-25s.mp4 -vf "fps=15,scale=960:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse" -loop 0 docs/launch-kit/media/scrollrot-demo.gif
   ```
4. **Thumbnails**: Grab frame `0:20` (mid-print thermal receipt) as X/LinkedIn poster frame and frame `0:08` (mid-gray drain + HUD) for HN/Product Hunt gallery.
