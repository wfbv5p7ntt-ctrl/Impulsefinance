import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getOrgContext, canEdit } from "@/lib/org";
import { STATUS } from "@/lib/legal/status";
import type { FormalityStatus } from "@/lib/legal/types";

export default async function Juridique({ searchParams }: { searchParams: { q?: string; statut?: string } }) {
  const ctx = await getOrgContext();
  let q = createClient().from("formalities").select("id, title, status, decision_date, updated_at, dossiers(id, name)").eq("org_id", ctx.orgId).order("updated_at", { ascending: false }).limit(300);
  if (searchParams.statut) q = q.eq("status", searchParams.statut);
  const { data } = await q;
  const term = (searchParams.q ?? "").toLowerCase();
  const rows = (data ?? []).filter((r: any) => !term || r.title.toLowerCase().includes(term) || r.dossiers?.name?.toLowerCase().includes(term));
  const counts: Record<string, number> = (data ?? []).reduce((m: Record<string, number>, r: any) => ({ ...m, [r.status]: (m[r.status] ?? 0) + 1 }), {} as Record<string, number>);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h1 className="text-2xl font-semibold text-slate-900">Outils juridiques</h1>
          <p className="text-sm text-slate-500">Formalités, actes, signature électronique et dépôt au guichet unique</p>
        </div>
        {canEdit(ctx.role) && <Link href="/juridique/nouvelle" className="btn-primary">+ Nouvelle formalité</Link>}
      </div>

      <form className="flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={searchParams.q} className="input max-w-xs" placeholder="Rechercher une société ou une formalité" />
        <select name="statut" defaultValue={searchParams.statut ?? ""} className="input w-auto">
          <option value="">Tous les statuts</option>
          {(Object.keys(STATUS) as FormalityStatus[]).map((s) => <option key={s} value={s}>{STATUS[s].l}{counts[s] ? ` (${counts[s]})` : ""}</option>)}
        </select>
        <button className="btn-ghost">Filtrer</button>
      </form>

      <section className="card overflow-hidden">
        {rows.length === 0 ? <p className="p-6 text-sm text-slate-500">Aucune formalité.</p> : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-500">
              <tr><th className="px-5 py-2">Société</th><th>Formalité</th><th>Date de décision</th><th>Statut</th><th className="pr-5 text-right">Modifiée</th></tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((r: any) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-5 py-2.5 font-medium">{r.dossiers ? <Link href={`/dossiers/${r.dossiers.id}/juridique`} className="hover:text-brand-700">{r.dossiers.name}</Link> : "—"}</td>
                  <td><Link href={`/juridique/${r.id}`} className="text-brand-700 hover:underline">{r.title}</Link></td>
                  <td className="tabular-nums">{r.decision_date ? new Date(r.decision_date).toLocaleDateString("fr-FR") : "—"}</td>
                  <td><span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS[r.status as FormalityStatus].c}`}>{STATUS[r.status as FormalityStatus].l}</span></td>
                  <td className="pr-5 text-right text-xs text-slate-400">{new Date(r.updated_at).toLocaleDateString("fr-FR")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
