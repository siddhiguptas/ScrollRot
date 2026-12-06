"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { buildReceiptData, encodeReceiptToken } from "@scrollrot/shared";
import { ThermalReceipt } from "./ThermalReceipt";
import { trackWebEvent } from "../lib/analytics";

const FAKE_CARDS = [
  {
    tag: "REEL #1",
    title: "3-Ingredient Pasta Hack (You've Seen This 4 Times)",
    bg: "from-amber-500/30 to-orange-600/30",
    emoji: "🍝",
  },
  {
    tag: "REEL #2",
    title: "My 4:15 AM Ice-Bath + Journaling Routine",
    bg: "from-sky-500/30 to-indigo-600/30",
    emoji: "🧊",
  },
  {
    tag: "REEL #3",
    title: "Watch Until The End (Nothing Actually Happens)",
    bg: "from-emerald-500/30 to-teal-600/30",
    emoji: "⏳",
  },
  {
    tag: "REEL #4",
    title: "Gas Station Sandwich Tier List Part 19",
    bg: "from-rose-500/30 to-pink-600/30",
    emoji: "🥪",
  },
] as const;

export function TryTheRotCard() {
  const [rotPct, setRotPct] = useState(0);
  const [metres, setMetres] = useState(0);
  const [cardIdx, setCardIdx] = useState(0);
  const [showReceipt, setShowReceipt] = useState(false);
  const [autoRunning, setAutoRunning] = useState(false);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const completedRef = useRef(false);

  const advanceRot = (deltaPct: number, deltaMetres: number) => {
    setRotPct((prev) => {
      const next = Math.min(100, prev + deltaPct);
      if (next >= 100 && !completedRef.current) {
        completedRef.current = true;
        setShowReceipt(true);
        trackWebEvent("try_rot_completed");
      }
      return next;
    });
    setMetres((m) => Math.round((m + deltaMetres) * 10) / 10);
  };

  useEffect(() => {
    if (!autoRunning) return;
    const start = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const pct = Math.min(100, Math.round((elapsed / 4500) * 100));
      setRotPct(pct);
      setMetres(Math.round((pct / 100) * 84 * 10) / 10);
      setCardIdx(Math.min(FAKE_CARDS.length - 1, Math.floor(pct / 26)));

      if (pct >= 100) {
        window.clearInterval(timer);
        setAutoRunning(false);
        if (!completedRef.current) {
          completedRef.current = true;
          setShowReceipt(true);
          trackWebEvent("try_rot_completed");
        }
      }
    }, 90);
    return () => window.clearInterval(timer);
  }, [autoRunning]);

  const grayscale = rotPct >= 85 ? 100 : rotPct > 60 ? Math.round(((rotPct - 60) / 25) * 100) : 0;
  const blurPx = rotPct >= 100 ? 1.8 : rotPct >= 85 ? 1 : 0;
  const stageLabel =
    rotPct >= 100
      ? "🧟 Rotten 100%"
      : rotPct >= 85
        ? "🍌 Brown"
        : rotPct >= 60
          ? "🥀 Wilting"
          : "🥬 Fresh";

  const demoToken = encodeReceiptToken({
    handle: "demo_scroller",
    dayKey: "2026-12-06",
    mode: "roast",
    basis: "24h",
    reelsMins: 48,
    shortsMins: 26,
    tiktokMins: 18,
    xMins: 12,
    redditMins: 10,
  });

  const sampleReceipt = buildReceiptData({
    handle: "you_just_scrolled",
    dayKey: "2026-12-06",
    apps: [
      { site: "instagram.com", label: "IG Reels", minutes: 48, metres: Math.max(12, metres) },
      { site: "youtube.com", label: "YT Shorts", minutes: 26, metres: 46.8 },
    ],
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      <div className="rounded-xl border-2 border-[#FAF9F6] bg-[#18181B] p-4 shadow-[6px_6px_0px_#000]">
        <div className="flex items-center justify-between font-mono text-xs mb-3">
          <span>{stageLabel}</span>
          <span className="tabular-nums">
            ~{metres}m · {rotPct}%
          </span>
        </div>

        <div
          ref={scrollerRef}
          tabIndex={0}
          aria-label="Interactive feed preview. Scroll inside or press Watch 5s Demo."
          onScroll={(e) => {
            const el = e.currentTarget;
            const max = Math.max(1, el.scrollHeight - el.clientHeight);
            const ratio = Math.min(1, el.scrollTop / max);
            const nextPct = Math.round(ratio * 100);
            setRotPct(nextPct);
            setMetres(Math.round(ratio * 84 * 10) / 10);
            setCardIdx(Math.min(FAKE_CARDS.length - 1, Math.floor(ratio * FAKE_CARDS.length)));
            if (nextPct >= 98 && !completedRef.current) {
              completedRef.current = true;
              setShowReceipt(true);
              trackWebEvent("try_rot_completed");
            }
          }}
          style={{
            filter: `grayscale(${grayscale}%) blur(${blurPx}px)`,
            transition: "filter 120ms linear",
          }}
          className="h-[290px] overflow-y-auto rounded-lg border-2 border-zinc-700 bg-zinc-950 p-3 space-y-3"
        >
          {FAKE_CARDS.map((card, i) => (
            <div
              key={card.tag}
              onClick={() => advanceRot(26, 21)}
              className={`min-h-[210px] rounded-lg border border-zinc-700 bg-gradient-to-br ${card.bg} p-4 flex flex-col justify-between cursor-pointer`}
            >
              <div className="flex justify-between font-mono text-[11px] text-zinc-200">
                <span>{card.tag}</span>
                <span>{i === cardIdx ? "Playing · tap or scroll" : "Scroll down ↓"}</span>
              </div>
              <div className="text-5xl text-center my-4" aria-hidden="true">
                {card.emoji}
              </div>
              <p className="font-bold text-sm leading-snug text-[#FAF9F6]">{card.title}</p>
            </div>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              completedRef.current = false;
              setShowReceipt(false);
              setRotPct(0);
              setMetres(0);
              setAutoRunning(true);
            }}
            className="flex-1 rounded border-2 border-[#FAF9F6] bg-[#FF3B30] px-3 py-2 font-mono text-xs font-bold text-white cursor-pointer"
          >
            {autoRunning ? "Fading feed (5s)…" : "Watch 5s Demo"}
          </button>
          <Link
            href={`/r/${demoToken}`}
            className="rounded border-2 border-[#FAF9F6] bg-[#FAF9F6] px-3 py-2 font-mono text-xs font-bold text-[#111111]"
          >
            Make My Receipt →
          </Link>
        </div>
      </div>

      <div className="flex flex-col items-center justify-center min-h-[340px]">
        {showReceipt ? (
          <div className="space-y-3 flex flex-col items-center w-full">
            <ThermalReceipt
              data={sampleReceipt}
              stage="rotten"
              basis="24h"
              mode="roast"
              variant="dark"
              printing
            />
            <Link
              href={`/r/${demoToken}`}
              className="font-mono text-xs underline text-zinc-300 hover:text-[#FAF9F6]"
            >
              Customize your receipt &amp; save image →
            </Link>
          </div>
        ) : (
          <div className="rounded-xl border-2 border-dashed border-zinc-700 p-6 text-center max-w-sm space-y-2">
            <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">
              Live Receipt Preview
            </p>
            <p className="text-sm text-zinc-200">
              Scroll the sample feed on the left (or tap <strong>Watch 5s Demo</strong>) to watch
              the colour fade, the scroll slow down, and your receipt print out.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
