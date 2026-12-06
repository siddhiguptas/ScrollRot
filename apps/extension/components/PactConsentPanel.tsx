import { useState } from "preact/hooks";
import { browser } from "wxt/browser";
import { DEFAULT_PACT_GRACE_MS, type ActivePact } from "@scrollrot/shared";
import {
  DEFAULT_PACT_WEB_BASE_URL,
  createRemotePact,
  getPactPublicUrl,
  sendRemotePactEvent,
} from "../lib/pactClient.js";
import { ScrollRotStorage } from "../lib/storage.js";

interface PactConsentPanelProps {
  activePact: ActivePact | null;
  compact?: boolean;
  groupPactsEnabled?: boolean;
  onUpdated: (nextPact: ActivePact | null) => void;
}

export function PactConsentPanel({
  activePact,
  compact = false,
  groupPactsEnabled = true,
  onUpdated,
}: PactConsentPanelProps) {
  const [displayName, setDisplayName] = useState("Friend");
  const [durationMinutes, setDurationMinutes] = useState(90);
  const [stake, setStake] = useState("if I break it, I owe chai ☕");
  const [isGroup, setIsGroup] = useState(false);
  const [heartbeatEnabled, setHeartbeatEnabled] = useState(true);
  const [shareExcuseConsent, setShareExcuseConsent] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState("");
  const [webBaseUrl, setWebBaseUrl] = useState(DEFAULT_PACT_WEB_BASE_URL);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const isLocalOnly = activePact?.pactId.startsWith("local-");
  const now = Date.now();
  const isCompleted =
    Boolean(activePact) &&
    !activePact!.broken &&
    !activePact!.forfeited &&
    now >= activePact!.endsAt;

  const remainingMins = activePact ? Math.max(0, Math.ceil((activePact.endsAt - now) / 60_000)) : 0;

  const publicUrl =
    activePact && !isLocalOnly ? getPactPublicUrl(activePact.pactId, activePact.webBaseUrl) : null;

  const persistPact = async (next: ActivePact | null) => {
    const storage = new ScrollRotStorage();
    await storage.update(
      (draft) => {
        draft.activePact = next;
      },
      { immediate: true },
    );
    onUpdated(next);
  };

  const handleCreatePublic = async () => {
    setBusy(true);
    setError(null);
    try {
      const { activePact: created } = await createRemotePact(
        {
          displayName: displayName.trim() || "Friend",
          durationMinutes,
          ...(stake.trim() ? { stake: stake.trim() } : {}),
          ...(groupPactsEnabled && isGroup ? { isGroup: true } : {}),
          heartbeatEnabled,
          shareExcuseConsent,
          ...(webhookUrl.trim() ? { webhookUrl: webhookUrl.trim() } : {}),
        },
        webBaseUrl,
      );
      await persistPact(created);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate Pact link.");
    } finally {
      setBusy(false);
    }
  };

  const handleCreateLocal = async () => {
    const localPact: ActivePact = {
      pactId: `local-${Date.now().toString(36)}`,
      ownerToken: "local",
      endsAt: Date.now() + durationMinutes * 60_000,
      broken: false,
      forfeited: false,
      ...(stake.trim() ? { stake: stake.trim() } : {}),
      displayName: displayName.trim() || "Friend",
      heartbeatEnabled: false,
      shareExcuseConsent: false,
      graceWindowMs: DEFAULT_PACT_GRACE_MS,
    };
    await persistPact(localPact);
  };

  const handleForfeit = async () => {
    if (!activePact) return;
    setBusy(true);
    setError(null);
    try {
      const updated: ActivePact = {
        ...activePact,
        forfeited: true,
        forfeitedAt: Date.now(),
      };
      if (!isLocalOnly) {
        await sendRemotePactEvent(activePact, { event: "forfeit" });
      }
      await persistPact(updated);
    } finally {
      setBusy(false);
    }
  };

  if (activePact) {
    const statusLabel = activePact.broken
      ? "🔴 BROKEN"
      : activePact.forfeited
        ? "🤝 FORFEITED HONESTLY"
        : isCompleted
          ? "🏆 SURVIVED"
          : `🥬 LOCKED IN (${remainingMins}m left)`;

    return (
      <div class="space-y-3 text-xs">
        <div class="rounded border border-zinc-700 bg-zinc-950 p-3 space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <span class="font-mono font-bold text-[#FAF9F6]">{statusLabel}</span>
            <span class="font-mono text-[10px] text-zinc-400">
              {isLocalOnly ? "Local only" : `ID: ${activePact.pactId}`}
            </span>
          </div>
          {activePact.stake && (
            <p class="text-zinc-300">
              Stake: <strong class="text-[#FAF9F6]">{activePact.stake}</strong>
            </p>
          )}
          <p class="text-[11px] text-zinc-400">
            {isLocalOnly
              ? "Private timer — nothing sent online."
              : activePact.heartbeatEnabled
                ? "Live check-ins active (5-minute Wi-Fi grace). Deletes after 24 hours."
                : "Countdown shared by link (no background check-ins). Deletes after 24 hours."}
          </p>
        </div>

        {publicUrl && (
          <div class="space-y-1.5">
            <p class="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
              Shareable Focus Link
            </p>
            <div class="flex gap-1.5">
              <input
                type="text"
                readOnly
                value={publicUrl}
                aria-label="Shareable Focus Link"
                class="flex-1 rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 font-mono text-[11px] text-zinc-200"
              />
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(publicUrl).then(() => {
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1800);
                  });
                }}
                class="rounded border border-[#FAF9F6] bg-[#FAF9F6] px-2.5 py-1.5 font-mono text-[11px] font-bold text-[#111111] cursor-pointer"
              >
                {copied ? "Copied" : "Copy"}
              </button>
              <button
                type="button"
                onClick={() => {
                  void browser.tabs.create({ url: publicUrl });
                }}
                class="rounded border border-zinc-600 px-2.5 py-1.5 font-mono text-[11px] text-zinc-200 cursor-pointer"
              >
                Open
              </button>
            </div>
          </div>
        )}

        <div class="flex flex-wrap gap-2 pt-1">
          {!activePact.broken && !activePact.forfeited && !isCompleted && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleForfeit()}
              class="rounded border border-zinc-500 px-3 py-1.5 font-mono text-[11px] text-zinc-200 hover:border-[#FAF9F6] cursor-pointer"
            >
              {busy ? "Updating…" : "End Session Honestly"}
            </button>
          )}
          <button
            type="button"
            onClick={() => void persistPact(null)}
            class="rounded border border-zinc-700 px-3 py-1.5 font-mono text-[11px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
          >
            Clear Timer
          </button>
        </div>
      </div>
    );
  }

  return (
    <div class="space-y-3 text-xs">
      <aside class="rounded border border-zinc-700 bg-zinc-950 p-2.5 text-[11px] text-zinc-300 space-y-1">
        <p class="font-mono font-bold text-[#FAF9F6]">
          Private by default · Nothing shared unless you tap Share Focus Link
        </p>
        <p>
          Creating a link saves only your name, timer, stake, and status for 24 hours — then deletes
          itself automatically.
        </p>
      </aside>

      <div class={compact ? "space-y-2" : "grid grid-cols-2 gap-2.5"}>
        <label class="block space-y-1">
          <span class="text-zinc-400">Name on badge</span>
          <input
            type="text"
            maxLength={32}
            value={displayName}
            onInput={(e) => setDisplayName((e.target as HTMLInputElement).value)}
            class="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-100"
          />
        </label>

        <label class="block space-y-1">
          <span class="text-zinc-400">Focus duration</span>
          <select
            value={durationMinutes}
            onChange={(e) => setDurationMinutes(Number((e.target as HTMLSelectElement).value))}
            class="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-100"
          >
            <option value={30}>30 minutes</option>
            <option value={60}>60 minutes</option>
            <option value={90}>90 minutes</option>
            <option value={120}>2 hours</option>
            <option value={180}>3 hours</option>
          </select>
        </label>
      </div>

      <label class="block space-y-1">
        <span class="text-zinc-400">Friendly stake (optional)</span>
        <input
          type="text"
          maxLength={120}
          value={stake}
          onInput={(e) => setStake((e.target as HTMLInputElement).value)}
          placeholder="if I break it, I owe chai ☕"
          class="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-100"
        />
      </label>

      <label class="block space-y-1">
        <span class="text-zinc-400">Discord or Slack Alert Link (optional)</span>
        <input
          type="url"
          value={webhookUrl}
          onInput={(e) => setWebhookUrl((e.target as HTMLInputElement).value)}
          placeholder="https://discord.com/api/webhooks/..."
          class="w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 font-mono text-[11px] text-zinc-100"
        />
      </label>

      <div class="space-y-1.5 pt-0.5 text-[11px]">
        <label class="flex items-start gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={heartbeatEnabled}
            onChange={(e) => setHeartbeatEnabled((e.target as HTMLInputElement).checked)}
            class="mt-0.5 accent-[#FAF9F6]"
          />
          <span class="text-zinc-300">
            Send live check-ins (if your laptop sleeps or Wi-Fi drops, we wait 5 mins before
            pausing)
          </span>
        </label>

        <label class="flex items-start gap-2 cursor-pointer">
          <input
            type="checkbox"
            checked={shareExcuseConsent}
            onChange={(e) => setShareExcuseConsent((e.target as HTMLInputElement).checked)}
            class="mt-0.5 accent-[#FAF9F6]"
          />
          <span class="text-zinc-300">
            Show my unlock excuse on the shared page ONLY if I break this timer early
          </span>
        </label>

        {groupPactsEnabled && (
          <label class="flex items-start gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isGroup}
              onChange={(e) => setIsGroup((e.target as HTMLInputElement).checked)}
              class="mt-0.5 accent-[#FAF9F6]"
            />
            <span class="text-zinc-300">
              Allow friends with the link to join &amp; focus together
            </span>
          </label>
        )}
      </div>

      <div>
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          class="font-mono text-[10px] underline text-zinc-400 cursor-pointer"
        >
          {showAdvanced ? "Hide advanced settings" : "Advanced: custom website address"}
        </button>
        {showAdvanced && (
          <input
            type="url"
            value={webBaseUrl}
            onInput={(e) => setWebBaseUrl((e.target as HTMLInputElement).value)}
            aria-label="Pact Web Base URL"
            class="mt-1.5 w-full rounded border border-zinc-700 bg-zinc-900 px-2 py-1 font-mono text-[11px] text-zinc-200"
          />
        )}
      </div>

      {error && (
        <p role="alert" class="font-mono text-[11px] text-[#FF6B63]">
          {error}
        </p>
      )}

      <div class="flex flex-wrap gap-2 pt-1">
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleCreatePublic()}
          class="flex-1 rounded border-2 border-[#FAF9F6] bg-[#FAF9F6] px-3 py-2 font-mono text-xs font-bold text-[#111111] cursor-pointer"
        >
          {busy ? "Creating link…" : "Share Focus Link"}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleCreateLocal()}
          class="rounded border border-zinc-600 px-3 py-2 font-mono text-xs text-zinc-200 hover:border-[#FAF9F6] cursor-pointer"
        >
          Private Timer Only
        </button>
      </div>
    </div>
  );
}
