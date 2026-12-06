import {
  formatLifetimeProjection,
  type LifetimeBasis,
  type ReceiptData,
  type RotStage,
} from "@scrollrot/shared";

interface ThermalReceiptProps {
  data: ReceiptData;
  stage: RotStage;
  basis: LifetimeBasis;
  mode: "roast" | "reclaimed";
  reclaimedHours?: number;
  variant?: "dark" | "paper";
  printing?: boolean;
  showExcuse?: boolean;
}

export function ThermalReceipt({
  data,
  stage,
  basis,
  mode,
  reclaimedHours = 0,
  variant = "dark",
  printing = false,
  showExcuse = false,
}: ThermalReceiptProps) {
  const isDark = variant === "dark";
  const projection = formatLifetimeProjection({
    dailyAverageMinutes: data.totalMinutes,
    remainingLifeYears: data.remainingLifeYears,
    basis,
  });

  const surface = isDark
    ? "bg-[#18181B] text-[#FAF9F6] border-[#FAF9F6] shadow-[6px_6px_0px_#000]"
    : "bg-[#FAF9F6] text-[#111111] border-[#111111] shadow-[6px_6px_0px_#111111]";
  const muted = isDark ? "text-zinc-300" : "text-zinc-700";
  const danger = isDark ? "text-[#FF6B63]" : "text-[#C81E1E]";
  const divider = isDark ? "border-zinc-700" : "border-zinc-400";

  const bananaFill =
    stage === "fresh"
      ? "#FACC15"
      : stage === "wilting"
        ? "#D4C66A"
        : stage === "brown"
          ? "#A16207"
          : "#713F12";

  return (
    <article
      aria-label="ScrollRot thermal receipt"
      className={`sr-receipt-serrated w-full max-w-[360px] border-2 p-5 font-mono ${surface} ${
        printing ? "sr-animate-print" : ""
      }`}
    >
      <header className={`flex items-start justify-between border-b border-dashed ${divider} pb-3`}>
        <div>
          <p className={`text-[10px] uppercase tracking-widest ${muted}`}>
            {mode === "reclaimed" ? "RECLAIMED FLEX" : "THERMAL RECEIPT"} · {data.dayKey}
          </p>
          <h2 className="text-lg font-bold mt-0.5">@{data.handle}</h2>
          <p className="text-xs font-bold mt-0.5">
            {data.rank.badge} {data.rank.title}
          </p>
        </div>

        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M17.5 4.2C18.6 4.7 18.8 6.4 17.8 8.7C15.9 13.1 11.7 17.1 6.7 18.8C5.2 19.3 3.9 18.9 3.7 17.7C3.6 16.8 4.4 16.0 5.7 15.3C9.2 13.5 12.6 10.2 14.3 6.2C14.9 4.7 16.2 3.7 17.5 4.2Z"
            fill={mode === "reclaimed" ? "#FACC15" : bananaFill}
            stroke={isDark ? "#FAF9F6" : "#111111"}
            strokeWidth="1.5"
          />
        </svg>
      </header>

      <div className={`border-b border-dashed ${divider} py-3 space-y-1.5 text-xs`}>
        {data.apps.length === 0 ? (
          <p className={muted}>0 mins logged — pure focus day.</p>
        ) : (
          data.apps.map((app) => (
            <div key={app.site} className="flex justify-between gap-2">
              <span>{app.label}</span>
              <span className="tabular-nums font-bold">
                {app.minutes}m · ~{app.metres}m
              </span>
            </div>
          ))
        )}
      </div>

      <div className={`border-b border-dashed ${divider} py-3 space-y-1.5`}>
        <div className="flex justify-between text-sm font-bold">
          <span>TOTAL</span>
          <span className="tabular-nums">
            {data.totalMinutes} min · ~{data.totalMetres}m
          </span>
        </div>

        {mode === "reclaimed" ? (
          <p className="text-xs font-bold text-emerald-400">
            I reclaimed {reclaimedHours} hours this week. 🌱
          </p>
        ) : (
          <>
            <p className={`text-xs font-semibold ${danger}`}>{projection.headline}</p>
            <p className={`text-[10px] leading-snug ${muted}`}>{projection.assumptionString}</p>
          </>
        )}
      </div>

      {showExcuse && data.topExcuse && (
        <div className={`border-b border-dashed ${divider} py-2.5 text-[11px]`}>
          <span className={`uppercase tracking-wider ${muted}`}>Top Excuse: </span>
          <span className="italic">&ldquo;{data.topExcuse}&rdquo;</span>
        </div>
      )}

      <footer className="pt-3 flex items-center justify-between text-[10px]">
        <span className={muted}>scrollrot.app — Break the loop</span>
        <span className="font-bold">#MyScrollReceipt</span>
      </footer>
    </article>
  );
}
