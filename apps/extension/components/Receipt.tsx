import {
  formatLifetimeProjection,
  type LifetimeBasis,
  type ReceiptData,
  type RotStage,
} from "@scrollrot/shared";
import { RottySvg } from "./RottyBadge.js";

export interface ReceiptProps {
  data: ReceiptData;
  stage: RotStage;
  basis?: LifetimeBasis;
  variant?: "dark" | "paper";
  printing?: boolean;
  cleanDay?: boolean;
}

export function Receipt({
  data,
  stage,
  basis = "24h",
  variant = "dark",
  printing = false,
  cleanDay = false,
}: ReceiptProps) {
  const isDark = variant === "dark";
  const projection = formatLifetimeProjection({
    dailyAverageMinutes: data.totalMinutes,
    remainingLifeYears: data.remainingLifeYears,
    basis,
  });

  const surfaceClass = isDark
    ? "bg-[#18181B] text-[#FAF9F6] border-[#FAF9F6] shadow-[6px_6px_0px_#000]"
    : "bg-[#FAF9F6] text-[#111111] border-[#111111] shadow-[6px_6px_0px_#111111]";

  const mutedText = isDark ? "text-zinc-300" : "text-zinc-700";
  const dangerText = isDark ? "text-[#FF6B63]" : "text-[#C81E1E]";
  const dividerClass = isDark ? "border-zinc-700" : "border-zinc-400";

  return (
    <div class="relative inline-block w-full max-w-[340px]">
      {cleanDay && (
        <div
          aria-hidden="true"
          class="pointer-events-none absolute -top-2 inset-x-0 flex justify-around text-base"
        >
          <span class="sr-confetti-rise">🌱</span>
          <span class="sr-confetti-rise">🍌</span>
          <span class="sr-confetti-rise">✨</span>
          <span class="sr-confetti-rise">🌱</span>
        </div>
      )}

      <article
        aria-label="ScrollRot thermal receipt"
        class={`sr-receipt-serrated w-full border-2 p-5 font-mono ${surfaceClass} ${
          printing ? "sr-animate-print" : ""
        }`}
      >
        <header
          class={`flex items-start justify-between border-b border-dashed ${dividerClass} pb-3`}
        >
          <div>
            <p class={`text-[10px] uppercase tracking-widest ${mutedText}`}>
              THERMAL RECEIPT · {data.dayKey}
            </p>
            <h3 class="text-base font-bold mt-0.5">@{data.handle}</h3>
            <p class="text-xs font-bold mt-0.5">
              {data.rank.badge} {data.rank.title}
            </p>
          </div>
          <RottySvg stage={stage} size={34} reclaimed={cleanDay} />
        </header>

        <div class={`border-b border-dashed ${dividerClass} py-3 space-y-1.5 text-xs`}>
          {data.apps.length === 0 ? (
            <p class={mutedText}>0 mins logged today — clean focus day.</p>
          ) : (
            data.apps.map((app) => (
              <div key={app.site} class="flex justify-between gap-2">
                <span class="truncate">{app.label}</span>
                <span class="tabular-nums font-bold">
                  {app.minutes}m · ~{app.metres}m
                </span>
              </div>
            ))
          )}
        </div>

        <div class={`border-b border-dashed ${dividerClass} py-3 space-y-1`}>
          <div class="flex justify-between text-sm font-bold">
            <span>TOTAL</span>
            <span class="tabular-nums">
              {data.totalMinutes} min · ~{data.totalMetres}m
            </span>
          </div>
          {cleanDay && typeof data.reclaimedMinutes === "number" && (
            <p class="text-xs font-bold text-emerald-400">
              RECLAIMED: +{data.reclaimedMinutes} min saved today
            </p>
          )}
          <p class={`text-[11px] font-semibold ${dangerText}`}>{projection.headline}</p>
          <p class={`text-[10px] ${mutedText}`}>{projection.assumptionString}</p>
        </div>

        {data.topExcuse && (
          <div class={`border-b border-dashed ${dividerClass} py-2.5 text-[11px]`}>
            <span class={`uppercase tracking-wider ${mutedText}`}>Top Excuse: </span>
            <span class="italic">&ldquo;{data.topExcuse}&rdquo;</span>
          </div>
        )}

        <footer class="pt-3 flex items-center justify-between text-[10px]">
          <span class={mutedText}>scrollrot.app — Break the loop</span>
          <span class="font-bold">#MyScrollReceipt</span>
        </footer>
      </article>
    </div>
  );
}
