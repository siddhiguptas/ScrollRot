import type { RotStage } from "@scrollrot/shared";
import { RottySvg } from "./RottyBadge.js";

export interface PillProps {
  stage: RotStage;
  percent?: number;
  metres?: number;
  compact?: boolean;
}

const STAGE_STYLES: Record<RotStage, { emoji: string; label: string; border: string }> = {
  fresh: { emoji: "🥬", label: "Fresh", border: "border-emerald-500" },
  wilting: { emoji: "🥀", label: "Wilting", border: "border-yellow-500" },
  brown: { emoji: "🍌", label: "Brown", border: "border-orange-500" },
  rotten: { emoji: "🧟", label: "Rotten", border: "border-[#FF3B30]" },
  compost: { emoji: "🪦", label: "Compost", border: "border-purple-400" },
};

export function Pill({ stage, percent = 0, metres, compact = false }: PillProps) {
  const meta = STAGE_STYLES[stage];
  return (
    <span
      class={`inline-flex items-center gap-1.5 rounded-md border-2 ${meta.border} bg-[#111111] px-2.5 py-1 font-mono text-xs font-bold text-[#FAF9F6] shadow-[2px_2px_0px_#000]`}
    >
      <RottySvg stage={stage} size={16} />
      <span aria-hidden="true">{meta.emoji}</span>
      <span>{meta.label}</span>
      {!compact && metres !== undefined && (
        <span class="text-zinc-300">~{Math.round(metres)}m</span>
      )}
      <span class="rounded bg-zinc-800 px-1.5 py-0.5 text-[11px]">{Math.round(percent)}%</span>
    </span>
  );
}
