import Link from "next/link";
import { PactLiveClient } from "../../../components/PactLiveClient";
import { getPublicPact } from "../../../lib/pactStore";

export const dynamic = "force-dynamic";

interface PactPageProps {
  params: Promise<{ id: string }>;
}

export default async function PactPage({ params }: PactPageProps) {
  const { id } = await params;
  const initialPact = await getPublicPact(id);

  return (
    <main className="min-h-screen px-4 sm:px-6 py-12 max-w-xl mx-auto space-y-6">
      <header className="flex items-center justify-between border-b border-dashed border-zinc-700 pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">
            Focus Timer With Friends
          </p>
          <h1 className="text-2xl font-bold mt-1">Focus Pact Status</h1>
        </div>
        <Link href="/" className="font-mono text-xs underline text-zinc-300">
          ← Try ScrollRot
        </Link>
      </header>

      <PactLiveClient pactId={id} initialPact={initialPact} />
    </main>
  );
}
