"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import {
  clampReceiptInput,
  encodeReceiptToken,
  tokenInputToReceiptData,
  type LifetimeBasis,
  type ReceiptShareMode,
  type ReceiptTokenInput,
} from "@scrollrot/shared";
import { ThermalReceipt } from "./ThermalReceipt";
import { trackWebEvent } from "../lib/analytics";
import { exportReceiptPng, parseScreenTimeText, type ExportAspect } from "../lib/receiptExport";

interface ReceiptBuilderClientProps {
  initialInput: ReceiptTokenInput;
}

export function ReceiptBuilderClient({ initialInput }: ReceiptBuilderClientProps) {
  const [form, setForm] = useState<ReceiptTokenInput>(() => clampReceiptInput(initialInput));
  const [variant, setVariant] = useState<"dark" | "paper">("dark");
  const [showExcuse, setShowExcuse] = useState<boolean>(Boolean(initialInput.excuse));
  const [printKey, setPrintKey] = useState<number>(1);
  const [screenTimeText, setScreenTimeText] = useState<string>("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const receiptNodeRef = useRef<HTMLDivElement | null>(null);

  const clamped = useMemo(() => clampReceiptInput(form), [form]);
  const receiptData = useMemo(() => tokenInputToReceiptData(clamped), [clamped]);
  const shareToken = useMemo(() => {
    if (showExcuse && clamped.excuse) {
      return encodeReceiptToken(clamped);
    }
    const { excuse: _omitted, ...withoutExcuse } = clamped;
    return encodeReceiptToken(withoutExcuse);
  }, [clamped, showExcuse]);

  const stage =
    receiptData.totalMinutes >= 150
      ? "rotten"
      : receiptData.totalMinutes >= 90
        ? "brown"
        : receiptData.totalMinutes >= 45
          ? "wilting"
          : "fresh";

  const updateField = <K extends keyof ReceiptTokenInput>(key: K, val: ReceiptTokenInput[K]) => {
    setForm((prev) => clampReceiptInput({ ...prev, [key]: val }));
  };

  const handleDownload = async (aspect: ExportAspect) => {
    const dataUrl = await exportReceiptPng({
      node: receiptNodeRef.current,
      receipt: receiptData,
      aspect,
      basis: clamped.basis,
      mode: clamped.mode,
      reclaimedHours: clamped.reclaimedHours ?? 0,
      variant,
    });
    if (!dataUrl) {
      setStatusMsg("Could not export PNG in this browser.");
      return;
    }
    const link = document.createElement("a");
    link.download = `scrollrot-${aspect}-${clamped.dayKey}.png`;
    link.href = dataUrl;
    link.click();
    trackWebEvent("receipt_png_downloaded", { aspect });
    setStatusMsg(`Downloaded ${aspect === "story_9_16" ? "9:16 Story" : "16:9 Card"} PNG!`);
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/r/${shareToken}`;
    const shareText =
      clamped.mode === "reclaimed"
        ? `I reclaimed ${clamped.reclaimedHours ?? 0} hours this week with ScrollRot. #MyScrollReceipt`
        : `My ScrollRot receipt: ${receiptData.totalMinutes} min (~${receiptData.totalMetres}m). Rank: ${receiptData.rank.title}. #MyScrollReceipt`;

    try {
      const dataUrl = await exportReceiptPng({
        node: receiptNodeRef.current,
        receipt: receiptData,
        aspect: "story_9_16",
        basis: clamped.basis,
        mode: clamped.mode,
        reclaimedHours: clamped.reclaimedHours ?? 0,
        variant,
      });

      if (navigator.share && dataUrl) {
        const blob = await (await fetch(dataUrl)).blob();
        const file = new File([blob], "my-scroll-receipt.png", { type: "image/png" });
        const canShareFiles =
          typeof navigator.canShare === "function" && navigator.canShare({ files: [file] });
        if (canShareFiles) {
          await navigator.share({
            title: "My ScrollRot Receipt",
            text: shareText,
            url: shareUrl,
            files: [file],
          });
          trackWebEvent("receipt_shared", { channel: "web_share_files" });
          setStatusMsg("Shared receipt PNG!");
          return;
        }
      }

      await navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
      window.history.replaceState(null, "", `/r/${shareToken}`);
      trackWebEvent("receipt_shared", { channel: "clipboard" });
      setStatusMsg("Copied share card text + link to clipboard!");
    } catch {
      setStatusMsg("Share ready — copy the URL from your address bar.");
    }
  };

  const applyPastedScreenTime = () => {
    const parsed = parseScreenTimeText(screenTimeText);
    setForm((prev) =>
      clampReceiptInput({
        ...prev,
        ...parsed,
      }),
    );
    trackWebEvent("receipt_generated", { source: "screen_time_parse" });
    setPrintKey((k) => k + 1);
    setStatusMsg("Filled in your times! Nothing was uploaded.");
  };

  const sliders: Array<{ key: keyof ReceiptTokenInput; label: string; value: number }> = [
    { key: "reelsMins", label: "Instagram Reels", value: clamped.reelsMins },
    { key: "shortsMins", label: "YouTube Shorts", value: clamped.shortsMins },
    { key: "tiktokMins", label: "TikTok", value: clamped.tiktokMins },
    { key: "xMins", label: "X / Twitter", value: clamped.xMins },
    { key: "redditMins", label: "Reddit", value: clamped.redditMins },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
      <section className="rounded-xl border-2 border-[#FAF9F6] bg-[#18181B] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-mono text-base font-bold">Build Your Receipt</h2>
          <div className="flex gap-1.5 font-mono text-xs">
            {(["roast", "reclaimed"] as const).map((m: ReceiptShareMode) => (
              <button
                key={m}
                type="button"
                onClick={() => updateField("mode", m)}
                className={`rounded border px-2.5 py-1 cursor-pointer ${
                  clamped.mode === m
                    ? "bg-[#FAF9F6] text-[#111111] border-[#FAF9F6] font-bold"
                    : "border-zinc-700 text-zinc-300"
                }`}
              >
                {m === "roast" ? "Time Spent" : "Time Saved"}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="space-y-1">
            <span className="font-mono text-zinc-400">Your Name or @</span>
            <input
              type="text"
              value={form.handle}
              onChange={(e) => updateField("handle", e.target.value)}
              className="w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono"
            />
          </label>
          <label className="space-y-1">
            <span className="font-mono text-zinc-400">Counted Out Of</span>
            <select
              value={clamped.basis}
              onChange={(e) => updateField("basis", e.target.value as LifetimeBasis)}
              className="w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-2 font-mono"
            >
              <option value="24h">Full 24-hour day</option>
              <option value="16h_waking">16 waking hours/day</option>
            </select>
          </label>
        </div>

        {clamped.mode === "reclaimed" && (
          <label className="block text-xs space-y-1">
            <span className="font-mono text-emerald-400">
              Hours reclaimed this week: <strong>{clamped.reclaimedHours ?? 0}h</strong>
            </span>
            <input
              type="range"
              min={0}
              max={60}
              value={clamped.reclaimedHours ?? 0}
              onChange={(e) => updateField("reclaimedHours", Number(e.target.value))}
              className="w-full accent-emerald-400"
            />
          </label>
        )}

        <div className="space-y-3">
          {sliders.map((s) => (
            <label key={s.key} className="block text-xs space-y-1">
              <div className="flex justify-between font-mono">
                <span>{s.label}</span>
                <span className="tabular-nums font-bold">{s.value} min/day</span>
              </div>
              <input
                type="range"
                min={0}
                max={360}
                step={5}
                value={s.value}
                onChange={(e) => updateField(s.key, Number(e.target.value))}
                className="w-full accent-[#FF3B30]"
              />
            </label>
          ))}
        </div>

        <div className="border-t border-dashed border-zinc-700 pt-4 space-y-2 text-xs">
          <p className="font-mono text-zinc-300 font-bold">
            Paste Phone Screen Time (optional — stays on your device)
          </p>
          <textarea
            rows={2}
            value={screenTimeText}
            onChange={(e) => setScreenTimeText(e.target.value)}
            placeholder={"Instagram 1h 12m\nYouTube 45m\nTikTok 30m"}
            className="w-full rounded border border-zinc-700 bg-zinc-950 p-2 font-mono text-xs"
          />
          <button
            type="button"
            onClick={applyPastedScreenTime}
            className="rounded border border-zinc-600 px-3 py-1.5 font-mono text-xs cursor-pointer hover:border-[#FAF9F6]"
          >
            Fill Times Automatically
          </button>
        </div>

        <div className="border-t border-dashed border-zinc-700 pt-3 space-y-2 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={showExcuse}
              onChange={(e) => setShowExcuse(e.target.checked)}
              className="accent-[#FF3B30]"
            />
            <span>Show my top excuse on the image (hidden in link previews)</span>
          </label>
          {showExcuse && (
            <input
              type="text"
              value={form.excuse ?? ""}
              onChange={(e) => updateField("excuse", e.target.value)}
              placeholder="e.g. just checking one pasta reel"
              className="w-full rounded border border-zinc-700 bg-zinc-950 px-3 py-1.5 font-mono"
            />
          )}
        </div>
      </section>

      <section className="flex flex-col items-center gap-4">
        <div className="flex flex-wrap gap-2 font-mono text-xs">
          <button
            type="button"
            onClick={() => setVariant((v) => (v === "dark" ? "paper" : "dark"))}
            className="rounded border border-zinc-600 px-3 py-1.5 cursor-pointer"
          >
            {variant === "dark" ? "Dark Style" : "Paper Style"}
          </button>
          <button
            type="button"
            onClick={() => {
              trackWebEvent("receipt_generated", { source: "reprint" });
              setPrintKey((k) => k + 1);
            }}
            className="rounded border border-zinc-600 px-3 py-1.5 cursor-pointer"
          >
            Print Again
          </button>
        </div>

        <div ref={receiptNodeRef} key={printKey} className="w-full flex justify-center">
          <ThermalReceipt
            data={receiptData}
            stage={stage}
            basis={clamped.basis}
            mode={clamped.mode}
            reclaimedHours={clamped.reclaimedHours ?? 0}
            variant={variant}
            printing
            showExcuse={showExcuse}
          />
        </div>

        <div className="w-full max-w-[360px] space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void handleDownload("story_9_16")}
              className="rounded border-2 border-[#FAF9F6] bg-[#FAF9F6] py-2 font-mono text-xs font-bold text-[#111111] cursor-pointer"
            >
              Save Story Image
            </button>
            <button
              type="button"
              onClick={() => void handleDownload("card_16_9")}
              className="rounded border-2 border-[#FAF9F6] bg-zinc-900 py-2 font-mono text-xs font-bold text-[#FAF9F6] cursor-pointer"
            >
              Save Wide Image
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleShare()}
            className="w-full rounded border-2 border-[#FAF9F6] bg-[#B91C1C] py-2.5 font-mono text-xs font-bold text-white cursor-pointer"
          >
            Share My Receipt
          </button>

          <Link
            href={`/vs?a=${encodeURIComponent(shareToken)}`}
            className="block w-full text-center rounded border border-zinc-600 py-2 font-mono text-xs text-zinc-200 hover:border-[#FAF9F6]"
          >
            Compare With a Friend →
          </Link>

          {statusMsg && (
            <p role="status" className="text-center font-mono text-xs text-emerald-400">
              {statusMsg}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
