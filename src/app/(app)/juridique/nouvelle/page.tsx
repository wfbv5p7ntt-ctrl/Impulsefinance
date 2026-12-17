import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { NewFormalityForm } from "@/components/legal/NewFormalityForm";

export default async function NouvelleFormalite({ searchParams }: { searchParams: { dossier?: string } }) {
  const { data } = await createClient().from("dossiers").select("id, name, legal").order("name");
  const dossiers = (data ?? []).map((d: any) => ({ id: d.id, name: d.name, form: d.legal?.form ?? null }));
  return (
    <div className="space-y-4">
      <div>
        <Link href="/juridique" className="text-sm text-slate-500 hover:text-slate-800">← Formalités</Link>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Nouvelle formalité</h1>
      </div>
      <NewFormalityForm dossiers={dossiers} initialDossier={searchParams.dossier} />
    </div>
  );
}
