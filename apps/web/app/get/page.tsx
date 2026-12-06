import Link from "next/link";
import { GetSmartClient } from "../../components/GetSmartClient";

export const dynamic = "force-static";

export default function GetPage() {
  return (
    <main className="min-h-screen px-4 sm:px-6 py-12 max-w-xl mx-auto space-y-6">
      <header className="flex items-center justify-between border-b border-dashed border-zinc-700 pb-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">
            scrollrot.app/get
          </p>
          <h1 className="text-2xl font-bold mt-1">Get ScrollRot</h1>
        </div>
        <Link href="/" className="font-mono text-xs underline text-zinc-300">
          ← Home
        </Link>
      </header>

      <GetSmartClient />
    </main>
  );
}
