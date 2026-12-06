import { useState } from "preact/hooks";
import { Card } from "../../components/index.js";

const REASONS = ["Too strict", "Too annoying", "Broke a site", "Didn't need it", "Other"] as const;

export function App() {
  const [selected, setSelected] = useState<string | null>(null);
  const [note, setNote] = useState<string>("");
  const [submitted, setSubmitted] = useState<boolean>(false);

  return (
    <main class="min-h-screen bg-[#111111] text-[#FAF9F6] p-6 font-sans flex items-center justify-center">
      <div class="w-full max-w-lg">
        <Card className="space-y-4">
          <p class="font-mono text-xs uppercase tracking-widest text-zinc-400">
            ScrollRot · 10-Second Exit Survey
          </p>
          <h1 class="text-xl font-bold">Sorry to see you go. What annoyed you?</h1>
          <p class="text-xs text-zinc-400">Takes 10 seconds. Helps the next person.</p>

          {submitted ? (
            <div class="rounded border border-emerald-500 bg-emerald-950/40 p-4 text-sm space-y-2">
              <p class="font-bold">Thanks for the honest note.</p>
              <p class="text-xs text-zinc-300">
                If you ever try ScrollRot again, check out <strong>Gentle friend</strong> or{" "}
                <strong>Monk</strong> mode + Happy Hour so it stays calm and helpful.
              </p>
            </div>
          ) : (
            <>
              <div class="flex flex-wrap gap-2">
                {REASONS.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    onClick={() => setSelected(reason)}
                    class={`rounded border px-3 py-1.5 font-mono text-xs cursor-pointer ${
                      selected === reason
                        ? "bg-[#FAF9F6] text-[#111111] border-[#FAF9F6] font-bold"
                        : "bg-zinc-900 border-zinc-700"
                    }`}
                  >
                    {reason}
                  </button>
                ))}
              </div>

              {(selected === "Too strict" || selected === "Too annoying") && (
                <aside class="rounded border border-amber-500/70 bg-amber-950/30 p-3 text-xs text-amber-200">
                  <strong>Want a gentler mode instead?</strong> Gentle friend + Low-vision mode +
                  Happy Hour strips dopamine traps without nagging.
                </aside>
              )}

              <textarea
                rows={3}
                value={note}
                onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)}
                placeholder="Optional note (e.g. which site layout broke)"
                class="w-full rounded border border-zinc-700 bg-zinc-950 p-2.5 text-xs"
              />

              <button
                type="button"
                disabled={!selected}
                onClick={() => setSubmitted(true)}
                class="w-full rounded bg-[#FF3B30] py-2.5 font-mono text-xs font-bold text-white disabled:opacity-40 cursor-pointer"
              >
                Send Feedback
              </button>
            </>
          )}
        </Card>
      </div>
    </main>
  );
}
