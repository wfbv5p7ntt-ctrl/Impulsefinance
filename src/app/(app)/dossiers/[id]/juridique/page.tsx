import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOrgContext, canEdit } from "@/lib/org";
import { normalizeCompany } from "@/lib/legal/helpers";
import { DossierLegal } from "@/components/legal/DossierLegal";
import { STATUS } from "@/lib/legal/status";
import type { FormalityStatus } from "@/lib/legal/types";

export default async function DossierJuridique({ params }: { params: { id: string } }) {
  const ctx = await getOrgContext();
  const supabase = createClient();
  const { data: d } = await supabase.from("dossiers").select("id, name, siren, legal, formalities(id, title, status, decision_date, updated_at)").eq("id", params.id).maybeSingle();
  if (!d) notFound();
  const { data: integ } = await supabase.rpc("org_integrations", { o: ctx.orgId }).maybeSingle();
  const company = normalizeCompany(d.legal, d.name);
  if (!company.siren && d.siren) company.siren = d.siren;
  const formalities = [...((d.formalities as any[]) ?? [])].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  const editable = canEdit(ctx.role);

  return (
    <div className="space-y-5">
      <div>
        <Link href={`/dossiers/${d.id}`} className="text-sm text-slate-500 hover:text-slate-800">← {d.name}</Link>
        <div className="mt-1 flex flex-wrap items-center gap-3">
          <h1 className="mr-auto text-2xl font-semibold text-slate-900">{d.name} — juridique</h1>
          {editable && <Link href={`/juridique/nouvelle?dossier=${d.id}`} className="btn-primary">+ Nouvelle formalité</Link>}
        </div>
      </div>
      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <DossierLegal dossierId={d.id} initial={company} readOnly={!editable} inpi={!!(integ as any)?.inpi} />
        <section className="card self-start">
          <div className="border-b border-slate-200 px-5 py-3 font-medium">Formalités</div>
          {formalities.length === 0 ? <p className="p-5 text-sm text-slate-500">Aucune formalité.</p> : (
            <ul className="divide-y divide-slate-100">
              {formalities.map((f) => (
                <li key={f.id} className="px-5 py-2.5 text-sm">
                  <Link href={`/juridique/${f.id}`} className="font-medium text-slate-800 hover:text-brand-700">{f.title}</Link>
                  <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-400">
                    <span className={`rounded-full px-2 py-0.5 font-medium ${STATUS[f.status as FormalityStatus].c}`}>{STATUS[f.status as FormalityStatus].l}</span>
                    {f.decision_date && new Date(f.decision_date).toLocaleDateString("fr-FR")}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
