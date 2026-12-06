import Link from "next/link";
import { getCuratedExcuseOfDay, getDayKey } from "@scrollrot/shared";
import { TryTheRotCard } from "../components/TryTheRotCard";
import { getWebFeatureFlags } from "../lib/featureFlags";

export const dynamic = "force-static";

export default function HomePage() {
  const flags = getWebFeatureFlags();
  const excuse = getCuratedExcuseOfDay(getDayKey(Date.now()));
  return (
    <main className="min-h-screen px-4 sm:px-6 py-10 max-w-5xl mx-auto flex flex-col gap-10">
      <header className="border-b-2 border-dashed border-zinc-700 pb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">
            scrollrot.app · Private &amp; Stays on Your Device
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight mt-1">ScrollRot 🍌</h1>
        </div>
        <nav className="flex flex-wrap gap-2.5 font-mono text-xs">
          <Link
            href="/r/demo"
            className="px-3.5 py-2 rounded border-2 border-[#FAF9F6] bg-[#18181B] text-[#FAF9F6]"
          >
            Receipt Maker
          </Link>
          {flags.receiptVsFriend && (
            <Link
              href="/vs"
              className="px-3.5 py-2 rounded border-2 border-zinc-600 text-zinc-200 hover:border-[#FAF9F6]"
            >
              Compare With a Friend
            </Link>
          )}
          {(flags.yearlyWrapped || flags.weeklySundayReceipt) && (
            <Link
              href="/wrapped"
              className="px-3.5 py-2 rounded border-2 border-zinc-600 text-zinc-200 hover:border-[#FAF9F6]"
            >
              Year in Review
            </Link>
          )}
          <Link
            href="/get"
            className="px-4 py-2 rounded border-2 border-[#FAF9F6] bg-[#FF3B30] text-white font-bold"
          >
            Get Extension
          </Link>
        </nav>
      </header>

      <section className="space-y-4">
        <div className="max-w-2xl space-y-2">
          <h2 className="text-2xl sm:text-3xl font-bold leading-tight">
            Don&apos;t lock yourself out of sites. Watch your feed slowly{" "}
            <span className="text-[#FF6B63]">fade</span> as your daily limit runs out.
          </h2>
          <p className="text-sm text-zinc-300">
            Hides Reels, Shorts, and endless feeds while keeping messages, search, and links from
            friends open. No tracking, no sign-up, and nothing uploaded.
          </p>
        </div>

        <TryTheRotCard />
      </section>

      {flags.curatedExcuseOfDay && (
        <aside className="rounded-xl border border-zinc-800 bg-[#161616] p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div>
            <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-400">
              Today&apos;s Picked Excuse
            </p>
            <p className="text-sm font-semibold text-[#FAF9F6] mt-0.5">
              &ldquo;{excuse.text}&rdquo;{" "}
              <span className="font-normal text-zinc-400">— {excuse.roastReply}</span>
            </p>
          </div>
          <Link href="/wrapped" className="font-mono underline text-zinc-300 shrink-0">
            Weekly &amp; Year Summary →
          </Link>
        </aside>
      )}

      <footer className="border-t border-zinc-800 pt-6 flex flex-wrap justify-between gap-4 text-xs font-mono text-zinc-400">
        <span>Nothing you browse ever leaves your device.</span>
        <div className="flex gap-4">
          <Link href="/r/demo" className="hover:text-[#FAF9F6]">
            #MyScrollReceipt
          </Link>
          <Link href="/get" className="hover:text-[#FAF9F6]">
            Install / Share
          </Link>
          <Link href="/uninstall" className="hover:text-[#FAF9F6]">
            Feedback
          </Link>
        </div>
      </footer>
    </main>
  );
}
