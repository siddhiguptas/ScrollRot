import { useEffect, useState } from "preact/hooks";
import type { ScrollRotStorageV1, ToneMode } from "@scrollrot/shared";
import { ScrollRotStorage } from "../../lib/storage.js";

const storage = new ScrollRotStorage();

export function App() {
  const [state, setState] = useState<ScrollRotStorageV1 | null>(null);

  useEffect(() => {
    void storage.load().then(setState);
  }, []);

  const updateTone = (tone: ToneMode) => {
    void storage
      .update(
        (draft) => {
          draft.settings.tone = tone;
        },
        { immediate: true },
      )
      .then(setState);
  };

  const toggleHinglish = () => {
    void storage
      .update(
        (draft) => {
          draft.settings.hinglish = !draft.settings.hinglish;
        },
        { immediate: true },
      )
      .then(setState);
  };

  return (
    <main class="min-h-screen bg-[#111111] text-[#FAF9F6] p-8 font-mono">
      <div class="max-w-xl mx-auto border-2 border-[#FAF9F6] p-6 rounded space-y-4">
        <h1 class="text-xl font-bold">ScrollRot Settings</h1>

        <label class="flex items-center justify-between text-xs">
          <span>Tone Dial</span>
          <select
            value={state?.settings.tone ?? "roast"}
            onChange={(e) => updateTone((e.target as HTMLSelectElement).value as ToneMode)}
            class="bg-zinc-900 border border-zinc-700 rounded px-2 py-1"
          >
            <option value="gentle">Gentle friend</option>
            <option value="roast">Roast me (Default)</option>
            <option value="nomercy">No mercy (Opt-in; drops after 1 AM)</option>
            <option value="monk">Monk (Minimal)</option>
          </select>
        </label>

        <label class="flex items-center justify-between text-xs cursor-pointer">
          <span>Hinglish message pack</span>
          <input
            type="checkbox"
            checked={Boolean(state?.settings.hinglish)}
            onChange={toggleHinglish}
            class="accent-[#FF3B30]"
          />
        </label>

        <aside class="pt-4 border-t border-zinc-800 text-xs text-zinc-400 space-y-1">
          <p>
            ScrollRot is a focus utility, not a medical or diagnostic tool. It does not diagnose or
            treat any health condition.
          </p>
          <p>
            If screen habits feel overwhelming or distressing, consider reaching out to a trusted
            friend, counselor, or qualified healthcare professional.
          </p>
        </aside>
      </div>
    </main>
  );
}
