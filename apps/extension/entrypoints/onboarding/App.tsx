import { useEffect, useState } from "preact/hooks";
import type { ScrollRotStorageV1, ToneMode } from "@scrollrot/shared";
import { browser } from "wxt/browser";
import { Card, Pill, RottySvg, Toggle, ToneDial } from "../../components/index.js";
import { computeRotState } from "../../lib/rotEngine.js";
import { playCleanDayChime } from "../../lib/sound.js";
import { ScrollRotStorage } from "../../lib/storage.js";

const storage = new ScrollRotStorage();

export function App() {
  const [state, setState] = useState<ScrollRotStorageV1 | null>(null);
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [previewPct, setPreviewPct] = useState<number>(72);
  const [incognitoAllowed, setIncognitoAllowed] = useState<boolean>(false);
  const [happyHourChecked, setHappyHourChecked] = useState<boolean>(true);
  const [done, setDone] = useState<boolean>(false);

  useEffect(() => {
    void storage.load().then(setState);
    void browser.extension
      .isAllowedIncognitoAccess()
      .then(setIncognitoAllowed)
      .catch(() => setIncognitoAllowed(false));
  }, []);

  const previewRot = state
    ? computeRotState({
        rotDebtMs: 0,
        dailyBudgetMins: state.settings.sharedDailyBudgetMins,
        extensionsGranted: 0,
        surfaceType: "short-form",
        settings: { ...state.settings, debugRotPercentOverride: previewPct },
      })
    : null;

  const mutate = (fn: (draft: ScrollRotStorageV1) => void) => {
    void storage
      .update(
        (draft) => {
          fn(draft);
        },
        { immediate: true },
      )
      .then(setState);
  };

  const finishOnboarding = () => {
    mutate((d) => {
      d.onboardingCompleted = true;
      if (happyHourChecked && d.settings.happyHour.length === 0) {
        d.settings.happyHour.push({
          id: "hh-weekend",
          label: "Saturday 6–7 PM",
          startHour: 18,
          startMinute: 0,
          endHour: 19,
          endMinute: 0,
          daysOfWeek: [6],
          enabled: true,
        });
      }
    });
    playCleanDayChime(Boolean(state?.settings.soundEnabled));
    setDone(true);
  };

  return (
    <main class="min-h-screen bg-[#111111] text-[#FAF9F6] p-6 font-sans flex items-center justify-center">
      <div class="w-full max-w-2xl space-y-5">
        <header class="flex items-center justify-between">
          <div>
            <p class="font-mono text-xs uppercase tracking-widest text-zinc-400">
              60-Second Setup · Step {step}/4
            </p>
            <h1 class="text-2xl font-bold mt-1">Welcome to ScrollRot 🍌</h1>
          </div>
          <Pill stage={previewRot?.stage ?? "fresh"} percent={previewPct} />
        </header>

        {done ? (
          <Card className="space-y-4 text-center py-8">
            <div class="text-3xl sr-confetti-rise" aria-hidden="true">
              🌱 ✨ 🍌
            </div>
            <h2 class="text-xl font-bold">You&apos;re locked and ready.</h2>
            <p class="text-sm text-zinc-300 max-w-md mx-auto">
              ScrollRot stays completely private on your device. Open Instagram, YouTube, or TikTok
              to see your feed hiders and live timer in action.
            </p>
            <button
              type="button"
              onClick={() => {
                void browser.tabs.create({ url: browser.runtime.getURL("/dashboard.html") });
              }}
              class="rounded border-2 border-[#FAF9F6] bg-[#B91C1C] px-5 py-2.5 font-mono text-xs font-bold text-white cursor-pointer"
            >
              Open Dashboard
            </button>
          </Card>
        ) : (
          <Card className="space-y-5">
            {step === 1 && (
              <div class="space-y-3">
                <h2 class="font-mono text-lg font-bold">
                  1. Pick what to hide (keep DMs &amp; Search)
                </h2>
                <Toggle
                  label="Instagram — Hide Reels & Explore"
                  description="Messages, profiles, and single links from friends stay open."
                  checked={Boolean(state?.settings.sites["instagram.com"]?.blockReels)}
                  onChange={(v) =>
                    mutate((d) => {
                      const ig = d.settings.sites["instagram.com"];
                      if (ig) {
                        ig.blockReels = v;
                        ig.blockExplore = v;
                      }
                    })
                  }
                />
                <Toggle
                  label="YouTube — Open Shorts as Normal Videos & Hide Up Next"
                  description="Search, Subscriptions, and lectures stay easy to reach."
                  checked={Boolean(state?.settings.sites["youtube.com"]?.blockShorts)}
                  onChange={(v) =>
                    mutate((d) => {
                      const yt = d.settings.sites["youtube.com"];
                      if (yt) yt.blockShorts = v;
                    })
                  }
                />
                <Toggle
                  label="TikTok — Hide For You Feed"
                  description="Search, profiles, and shared video links stay open."
                  checked={Boolean(state?.settings.sites["tiktok.com"]?.blockHome)}
                  onChange={(v) =>
                    mutate((d) => {
                      const tt = d.settings.sites["tiktok.com"];
                      if (tt) tt.blockHome = v;
                    })
                  }
                />
              </div>
            )}

            {step === 2 && (
              <div class="space-y-3">
                <h2 class="font-mono text-lg font-bold">2. Pick your personality</h2>
                <p class="text-xs text-zinc-300">
                  We roast the algorithm, never you — and automatically switch to gentle care after
                  1 AM.
                </p>
                <ToneDial
                  tone={state?.settings.tone ?? "roast"}
                  hinglish={Boolean(state?.settings.hinglish)}
                  onToneChange={(t: ToneMode) =>
                    mutate((d) => {
                      d.settings.tone = t;
                    })
                  }
                  onHinglishChange={(h) =>
                    mutate((d) => {
                      d.settings.hinglish = h;
                    })
                  }
                />
              </div>
            )}

            {step === 3 && (
              <div class="space-y-4">
                <h2 class="font-mono text-lg font-bold">3. Budget + Live Rot Preview</h2>
                <div class="flex flex-wrap gap-2">
                  {[15, 30, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() =>
                        mutate((d) => {
                          d.settings.sharedDailyBudgetMins = mins;
                        })
                      }
                      class={`rounded border px-3 py-1.5 font-mono text-xs cursor-pointer ${
                        state?.settings.sharedDailyBudgetMins === mins
                          ? "bg-[#FAF9F6] text-[#111111] border-[#FAF9F6] font-bold"
                          : "bg-zinc-900 border-zinc-700"
                      }`}
                    >
                      {mins} min/day
                    </button>
                  ))}
                </div>

                <label class="flex items-center gap-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={happyHourChecked}
                    onChange={(e) => setHappyHourChecked((e.target as HTMLInputElement).checked)}
                    class="accent-[#FF3B30]"
                  />
                  <span>Enable Saturday 6–7 PM guilt-free Happy Hour (recommended)</span>
                </label>

                <div class="rounded-lg border-2 border-zinc-700 p-4 space-y-3 bg-zinc-950">
                  <div class="flex items-center justify-between text-xs font-mono">
                    <span>Drag to preview rot: {previewPct}%</span>
                    <span>{previewRot?.visual.nonColorCue.badgeText}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={110}
                    value={previewPct}
                    aria-label="Live rot preview slider"
                    onInput={(e) => setPreviewPct(Number((e.target as HTMLInputElement).value))}
                    class="w-full accent-[#FF3B30]"
                  />
                  <div
                    class="rounded border-2 border-[#FAF9F6] bg-[#FAF9F6] p-4 text-[#111111] flex items-center justify-between transition-all"
                    style={{
                      filter: `grayscale(${previewRot?.visual.grayscalePercent ?? 0}%) blur(${
                        previewRot?.visual.blurPx ?? 0
                      }px)`,
                    }}
                  >
                    <div>
                      <p class="font-mono text-[10px] uppercase text-zinc-600">Sample Feed Card</p>
                      <p class="font-bold text-sm mt-0.5">
                        &ldquo;Top 10 Pasta Recipes You Won&apos;t Cook&rdquo;
                      </p>
                    </div>
                    <RottySvg stage={previewRot?.stage ?? "fresh"} size={36} />
                  </div>
                </div>
              </div>
            )}

            {step === 4 && (
              <div class="space-y-3">
                <h2 class="font-mono text-lg font-bold">4. Close the Incognito loophole</h2>
                <p class="text-sm text-zinc-300">
                  Status:{" "}
                  <strong class="font-mono">
                    {incognitoAllowed ? "Allowed in Incognito ✓" : "Off in Incognito (default)"}
                  </strong>
                </p>
                {!incognitoAllowed && (
                  <p class="text-xs text-zinc-400">
                    Open your browser&apos;s Extensions page, click <strong>Details</strong> on
                    ScrollRot, and toggle <strong>Allow in Incognito</strong> so private windows
                    don&apos;t become a quick bypass.
                  </p>
                )}
                <p class="text-xs text-zinc-400 pt-2">
                  Privacy promise: Your browsing history and excuses never leave your computer.
                </p>
              </div>
            )}

            <div class="flex justify-between pt-3 border-t border-zinc-800">
              <button
                type="button"
                disabled={step === 1}
                onClick={() => setStep((s) => Math.max(1, s - 1) as 1 | 2 | 3 | 4)}
                class="rounded border border-zinc-700 px-4 py-2 font-mono text-xs disabled:opacity-40 cursor-pointer"
              >
                Back
              </button>
              {step < 4 ? (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(4, s + 1) as 1 | 2 | 3 | 4)}
                  class="rounded bg-[#FAF9F6] px-4 py-2 font-mono text-xs font-bold text-[#111111] cursor-pointer"
                >
                  Next →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={finishOnboarding}
                  class="rounded bg-[#FF3B30] px-5 py-2 font-mono text-xs font-bold text-white cursor-pointer"
                >
                  Finish Setup
                </button>
              )}
            </div>
          </Card>
        )}
      </div>
    </main>
  );
}
