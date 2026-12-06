import { getDayKey, type DailyStats, type DayKey } from "@scrollrot/shared";

export interface HeatmapProps {
  dailyStats: Record<DayKey, DailyStats>;
  budgetMins: number;
  days?: number;
}

export function Heatmap({ dailyStats, budgetMins, days = 84 }: HeatmapProps) {
  const now = Date.now();
  const cells: Array<{ dayKey: DayKey; mins: number; level: 0 | 1 | 2 | 3 }> = [];

  for (let i = days - 1; i >= 0; i--) {
    const ts = now - i * 24 * 60 * 60 * 1000;
    const key = getDayKey(ts);
    const stats = dailyStats[key];
    const totalSecs = Object.values(stats?.secondsBySite ?? {}).reduce((a, b) => a + b, 0);
    const mins = Math.round(totalSecs / 60);

    let level: 0 | 1 | 2 | 3;
    if (mins === 0) level = 0;
    else if (mins <= budgetMins * 0.6) level = 1;
    else if (mins <= budgetMins) level = 2;
    else level = 3;

    cells.push({ dayKey: key, mins, level });
  }

  const colorByLevel: Record<0 | 1 | 2 | 3, string> = {
    0: "bg-emerald-500/80 border-emerald-400",
    1: "bg-emerald-700/80 border-emerald-600",
    2: "bg-amber-500/85 border-amber-400",
    3: "bg-[#FF3B30] border-[#FF6B63]",
  };

  return (
    <div class="space-y-2">
      <div
        role="grid"
        aria-label="Focus heatmap (last 12 weeks)"
        class="grid grid-flow-col grid-rows-7 gap-1 overflow-x-auto pb-1"
      >
        {cells.map((cell) => (
          <div
            key={cell.dayKey}
            role="gridcell"
            title={`${cell.dayKey}: ${cell.mins}m scrolled`}
            aria-label={`${cell.dayKey}: ${cell.mins} minutes scrolled`}
            class={`h-3 w-3 rounded-[2px] border ${colorByLevel[cell.level]}`}
          />
        ))}
      </div>
      <div class="flex items-center justify-between text-[10px] font-mono text-zinc-400">
        <span>12 weeks ago</span>
        <span class="flex items-center gap-1.5">
          <span>Clean</span>
          <span class="inline-block h-2.5 w-2.5 rounded-[2px] bg-emerald-500" />
          <span class="inline-block h-2.5 w-2.5 rounded-[2px] bg-amber-500" />
          <span class="inline-block h-2.5 w-2.5 rounded-[2px] bg-[#FF3B30]" />
          <span>Over budget</span>
        </span>
      </div>
    </div>
  );
}
