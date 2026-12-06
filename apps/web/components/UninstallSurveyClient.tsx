"use client";

import Link from "next/link";
import { useState } from "react";
import { trackWebEvent } from "../lib/analytics";

const REASONS = ["Too strict", "Too annoying", "Broke a site", "Didn't need it", "Other"] as const;

export function UninstallSurveyClient({ cohort }: { cohort: string }) {
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = () => {
    if (!reason) return;
    trackWebEvent("uninstall_feedback", {
      reason,
      cohort: cohort === "48h" ? "48h" : "retained",
    });
    setSubmitted(true);
  };

  if (submitted) {
    return (
      <div className="rounded-lg border border-emerald-500 bg-emerald-950/30 p-5 space-y-3 text-sm">
        <p className="font-bold text-[#FAF9F6]">Thanks for telling us — note logged.</p>
        <p className="text-xs text-zinc-300">
          Zero browsing data or personal identifiers were collected. If you ever want a softer
          setup, try <strong>Gentle friend</strong> tone + <strong>Low-vision mode</strong> +
          weekend <strong>Happy Hour</strong>.
        </p>
        <Link
          href="/get"
          className="inline-block rounded border-2 border-[#FAF9F6] bg-[#FAF9F6] px-4 py-2 font-mono text-xs font-bold text-[#111111]"
        >
          Reinstall ScrollRot →
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Uninstall reason">
        {REASONS.map((item) => (
          <button
            key={item}
            type="button"
            role="radio"
            aria-checked={reason === item}
            onClick={() => setReason(item)}
            className={`rounded border px-3 py-1.5 font-mono text-xs cursor-pointer ${
              reason === item
                ? "border-[#FAF9F6] bg-[#FAF9F6] text-[#111111] font-bold"
                : "border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500"
            }`}
          >
            {item}
          </button>
        ))}
      </div>

      {(reason === "Too strict" || reason === "Too annoying") && (
        <aside className="rounded border border-amber-400/60 bg-amber-950/30 p-3 text-xs text-amber-200">
          Tip: You can hide feeds without any fading or popups using <strong>Monk</strong> mode +
          turning Screen Fading off.
        </aside>
      )}

      <label className="block space-y-1 text-xs">
        <span className="text-zinc-400">Anything you want to add? (optional)</span>
        <textarea
          rows={3}
          maxLength={300}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Which site felt weird or what annoyed you?"
          className="w-full rounded border border-zinc-700 bg-zinc-950 p-2.5 text-xs text-[#FAF9F6]"
        />
      </label>

      <div className="flex flex-wrap gap-3 items-center">
        <button
          type="button"
          disabled={!reason}
          onClick={handleSubmit}
          className="rounded border-2 border-[#FAF9F6] bg-[#B91C1C] px-4 py-2 font-mono text-xs font-bold text-white disabled:opacity-40 cursor-pointer"
        >
          Submit Feedback
        </button>
        <Link href="/r/demo" className="font-mono text-xs underline text-zinc-300">
          Or print one last Receipt →
        </Link>
      </div>
    </div>
  );
}
