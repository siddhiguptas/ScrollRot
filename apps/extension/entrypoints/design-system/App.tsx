import { useState } from "preact/hooks";
import { buildReceiptData, type RotStage, type ToneMode } from "@scrollrot/shared";
import {
  Card,
  Heatmap,
  Modal,
  Pill,
  Receipt,
  RottySvg,
  Toggle,
  ToneDial,
} from "../../components/index.js";

const STAGES: readonly RotStage[] = ["fresh", "wilting", "brown", "rotten", "compost"];

export function App() {
  const [modalOpen, setModalOpen] = useState(false);
  const [toggleOn, setToggleOn] = useState(true);
  const [tone, setTone] = useState<ToneMode>("roast");
  const [hinglish, setHinglish] = useState(false);

  const sampleReceipt = buildReceiptData({
    handle: "siddhi",
    dayKey: "2026-12-06",
    apps: [
      { site: "instagram.com", label: "Reels", minutes: 52, metres: 64.2 },
      { site: "youtube.com", label: "Shorts", minutes: 34, metres: 38.7 },
    ],
    topExcuse: "just checking one design ref",
    reclaimedMinutes: 25,
  });

  return (
    <main class="min-h-screen bg-[#111111] text-[#FAF9F6] p-8 font-sans">
      <div class="max-w-4xl mx-auto space-y-8">
        <header class="border-b-2 border-dashed border-zinc-700 pb-4">
          <p class="font-mono text-xs uppercase tracking-widest text-zinc-400">
            ScrollRot · Thermal Receipt / Neo-Brutalist Utility
          </p>
          <h1 class="text-3xl font-bold mt-1">Design System &amp; Component Gallery</h1>
        </header>

        <Card className="space-y-3">
          <h2 class="font-mono text-sm font-bold">
            Tokens &amp; Typography (Noto Devanagari Fallback)
          </h2>
          <div class="flex flex-wrap gap-3 font-mono text-xs">
            <span class="px-3 py-2 rounded bg-[#FAF9F6] text-[#111111] font-bold">
              Paper #FAF9F6 · Ink #111111
            </span>
            <span class="px-3 py-2 rounded bg-[#FF3B30] text-white font-bold">
              Vermilion #FF3B30 (Large/UI)
            </span>
            <span class="px-3 py-2 rounded bg-[#FAF9F6] text-[#C81E1E] font-bold">
              AA Small Text #C81E1E
            </span>
            <span class="px-3 py-2 rounded border border-zinc-600">
              Mono + हिंदी (Devanagari fallback)
            </span>
          </div>
        </Card>

        <Card className="space-y-3">
          <h2 class="font-mono text-sm font-bold">Rot Stages &amp; Mascot Rotty</h2>
          <div class="flex flex-wrap items-center gap-3">
            {STAGES.map((stage, idx) => (
              <div key={stage} class="flex items-center gap-2">
                <Pill stage={stage} percent={idx * 25 + 10} metres={idx * 35} />
                <RottySvg stage={stage} size={28} />
              </div>
            ))}
          </div>
        </Card>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card className="space-y-4">
            <h2 class="font-mono text-sm font-bold">Controls (Toggle, ToneDial, Modal)</h2>
            <Toggle
              label="Strip Instagram Reels"
              description="Keeps DMs and Search intact"
              checked={toggleOn}
              onChange={setToggleOn}
            />
            <ToneDial
              tone={tone}
              hinglish={hinglish}
              onToneChange={setTone}
              onHinglishChange={setHinglish}
            />
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              class="rounded bg-[#FF3B30] px-4 py-2 font-mono text-xs font-bold text-white cursor-pointer"
            >
              Open Sample Modal
            </button>
          </Card>

          <Card className="space-y-3">
            <h2 class="font-mono text-sm font-bold">Focus Heatmap</h2>
            <Heatmap dailyStats={{}} budgetMins={45} />
          </Card>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-6 justify-items-center">
          <Receipt data={sampleReceipt} stage="brown" variant="dark" printing />
          <Receipt data={sampleReceipt} stage="fresh" variant="paper" cleanDay />
        </div>
      </div>

      <Modal open={modalOpen} title="Neo-Brutalist Modal" onClose={() => setModalOpen(false)}>
        <p class="text-sm text-zinc-300">
          Frosted backdrop, keyboard Escape support, and high-contrast borders.
        </p>
      </Modal>
    </main>
  );
}
