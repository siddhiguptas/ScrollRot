import {
  createDefaultSettings,
  createDefaultSiteConfig,
  DEFAULT_EMERGENCY_PASS_MS,
  formatEverydayComparison,
  formatLifetimeProjection,
  formatTechComparison,
  type ScrollRotStorageV1,
  type SiteRuleConfig,
} from "@scrollrot/shared";
import { browser } from "wxt/browser";
import { startSurgicalBlocker } from "./blocker.js";
import { openFrictionModal } from "./frictionModal.js";
import { pickMessage } from "./messages.js";
import { mountShadowPill, type MountedShadowPill } from "./pill.js";
import { createRotEffectsController } from "./rotEffects.js";
import { computeRotState, getEscalatingExtensionSpec } from "./rotEngine.js";
import { runSelectorHealthCheck, type SupportedBlockerSite } from "./selectorHealth.js";
import { getSiteRotAdapter } from "./siteAdapters.js";
import { STORAGE_KEY, ScrollRotStorage } from "./storage.js";
import { TelemetryTracker, attachTelemetryListeners } from "./telemetry.js";
import { getTodayKey, nowMs } from "./time.js";
import type { RouteKind } from "./urlRules.js";

export interface HeartbeatResponse {
  ok: boolean;
  dayKey: string;
  rotDebtMs: number;
  dailyBudgetMins: number;
  extensionsGranted: number;
  extensionBonusMs: number;
  scrollPixels: number;
  itemsAdvanced: number;
}

const HEARTBEAT_INTERVAL_MS = 15_000;
const INTERACTION_RECENCY_MS = 45_000;

function isEmergencyPassActive(state: ScrollRotStorageV1 | null, now: number): boolean {
  if (!state) return false;
  const stats = state.dailyStats[getTodayKey(now)];
  return Boolean(stats?.emergencyPassExpiresAtMs && stats.emergencyPassExpiresAtMs > now);
}

function hasActivePlayingVideo(doc: Document): boolean {
  const videos = doc.querySelectorAll("video");
  for (const video of videos) {
    if (!video.paused && !video.ended && video.readyState >= 2) {
      return true;
    }
  }
  return false;
}

function getItemNoun(site: SupportedBlockerSite): string {
  if (site === "instagram.com") return "Reels/posts";
  if (site === "youtube.com") return "videos";
  if (site === "x.com") return "posts";
  if (site === "reddit.com") return "threads";
  if (site === "linkedin.com") return "updates";
  if (site === "facebook.com") return "Reels";
  return "TikToks";
}

function resolveTheme(hudTheme: "auto" | "dark" | "light", prefersDark: boolean): "dark" | "light" {
  if (hudTheme === "dark" || hudTheme === "light") {
    return hudTheme;
  }
  return prefersDark ? "dark" : "light";
}

const MOUNTED_SITES_KEY = "__SCROLLROT_MOUNTED_SITES__";

function getMountedSitesSet(win: Window): Set<string> {
  const host = win as unknown as Record<string, unknown>;
  if (!(host[MOUNTED_SITES_KEY] instanceof Set)) {
    host[MOUNTED_SITES_KEY] = new Set<string>();
  }
  return host[MOUNTED_SITES_KEY] as Set<string>;
}

export async function startDummySitePill(site: SupportedBlockerSite): Promise<void> {
  if (typeof document === "undefined" || typeof window === "undefined") {
    return;
  }

  const mountedSites = getMountedSitesSet(window);
  if (mountedSites.has(site)) {
    return;
  }
  mountedSites.add(site);

  const isP1OptionalSite =
    site === "x.com" || site === "reddit.com" || site === "linkedin.com" || site === "facebook.com";

  const storage = new ScrollRotStorage();
  const defaultSettings = createDefaultSettings();
  let cachedState: ScrollRotStorageV1 | null = null;
  let navStreakInBrown = 0;
  let lastInteractionMs = nowMs();

  const tracker = new TelemetryTracker(0, 0);

  const fallbackRules: SiteRuleConfig = createDefaultSiteConfig(
    site === "instagram.com"
      ? { blockShorts: false }
      : site === "youtube.com"
        ? { blockReels: false, blockExplore: false }
        : site === "x.com" || site === "reddit.com"
          ? { blockReels: false, blockShorts: false, blockHome: true, blockExplore: true }
          : site === "linkedin.com"
            ? {
                blockReels: false,
                blockShorts: false,
                blockExplore: false,
                blockHome: true,
              }
            : site === "facebook.com"
              ? { blockReels: true, blockShorts: false, blockExplore: false, blockHome: false }
              : { blockShorts: false, blockHome: true },
  );

  const adapter = getSiteRotAdapter(site);
  const reducedMotionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const colorSchemeQuery = window.matchMedia?.("(prefers-color-scheme: dark)");

  let lastLoggedBlockedRoute: string | null = null;
  let pill: MountedShadowPill | null = null;
  let cachedRottenMsg: { stage: string; text: string; exit: string } | null = null;

  const currentRoute = (): RouteKind =>
    (document.documentElement.getAttribute("data-sr-route") ?? "home") as RouteKind;

  const rotEffects = createRotEffectsController({
    win: window,
    doc: document,
    adapter,
    onCloseTab: () => {
      void browser.runtime.sendMessage({ type: "SCROLLROT_CLOSE_TAB" }).catch(() => {
        window.close();
      });
    },
    onRequestExtension: () => {
      const settings = cachedState?.settings ?? defaultSettings;
      const todayStats = cachedState?.dailyStats[getTodayKey(nowMs())];
      const spec = getEscalatingExtensionSpec(todayStats?.extensionsGranted ?? 0);
      if (!spec.allowed || !spec.frictionLevel) {
        return;
      }

      openFrictionModal(document, {
        site,
        defaultGate: settings.frictionType,
        frictionLevel: spec.frictionLevel,
        promptHint: spec.promptHint,
        topGoal: settings.topGoal,
        onCloseTab: () => {
          void browser.runtime.sendMessage({ type: "SCROLLROT_CLOSE_TAB" }).catch(() => {
            window.close();
          });
        },
        onSaveLater: () => {
          void browser.runtime.sendMessage({
            type: "SCROLLROT_SAVE_LATER",
            site,
            label: document.title || site,
            url: window.location.href,
          });
        },
        onUnlock: (payload) => {
          void browser.runtime
            .sendMessage({
              type: "SCROLLROT_REQUEST_EXTENSION",
              site,
              excuseText: payload.excuseText,
              intentTag: payload.intentTag,
              grantedMins: payload.grantedMins,
            })
            .then(async (raw) => {
              const res =
                typeof raw === "object" && raw !== null ? (raw as { ok?: boolean }) : undefined;
              if (res?.ok) {
                storage.invalidateCache();
                cachedState = await storage.load();
                syncRotAndPill();
              }
            });
        },
      });
    },
    onNavStreakIncrement: () => {
      navStreakInBrown += 1;
      syncRotAndPill();
    },
  });

  const syncRotAndPill = (overrideRoute?: RouteKind, isPermalinkFlag?: boolean) => {
    const now = nowMs();
    const state = cachedState;
    const dayKey = getTodayKey(now);
    const todayStats = state?.dailyStats[dayKey];
    const settings = state?.settings ?? defaultSettings;
    const route = overrideRoute ?? currentRoute();
    const isPerm =
      isPermalinkFlag ?? document.documentElement.getAttribute("data-sr-permalink") === "true";

    const p1Paused =
      isP1OptionalSite &&
      Boolean(
        state &&
        (state.settings.featureFlags.p1Sites === false || !state.settings.sites[site]?.enabled),
      );
    const rotDebtMs = p1Paused ? 0 : (todayStats?.rotDebtMs ?? 0);
    const awayMs = p1Paused
      ? 0
      : todayStats?.lastActiveAtMs
        ? Math.max(0, now - todayStats.lastActiveAtMs)
        : 0;
    const extensionsGranted = todayStats?.extensionsGranted ?? 0;
    const extensionBonusMs = todayStats?.extensionBonusMs;
    const dailyBudgetMins =
      settings.sharedDailyBudgetMins || settings.sites[site]?.dailyLimitMins || 45;

    const rotOutput = computeRotState({
      rotDebtMs,
      awayMs,
      dailyBudgetMins,
      extensionsGranted,
      ...(extensionBonusMs !== undefined ? { extensionBonusMs } : {}),
      surfaceType: adapter.classifySurface(route),
      navStreakInBrown,
      nowMs: now,
      reducedMotion: Boolean(reducedMotionQuery?.matches),
      settings,
    });

    if (rotOutput.rottenOverlay.visible) {
      if (!cachedRottenMsg || cachedRottenMsg.stage !== rotOutput.stage) {
        const snap = tracker.getSnapshot();
        const totalSecondsToday = Object.values(todayStats?.secondsBySite ?? {}).reduce(
          (sum, s) => sum + s,
          0,
        );
        const picked = pickMessage({
          stage: rotOutput.stage === "compost" ? "compost" : "rotten",
          tone: settings.tone,
          hinglish: settings.hinglish,
          history: state?.messageHistory ?? {
            lastShownIds: [],
            viewCounts: {},
            lastShownAtMs: {},
          },
          nowMs: now,
          landmarkPack: settings.landmarkPack,
          vars: {
            site,
            mins: Math.round(totalSecondsToday / 60),
            reels: snap.itemsAdvancedToday,
            metres: snap.approxMetresToday,
          },
        });
        cachedRottenMsg = {
          stage: rotOutput.stage,
          text: picked.text,
          exit: picked.exit,
        };
      }
      rotEffects.update(rotOutput, { rottenMessage: cachedRottenMsg });
    } else {
      cachedRottenMsg = null;
      rotEffects.update(rotOutput);
    }

    if (pill) {
      const snap = tracker.getSnapshot();
      const totalSecondsToday = Object.values(todayStats?.secondsBySite ?? {}).reduce(
        (sum, s) => sum + s,
        0,
      );
      const totalMinsToday = Math.round(totalSecondsToday / 60);

      const label = rotOutput.happyHourActive
        ? "happy hour"
        : isPerm
          ? "single · no feed"
          : `${totalMinsToday}m`;

      const comparisonLine =
        settings.mode === "tech"
          ? formatTechComparison(totalMinsToday)
          : formatEverydayComparison(snap.approxMetresToday, settings.landmarkPack);

      const projection = formatLifetimeProjection({
        dailyAverageMinutes: totalMinsToday,
        remainingLifeYears: settings.remainingLifeYears,
        basis: settings.lifetimeBasis,
      });

      pill.update({
        site,
        stage: rotOutput.stage,
        rotPercent: rotOutput.percent,
        approxMetres: snap.approxMetresToday,
        itemsAdvanced: snap.itemsAdvancedToday,
        itemNoun: getItemNoun(site),
        label,
        comparisonLine,
        projectionLine: projection.headline,
        theme: resolveTheme(settings.hudTheme, colorSchemeQuery?.matches ?? true),
        position: settings.hudPositions[site] ?? null,
      });
    }
  };

  const blocker = startSurgicalBlocker({
    win: window,
    doc: document,
    site,
    getState: () => {
      const now = nowMs();
      const rules = cachedState?.settings.sites[site] ?? fallbackRules;
      const todayStats = cachedState?.dailyStats[getTodayKey(now)];
      return {
        rules,
        emergencyPassActive: isEmergencyPassActive(cachedState, now),
        emergencyPassUsedToday: Boolean(todayStats?.emergencyPassUsed),
      };
    },
    onBlockedSurface: (decision) => {
      const routeKey = `${decision.site}:${decision.route}`;
      if (lastLoggedBlockedRoute !== routeKey) {
        lastLoggedBlockedRoute = routeKey;
        void browser.runtime.sendMessage({
          type: "SCROLLROT_BLOCK_TRIGGERED",
          site,
        });
      }
      if (decision.isPermalink) {
        tracker.recordShortFormAdvance(window.location.pathname, nowMs());
      }
    },
    onUseEmergencyPass: async () => {
      const raw: unknown = await browser.runtime.sendMessage({
        type: "SCROLLROT_USE_EMERGENCY_PASS",
        site,
      });
      const response =
        typeof raw === "object" && raw !== null
          ? (raw as { ok?: boolean; expiresAtMs?: number })
          : undefined;
      if (response?.ok) {
        storage.invalidateCache();
        cachedState = await storage.load();
        const expiresAt = response.expiresAtMs ?? nowMs() + DEFAULT_EMERGENCY_PASS_MS;
        const delayMs = Math.max(0, expiresAt - nowMs());
        window.setTimeout(() => {
          blocker.evaluateCurrentPage();
          syncRotAndPill();
        }, delayMs + 50);
      }
    },
  });

  // Load persisted rules & today's telemetry baseline immediately after document_start CSS
  cachedState = await storage.load();
  const todayBaseline = cachedState.dailyStats[getTodayKey(nowMs())];
  if (todayBaseline) {
    tracker.syncExternalBaseline(todayBaseline.scrollPixels, todayBaseline.itemsAdvanced);
  }
  const initialDecision = blocker.evaluateCurrentPage();
  syncRotAndPill(initialDecision?.route, initialDecision?.isPermalink);

  const mount = () => {
    if (!document.body && !document.documentElement) {
      return;
    }
    const settings = cachedState?.settings ?? defaultSettings;
    const snap = tracker.getSnapshot();
    pill = mountShadowPill(
      document,
      {
        site,
        stage: "fresh",
        rotPercent: 0,
        approxMetres: snap.approxMetresToday,
        itemsAdvanced: snap.itemsAdvancedToday,
        itemNoun: getItemNoun(site),
        label: site.replace(".com", ""),
        comparisonLine: formatEverydayComparison(snap.approxMetresToday, settings.landmarkPack),
        projectionLine: formatLifetimeProjection({
          dailyAverageMinutes: 0,
          remainingLifeYears: settings.remainingLifeYears,
          basis: settings.lifetimeBasis,
        }).headline,
        theme: resolveTheme(settings.hudTheme, colorSchemeQuery?.matches ?? true),
        position: settings.hudPositions[site] ?? null,
      },
      {
        onPositionChange: (pos) => {
          void browser.runtime.sendMessage({
            type: "SCROLLROT_SAVE_HUD_POS",
            site,
            pos,
          });
        },
      },
    );
    syncRotAndPill();

    const route = document.documentElement.getAttribute("data-sr-route") ?? "unknown";
    const health = runSelectorHealthCheck(document, site, route, nowMs());
    if (import.meta.env.DEV) {
      console.debug("[ScrollRot] selector health", {
        site: health.site,
        route: health.route,
        matchedGroups: health.matchedGroups,
        zeroMatchGroups: health.zeroMatchGroups,
      });
    }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", mount, { once: true });
  } else {
    mount();
  }

  // Capture-phase scroll & item telemetry (rAF-throttled)
  const detachTelemetry = attachTelemetryListeners({
    win: window,
    doc: document,
    tracker,
    getSurfaceType: () => adapter.classifySurface(currentRoute()),
    onUpdate: () => {
      syncRotAndPill();
    },
  });

  // Passive interaction tracking (throttled to <= once per 2s) for idle-accurate counting
  let lastRecordAttempt = 0;
  const markInteraction = () => {
    const now = nowMs();
    if (now - lastRecordAttempt >= 2000) {
      lastRecordAttempt = now;
      lastInteractionMs = now;
    }
  };
  const passiveOpts: AddEventListenerOptions = { passive: true, capture: true };
  window.addEventListener("pointerdown", markInteraction, passiveOpts);
  window.addEventListener("keydown", markInteraction, passiveOpts);
  window.addEventListener("wheel", markInteraction, passiveOpts);
  window.addEventListener("touchstart", markInteraction, passiveOpts);

  // React immediately when user toggles rules or scrubs debug slider in Popup/Dashboard
  const onStorageChanged = (changes: Record<string, { newValue?: unknown }>, areaName: string) => {
    if (areaName !== "local" || !(STORAGE_KEY in changes)) {
      return;
    }
    storage.invalidateCache();
    void storage.load().then((next) => {
      cachedState = next;
      const decision = blocker.evaluateCurrentPage();
      syncRotAndPill(decision?.route, decision?.isPermalink);
    });
  };
  browser.storage.onChanged.addListener(onStorageChanged);

  const sendHeartbeat = () => {
    if (
      isP1OptionalSite &&
      cachedState &&
      (cachedState.settings.featureFlags.p1Sites === false ||
        !cachedState.settings.sites[site]?.enabled)
    ) {
      return;
    }
    const now = nowMs();
    const isVisible = document.visibilityState === "visible";
    if (!isVisible) {
      return;
    }
    const isVideoPlaying = hasActivePlayingVideo(document);
    const recentlyInteracted = now - lastInteractionMs <= INTERACTION_RECENCY_MS;
    const { deltaPixels, deltaItems } = tracker.consumePendingDeltas();

    try {
      void browser.runtime
        .sendMessage({
          type: "SCROLLROT_HEARTBEAT",
          site,
          ts: now,
          isVisible,
          isVideoPlaying,
          recentlyInteracted,
          deltaPixels,
          deltaItems,
        })
        .then((raw) => {
          const response = raw as HeartbeatResponse | undefined;
          if (!response?.ok) {
            return;
          }
          tracker.syncExternalBaseline(response.scrollPixels, response.itemsAdvanced);
          if (cachedState) {
            const today = cachedState.dailyStats[response.dayKey];
            if (today) {
              today.rotDebtMs = response.rotDebtMs;
              today.extensionsGranted = response.extensionsGranted;
              today.extensionBonusMs = response.extensionBonusMs;
              today.scrollPixels = response.scrollPixels;
              today.itemsAdvanced = response.itemsAdvanced;
              today.lastActiveAtMs = now;
            }
          }
          syncRotAndPill();
        })
        .catch(() => {
          // Ignore transient extension reload errors
        });
    } catch {
      // Extension context may be invalidated during hot reload
    }
  };

  sendHeartbeat();
  const timer = window.setInterval(sendHeartbeat, HEARTBEAT_INTERVAL_MS);

  window.addEventListener(
    "pagehide",
    () => {
      getMountedSitesSet(window).delete(site);
      window.clearInterval(timer);
      const { deltaPixels, deltaItems } = tracker.consumePendingDeltas();
      if (deltaPixels > 0 || deltaItems > 0) {
        void browser.runtime
          .sendMessage({
            type: "SCROLLROT_HEARTBEAT",
            site,
            ts: nowMs(),
            isVisible: false,
            isVideoPlaying: false,
            recentlyInteracted: true,
            deltaPixels,
            deltaItems,
          })
          .catch(() => {});
      }
      detachTelemetry();
      window.removeEventListener("pointerdown", markInteraction, passiveOpts);
      window.removeEventListener("keydown", markInteraction, passiveOpts);
      window.removeEventListener("wheel", markInteraction, passiveOpts);
      window.removeEventListener("touchstart", markInteraction, passiveOpts);
      browser.storage.onChanged.removeListener(onStorageChanged);
      blocker.destroy();
      rotEffects.destroy();
      pill?.destroy();
    },
    { once: true },
  );
}
