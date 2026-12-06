import {
  DEFAULT_EMERGENCY_PASS_MS,
  computeElapsedMs,
  createEmptyDailyStats,
  getDayKey,
  type HudPosition,
  type IntentTag,
} from "@scrollrot/shared";
import { browser } from "wxt/browser";
import { defineBackground } from "wxt/utils/define-background";
import { updateAmbientToolbarIcon } from "../lib/badgeIcon.js";
import { pickMessage, recordMessageShown } from "../lib/messages.js";
import { sendRemotePactEvent } from "../lib/pactClient.js";
import { syncP1DynamicContentScriptsWithReport } from "../lib/p1Permissions.js";
import { MAX_DAILY_EXTENSIONS, applyAwayHealing, computeRotState } from "../lib/rotEngine.js";
import { STORAGE_KEY, ScrollRotStorage } from "../lib/storage.js";
import { nowMs } from "../lib/time.js";

const ALARM_NAME = "scrollrot-housekeeping";
const MAX_HEARTBEAT_DELTA_MS = 60_000;
const IDLE_THRESHOLD_SECONDS = 60;
const PACT_HEARTBEAT_INTERVAL_MS = 2 * 60_000;

type RuntimeMessage =
  | {
      type: "SCROLLROT_HEARTBEAT";
      site: string;
      ts: number;
      isVisible: boolean;
      isVideoPlaying: boolean;
      recentlyInteracted: boolean;
      deltaPixels: number;
      deltaItems: number;
    }
  | { type: "SCROLLROT_SAVE_HUD_POS"; site: string; pos: HudPosition }
  | { type: "SCROLLROT_USE_EMERGENCY_PASS"; site: string }
  | { type: "SCROLLROT_BLOCK_TRIGGERED"; site: string }
  | {
      type: "SCROLLROT_REQUEST_EXTENSION";
      site: string;
      excuseText?: string;
      intentTag?: IntentTag;
      grantedMins?: number;
    }
  | { type: "SCROLLROT_SAVE_LATER"; site: string; label: string; url?: string }
  | {
      type: "SCROLLROT_PICK_MESSAGE";
      site: string;
      stage:
        "checkin" | "mid" | "wilting" | "brown" | "rotten" | "compost" | "positive" | "special";
      mins?: number;
      reels?: number;
      metres?: number;
    }
  | { type: "SCROLLROT_PACT_BREAK"; site: string; excuse?: string }
  | { type: "SCROLLROT_PACT_FORFEIT" }
  | { type: "SCROLLROT_SYNC_P1_SCRIPTS" }
  | { type: "SCROLLROT_CLOSE_TAB" };

function parseRuntimeMessage(msg: unknown): RuntimeMessage | null {
  if (typeof msg !== "object" || msg === null) {
    return null;
  }
  const rec = msg as Record<string, unknown>;
  if (rec.type === "SCROLLROT_CLOSE_TAB") {
    return { type: "SCROLLROT_CLOSE_TAB" };
  }
  if (rec.type === "SCROLLROT_PACT_FORFEIT") {
    return { type: "SCROLLROT_PACT_FORFEIT" };
  }
  if (rec.type === "SCROLLROT_SYNC_P1_SCRIPTS") {
    return { type: "SCROLLROT_SYNC_P1_SCRIPTS" };
  }
  if (typeof rec.site !== "string") {
    return null;
  }
  if (rec.type === "SCROLLROT_PACT_BREAK") {
    return {
      type: "SCROLLROT_PACT_BREAK",
      site: rec.site,
      ...(typeof rec.excuse === "string" ? { excuse: rec.excuse.slice(0, 220) } : {}),
    };
  }
  if (rec.type === "SCROLLROT_HEARTBEAT") {
    return {
      type: "SCROLLROT_HEARTBEAT",
      site: rec.site,
      ts: typeof rec.ts === "number" ? rec.ts : nowMs(),
      isVisible: rec.isVisible !== false,
      isVideoPlaying: Boolean(rec.isVideoPlaying),
      recentlyInteracted: rec.recentlyInteracted !== false,
      deltaPixels:
        typeof rec.deltaPixels === "number" && Number.isFinite(rec.deltaPixels)
          ? Math.max(0, Math.round(rec.deltaPixels))
          : 0,
      deltaItems:
        typeof rec.deltaItems === "number" && Number.isFinite(rec.deltaItems)
          ? Math.max(0, Math.round(rec.deltaItems))
          : 0,
    };
  }
  if (rec.type === "SCROLLROT_SAVE_HUD_POS" && typeof rec.pos === "object" && rec.pos !== null) {
    const pos = rec.pos as { x?: unknown; y?: unknown };
    if (typeof pos.x === "number" && typeof pos.y === "number") {
      return {
        type: "SCROLLROT_SAVE_HUD_POS",
        site: rec.site,
        pos: { x: Math.round(pos.x), y: Math.round(pos.y) },
      };
    }
    return null;
  }
  if (rec.type === "SCROLLROT_USE_EMERGENCY_PASS") {
    return { type: "SCROLLROT_USE_EMERGENCY_PASS", site: rec.site };
  }
  if (rec.type === "SCROLLROT_BLOCK_TRIGGERED") {
    return { type: "SCROLLROT_BLOCK_TRIGGERED", site: rec.site };
  }
  if (rec.type === "SCROLLROT_REQUEST_EXTENSION") {
    return {
      type: "SCROLLROT_REQUEST_EXTENSION",
      site: rec.site,
      ...(typeof rec.excuseText === "string" ? { excuseText: rec.excuseText.slice(0, 280) } : {}),
      ...(typeof rec.intentTag === "string" ? { intentTag: rec.intentTag as IntentTag } : {}),
      ...(typeof rec.grantedMins === "number" && Number.isFinite(rec.grantedMins)
        ? { grantedMins: Math.max(1, Math.min(10, Math.round(rec.grantedMins))) }
        : {}),
    };
  }
  if (rec.type === "SCROLLROT_SAVE_LATER") {
    return {
      type: "SCROLLROT_SAVE_LATER",
      site: rec.site,
      label: typeof rec.label === "string" ? rec.label.slice(0, 120) : rec.site,
      ...(typeof rec.url === "string" ? { url: rec.url.slice(0, 300) } : {}),
    };
  }
  if (rec.type === "SCROLLROT_PICK_MESSAGE" && typeof rec.stage === "string") {
    return {
      type: "SCROLLROT_PICK_MESSAGE",
      site: rec.site,
      stage: rec.stage as Extract<RuntimeMessage, { type: "SCROLLROT_PICK_MESSAGE" }>["stage"],
      ...(typeof rec.mins === "number" ? { mins: rec.mins } : {}),
      ...(typeof rec.reels === "number" ? { reels: rec.reels } : {}),
      ...(typeof rec.metres === "number" ? { metres: rec.metres } : {}),
    };
  }
  return null;
}

function refreshToolbarIconFromState(
  state: Awaited<ReturnType<ScrollRotStorage["load"]>>,
  now: number,
): void {
  const dayKey = getDayKey(now);
  const todayStats = state.dailyStats[dayKey];
  const rotOut = computeRotState({
    rotDebtMs: todayStats?.rotDebtMs ?? 0,
    dailyBudgetMins: state.settings.sharedDailyBudgetMins,
    extensionsGranted: todayStats?.extensionsGranted ?? 0,
    ...(todayStats?.extensionBonusMs !== undefined
      ? { extensionBonusMs: todayStats.extensionBonusMs }
      : {}),
    surfaceType: "neutral",
    nowMs: now,
    settings: state.settings,
  });
  void updateAmbientToolbarIcon(rotOut.percent, rotOut.stage);
}

/**
 * Stateless MV3 service worker.
 * Never uses setInterval: persists millisecond timestamps in chrome.storage.local,
 * computes elapsed time from deltas, checks browser.idle, and uses chrome.alarms.
 */
export default defineBackground(() => {
  const storage = new ScrollRotStorage();

  const ensureAlarm = () => {
    void browser.alarms.create(ALARM_NAME, { periodInMinutes: 1 });
  };

  const syncP1FromState = (
    state: Awaited<ReturnType<ScrollRotStorage["load"]>>,
    injectOpenTabs = true,
  ) =>
    syncP1DynamicContentScriptsWithReport({
      featureEnabled: state.settings.featureFlags.p1Sites,
      injectOpenTabs,
      enabledSites: {
        "x.com": Boolean(state.settings.sites["x.com"]?.enabled),
        "reddit.com": Boolean(state.settings.sites["reddit.com"]?.enabled),
        "linkedin.com": Boolean(state.settings.sites["linkedin.com"]?.enabled),
        "facebook.com": Boolean(state.settings.sites["facebook.com"]?.enabled),
      },
    });

  const updateUninstallUrl = (installedAtMs: number, now: number) => {
    const cohort = now - installedAtMs <= 48 * 60 * 60 * 1000 ? "48h" : "retained";
    try {
      void browser.runtime.setUninstallURL?.(`https://scrollrot.app/uninstall?cohort=${cohort}`);
    } catch {
      // Ignore if unsupported in test or embedded WebView
    }
  };

  browser.runtime.onInstalled.addListener((details) => {
    ensureAlarm();
    const now = nowMs();
    void storage.load().then((state) => {
      refreshToolbarIconFromState(state, now);
      void syncP1FromState(state);
      updateUninstallUrl(state.installedAtMs, now);
      if (details.reason === "install" && !state.onboardingCompleted) {
        void browser.tabs.create({ url: browser.runtime.getURL("/onboarding.html") });
      }
    });
  });

  browser.runtime.onStartup.addListener(() => {
    ensureAlarm();
    const now = nowMs();
    void storage.load().then((state) => {
      refreshToolbarIconFromState(state, now);
      void syncP1FromState(state);
      updateUninstallUrl(state.installedAtMs, now);
    });
  });

  const extractP1Signature = (raw: unknown): string => {
    if (typeof raw !== "object" || raw === null) return "";
    const settings = (raw as { settings?: Record<string, unknown> }).settings;
    if (!settings || typeof settings !== "object") return "";
    const flags = settings.featureFlags as { p1Sites?: unknown } | undefined;
    const sites = settings.sites as Record<string, { enabled?: unknown } | undefined> | undefined;
    return [
      Boolean(flags?.p1Sites),
      Boolean(sites?.["x.com"]?.enabled),
      Boolean(sites?.["reddit.com"]?.enabled),
      Boolean(sites?.["linkedin.com"]?.enabled),
      Boolean(sites?.["facebook.com"]?.enabled),
    ].join(":");
  };

  browser.permissions?.onAdded?.addListener(() => {
    storage.invalidateCache();
    void storage.load().then((state) => syncP1FromState(state, true));
  });
  browser.permissions?.onRemoved?.addListener(() => {
    storage.invalidateCache();
    void storage.load().then((state) => syncP1FromState(state, false));
  });
  browser.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "local" || !(STORAGE_KEY in changes)) {
      return;
    }
    const change = changes[STORAGE_KEY];
    if (extractP1Signature(change?.oldValue) === extractP1Signature(change?.newValue)) {
      return;
    }
    storage.invalidateCache();
    void storage.load().then((state) => syncP1FromState(state, true));
  });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name !== ALARM_NAME) {
      return;
    }
    const now = nowMs();
    let pactToHeartbeat: Parameters<typeof sendRemotePactEvent>[0] | null = null;

    void storage
      .update(
        (draft) => {
          const lastHb = draft.activeSession.lastHeartbeatMs;
          if (lastHb !== null && computeElapsedMs(lastHb, now) > MAX_HEARTBEAT_DELTA_MS) {
            draft.activeSession.activeSite = null;
            draft.activeSession.activeTabId = null;
            draft.activeSession.lastTickMs = null;
          }
          const pact = draft.activePact;
          if (
            pact &&
            pact.heartbeatEnabled &&
            !pact.pactId.startsWith("local-") &&
            !pact.broken &&
            !pact.forfeited &&
            now < pact.endsAt
          ) {
            const lastSent = pact.lastHeartbeatSentMs ?? 0;
            if (now - lastSent >= PACT_HEARTBEAT_INTERVAL_MS) {
              pact.lastHeartbeatSentMs = now;
              pactToHeartbeat = { ...pact };
            }
          }
        },
        { immediate: true },
      )
      .then((state) => {
        refreshToolbarIconFromState(state, now);
        if (pactToHeartbeat) {
          void sendRemotePactEvent(pactToHeartbeat, { event: "heartbeat" });
        }
      });
  });

  browser.runtime.onMessage.addListener((rawMessage, sender, sendResponse) => {
    const message = parseRuntimeMessage(rawMessage);
    if (!message) {
      return false;
    }

    const now = nowMs();

    if (message.type === "SCROLLROT_SYNC_P1_SCRIPTS") {
      storage.invalidateCache();
      void storage
        .load()
        .then((state) => syncP1FromState(state, true))
        .then((report) => {
          sendResponse({
            ok: true,
            matches: report.matches,
            injectedTabCount: report.injectedTabIds.length,
          });
        })
        .catch(() => sendResponse({ ok: false, matches: [], injectedTabCount: 0 }));
      return true;
    }

    if (message.type === "SCROLLROT_CLOSE_TAB") {
      const tabId = sender.tab?.id;
      if (typeof tabId === "number") {
        void browser.tabs
          .remove(tabId)
          .then(() => sendResponse({ ok: true }))
          .catch(() => sendResponse({ ok: false }));
      } else {
        sendResponse({ ok: false });
      }
      return true;
    }

    if (message.type === "SCROLLROT_SAVE_HUD_POS") {
      void storage
        .update((draft) => {
          draft.settings.hudPositions[message.site] = message.pos;
        })
        .then(() => sendResponse({ ok: true }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }

    if (message.type === "SCROLLROT_SAVE_LATER") {
      void storage
        .update(
          (draft) => {
            draft.laterList.unshift({
              id: `later-${now}`,
              ts: now,
              site: message.site,
              label: message.label,
              ...(message.url ? { url: message.url } : {}),
            });
            draft.laterList = draft.laterList.slice(0, 100);
          },
          { immediate: true },
        )
        .then(() => sendResponse({ ok: true }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }

    if (message.type === "SCROLLROT_PICK_MESSAGE") {
      let pickedText = "";
      let pickedExit = "";
      let careOverrideActive = false;

      void storage
        .update((draft) => {
          const picked = pickMessage({
            stage: message.stage,
            tone: draft.settings.tone,
            hinglish: draft.settings.hinglish,
            history: draft.messageHistory,
            nowMs: now,
            landmarkPack: draft.settings.landmarkPack,
            vars: {
              site: message.site,
              ...(message.mins !== undefined ? { mins: message.mins } : {}),
              ...(message.reels !== undefined ? { reels: message.reels } : {}),
              ...(message.metres !== undefined ? { metres: message.metres } : {}),
            },
          });
          pickedText = picked.text;
          pickedExit = picked.exit;
          careOverrideActive = picked.careOverrideActive;
          draft.messageHistory = recordMessageShown(draft.messageHistory, picked.line.id, now);
        })
        .then(() => {
          sendResponse({ ok: true, text: pickedText, exit: pickedExit, careOverrideActive });
        })
        .catch(() => {
          sendResponse({ ok: false });
        });

      return true;
    }

    if (message.type === "SCROLLROT_USE_EMERGENCY_PASS") {
      let granted = false;
      let expiresAtMs: number | null = null;
      let brokenPact: Parameters<typeof sendRemotePactEvent>[0] | null = null;

      void storage
        .update(
          (draft) => {
            const dayKey = getDayKey(now);
            let stats = draft.dailyStats[dayKey];
            if (!stats) {
              stats = createEmptyDailyStats(now);
              draft.dailyStats[dayKey] = stats;
            }
            if (!stats.emergencyPassUsed) {
              stats.emergencyPassUsed = true;
              expiresAtMs = now + DEFAULT_EMERGENCY_PASS_MS;
              stats.emergencyPassExpiresAtMs = expiresAtMs;
              stats.lastUpdatedMs = now;
              granted = true;

              const pact = draft.activePact;
              if (pact && !pact.broken && !pact.forfeited && now < pact.endsAt) {
                pact.broken = true;
                pact.brokenAt = now;
                if (!pact.pactId.startsWith("local-")) {
                  brokenPact = { ...pact };
                }
              }
            }
          },
          { immediate: true },
        )
        .then(() => {
          if (brokenPact) {
            void sendRemotePactEvent(brokenPact, {
              event: "break",
              site: message.site,
            });
          }
          sendResponse({ ok: granted, expiresAtMs });
        })
        .catch(() => {
          sendResponse({ ok: false, expiresAtMs: null });
        });

      return true;
    }

    if (message.type === "SCROLLROT_REQUEST_EXTENSION") {
      let granted = false;
      let extensionsGranted = 0;
      let brokenPact: Parameters<typeof sendRemotePactEvent>[0] | null = null;

      void storage
        .update(
          (draft) => {
            const dayKey = getDayKey(now);
            let stats = draft.dailyStats[dayKey];
            if (!stats) {
              stats = createEmptyDailyStats(now);
              draft.dailyStats[dayKey] = stats;
            }
            if (stats.extensionsGranted < MAX_DAILY_EXTENSIONS) {
              const mins = message.grantedMins ?? 5;
              stats.extensionsGranted += 1;
              stats.extensionBonusMs = (stats.extensionBonusMs ?? 0) + mins * 60_000;
              stats.lastUpdatedMs = now;
              granted = true;

              if (message.excuseText) {
                draft.hallOfExcuses.push({
                  id: `excuse-${now}`,
                  ts: now,
                  site: message.site,
                  text: message.excuseText,
                  mission: message.excuseText,
                  ...(message.intentTag ? { intentTag: message.intentTag } : {}),
                  grantedMins: mins,
                });
                if (draft.hallOfExcuses.length > 500) {
                  draft.hallOfExcuses = draft.hallOfExcuses.slice(-500);
                }
              }

              const pact = draft.activePact;
              if (pact && !pact.broken && !pact.forfeited && now < pact.endsAt) {
                pact.broken = true;
                pact.brokenAt = now;
                if (!pact.pactId.startsWith("local-")) {
                  brokenPact = { ...pact };
                }
              }
            }
            extensionsGranted = stats.extensionsGranted;
          },
          { immediate: true },
        )
        .then((updated) => {
          refreshToolbarIconFromState(updated, now);
          if (brokenPact) {
            void sendRemotePactEvent(brokenPact, {
              event: "break",
              site: message.site,
              ...(message.excuseText ? { excuse: message.excuseText } : {}),
            });
          }
          sendResponse({ ok: granted, extensionsGranted });
        })
        .catch(() => {
          sendResponse({ ok: false, extensionsGranted: 0 });
        });

      return true;
    }

    if (message.type === "SCROLLROT_PACT_FORFEIT") {
      let targetPact: Parameters<typeof sendRemotePactEvent>[0] | null = null;
      void storage
        .update(
          (draft) => {
            const pact = draft.activePact;
            if (pact && !pact.broken && !pact.forfeited) {
              pact.forfeited = true;
              pact.forfeitedAt = now;
              if (!pact.pactId.startsWith("local-")) {
                targetPact = { ...pact };
              }
            }
          },
          { immediate: true },
        )
        .then(() => {
          if (targetPact) {
            void sendRemotePactEvent(targetPact, { event: "forfeit" });
          }
          sendResponse({ ok: true });
        })
        .catch(() => sendResponse({ ok: false }));
      return true;
    }

    if (message.type === "SCROLLROT_PACT_BREAK") {
      let targetPact: Parameters<typeof sendRemotePactEvent>[0] | null = null;
      void storage
        .update(
          (draft) => {
            const pact = draft.activePact;
            if (pact && !pact.broken && !pact.forfeited) {
              pact.broken = true;
              pact.brokenAt = now;
              if (!pact.pactId.startsWith("local-")) {
                targetPact = { ...pact };
              }
            }
          },
          { immediate: true },
        )
        .then(() => {
          if (targetPact) {
            void sendRemotePactEvent(targetPact, {
              event: "break",
              site: message.site,
              ...(message.excuse ? { excuse: message.excuse } : {}),
            });
          }
          sendResponse({ ok: true });
        })
        .catch(() => sendResponse({ ok: false }));
      return true;
    }

    if (message.type === "SCROLLROT_BLOCK_TRIGGERED") {
      void storage
        .update((draft) => {
          const dayKey = getDayKey(now);
          let stats = draft.dailyStats[dayKey];
          if (!stats) {
            stats = createEmptyDailyStats(now);
            draft.dailyStats[dayKey] = stats;
          }
          stats.blocksTriggered += 1;
          stats.lastUpdatedMs = now;
        })
        .then(() => {
          sendResponse({ ok: true });
        })
        .catch(() => {
          sendResponse({ ok: false });
        });

      return true;
    }

    // SCROLLROT_HEARTBEAT: verify OS idle state (unless a video is actively playing)
    const tabId = sender.tab?.id ?? null;

    void browser.idle
      .queryState(IDLE_THRESHOLD_SECONDS)
      .catch(() => "active" as const)
      .then((idleState) =>
        storage.update(
          (draft) => {
            const dayKey = getDayKey(now);
            let stats = draft.dailyStats[dayKey];
            if (!stats) {
              stats = createEmptyDailyStats(now);
              draft.dailyStats[dayKey] = stats;
            }

            if (stats.lastActiveAtMs) {
              const awayMs = computeElapsedMs(stats.lastActiveAtMs, now);
              const { remainingDebtMs } = applyAwayHealing(stats.rotDebtMs, awayMs);
              stats.rotDebtMs = remainingDebtMs;
            }

            if (message.deltaPixels > 0) {
              stats.scrollPixels += message.deltaPixels;
              stats.lastUpdatedMs = now;
            }
            if (message.deltaItems > 0) {
              stats.itemsAdvanced += message.deltaItems;
              stats.lastUpdatedMs = now;
            }

            const osAllowsCounting = idleState === "active" || message.isVideoPlaying;
            const userActive =
              message.isVisible &&
              osAllowsCounting &&
              (message.recentlyInteracted || message.isVideoPlaying);

            const hasPriorSession = draft.activeSession.lastTickMs !== null;
            const rawDeltaMs = hasPriorSession
              ? computeElapsedMs(draft.activeSession.lastTickMs, now)
              : 0;
            const clampedDeltaMs = Math.min(rawDeltaMs, MAX_HEARTBEAT_DELTA_MS);

            if (userActive && clampedDeltaMs > 0) {
              const prevSecs = stats.secondsBySite[message.site] ?? 0;
              stats.secondsBySite[message.site] = prevSecs + Math.round(clampedDeltaMs / 1000);
              stats.rotDebtMs += clampedDeltaMs;
              stats.lastActiveAtMs = now;
              stats.lastUpdatedMs = now;
            } else if (userActive) {
              stats.lastActiveAtMs = now;
              stats.lastUpdatedMs = now;
            }

            draft.activeSession = {
              activeSite: message.site,
              activeTabId: tabId,
              lastHeartbeatMs: now,
              lastTickMs: userActive ? now : null,
            };
          },
          { immediate: false },
        ),
      )
      .then((updated) => {
        refreshToolbarIconFromState(updated, now);
        const dayKey = getDayKey(now);
        const todayStats = updated.dailyStats[dayKey];
        const rotDebtMs = todayStats?.rotDebtMs ?? 0;
        const extensionsGranted = todayStats?.extensionsGranted ?? 0;
        const dailyBudgetMins =
          updated.settings.sharedDailyBudgetMins ||
          updated.settings.sites[message.site]?.dailyLimitMins ||
          45;

        sendResponse({
          ok: true,
          dayKey,
          rotDebtMs,
          dailyBudgetMins,
          extensionsGranted,
          extensionBonusMs: todayStats?.extensionBonusMs ?? 0,
          scrollPixels: todayStats?.scrollPixels ?? 0,
          itemsAdvanced: todayStats?.itemsAdvanced ?? 0,
        });
      })
      .catch(() => {
        sendResponse({ ok: false });
      });

    return true;
  });
});
