import { useEffect, useState } from "preact/hooks";
import {
  buildReceiptData,
  formatEverydayComparison,
  formatTechComparison,
  pixelsToMetres,
  type ScrollRotStorageV1,
  type SiteRuleConfig,
  type ToneMode,
} from "@scrollrot/shared";
import { browser } from "wxt/browser";
import { Modal, PactConsentPanel, Pill, Receipt, ToneDial } from "../../components/index.js";
import { computeRotState } from "../../lib/rotEngine.js";
import { playThermalPrintSound } from "../../lib/sound.js";
import { ScrollRotStorage } from "../../lib/storage.js";
import { getTodayKey } from "../../lib/time.js";

const storage = new ScrollRotStorage();

type QuickRuleField = "blockReels" | "blockExplore" | "blockShorts" | "blockHome";

interface QuickSiteToggle {
  site: string;
  field: QuickRuleField;
  label: string;
}

const QUICK_TOGGLES: readonly QuickSiteToggle[] = [
  { site: "instagram.com", field: "blockReels", label: "IG: Hide Reels" },
  { site: "instagram.com", field: "blockExplore", label: "IG: Hide Explore" },
  { site: "youtube.com", field: "blockShorts", label: "YT: Hide Shorts" },
  { site: "youtube.com", field: "blockHome", label: "YT: Hide Home" },
  { site: "tiktok.com", field: "blockHome", label: "TikTok: Hide For You" },
];

export function App() {
  const [state, setState] = useState<ScrollRotStorageV1 | null>(null);
  const [incognitoAllowed, setIncognitoAllowed] = useState<boolean>(true);
  const [receiptOpen, setReceiptOpen] = useState<boolean>(false);
  const [pactOpen, setPactOpen] = useState<boolean>(false);
  const [pactToast, setPactToast] = useState<string | null>(null);

  useEffect(() => {
    void storage.load().then(setState);
    void browser.extension
      .isAllowedIncognitoAccess()
      .then(setIncognitoAllowed)
      .catch(() => setIncognitoAllowed(true));
  }, []);

  const dayKey = getTodayKey();
  const todayStats = state?.dailyStats[dayKey];
  const totalSeconds = Object.values(todayStats?.secondsBySite ?? {}).reduce(
    (sum, s) => sum + s,
    0,
  );
  const mins = Math.round(totalSeconds / 60);
  const approxMetres = pixelsToMetres(todayStats?.scrollPixels ?? 0);
  const itemsAdvanced = todayStats?.itemsAdvanced ?? 0;

  const liveRot = state
    ? computeRotState({
        rotDebtMs: todayStats?.rotDebtMs ?? 0,
        dailyBudgetMins: state.settings.sharedDailyBudgetMins,
        extensionsGranted: todayStats?.extensionsGranted ?? 0,
        ...(todayStats?.extensionBonusMs !== undefined
          ? { extensionBonusMs: todayStats.extensionBonusMs }
          : {}),
        surfaceType: "short-form",
        settings: state.settings,
      })
    : null;

  const comparison =
    state?.settings.mode === "tech"
      ? formatTechComparison(mins)
      : formatEverydayComparison(approxMetres, state?.settings.landmarkPack ?? "auto");

  const receiptData = buildReceiptData({
    handle: "you",
    dayKey,
    apps: Object.entries(todayStats?.secondsBySite ?? {}).map(([site, secs]) => ({
      site,
      label: site.replace(".com", ""),
      minutes: Math.round(secs / 60),
      metres: Math.round(approxMetres * (secs / Math.max(1, totalSeconds)) * 10) / 10,
    })),
    remainingLifeYears: state?.settings.remainingLifeYears ?? 55,
    ...(state?.hallOfExcuses[state.hallOfExcuses.length - 1]?.text
      ? { topExcuse: state.hallOfExcuses[state.hallOfExcuses.length - 1]!.text }
      : {}),
  });

  const toggleRule = (site: string, field: QuickRuleField) => {
    void storage
      .update(
        (draft) => {
          const cfg: SiteRuleConfig | undefined = draft.settings.sites[site];
          if (cfg) cfg[field] = !cfg[field];
        },
        { immediate: true },
      )
      .then(setState);
  };

  const updateTone = (tone: ToneMode) => {
    void storage
      .update(
        (draft) => {
          draft.settings.tone = tone;
        },
        { immediate: true },
      )
      .then(setState);
  };

  const updateHinglish = (hinglish: boolean) => {
    void storage
      .update(
        (draft) => {
          draft.settings.hinglish = hinglish;
        },
        { immediate: true },
      )
      .then(setState);
  };

  return (
    <main class="w-[360px] min-h-[480px] bg-[#111111] text-[#FAF9F6] p-3.5 flex flex-col justify-between border-2 border-[#FAF9F6] font-sans">
      <div class="space-y-2.5">
        <header class="flex items-center justify-between border-b border-dashed border-zinc-700 pb-2.5">
          <div>
            <p class="font-mono text-[10px] uppercase tracking-widest text-zinc-400">
              ScrollRot · {dayKey}
            </p>
            <div class="mt-1">
              <Pill
                stage={liveRot?.stage ?? "fresh"}
                percent={liveRot?.percent ?? 0}
                metres={approxMetres}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              void browser.tabs.create({ url: browser.runtime.getURL("/dashboard.html") });
            }}
            class="rounded border border-zinc-600 px-2 py-1 font-mono text-[11px] hover:border-[#FAF9F6] cursor-pointer"
          >
            Dashboard
          </button>
        </header>

        {!incognitoAllowed && (
          <aside class="rounded border border-[#FF3B30] bg-zinc-900 px-2.5 py-1.5 text-[11px] text-zinc-200">
            Enable &ldquo;Allow in Incognito&rdquo; in browser settings to close the private-tab
            loophole.
          </aside>
        )}

        {state && !state.onboardingCompleted && (
          <button
            type="button"
            onClick={() => {
              void browser.tabs.create({ url: browser.runtime.getURL("/onboarding.html") });
            }}
            class="w-full rounded border border-emerald-500 bg-emerald-950/60 px-2.5 py-1.5 text-left text-[11px] text-emerald-200 cursor-pointer"
          >
            Finish 60-second setup &amp; live rot preview →
          </button>
        )}

        <section class="rounded-md border-2 border-[#FAF9F6] bg-[#FAF9F6] p-2.5 text-[#111111]">
          <div class="flex items-baseline justify-between font-mono text-[11px]">
            <span class="font-bold uppercase text-zinc-700">Today</span>
            <span class="font-bold tabular-nums">
              {itemsAdvanced} items · ~{approxMetres}m
            </span>
          </div>
          <p class="font-mono text-lg font-bold mt-0.5 tabular-nums">{mins} min scrolled</p>
          <p class="text-[11px] text-zinc-800 mt-0.5 leading-snug">{comparison}</p>
        </section>

        <section class="space-y-1">
          <p class="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
            Quick Feed Hiders
          </p>
          <div class="grid grid-cols-2 gap-1">
            {QUICK_TOGGLES.map((item) => {
              const checked = Boolean(state?.settings.sites[item.site]?.[item.field]);
              return (
                <button
                  key={`${item.site}-${item.field}`}
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  onClick={() => toggleRule(item.site, item.field)}
                  class={`flex items-center justify-between rounded border px-2 py-1 text-[11px] cursor-pointer ${
                    checked
                      ? "border-[#FAF9F6] bg-zinc-900 text-[#FAF9F6]"
                      : "border-zinc-800 bg-zinc-950 text-zinc-400"
                  }`}
                >
                  <span class="truncate">{item.label}</span>
                  <span class="font-mono text-[10px] font-bold">{checked ? "ON" : "OFF"}</span>
                </button>
              );
            })}
          </div>
        </section>

        <section class="space-y-1">
          <p class="font-mono text-[10px] uppercase tracking-wider text-zinc-400">Tone Dial</p>
          <ToneDial
            compact
            tone={state?.settings.tone ?? "roast"}
            hinglish={Boolean(state?.settings.hinglish)}
            onToneChange={updateTone}
            onHinglishChange={updateHinglish}
          />
        </section>
      </div>

      <footer class="mt-3 space-y-1.5">
        {pactToast && (
          <p role="status" class="text-[11px] font-mono text-emerald-400">
            {pactToast}
          </p>
        )}
        <div class="flex gap-2">
          <button
            type="button"
            onClick={() => {
              playThermalPrintSound(Boolean(state?.settings.soundEnabled));
              setReceiptOpen(true);
            }}
            class="flex-1 rounded border-2 border-[#FAF9F6] bg-[#B91C1C] px-3 py-2 font-mono text-xs font-bold text-white cursor-pointer"
          >
            Print My Receipt
          </button>
          <button
            type="button"
            onClick={() => setPactOpen(true)}
            class="rounded border-2 border-[#FAF9F6] bg-zinc-900 px-3 py-2 font-mono text-xs font-bold text-[#FAF9F6] cursor-pointer"
          >
            {state?.activePact && !state.activePact.broken && !state.activePact.forfeited
              ? "Pact Live"
              : "Focus Pact"}
          </button>
        </div>
      </footer>

      <Modal open={pactOpen} title="Focus Pact With Friends" onClose={() => setPactOpen(false)}>
        <PactConsentPanel
          compact
          activePact={state?.activePact ?? null}
          groupPactsEnabled={state?.settings.featureFlags.groupPacts !== false}
          onUpdated={(next) => {
            setState((prev) => (prev ? { ...prev, activePact: next } : prev));
            if (next) {
              setPactToast(
                next.forfeited ? "Pact forfeited honestly." : "Focus Pact armed. Stay off feeds!",
              );
            }
          }}
        />
      </Modal>

      <Modal open={receiptOpen} title="Your Thermal Receipt" onClose={() => setReceiptOpen(false)}>
        <div class="flex flex-col items-center gap-3">
          <Receipt
            data={receiptData}
            stage={liveRot?.stage ?? "fresh"}
            basis={state?.settings.lifetimeBasis ?? "24h"}
            variant="dark"
            printing
            cleanDay={
              mins <= (state?.settings.sharedDailyBudgetMins ?? 45) &&
              (todayStats?.extensionsGranted ?? 0) === 0
            }
          />
          <button
            type="button"
            onClick={() => {
              void browser.tabs.create({ url: browser.runtime.getURL("/dashboard.html") });
            }}
            class="w-full rounded border border-zinc-600 py-2 font-mono text-xs cursor-pointer hover:border-[#FAF9F6]"
          >
            Open Dashboard &amp; Save Image
          </button>
        </div>
      </Modal>
    </main>
  );
}
