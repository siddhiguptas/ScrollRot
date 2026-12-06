"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  buildWhatsAppRoastUrl,
  computeLivePactStatus,
  type PublicPactView,
} from "@scrollrot/shared";

interface PactLiveClientProps {
  pactId: string;
  initialPact: PublicPactView | null;
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function formatClock(epochMs: number): string {
  try {
    return new Date(epochMs).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "";
  }
}

export function PactLiveClient({ pactId, initialPact }: PactLiveClientProps) {
  const [pact, setPact] = useState<PublicPactView | null>(initialPact);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [copied, setCopied] = useState(false);
  const [pageUrl, setPageUrl] = useState<string>(`https://scrollrot.app/pact/${pactId}`);
  const [joinName, setJoinName] = useState("");
  const [memberCreds, setMemberCreds] = useState<{
    memberId: string;
    memberToken: string;
  } | null>(null);
  const [groupBusy, setGroupBusy] = useState(false);
  const [groupError, setGroupError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setPageUrl(window.location.href);
      try {
        const stored = window.localStorage.getItem(`scrollrot-pact-member-${pactId}`);
        if (stored) {
          setMemberCreds(JSON.parse(stored) as { memberId: string; memberToken: string });
        }
      } catch {
        // Ignore storage error
      }
    }
  }, [pactId]);

  useEffect(() => {
    if (!pact) return;
    const tick = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(tick);
  }, [pact]);

  const live = useMemo(() => {
    if (!pact) return null;
    return computeLivePactStatus(pact, nowMs);
  }, [pact, nowMs]);

  useEffect(() => {
    if (!pact || !live) return;
    if (live.status !== "locked" && live.status !== "went_dark") return;

    let cancelled = false;
    const poll = async () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") {
        return;
      }
      try {
        const res = await fetch(`/api/pact/${encodeURIComponent(pactId)}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const json = (await res.json()) as { pact?: PublicPactView };
        if (!cancelled && json.pact) {
          setPact(json.pact);
        }
      } catch {
        // Ignore transient offline polls
      }
    };

    const interval = setInterval(() => {
      void poll();
    }, 15_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [pact, live, pactId]);

  if (!pact || !live) {
    return (
      <section className="border-2 border-[#FAF9F6] bg-[#161616] p-6 rounded space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">Pact · {pactId}</p>
        <h2 className="text-xl font-bold">Pact expired or not found</h2>
        <p className="text-sm text-zinc-300 leading-relaxed">
          ScrollRot pacts auto-delete after 24 hours so nothing lingers online. Either this focus
          session wrapped up yesterday or the link is wrong.
        </p>
        <div className="pt-2 flex flex-wrap gap-3">
          <Link
            href="/get"
            className="font-mono text-xs font-bold px-4 py-2 bg-[#FAF9F6] text-[#111111] rounded border-2 border-[#FAF9F6]"
          >
            Start your own Pact →
          </Link>
          <Link
            href="/"
            className="font-mono text-xs px-4 py-2 border border-zinc-600 text-zinc-200 rounded"
          >
            Try the Rot
          </Link>
        </div>
      </section>
    );
  }

  const effectivePact: PublicPactView = {
    ...pact,
    status: live.status,
    remainingMs: live.remainingMs,
  };
  const whatsAppUrl = buildWhatsAppRoastUrl(effectivePact, pageUrl);

  const statusMeta = (() => {
    switch (live.status) {
      case "broken":
        return {
          border: "border-[#FF3B30]",
          badgeBg: "bg-[#FF3B30] text-[#FAF9F6]",
          label: "🔴 PACT BROKEN",
          headline: `${pact.displayName} caved early`,
          subtext: pact.brokenAt
            ? `Broke at ${formatClock(pact.brokenAt)}${pact.brokenSite ? ` on ${pact.brokenSite}` : ""}.`
            : "Force-unlocked mid-session.",
        };
      case "went_dark":
        return {
          border: "border-amber-400",
          badgeBg: "bg-amber-400 text-[#111111]",
          label: "🌫️ CHECK-IN PAUSED",
          headline: `${pact.displayName} went offline`,
          subtext:
            "No check-in for 5+ minutes — probably a sleeping laptop or spotty Wi-Fi. Still counts as focusing!",
        };
      case "forfeited":
        return {
          border: "border-zinc-400",
          badgeBg: "bg-zinc-200 text-[#111111]",
          label: "🤝 FORFEITED HONESTLY",
          headline: `${pact.displayName} called it early`,
          subtext: pact.forfeitedAt
            ? `Stepped out at ${formatClock(pact.forfeitedAt)} instead of sneaking around the timer.`
            : "Ended the session honestly.",
        };
      case "completed":
        return {
          border: "border-emerald-400",
          badgeBg: "bg-emerald-400 text-[#111111]",
          label: "🏆 PACT SURVIVED",
          headline: `${pact.displayName} stayed locked in!`,
          subtext: "Finished the whole focus block with zero broken rules.",
        };
      default:
        return {
          border: "border-[#FAF9F6]",
          badgeBg: "bg-emerald-400 text-[#111111]",
          label: "🥬 LOCKED IN",
          headline: `${pact.displayName} is focusing right now`,
          subtext: pact.heartbeatEnabled
            ? "Live check-ins active (5-minute Wi-Fi grace)."
            : "Countdown running. Updates automatically if the session is stopped early.",
        };
    }
  })();

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="space-y-5">
      <section
        className={`border-2 ${statusMeta.border} bg-[#FAF9F6] text-[#111111] p-6 rounded shadow-[6px_6px_0px_#111111] space-y-5`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-dashed border-zinc-400 pb-3">
          <span className={`font-mono text-xs font-bold px-2.5 py-1 rounded ${statusMeta.badgeBg}`}>
            {statusMeta.label}
          </span>
          <span className="font-mono text-xs text-zinc-600">ID: {pact.pactId}</span>
        </div>

        <div className="space-y-1.5">
          <h2 className="text-2xl font-extrabold tracking-tight">{statusMeta.headline}</h2>
          <p className="text-sm text-zinc-700 leading-relaxed">{statusMeta.subtext}</p>
        </div>

        <div className="grid grid-cols-2 gap-3 bg-zinc-100 border border-zinc-300 p-4 rounded">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-600">
              {live.status === "completed" ? "Session Status" : "Remaining"}
            </p>
            <p className="font-mono text-2xl font-bold mt-0.5">
              {live.status === "completed"
                ? "00:00"
                : live.status === "broken" || live.status === "forfeited"
                  ? "ENDED"
                  : formatCountdown(live.remainingMs)}
            </p>
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-600">
              Started / Ends
            </p>
            <p className="font-mono text-sm font-semibold mt-1.5">
              {formatClock(pact.startedAt)} → {formatClock(pact.endsAt)}
            </p>
          </div>
        </div>

        {pact.stake && (
          <div className="border-2 border-[#111111] bg-amber-100 px-4 py-3 rounded">
            <p className="font-mono text-[11px] uppercase tracking-wider text-zinc-700">
              Stakes on the line
            </p>
            <p className="text-sm font-bold text-[#111111] mt-0.5">{pact.stake}</p>
          </div>
        )}

        {live.status === "broken" && pact.shareExcuseConsent && pact.brokenExcuse && (
          <div className="border-2 border-[#B31B14] bg-red-50 px-4 py-3 rounded">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#B31B14]">
              Logged Excuse (shared with consent)
            </p>
            <p className="text-sm italic text-[#111111] mt-1">&ldquo;{pact.brokenExcuse}&rdquo;</p>
          </div>
        )}

        {pact.isGroup && (
          <div className="border-2 border-[#111111] bg-white px-4 py-3 rounded space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[11px] font-bold uppercase tracking-wider text-zinc-700">
                Friends in This Session ({pact.members.length}/12)
              </p>
              <span className="font-mono text-[10px] text-zinc-500">Group Focus</span>
            </div>
            <ul className="space-y-1.5 text-xs">
              {pact.members.map((m) => (
                <li
                  key={m.id}
                  className="flex items-center justify-between rounded border border-zinc-200 px-2.5 py-1.5"
                >
                  <span className="font-semibold text-[#111111]">{m.displayName}</span>
                  <span className="font-mono text-[11px]">
                    {m.status === "broken"
                      ? "🔴 Broken"
                      : m.status === "forfeited"
                        ? "🤝 Forfeited"
                        : m.status === "completed"
                          ? "🏆 Survived"
                          : "🥬 Locked in"}
                  </span>
                </li>
              ))}
            </ul>

            {live.status === "locked" && !memberCreds && (
              <div className="flex gap-2 pt-1">
                <input
                  type="text"
                  maxLength={32}
                  value={joinName}
                  onChange={(e) => setJoinName(e.target.value)}
                  placeholder="Your name to join focus session"
                  className="flex-1 rounded border border-zinc-400 px-2.5 py-1.5 text-xs text-[#111111]"
                />
                <button
                  type="button"
                  disabled={groupBusy || !joinName.trim()}
                  onClick={() => {
                    void (async () => {
                      setGroupBusy(true);
                      setGroupError(null);
                      try {
                        const res = await fetch(`/api/pact/${encodeURIComponent(pactId)}/join`, {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ displayName: joinName.trim() }),
                        });
                        const json = (await res.json()) as {
                          pact?: PublicPactView;
                          memberId?: string;
                          memberToken?: string;
                          error?: string;
                        };
                        if (!res.ok || !json.pact || !json.memberId || !json.memberToken) {
                          setGroupError(json.error ?? "Could not join group pact.");
                        } else {
                          const creds = {
                            memberId: json.memberId,
                            memberToken: json.memberToken,
                          };
                          setPact(json.pact);
                          setMemberCreds(creds);
                          try {
                            window.localStorage.setItem(
                              `scrollrot-pact-member-${pactId}`,
                              JSON.stringify(creds),
                            );
                          } catch {
                            // Ignore storage failure
                          }
                        }
                      } finally {
                        setGroupBusy(false);
                      }
                    })();
                  }}
                  className="rounded border-2 border-[#111111] bg-[#111111] text-[#FAF9F6] px-3 py-1.5 font-mono text-[11px] font-bold cursor-pointer disabled:opacity-40"
                >
                  Join Pact
                </button>
              </div>
            )}

            {memberCreds && (
              <div className="flex flex-wrap gap-2 pt-1">
                {(
                  [
                    {
                      status: "forfeited" as const,
                      label: "Forfeit Honestly 🤝",
                      cls: "rounded border border-zinc-400 px-2.5 py-1 font-mono text-[11px] text-[#111111]",
                    },
                    {
                      status: "broken" as const,
                      label: "Admit Break 🔴",
                      cls: "rounded border border-[#FF3B30] px-2.5 py-1 font-mono text-[11px] text-[#B31B14]",
                    },
                  ] as const
                ).map((action) => (
                  <button
                    key={action.status}
                    type="button"
                    disabled={groupBusy}
                    onClick={() => {
                      void (async () => {
                        setGroupBusy(true);
                        try {
                          const res = await fetch(`/api/pact/${encodeURIComponent(pactId)}/join`, {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "status",
                              memberId: memberCreds.memberId,
                              memberToken: memberCreds.memberToken,
                              status: action.status,
                            }),
                          });
                          const json = (await res.json()) as { pact?: PublicPactView };
                          if (res.ok && json.pact) setPact(json.pact);
                        } finally {
                          setGroupBusy(false);
                        }
                      })();
                    }}
                    className={action.cls}
                  >
                    {action.label}
                  </button>
                ))}
              </div>
            )}

            {groupError && <p className="font-mono text-[11px] text-[#B31B14]">{groupError}</p>}
          </div>
        )}

        <div className="pt-2 border-t-2 border-dashed border-zinc-400 flex flex-wrap gap-2.5">
          <a
            href={whatsAppUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-xs font-bold px-4 py-2.5 bg-[#111111] text-[#FAF9F6] rounded hover:opacity-90"
          >
            {live.status === "broken" ? "Send WhatsApp Roast 👀" : "Ping on WhatsApp 💬"}
          </a>
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="font-mono text-xs font-bold px-4 py-2.5 border-2 border-[#111111] text-[#111111] rounded hover:bg-zinc-200"
          >
            {copied ? "Copied ✓" : "Copy Pact Link"}
          </button>
        </div>
      </section>

      <footer className="border border-zinc-800 bg-[#161616] rounded p-4 text-xs text-zinc-400 space-y-2">
        <p className="font-mono text-zinc-300">Private · Deletes itself after 24 hours</p>
        <p className="leading-relaxed">
          Your browsing stays strictly on your device. Only this focus timer link is saved
          temporarily for 24 hours because {pact.displayName} chose to share it.
        </p>
        <p>
          Want a friend to hold you accountable?{" "}
          <Link href="/get" className="underline text-[#FAF9F6] font-semibold">
            Get the ScrollRot extension →
          </Link>
        </p>
      </footer>
    </div>
  );
}
