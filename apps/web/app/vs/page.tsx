import Link from "next/link";
import { createDemoReceiptInput, decodeReceiptToken } from "@scrollrot/shared";
import { VsClient } from "../../components/VsClient";

interface VsPageProps {
  searchParams: Promise<{ a?: string; b?: string }>;
}

export default async function VsPage({ searchParams }: VsPageProps) {
  const { a, b } = await searchParams;
  const initialA = a ? decodeReceiptToken(a) : createDemoReceiptInput();
  const initialB = b
    ? decodeReceiptToken(b)
    : {
        ...createDemoReceiptInput(),
        handle: "challenger",
        reelsMins: 25,
        shortsMins: 15,
        tiktokMins: 10,
        xMins: 5,
        redditMins: 5,
      };

  return (
    <main className="min-h-screen px-4 sm:px-6 py-10 max-w-5xl mx-auto space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-dashed border-zinc-700 pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">
            Friendly Screen-Time Matchup
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold mt-1">Compare With a Friend</h1>
        </div>
        <div className="flex gap-2 font-mono text-xs">
          <Link href="/r/demo" className="rounded border border-zinc-600 px-3 py-1.5">
            Build Receipt
          </Link>
          <Link
            href="/get"
            className="rounded border border-[#FAF9F6] bg-[#FF3B30] px-3 py-1.5 font-bold text-white"
          >
            Get Extension
          </Link>
        </div>
      </header>

      <VsClient initialA={initialA} initialB={initialB} />
    </main>
  );
}
