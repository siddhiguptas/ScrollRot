"use client";

import { useState } from "react";
import { getRankTier, projectLifetimeYears } from "@scrollrot/shared";

interface WrappedClientProps {
  initialHours: number;
  initialReclaimed: number;
  initialMetres: number;
  initialStreak: number;
  yearlyEnabled: boolean;
  weeklyEnabled: boolean;
}

export function WrappedClient({
  initialHours,
  initialReclaimed,
  initialMetres,
  initialStreak,
  yearlyEnabled,
  weeklyEnabled,
}: WrappedClientProps) {
  const [hoursScrolled, setHoursScrolled] = useState(initialHours);
  const [hoursReclaimed, setHoursReclaimed] = useState(initialReclaimed);
  const [metres, setMetres] = useState(initialMetres);
  const [streakDays, setStreakDays] = useState(initialStreak);
  const [copied, setCopied] = useState(false);

  const dailyAvgMins = Math.round((hoursScrolled * 60) / 365);
  const rank = getRankTier(dailyAvgMins);
  const everest = Math.round((metres / 8849) * 100) / 100;
  const projectedYears = projectLifetimeYears(dailyAvgMins, 55);
  const weeklyHours = Math.round((hoursScrolled / 52) * 10) / 10;
  const weeklyReclaimed = Math.round((hoursReclaimed / 52) * 10) / 10;

  const summaryText = [
    `ScrollRot Wrapped ${new Date().getFullYear()} ${rank.badge}`,
    `${hoursScrolled}h scrolled · ${hoursReclaimed}h reclaimed`,
    `Thumb distance: ~${metres}m (${everest}x Mt. Everest)`,
    `Longest clean streak: ${streakDays} days`,
    `Rank: ${rank.title}`,
  ].join("\n");

  const copySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-zinc-700 bg-zinc-950 p-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
        <label className="space-y-1">
          <span className="font-mono text-zinc-400">Hours Spent This Year: {hoursScrolled}h</span>
          <input
            type="range"
            min={0}
            max={1200}
            step={5}
            value={hoursScrolled}
            onChange={(e) => setHoursScrolled(Number(e.target.value))}
            className="w-full accent-[#FF3B30]"
          />
        </label>
        <label className="space-y-1">
          <span className="font-mono text-zinc-400">Hours Saved: {hoursReclaimed}h</span>
          <input
            type="range"
            min={0}
            max={1200}
            step={5}
            value={hoursReclaimed}
            onChange={(e) => setHoursReclaimed(Number(e.target.value))}
            className="w-full accent-emerald-400"
          />
        </label>
        <label className="space-y-1">
          <span className="font-mono text-zinc-400">Distance Scrolled (m): {metres}m</span>
          <input
            type="range"
            min={0}
            max={50000}
            step={250}
            value={metres}
            onChange={(e) => setMetres(Number(e.target.value))}
            className="w-full accent-[#FAF9F6]"
          />
        </label>
        <label className="space-y-1">
          <span className="font-mono text-zinc-400">Best Clean Streak: {streakDays} days</span>
          <input
            type="range"
            min={0}
            max={365}
            step={1}
            value={streakDays}
            onChange={(e) => setStreakDays(Number(e.target.value))}
            className="w-full accent-emerald-400"
          />
        </label>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {weeklyEnabled && (
          <article className="border-2 border-[#FAF9F6] bg-[#161616] p-6 rounded shadow-[6px_6px_0px_#000000] space-y-4">
            <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">
              ☀️ Sunday Weekly Summary
            </p>
            <h2 className="text-2xl font-extrabold">{weeklyReclaimed}h saved this week</h2>
            <p className="text-sm text-zinc-300">
              Average week: ~{weeklyHours}h across Reels, Shorts, and feeds.
            </p>
            <div className="border-t border-dashed border-zinc-700 pt-3 font-mono text-xs text-zinc-400">
              Sunday tip: write down your main goal for Monday before you go to sleep.
            </div>
          </article>
        )}

        {yearlyEnabled && (
          <article className="border-2 border-[#111111] bg-[#FAF9F6] text-[#111111] p-6 rounded shadow-[6px_6px_0px_#111111] space-y-4">
            <div className="flex items-center justify-between border-b-2 border-dashed border-zinc-400 pb-2">
              <span className="font-mono text-xs font-bold uppercase tracking-wider">
                ScrollRot Wrapped {new Date().getFullYear()}
              </span>
              <span className="text-xl">{rank.badge}</span>
            </div>

            <div>
              <h2 className="text-2xl font-extrabold">{rank.title}</h2>
              <p className="text-xs text-zinc-700 mt-1">{rank.tagline}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 font-mono text-xs bg-zinc-100 border border-zinc-300 p-3 rounded">
              <div>
                <div className="text-zinc-600">Spent / Saved</div>
                <div className="text-base font-bold">
                  {hoursScrolled}h / {hoursReclaimed}h
                </div>
              </div>
              <div>
                <div className="text-zinc-600">Mt. Everest Height</div>
                <div className="text-base font-bold">{everest}x climb</div>
              </div>
              <div>
                <div className="text-zinc-600">Clean Streak</div>
                <div className="text-base font-bold">{streakDays} days</div>
              </div>
              <div>
                <div className="text-zinc-600">Over 55 Years</div>
                <div className="text-base font-bold">~{projectedYears} yrs</div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void copySummary()}
              className="w-full rounded border-2 border-[#111111] bg-[#111111] text-[#FAF9F6] py-2 font-mono text-xs font-bold cursor-pointer"
            >
              {copied ? "Copied Summary ✓" : "Copy Summary"}
            </button>
          </article>
        )}
      </div>
    </div>
  );
}
