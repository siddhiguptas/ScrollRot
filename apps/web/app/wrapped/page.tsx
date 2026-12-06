import Link from "next/link";
import { getCuratedExcuseOfDay, getDayKey } from "@scrollrot/shared";
import { WrappedClient } from "../../components/WrappedClient";
import { getWebFeatureFlags } from "../../lib/featureFlags";

export const dynamic = "force-dynamic";

interface WrappedPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function parseParamNum(raw: string | string[] | undefined, fallback: number, max: number): number {
  const s = Array.isArray(raw) ? raw[0] : raw;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? Math.min(max, Math.round(n)) : fallback;
}

export default async function WrappedPage({ searchParams }: WrappedPageProps) {
  const params = await searchParams;
  const flags = getWebFeatureFlags();
  const dayKey = getDayKey(Date.now());
  const excuse = getCuratedExcuseOfDay(dayKey);

  return (
    <main className="min-h-screen px-4 sm:px-6 py-12 max-w-4xl mx-auto space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-dashed border-zinc-700 pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">
            Weekly &amp; Year in Review
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold mt-1">
            Sunday Summary &amp; Year in Review
          </h1>
        </div>
        <div className="flex gap-3 font-mono text-xs">
          <Link href="/r/demo" className="underline text-zinc-300">
            Daily Receipt
          </Link>
          <Link href="/" className="underline text-zinc-300">
            ← Home
          </Link>
        </div>
      </header>

      <WrappedClient
        initialHours={parseParamNum(params.hours, 180, 2000)}
        initialReclaimed={parseParamNum(params.reclaimed, 120, 2000)}
        initialMetres={parseParamNum(params.metres, 11400, 100000)}
        initialStreak={parseParamNum(params.streak, 12, 365)}
        weeklyEnabled={flags.weeklySundayReceipt}
        yearlyEnabled={flags.yearlyWrapped}
      />

      {flags.curatedExcuseOfDay && (
        <section className="rounded-xl border border-zinc-700 bg-[#161616] p-5 space-y-2">
          <div className="flex justify-between font-mono text-xs text-zinc-400 uppercase tracking-wider">
            <span>Today&apos;s Picked Excuse</span>
            <span>{dayKey}</span>
          </div>
          <p className="text-base font-bold text-[#FAF9F6]">&ldquo;{excuse.text}&rdquo;</p>
          <p className="text-xs text-zinc-300">
            — {excuse.attribution} · <em>{excuse.roastReply}</em>
          </p>
          <p className="text-[11px] text-zinc-500 pt-1">
            Hand-picked daily so the page stays friendly and safe for everyone.
          </p>
        </section>
      )}
    </main>
  );
}
