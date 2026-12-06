import { UninstallSurveyClient } from "../../components/UninstallSurveyClient";

export const dynamic = "force-dynamic";

interface UninstallPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function UninstallPage({ searchParams }: UninstallPageProps) {
  const params = await searchParams;
  const rawCohort = Array.isArray(params.cohort) ? params.cohort[0] : params.cohort;
  const cohort = rawCohort === "48h" ? "48h" : "retained";

  return (
    <main className="min-h-screen px-4 sm:px-6 py-12 max-w-xl mx-auto space-y-6">
      <div className="rounded-xl border-2 border-[#FAF9F6] bg-[#18181B] p-6 space-y-4">
        <p className="font-mono text-xs uppercase tracking-widest text-zinc-400">
          ScrollRot · Quick Exit Check-in
        </p>
        <h1 className="text-2xl font-bold">Sorry to see you go. What annoyed you?</h1>
        <p className="text-sm text-zinc-300">
          No tracking cookies. Your note helps us fix broken pages and make ScrollRot calmer and
          less annoying.
        </p>

        <UninstallSurveyClient cohort={cohort} />
      </div>
    </main>
  );
}
