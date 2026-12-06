"use client";

import { useMemo, useState } from "react";
import {
  clampReceiptInput,
  encodeReceiptToken,
  tokenInputToReceiptData,
  type ReceiptTokenInput,
} from "@scrollrot/shared";
import { ThermalReceipt } from "./ThermalReceipt";
import { trackWebEvent } from "../lib/analytics";

interface VsClientProps {
  initialA: ReceiptTokenInput;
  initialB: ReceiptTokenInput;
}

export function VsClient({ initialA, initialB }: VsClientProps) {
  const [bForm, setBForm] = useState<ReceiptTokenInput>(() => clampReceiptInput(initialB));
  const [copied, setCopied] = useState<boolean>(false);

  const aData = useMemo(() => tokenInputToReceiptData(initialA), [initialA]);
  const bData = useMemo(() => tokenInputToReceiptData(bForm), [bForm]);

  const aToken = useMemo(() => encodeReceiptToken(initialA), [initialA]);
  const bToken = useMemo(() => encodeReceiptToken(bForm), [bForm]);

  const winner =
    aData.totalMinutes === bData.totalMinutes
      ? "Dead tie!"
      : aData.totalMinutes < bData.totalMinutes
        ? `@${aData.handle} wins (fewer mins scrolled)`
        : `@${bData.handle} wins (fewer mins scrolled)`;

  const copyDuelLink = async () => {
    const url = `${window.location.origin}/vs?a=${encodeURIComponent(aToken)}&b=${encodeURIComponent(bToken)}`;
    try {
      await navigator.clipboard.writeText(url);
      trackWebEvent("vs_opened");
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border-2 border-[#FAF9F6] bg-[#18181B] p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">
            Head-to-Head Result
          </p>
          <p className="font-mono text-lg font-bold text-emerald-400 mt-0.5">{winner}</p>
        </div>
        <button
          type="button"
          onClick={() => void copyDuelLink()}
          className="rounded border-2 border-[#FAF9F6] bg-[#B91C1C] px-4 py-2 font-mono text-xs font-bold text-white cursor-pointer"
        >
          {copied ? "Link Copied ✓" : "Copy Matchup Link"}
        </button>
      </section>

      <section className="rounded-xl border border-zinc-700 bg-zinc-950 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        <label className="space-y-1">
          <span className="font-mono text-zinc-400">Your Name</span>
          <input
            type="text"
            value={bForm.handle}
            onChange={(e) => setBForm((p) => clampReceiptInput({ ...p, handle: e.target.value }))}
            className="w-full rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 font-mono"
          />
        </label>
        <label className="space-y-1">
          <span className="font-mono text-zinc-400">Your Reels (min): {bForm.reelsMins}</span>
          <input
            type="range"
            min={0}
            max={240}
            step={5}
            value={bForm.reelsMins}
            onChange={(e) =>
              setBForm((p) => clampReceiptInput({ ...p, reelsMins: Number(e.target.value) }))
            }
            className="w-full accent-[#FF3B30]"
          />
        </label>
        <label className="space-y-1">
          <span className="font-mono text-zinc-400">Your Shorts (min): {bForm.shortsMins}</span>
          <input
            type="range"
            min={0}
            max={240}
            step={5}
            value={bForm.shortsMins}
            onChange={(e) =>
              setBForm((p) => clampReceiptInput({ ...p, shortsMins: Number(e.target.value) }))
            }
            className="w-full accent-[#FF3B30]"
          />
        </label>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 justify-items-center">
        <ThermalReceipt
          data={aData}
          stage={aData.totalMinutes >= 90 ? "brown" : "wilting"}
          basis={initialA.basis}
          mode={initialA.mode}
          variant="dark"
        />
        <ThermalReceipt
          data={bData}
          stage={bData.totalMinutes >= 90 ? "brown" : "fresh"}
          basis={bForm.basis}
          mode={bForm.mode}
          variant="paper"
        />
      </div>
    </div>
  );
}
