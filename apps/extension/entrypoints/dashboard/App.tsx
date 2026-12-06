import { useEffect, useState } from "preact/hooks";
import {
  buildReceiptData,
  buildWeeklySummary,
  buildYearlyWrapped,
  createDefaultSiteConfig,
  encodeReceiptToken,
  getCuratedExcuseOfDay,
  getDayKey,
  pixelsToMetres,
  type FeatureFlags,
  type LandmarkPack,
  type LifetimeBasis,
  type MessageStage,
  type ScrollRotStorageV1,
  type ToneMode,
} from "@scrollrot/shared";
import { browser } from "wxt/browser";
import {
  Card,
  Heatmap,
  PactConsentPanel,
  Pill,
  Receipt,
  RottySvg,
  Toggle,
  ToneDial,
} from "../../components/index.js";
import { summarizeHallOfExcuses } from "../../lib/gate.js";
import {
  interpolateMessage,
  listMessagesForPreview,
  resolveEffectiveTone,
} from "../../lib/messages.js";
import { detectBuiltInAiAvailability, generateOnDeviceExcuseRoast } from "../../lib/onDeviceAi.js";
import {
  P1_SITE_CATALOG,
  getGrantedP1SitesStatus,
  requestP1SitePermission,
} from "../../lib/p1Permissions.js";
import { computeRotState } from "../../lib/rotEngine.js";
import type { P1BlockerSite } from "../../lib/selectorHealth.js";
import { playCleanDayChime, playThermalPrintSound } from "../../lib/sound.js";
import { ScrollRotStorage } from "../../lib/storage.js";
import { getTodayKey } from "../../lib/time.js";

const storage = new ScrollRotStorage();

type DashboardTab = "overview" | "pact" | "excuses" | "rules" | "messages" | "settings";

const PREVIEW_STAGES: ReadonlyArray<{ id: MessageStage; label: string }> = [
  { id: "checkin", label: "Check-in (5–10m)" },
  { id: "mid", label: "Mid-session (20–60m)" },
  { id: "wilting", label: "Wilting (60–85%)" },
  { id: "brown", label: "Brown (85–100%)" },
  { id: "rotten", label: "Rotten (100%+)" },
  { id: "compost", label: "Compost (Overrides)" },
  { id: "positive", label: "Positive / Reclaimed" },
  { id: "excuse_prompt", label: "Excuse Gate" },
  { id: "special", label: "Special Situations" },
];

export function App() {
  const [state, setState] = useState<ScrollRotStorageV1 | null>(null);
  const [tab, setTab] = useState<DashboardTab>("overview");
  const [receiptVariant, setReceiptVariant] = useState<"dark" | "paper">("dark");
  const [printKey, setPrintKey] = useState<number>(1);
  const [newPattern, setNewPattern] = useState<string>("");
  const [confirmReset, setConfirmReset] = useState<boolean>(false);

  // Message preview state
  const [previewStage, setPreviewStage] = useState<MessageStage>("checkin");
  const [previewTone, setPreviewTone] = useState<ToneMode>("roast");
  const [previewHinglish, setPreviewHinglish] = useState<boolean>(false);
  const [simulateLateNight, setSimulateLateNight] = useState<boolean>(false);
  const [lineIndex, setLineIndex] = useState<number>(0);

  // P1 permissions + P2 on-device AI state
  const [p1Granted, setP1Granted] = useState<Record<P1BlockerSite, boolean>>({
    "x.com": false,
    "reddit.com": false,
    "linkedin.com": false,
    "facebook.com": false,
  });
  const [p1StatusNote, setP1StatusNote] = useState<string>("");
  const [aiAvailable, setAiAvailable] = useState<boolean>(false);
  const [aiExcuseDraft, setAiExcuseDraft] = useState<string>(
    "Just checking DMs before getting back to work",
  );
  const [aiResult, setAiResult] = useState<{
    reply: string;
    source: string;
  } | null>(null);
  const [aiBusy, setAiBusy] = useState<boolean>(false);

  useEffect(() => {
    void storage.load().then((loaded) => {
      setState(loaded);
      setPreviewTone(loaded.settings.tone);
      setPreviewHinglish(loaded.settings.hinglish);
    });
    void getGrantedP1SitesStatus().then(setP1Granted);
    void detectBuiltInAiAvailability().then(setAiAvailable);
  }, []);

  const dayKey = getTodayKey();
  const todayStats = state?.dailyStats[dayKey];
  const budgetMins = state?.settings.sharedDailyBudgetMins ?? 45;

  // Weekly totals across last 7 days
  let weekMinutes = 0;
  let weekMetres = 0;
  let weekBlocks = 0;
  for (let i = 0; i < 7; i++) {
    const k = getDayKey(Date.now() - i * 24 * 60 * 60 * 1000);
    const entry = state?.dailyStats[k];
    if (entry) {
      const secs = Object.values(entry.secondsBySite).reduce((a, b) => a + b, 0);
      weekMinutes += Math.round(secs / 60);
      weekMetres += pixelsToMetres(entry.scrollPixels);
      weekBlocks += entry.blocksTriggered;
    }
  }

  const todaySecs = Object.values(todayStats?.secondsBySite ?? {}).reduce((a, b) => a + b, 0);
  const todayMins = Math.round(todaySecs / 60);
  const todayMetres = pixelsToMetres(todayStats?.scrollPixels ?? 0);

  const liveRot = state
    ? computeRotState({
        rotDebtMs: todayStats?.rotDebtMs ?? 0,
        dailyBudgetMins: budgetMins,
        extensionsGranted: todayStats?.extensionsGranted ?? 0,
        ...(todayStats?.extensionBonusMs !== undefined
          ? { extensionBonusMs: todayStats.extensionBonusMs }
          : {}),
        surfaceType: "short-form",
        settings: state.settings,
      })
    : null;

  const isCleanDay = todayMins <= budgetMins && (todayStats?.extensionsGranted ?? 0) === 0;

  const receiptData = buildReceiptData({
    handle: "you",
    dayKey,
    apps: Object.entries(todayStats?.secondsBySite ?? {}).map(([site, secs]) => ({
      site,
      label: site.replace(".com", ""),
      minutes: Math.round(secs / 60),
      metres: todaySecs > 0 ? Math.round(todayMetres * (secs / todaySecs) * 10) / 10 : 0,
    })),
    remainingLifeYears: state?.settings.remainingLifeYears ?? 55,
    ...(isCleanDay ? { reclaimedMinutes: Math.max(0, budgetMins - todayMins) } : {}),
    ...(state?.hallOfExcuses[state.hallOfExcuses.length - 1]?.text
      ? { topExcuse: state.hallOfExcuses[state.hallOfExcuses.length - 1]!.text }
      : {}),
  });

  const mirror = summarizeHallOfExcuses(state?.hallOfExcuses ?? []);
  const flags = state?.settings.featureFlags;
  const weekly = buildWeeklySummary(
    state?.dailyStats ?? {},
    state?.hallOfExcuses ?? [],
    budgetMins,
  );
  const wrapped = buildYearlyWrapped(
    state?.dailyStats ?? {},
    state?.hallOfExcuses ?? [],
    budgetMins,
    new Date().getFullYear(),
    state?.settings.remainingLifeYears ?? 55,
  );
  const curatedExcuse = getCuratedExcuseOfDay(dayKey);

  const toggleFlag = (key: keyof FeatureFlags, val: boolean) => {
    mutateSettings((d) => {
      d.settings.featureFlags[key] = val;
    });
    if (key === "p1Sites") {
      void browser.runtime.sendMessage({ type: "SCROLLROT_SYNC_P1_SCRIPTS" }).catch(() => {});
    }
  };

  const handleToggleP1Site = async (site: P1BlockerSite) => {
    const currentlyEnabled = Boolean(state?.settings.sites[site]?.enabled);
    if (!currentlyEnabled) {
      const granted = p1Granted[site] || (await requestP1SitePermission(site));
      setP1Granted((prev) => ({ ...prev, [site]: granted }));
      if (!granted) {
        return;
      }
    }
    await storage
      .update(
        (draft) => {
          const existing = draft.settings.sites[site] ?? createDefaultSiteConfig();
          existing.enabled = !currentlyEnabled;
          draft.settings.sites[site] = existing;
        },
        { immediate: true },
      )
      .then(setState);
    const meta = P1_SITE_CATALOG.find((item) => item.site === site);
    const label = meta?.title ?? site;
    const rawSync: unknown = await browser.runtime
      .sendMessage({ type: "SCROLLROT_SYNC_P1_SCRIPTS" })
      .catch(() => null);
    const syncRes =
      typeof rawSync === "object" && rawSync !== null
        ? (rawSync as { ok?: boolean; injectedTabCount?: number })
        : null;
    if (currentlyEnabled) {
      setP1StatusNote(
        `Turned off for ${label}. Refresh open ${label} tabs if you want a clean slate.`,
      );
    } else if ((syncRes?.injectedTabCount ?? 0) > 0) {
      setP1StatusNote(
        `Turned on for ${label} — active right now on ${syncRes?.injectedTabCount} open tab(s).`,
      );
    } else {
      setP1StatusNote(`Turned on for ${label} — open or refresh ${label} to start tracking.`);
    }
  };

  const runOnDeviceRoast = async () => {
    setAiBusy(true);
    try {
      const res = await generateOnDeviceExcuseRoast({
        excuseText: aiExcuseDraft,
        tone: state?.settings.tone ?? "roast",
        hinglish: Boolean(state?.settings.hinglish),
        site: "instagram.com",
      });
      setAiResult({
        reply: res.reply,
        source: res.source === "chrome_builtin_ai" ? "Chrome Built-in AI" : "Quick Offline Reply",
      });
    } finally {
      setAiBusy(false);
    }
  };

  const simulatedNowMs = simulateLateNight ? new Date(2026, 11, 6, 1, 30, 0).getTime() : Date.now();
  const { effectiveTone, careOverrideActive } = resolveEffectiveTone(previewTone, simulatedNowMs);
  const previewPool = listMessagesForPreview(previewStage, effectiveTone, previewHinglish);
  const currentLine = previewPool[lineIndex % Math.max(1, previewPool.length)];
  const renderedMessage = currentLine
    ? interpolateMessage(
        currentLine.text,
        {
          mins: 32,
          reels: 31,
          metres: 84,
          site: "instagram.com",
          landmark: "Qutub Minar",
          hours: 4.2,
          n: 5,
          excuse: "just checking one meme my friend sent",
        },
        simulatedNowMs,
        undefined,
        state?.settings.landmarkPack ?? "auto",
      )
    : "No lines found.";

  const mutateSettings = (fn: (draft: ScrollRotStorageV1) => void) => {
    void storage
      .update(
        (draft) => {
          fn(draft);
        },
        { immediate: true },
      )
      .then(setState);
  };

  const handleExport = async () => {
    const json = await storage.exportJson();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `scrollrot-export-${dayKey}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main class="min-h-screen bg-[#111111] text-[#FAF9F6] p-4 sm:p-8 font-sans">
      <div class="max-w-4xl mx-auto space-y-6">
        <header class="flex flex-wrap items-center justify-between gap-4 border-b-2 border-dashed border-zinc-700 pb-4">
          <div>
            <p class="font-mono text-xs uppercase tracking-widest text-zinc-400">
              ScrollRot · Private &amp; Stays on Your Device
            </p>
            <div class="flex items-center gap-3 mt-1.5">
              <h1 class="text-2xl font-bold tracking-tight">Dashboard</h1>
              <Pill
                stage={liveRot?.stage ?? "fresh"}
                percent={liveRot?.percent ?? 0}
                metres={todayMetres}
              />
              {flags?.rottyMascot !== false && <RottySvg stage={liveRot?.stage ?? "fresh"} />}
            </div>
          </div>

          <div class="flex flex-wrap gap-2 text-xs font-mono">
            <button
              type="button"
              onClick={() => {
                void browser.tabs.create({ url: browser.runtime.getURL("/onboarding.html") });
              }}
              class="rounded border border-zinc-600 px-3 py-1.5 hover:border-[#FAF9F6] cursor-pointer"
            >
              Setup Guide
            </button>
            <button
              type="button"
              onClick={() => {
                void browser.tabs.create({ url: browser.runtime.getURL("/design-system.html") });
              }}
              class="rounded border border-zinc-600 px-3 py-1.5 hover:border-[#FAF9F6] cursor-pointer"
            >
              Card Styles
            </button>
          </div>
        </header>

        <nav aria-label="Dashboard sections" class="flex flex-wrap gap-2 font-mono text-xs">
          {(
            [
              ["overview", "Summary & Receipt"],
              ["pact", "Focus Pact"],
              ["excuses", "Saved Excuses"],
              ["rules", "Limits & Websites"],
              ["messages", "Message Preview"],
              ["settings", "Settings & Privacy"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              class={`rounded-md border px-3 py-1.5 cursor-pointer ${
                tab === id
                  ? "bg-[#FAF9F6] text-[#111111] border-[#FAF9F6] font-bold"
                  : "bg-zinc-900 text-zinc-300 border-zinc-700 hover:border-zinc-500"
              }`}
            >
              {label}
            </button>
          ))}
        </nav>

        {tab === "overview" && (
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <div class="space-y-4">
              <Card>
                <p class="font-mono text-[11px] uppercase tracking-wider text-zinc-400">
                  Weekly Snapshot (Last 7 Days)
                </p>
                <div class="grid grid-cols-3 gap-3 mt-3 font-mono">
                  <div>
                    <div class="text-2xl font-bold tabular-nums">{weekMinutes}m</div>
                    <div class="text-[11px] text-zinc-400">Scrolled</div>
                  </div>
                  <div>
                    <div class="text-2xl font-bold tabular-nums">~{Math.round(weekMetres)}m</div>
                    <div class="text-[11px] text-zinc-400">Distance</div>
                  </div>
                  <div>
                    <div class="text-2xl font-bold tabular-nums">{weekBlocks}</div>
                    <div class="text-[11px] text-zinc-400">Traps cut</div>
                  </div>
                </div>
              </Card>

              <Card>
                <h2 class="font-mono text-sm font-bold mb-3">Daily Focus Calendar</h2>
                <Heatmap dailyStats={state?.dailyStats ?? {}} budgetMins={budgetMins} />
              </Card>

              {flags?.weeklySundayReceipt !== false && (
                <Card className="space-y-2 text-xs">
                  <div class="flex items-center justify-between">
                    <h2 class="font-mono text-sm font-bold">
                      {weekly.isSunday ? "☀️ Sunday Weekly Summary" : "This Week's Summary"}
                    </h2>
                    <span class="font-mono text-[11px] text-zinc-400">
                      {weekly.startDayKey} → {weekly.endDayKey}
                    </span>
                  </div>
                  <p class="text-zinc-200">{weekly.roastHeadline}</p>
                  <div class="grid grid-cols-3 gap-2 pt-1 font-mono">
                    <div class="rounded border border-zinc-800 bg-zinc-950 p-2">
                      <div class="text-base font-bold text-emerald-400">{weekly.cleanDays}/7</div>
                      <div class="text-[10px] text-zinc-400">Clean days</div>
                    </div>
                    <div class="rounded border border-zinc-800 bg-zinc-950 p-2">
                      <div class="text-base font-bold">{weekly.reclaimedHours}h</div>
                      <div class="text-[10px] text-zinc-400">Reclaimed</div>
                    </div>
                    <div class="rounded border border-zinc-800 bg-zinc-950 p-2">
                      <div class="text-base font-bold">{weekly.blocksTriggered}</div>
                      <div class="text-[10px] text-zinc-400">Traps stopped</div>
                    </div>
                  </div>
                </Card>
              )}

              {flags?.yearlyWrapped !== false && (
                <Card className="space-y-2 text-xs">
                  <div class="flex items-center justify-between">
                    <h2 class="font-mono text-sm font-bold">
                      ScrollRot Wrapped {wrapped.year} {wrapped.rankTier.badge}
                    </h2>
                    <a
                      href={`https://scrollrot.app/wrapped?hours=${wrapped.totalHoursScrolled}&reclaimed=${wrapped.totalHoursReclaimed}&metres=${Math.round(wrapped.totalMetres)}&streak=${wrapped.longestCleanStreakDays}`}
                      target="_blank"
                      rel="noreferrer"
                      class="font-mono text-[11px] underline text-zinc-200 hover:text-white"
                    >
                      Share Card →
                    </a>
                  </div>
                  <p class="text-zinc-300">
                    Rank: <strong>{wrapped.rankTier.title}</strong> · Best streak:{" "}
                    <strong>{wrapped.longestCleanStreakDays}d</strong> · Distance:{" "}
                    <strong>~{Math.round(wrapped.totalMetres)}m</strong> ({wrapped.everestClimbs}x
                    Mt. Everest)
                  </p>
                </Card>
              )}
            </div>

            <Card className="flex flex-col items-center gap-4">
              <div class="w-full flex items-center justify-between">
                <h2 class="font-mono text-sm font-bold">Thermal Receipt</h2>
                <div class="flex gap-1.5 font-mono text-[11px]">
                  <button
                    type="button"
                    onClick={() => setReceiptVariant((v) => (v === "dark" ? "paper" : "dark"))}
                    class="rounded border border-zinc-600 px-2 py-1 cursor-pointer"
                  >
                    {receiptVariant === "dark" ? "Dark Mode" : "Paper Mode"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playThermalPrintSound(Boolean(state?.settings.soundEnabled));
                      if (isCleanDay) {
                        playCleanDayChime(Boolean(state?.settings.soundEnabled));
                      }
                      setPrintKey((k) => k + 1);
                    }}
                    class="rounded bg-[#FF3B30] px-2.5 py-1 font-bold text-white cursor-pointer"
                  >
                    Re-print
                  </button>
                </div>
              </div>

              <Receipt
                key={printKey}
                data={receiptData}
                stage={liveRot?.stage ?? "fresh"}
                basis={state?.settings.lifetimeBasis ?? "24h"}
                variant={receiptVariant}
                printing
                cleanDay={isCleanDay}
              />

              <a
                href={`https://scrollrot.app/r/${encodeReceiptToken({
                  handle: "you",
                  dayKey,
                  mode: isCleanDay ? "reclaimed" : "roast",
                  basis: state?.settings.lifetimeBasis ?? "24h",
                  reelsMins: Math.round((todayStats?.secondsBySite["instagram.com"] ?? 0) / 60),
                  shortsMins: Math.round((todayStats?.secondsBySite["youtube.com"] ?? 0) / 60),
                  tiktokMins: Math.round((todayStats?.secondsBySite["tiktok.com"] ?? 0) / 60),
                  xMins: Math.round((todayStats?.secondsBySite["x.com"] ?? 0) / 60),
                  redditMins: Math.round((todayStats?.secondsBySite["reddit.com"] ?? 0) / 60),
                  reclaimedHours: isCleanDay
                    ? Math.round((Math.max(0, budgetMins - todayMins) / 60) * 10) / 10
                    : 0,
                  remainingLifeYears: state?.settings.remainingLifeYears ?? 55,
                })}`}
                target="_blank"
                rel="noreferrer"
                class="w-full text-center rounded border border-zinc-600 py-2 font-mono text-xs text-zinc-200 hover:border-[#FAF9F6]"
              >
                Customize &amp; Share Receipt Image →
              </a>
            </Card>
          </div>
        )}

        {tab === "pact" && (
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <Card>
              <h2 class="font-mono text-base font-bold mb-2">Focus Pact Link (Optional)</h2>
              <PactConsentPanel
                activePact={state?.activePact ?? null}
                groupPactsEnabled={flags?.groupPacts !== false}
                onUpdated={(next) => {
                  setState((prev) => (prev ? { ...prev, activePact: next } : prev));
                }}
              />
            </Card>
            <Card className="space-y-3 text-xs text-zinc-300">
              <h2 class="font-mono text-base font-bold text-[#FAF9F6]">
                How Focus Pacts Keep You Safe
              </h2>
              <ul class="space-y-2 list-disc pl-4">
                <li>
                  <strong>Private control link:</strong> Only your own browser can update or end
                  your Focus Pact.
                </li>
                <li>
                  <strong>5-minute sleep grace:</strong> Closing your laptop or losing Wi-Fi shows{" "}
                  <em>&ldquo;Check-in paused&rdquo;</em> — never a false failure.
                </li>
                <li>
                  <strong>Your excuses stay private:</strong> What you type at unlock only shows up
                  on your Pact page if you explicitly check that box.
                </li>
                <li>
                  <strong>Honest End:</strong> Need to step away for real life? Tap End Session
                  Honestly — zero guilt.
                </li>
              </ul>
            </Card>
          </div>
        )}

        {tab === "excuses" && (
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="space-y-4">
              <div>
                <h2 class="font-mono text-base font-bold">Saved Excuses (Private)</h2>
                <p class="text-xs text-zinc-300 mt-1">{mirror.insightLine}</p>
              </div>

              {flags?.curatedExcuseOfDay !== false && (
                <aside class="rounded border border-zinc-700 bg-zinc-950 p-3 text-xs space-y-1.5">
                  <div class="flex justify-between font-mono text-[10px] uppercase tracking-wider text-zinc-400">
                    <span>Today&apos;s Picked Excuse</span>
                    <span>{dayKey}</span>
                  </div>
                  <p class="font-semibold text-[#FAF9F6]">&ldquo;{curatedExcuse.text}&rdquo;</p>
                  <p class="text-[11px] text-zinc-400">
                    — {curatedExcuse.attribution} · <em>{curatedExcuse.roastReply}</em>
                  </p>
                  <p class="text-[10px] text-zinc-500 pt-1">
                    Hand-picked daily so nothing unmoderated ever appears here.
                  </p>
                </aside>
              )}

              {flags?.onDeviceAiRoasts !== false && (
                <section class="rounded border border-zinc-800 bg-zinc-950 p-3 text-xs space-y-2">
                  <div class="flex items-center justify-between">
                    <span class="font-mono font-bold text-[#FAF9F6]">Instant Excuse Comeback</span>
                    <span class="font-mono text-[10px] text-zinc-400">
                      {aiAvailable ? "Chrome AI Ready" : "Offline Reply Ready"}
                    </span>
                  </div>
                  <div class="flex gap-2">
                    <input
                      type="text"
                      value={aiExcuseDraft}
                      onInput={(e) => setAiExcuseDraft((e.target as HTMLInputElement).value)}
                      class="flex-1 rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      disabled={aiBusy}
                      onClick={() => void runOnDeviceRoast()}
                      class="rounded bg-[#FAF9F6] text-[#111111] px-3 py-1.5 font-mono text-[11px] font-bold cursor-pointer"
                    >
                      {aiBusy ? "…" : "Reply"}
                    </button>
                  </div>
                  {aiResult && (
                    <p class="text-zinc-200">
                      <strong>[{aiResult.source}]</strong> {aiResult.reply}
                    </p>
                  )}
                </section>
              )}

              <ul class="mt-2 space-y-2 text-xs">
                {(state?.hallOfExcuses ?? []).length === 0 ? (
                  <li class="text-zinc-400">No excuses saved yet. Clean streak!</li>
                ) : (
                  [...(state?.hallOfExcuses ?? [])]
                    .reverse()
                    .slice(0, 20)
                    .map((entry) => (
                      <li key={entry.id} class="rounded border border-zinc-800 bg-zinc-950 p-2.5">
                        <div class="flex justify-between font-mono text-[10px] text-zinc-400">
                          <span>{entry.site}</span>
                          <span>{new Date(entry.ts).toLocaleString()}</span>
                        </div>
                        <p class="mt-1 text-zinc-100">&ldquo;{entry.text}&rdquo;</p>
                      </li>
                    ))
                )}
              </ul>
            </Card>

            <Card>
              <h2 class="font-mono text-base font-bold">Saved for Later</h2>
              <p class="text-xs text-zinc-400 mt-1">
                Links you saved instead of getting pulled into endless scrolling.
              </p>
              <ul class="mt-4 space-y-2 text-xs">
                {(state?.laterList ?? []).length === 0 ? (
                  <li class="text-zinc-400">Nothing saved yet.</li>
                ) : (
                  (state?.laterList ?? []).map((item) => (
                    <li
                      key={item.id}
                      class="rounded border border-zinc-800 bg-zinc-950 p-2.5 flex justify-between items-center gap-2"
                    >
                      <span class="truncate">{item.label}</span>
                      {item.url && (
                        <a
                          href={item.url}
                          target="_blank"
                          rel="noreferrer"
                          class="font-mono text-[11px] text-[#FF6B63] underline shrink-0"
                        >
                          Open
                        </a>
                      )}
                    </li>
                  ))
                )}
              </ul>
            </Card>
          </div>
        )}

        {tab === "rules" && (
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="space-y-4">
              <h2 class="font-mono text-base font-bold">Budgets &amp; Happy Hour</h2>

              <label class="block text-xs space-y-1">
                <span class="text-zinc-300">
                  Shared Daily Budget: <strong class="font-mono">{budgetMins} min</strong>
                </span>
                <input
                  type="range"
                  min={5}
                  max={180}
                  step={5}
                  value={budgetMins}
                  onInput={(e) => {
                    const v = Number((e.target as HTMLInputElement).value);
                    mutateSettings((d) => {
                      d.settings.sharedDailyBudgetMins = v;
                    });
                  }}
                  class="w-full accent-[#FF3B30]"
                />
              </label>

              <label class="block text-xs space-y-1">
                <span class="text-zinc-300">Top Focus Goal (shown in Friction Gate)</span>
                <input
                  type="text"
                  value={state?.settings.topGoal ?? ""}
                  placeholder="e.g. Finish my portfolio or prep DSA"
                  onInput={(e) => {
                    const v = (e.target as HTMLInputElement).value;
                    mutateSettings((d) => {
                      d.settings.topGoal = v;
                    });
                  }}
                  class="w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 text-xs"
                />
              </label>

              <div class="pt-2 border-t border-zinc-800 space-y-2">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-bold">Happy Hour Windows</span>
                  {flags?.happyHour !== false ? (
                    <button
                      type="button"
                      onClick={() =>
                        mutateSettings((d) => {
                          d.settings.happyHour.push({
                            id: `hh-${Date.now()}`,
                            label: "Saturday 6–7 PM",
                            startHour: 18,
                            startMinute: 0,
                            endHour: 19,
                            endMinute: 0,
                            daysOfWeek: [6],
                            enabled: true,
                          });
                        })
                      }
                      class="rounded border border-zinc-600 px-2 py-1 font-mono text-[11px] cursor-pointer"
                    >
                      + Add Sat 6–7 PM
                    </button>
                  ) : (
                    <span class="font-mono text-[10px] text-zinc-500">Disabled via flag</span>
                  )}
                </div>
                {(state?.settings.happyHour ?? []).map((hh) => (
                  <div
                    key={hh.id}
                    class="flex items-center justify-between rounded border border-zinc-800 bg-zinc-950 px-3 py-2 text-xs"
                  >
                    <span>{hh.label}</span>
                    <button
                      type="button"
                      onClick={() =>
                        mutateSettings((d) => {
                          d.settings.happyHour = d.settings.happyHour.filter(
                            (item) => item.id !== hh.id,
                          );
                        })
                      }
                      class="font-mono text-[11px] text-[#FF6B63] cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="space-y-4">
              <h2 class="font-mono text-base font-bold">Extra Words or Pages to Hide</h2>
              <p class="text-xs text-zinc-400">
                Hide extra pages or sections (saved on your computer, e.g. <code>/explore</code>,{" "}
                <code>/shorts</code>).
              </p>
              <div class="flex gap-2">
                <input
                  type="text"
                  value={newPattern}
                  placeholder="/reels/ or /trending"
                  onInput={(e) => setNewPattern((e.target as HTMLInputElement).value)}
                  class="flex-1 rounded border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    const trimmed = newPattern.trim();
                    if (!trimmed) return;
                    mutateSettings((d) => {
                      d.settings.customBlockedPatterns.push(trimmed);
                    });
                    setNewPattern("");
                  }}
                  class="rounded bg-[#FAF9F6] px-3 py-1.5 font-mono text-xs font-bold text-[#111111] cursor-pointer"
                >
                  Add
                </button>
              </div>
              <ul class="space-y-1.5 text-xs font-mono">
                {(state?.settings.customBlockedPatterns ?? []).map((pat, idx) => (
                  <li
                    key={`${pat}-${idx}`}
                    class="flex justify-between rounded border border-zinc-800 bg-zinc-950 px-3 py-1.5"
                  >
                    <span>{pat}</span>
                    <button
                      type="button"
                      onClick={() =>
                        mutateSettings((d) => {
                          d.settings.customBlockedPatterns.splice(idx, 1);
                        })
                      }
                      class="text-[#FF6B63] cursor-pointer"
                    >
                      Delete
                    </button>
                  </li>
                ))}
              </ul>

              {flags?.p1Sites !== false && (
                <div class="pt-3 border-t border-zinc-800 space-y-2.5">
                  <div>
                    <h3 class="font-mono text-sm font-bold">Extra Websites (Optional)</h3>
                    <p class="text-[11px] text-zinc-400">
                      Turn these on only if you want them. Your browser will ask permission just for
                      that site.
                    </p>
                  </div>
                  {p1StatusNote && (
                    <p
                      role="status"
                      class="rounded border border-emerald-800/70 bg-emerald-950/40 px-2.5 py-1.5 text-[11px] text-emerald-200"
                    >
                      {p1StatusNote}
                    </p>
                  )}
                  <div class="space-y-2 text-xs">
                    {P1_SITE_CATALOG.map((meta) => {
                      const isEnabled = Boolean(state?.settings.sites[meta.site]?.enabled);
                      const hasPerm = p1Granted[meta.site];
                      return (
                        <div
                          key={meta.site}
                          class="rounded border border-zinc-800 bg-zinc-950 p-2.5 flex items-start justify-between gap-3"
                        >
                          <div class="space-y-0.5">
                            <p class="font-bold text-[#FAF9F6]">
                              {meta.title}{" "}
                              <span class="font-mono text-[10px] text-zinc-400">
                                ({hasPerm ? "allowed" : "asks when turned on"})
                              </span>
                            </p>
                            <p class="text-[11px] text-zinc-300">Hides: {meta.stripped}</p>
                            <p class="text-[11px] text-zinc-400">Keeps: {meta.preserved}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleToggleP1Site(meta.site)}
                            class={`shrink-0 rounded border px-2.5 py-1.5 font-mono text-[11px] font-bold cursor-pointer ${
                              isEnabled && hasPerm
                                ? "border-[#FAF9F6] bg-[#FAF9F6] text-[#111111]"
                                : "border-zinc-600 text-zinc-200 hover:border-[#FAF9F6]"
                            }`}
                          >
                            {isEnabled && hasPerm
                              ? "Enabled ✓"
                              : hasPerm
                                ? "Enable"
                                : "Allow & Enable"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </Card>
          </div>
        )}

        {tab === "messages" && (
          <Card className="space-y-4">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 class="font-mono text-lg font-bold">Message Preview Workbench</h2>
                <p class="text-xs text-zinc-400">
                  Cycle through lines per stage, tone, Hinglish, and 1 AM care override.
                </p>
              </div>
              <label class="flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={simulateLateNight}
                  onChange={(e) => setSimulateLateNight((e.target as HTMLInputElement).checked)}
                  class="accent-[#FF3B30]"
                />
                <span>Simulate 1:30 AM</span>
              </label>
            </div>

            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <label class="flex flex-col gap-1">
                <span class="text-zinc-400">Stage</span>
                <select
                  value={previewStage}
                  onChange={(e) => {
                    setPreviewStage((e.target as HTMLSelectElement).value as MessageStage);
                    setLineIndex(0);
                  }}
                  class="bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5"
                >
                  {PREVIEW_STAGES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>

              <label class="flex flex-col gap-1">
                <span class="text-zinc-400">Preview Tone</span>
                <select
                  value={previewTone}
                  onChange={(e) => {
                    setPreviewTone((e.target as HTMLSelectElement).value as ToneMode);
                    setLineIndex(0);
                  }}
                  class="bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5"
                >
                  <option value="gentle">Gentle friend</option>
                  <option value="roast">Roast me (Default)</option>
                  <option value="nomercy">No mercy (Opt-in)</option>
                  <option value="monk">Monk</option>
                </select>
              </label>

              <label class="flex items-center gap-2 pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={previewHinglish}
                  onChange={(e) => {
                    setPreviewHinglish((e.target as HTMLInputElement).checked);
                    setLineIndex(0);
                  }}
                  class="accent-[#FF3B30]"
                />
                <span>Preview Hinglish</span>
              </label>
            </div>

            {careOverrideActive && (
              <p class="text-xs text-amber-300">
                1 AM–4 AM Care Guardrail active: switched automatically from {previewTone} to gentle
                care mode.
              </p>
            )}

            <article class="bg-[#FAF9F6] text-[#111111] p-5 rounded border-2 border-[#111111]">
              <div class="flex justify-between font-mono text-[11px] uppercase tracking-wider text-zinc-700 mb-2">
                <span>
                  {currentLine?.id ?? "none"} · {effectiveTone} · {currentLine?.lang ?? "en"}
                </span>
                <span>
                  {(lineIndex % Math.max(1, previewPool.length)) + 1} / {previewPool.length}
                </span>
              </div>
              <p class="text-base font-bold leading-snug">&ldquo;{renderedMessage}&rdquo;</p>
              <p class="text-xs text-zinc-700 mt-3">
                Graceful exit: <strong>{currentLine?.exit ?? "Close the tab"}</strong>
              </p>
            </article>

            <button
              type="button"
              onClick={() => setLineIndex((i) => i + 1)}
              class="px-4 py-2 bg-[#FF3B30] text-white font-mono text-xs font-bold rounded cursor-pointer"
            >
              Next Line ({previewPool.length} in pool)
            </button>
          </Card>
        )}

        {tab === "settings" && (
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Card className="space-y-4">
              <h2 class="font-mono text-base font-bold">Preferences &amp; Accessibility</h2>
              <ToneDial
                tone={state?.settings.tone ?? "roast"}
                hinglish={Boolean(state?.settings.hinglish)}
                onToneChange={(t) =>
                  mutateSettings((d) => {
                    d.settings.tone = t;
                  })
                }
                onHinglishChange={(h) =>
                  mutateSettings((d) => {
                    d.settings.hinglish = h;
                  })
                }
              />

              <Toggle
                label="Printer & celebration sounds (off by default)"
                description="Gentle Web Audio clicks when printing receipts."
                checked={Boolean(state?.settings.soundEnabled)}
                onChange={(v) =>
                  mutateSettings((d) => {
                    d.settings.soundEnabled = v;
                  })
                }
              />
              <Toggle
                label="Low-vision mode (disable blur)"
                description="Replaces blur with crisp high-contrast stage borders."
                checked={Boolean(state?.settings.lowVisionMode)}
                onChange={(v) =>
                  mutateSettings((d) => {
                    d.settings.lowVisionMode = v;
                  })
                }
              />

              <div class="grid grid-cols-2 gap-2 text-xs">
                <label class="space-y-1">
                  <span class="text-zinc-400">Landmark Pack</span>
                  <select
                    value={state?.settings.landmarkPack ?? "auto"}
                    onChange={(e) =>
                      mutateSettings((d) => {
                        d.settings.landmarkPack = (e.target as HTMLSelectElement)
                          .value as LandmarkPack;
                      })
                    }
                    class="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5"
                  >
                    <option value="auto">Auto</option>
                    <option value="india">India</option>
                    <option value="us">US</option>
                    <option value="uk">UK</option>
                    <option value="generic">Generic</option>
                  </select>
                </label>

                <label class="space-y-1">
                  <span class="text-zinc-400">Lifetime Basis</span>
                  <select
                    value={state?.settings.lifetimeBasis ?? "24h"}
                    onChange={(e) =>
                      mutateSettings((d) => {
                        d.settings.lifetimeBasis = (e.target as HTMLSelectElement)
                          .value as LifetimeBasis;
                      })
                    }
                    class="w-full bg-zinc-900 border border-zinc-700 rounded px-2 py-1.5"
                  >
                    <option value="24h">24h day</option>
                    <option value="16h_waking">16h waking day</option>
                  </select>
                </label>
              </div>
            </Card>

            <Card className="space-y-4">
              <h2 class="font-mono text-base font-bold">Optional Features</h2>
              <p class="text-xs text-zinc-400">Turn extra ScrollRot features on or off anytime.</p>
              <div class="space-y-2">
                <Toggle
                  label="Extra Websites (X, Reddit, LinkedIn, Facebook Reels)"
                  checked={flags?.p1Sites !== false}
                  onChange={(v) => toggleFlag("p1Sites", v)}
                />
                <Toggle
                  label="Weekly Sunday Summary"
                  checked={flags?.weeklySundayReceipt !== false}
                  onChange={(v) => toggleFlag("weeklySundayReceipt", v)}
                />
                <Toggle
                  label="Scroll Happy Hour Breaks"
                  checked={flags?.happyHour !== false}
                  onChange={(v) => toggleFlag("happyHour", v)}
                />
                <Toggle
                  label="Rotty Banana Mascot"
                  checked={flags?.rottyMascot !== false}
                  onChange={(v) => toggleFlag("rottyMascot", v)}
                />
                <Toggle
                  label="Today's Picked Excuse"
                  checked={flags?.curatedExcuseOfDay !== false}
                  onChange={(v) => toggleFlag("curatedExcuseOfDay", v)}
                />
                <Toggle
                  label="Year in Review Card"
                  checked={flags?.yearlyWrapped !== false}
                  onChange={(v) => toggleFlag("yearlyWrapped", v)}
                />
                <Toggle
                  label="Group Focus Pacts"
                  checked={flags?.groupPacts !== false}
                  onChange={(v) => toggleFlag("groupPacts", v)}
                />
                <Toggle
                  label="Built-In Chrome AI Excuse Comebacks"
                  checked={flags?.onDeviceAiRoasts !== false}
                  onChange={(v) => toggleFlag("onDeviceAiRoasts", v)}
                />
              </div>
            </Card>

            <Card className="space-y-4">
              <h2 class="font-mono text-base font-bold">Your Data &amp; Privacy</h2>
              <p class="text-xs text-zinc-300">
                100% private. None of your websites visited, scroll numbers, or excuses leave your
                computer unless you choose to share a link or download a backup.
              </p>

              <div class="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleExport()}
                  class="rounded border-2 border-[#FAF9F6] bg-[#FAF9F6] px-3 py-2 font-mono text-xs font-bold text-[#111111] cursor-pointer"
                >
                  Download My Data
                </button>
                {!confirmReset ? (
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    class="rounded border border-[#FF6B63] px-3 py-2 font-mono text-xs text-[#FF6B63] cursor-pointer"
                  >
                    Delete All Data
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      void storage.resetAll().then((fresh) => {
                        setState(fresh);
                        setConfirmReset(false);
                      });
                    }}
                    class="rounded bg-[#FF3B30] px-3 py-2 font-mono text-xs font-bold text-white cursor-pointer"
                  >
                    Confirm Wipe Everything
                  </button>
                )}
              </div>

              <aside class="rounded border border-zinc-800 bg-zinc-950 p-3 text-xs text-zinc-300 space-y-1">
                <p class="font-bold text-[#FAF9F6]">Not a medical tool</p>
                <p>
                  ScrollRot is a focus utility, not a medical or diagnostic tool. If screen use ever
                  feels distressing or overwhelming, consider reaching out to a trusted friend,
                  counselor, or healthcare professional.
                </p>
              </aside>
            </Card>
          </div>
        )}
      </div>
    </main>
  );
}
