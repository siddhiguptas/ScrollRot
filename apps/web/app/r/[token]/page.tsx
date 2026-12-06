import type { Metadata } from "next";
import Link from "next/link";
import { decodeReceiptToken, toWhitelistedOgReceipt } from "@scrollrot/shared";
import { ReceiptBuilderClient } from "../../../components/ReceiptBuilderClient";

interface ReceiptPageProps {
  params: Promise<{ token: string }>;
}

export async function generateMetadata({ params }: ReceiptPageProps): Promise<Metadata> {
  const { token } = await params;
  const og = toWhitelistedOgReceipt(token);
  const title =
    og.mode === "reclaimed"
      ? `@${og.handle} reclaimed ${og.reclaimedHours}h — ScrollRot Receipt`
      : `@${og.handle}: ${og.totalMinutes}m scrolled (${og.rankTitle}) — ScrollRot`;
  const description =
    og.mode === "reclaimed"
      ? `Clean focus flex on scrollrot.app #MyScrollReceipt`
      : `~${og.totalMetres}m scrolled today. If this continues: ~${og.projectedYearsLost}y (${og.basisLabel}). #MyScrollReceipt`;

  const ogUrl = `/api/og?t=${encodeURIComponent(token)}`;
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: [{ url: ogUrl, width: 1200, height: 630 }],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogUrl],
    },
  };
}

export default async function ReceiptPage({ params }: ReceiptPageProps) {
  const { token } = await params;
  const initialInput = decodeReceiptToken(token);

  return (
    <main className="min-h-screen px-4 sm:px-6 py-10 max-w-5xl mx-auto space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-dashed border-zinc-700 pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">
            #MyScrollReceipt · Made on your device
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold mt-1">Your Screen-Time Receipt</h1>
        </div>
        <div className="flex gap-2 font-mono text-xs">
          <Link href="/" className="rounded border border-zinc-600 px-3 py-1.5">
            Try Demo
          </Link>
          <Link
            href="/get"
            className="rounded border border-[#FAF9F6] bg-[#B91C1C] px-3 py-1.5 font-bold text-white"
          >
            Get Extension
          </Link>
        </div>
      </header>

      <ReceiptBuilderClient initialInput={initialInput} />
    </main>
  );
}
