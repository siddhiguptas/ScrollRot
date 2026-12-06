import type { ToneMode } from "@scrollrot/shared";

export interface ToneDialProps {
  tone: ToneMode;
  hinglish: boolean;
  onToneChange: (tone: ToneMode) => void;
  onHinglishChange: (hinglish: boolean) => void;
  compact?: boolean;
}

const TONES: ReadonlyArray<{ id: ToneMode; label: string; hint: string }> = [
  { id: "gentle", label: "Gentle", hint: "Warm, soft nudges" },
  { id: "roast", label: "Roast me", hint: "Default · playful" },
  { id: "nomercy", label: "No mercy", hint: "Opt-in · off after 1 AM" },
  { id: "monk", label: "Monk", hint: "Minimal, calm" },
];

export function ToneDial({
  tone,
  hinglish,
  onToneChange,
  onHinglishChange,
  compact = false,
}: ToneDialProps) {
  return (
    <div class="space-y-2">
      <div
        role="radiogroup"
        aria-label="ScrollRot tone dial"
        class={`grid gap-1.5 ${compact ? "grid-cols-4" : "grid-cols-2 sm:grid-cols-4"}`}
      >
        {TONES.map((item) => {
          const active = tone === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onToneChange(item.id)}
              class={`rounded-md border px-2 py-1.5 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#FF3B30] ${
                active
                  ? "bg-[#FAF9F6] text-[#111111] border-[#FAF9F6] font-bold"
                  : "bg-zinc-900 text-zinc-200 border-zinc-700 hover:border-zinc-500"
              }`}
            >
              <span class="block font-mono text-[11px] leading-tight">{item.label}</span>
              {!compact && <span class="block text-[10px] opacity-75 mt-0.5">{item.hint}</span>}
            </button>
          );
        })}
      </div>

      <label class="flex items-center justify-between rounded-md border border-zinc-800 bg-zinc-900/70 px-3 py-1.5 text-xs cursor-pointer">
        <span>Hinglish pack (India)</span>
        <input
          type="checkbox"
          checked={hinglish}
          onChange={(e) => onHinglishChange((e.target as HTMLInputElement).checked)}
          class="accent-[#FF3B30] cursor-pointer"
        />
      </label>
    </div>
  );
}
