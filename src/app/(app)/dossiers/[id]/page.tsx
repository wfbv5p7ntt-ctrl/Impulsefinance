import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOrgContext, canEdit } from "@/lib/org";
import { createProject, deleteDossier, duplicateProject, savePennylaneToken } from "@/app/actions";
import { PROJECT_TYPES, type ProjectType } from "@/lib/projectTypes";
import { FORMATS } from "@/lib/reporting/defaults";
import { SECTORS } from "@/lib/reporting/sectors";

export default async function DossierPage({ params }: { params: { id: string } }) {
  const ctx = await getOrgContext();
  const supabase = createClient();
  const { data: d } = await supabase
    .from("dossiers")
    .select("id, name, siren, pennylane_enabled, projects(id, name, type, updated_at)")
    .eq("id", params.id)
    .maybeSingle();
  if (!d) notFound();
  const editable = canEdit(ctx.role);
  const projects = [...(d.projects as any[])].sort((a, b) => b.updated_at.localeCompare(a.updated_at));

  return (
    <div className="space-y-6">
      <div>
        <Link href="/" className="text-sm text-slate-500 hover:text-slate-800">← Dossiers</Link>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">{d.name}</h1>
        {d.siren && <p className="text-sm text-slate-500">SIREN {d.siren}</p>}
        <div className="mt-3 flex gap-1 border-b border-slate-200 text-sm">
          <span className="-mb-px border-b-2 border-brand-600 px-3 py-2 font-medium text-brand-700">Outils financiers</span>
          <Link href={`/dossiers/${d.id}/juridique`} className="-mb-px border-b-2 border-transparent px-3 py-2 text-slate-500 hover:text-slate-800">Juridique : dossier permanent et formalités</Link>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <section className="card">
          <div className="border-b border-slate-200 px-5 py-3 font-medium">Projets</div>
          {projects.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">Aucun projet. Créez un prévisionnel à droite.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {projects.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                  <span className={`h-2.5 w-2.5 rounded-full ${PROJECT_TYPES[p.type as ProjectType].dot}`} />
                  <Link href={`/projets/${p.id}`} className="font-medium text-slate-800 hover:text-brand-700">{p.name}</Link>
                  <span className="text-xs text-slate-400">{PROJECT_TYPES[p.type as ProjectType].label}</span>
                  <span className="ml-auto text-xs text-slate-400">
                    modifié le {new Date(p.updated_at).toLocaleDateString("fr-FR")}
                  </span>
                  {editable && (
                    <form action={duplicateProject}>
                      <input type="hidden" name="id" value={p.id} />
                      <button className="btn-ghost text-xs">Dupliquer</button>
                    </form>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        <aside className="space-y-6">
          {editable && (
            <form action={createProject} className="card space-y-3 p-5">
              <div className="font-medium">Nouveau projet</div>
              <input type="hidden" name="dossierId" value={d.id} />
              <div>
                <label className="label">Nom</label>
                <input name="name" className="input" placeholder="BP 2027-2029" />
              </div>
              <div>
                <label className="label">Type</label>
                <select name="type" className="input">
                  {Object.entries(PROJECT_TYPES).map(([k, t]) => (
                    <option key={k} value={k} disabled={!t.available}>
                      {t.label}{t.available ? "" : " (bientôt)"}
                    </option>
                  ))}
                </select>
              </div>
              <details className="rounded-md bg-slate-50 p-3 text-sm">
                <summary className="cursor-pointer text-slate-600">Options du reporting</summary>
                <div className="mt-3 space-y-2">
                  <div>
                    <label className="label">Format</label>
                    <select name="format" className="input" defaultValue="reporting">
                      {FORMATS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">Modèle sectoriel</label>
                    <select name="sector" className="input" defaultValue="general">
                      {SECTORS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
                    </select>
                  </div>
                  <p className="text-xs text-slate-500">Modifiables ensuite dans « Données et mapping ».</p>
                </div>
              </details>
              <button className="btn-primary">Créer</button>
            </form>
          )}

          {editable && (
            <form action={savePennylaneToken} className="card space-y-3 p-5">
              <div className="flex items-center justify-between">
                <div className="font-medium">Pennylane</div>
                <span className={`rounded px-2 py-0.5 text-xs ${d.pennylane_enabled ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
                  {d.pennylane_enabled ? "Connecté" : "Non connecté"}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Jeton API v2 de la société (Paramètres › Connectivité › Développeurs, droit « trial_balance:readonly »).
                Il reste côté serveur et n'est jamais réaffiché.
              </p>
              <input type="hidden" name="dossierId" value={d.id} />
              <input name="token" type="password" className="input" placeholder={d.pennylane_enabled ? "Remplacer le jeton" : "Coller le jeton"} autoComplete="off" />
              <button className="btn-primary">Enregistrer</button>
            </form>
          )}

          {ctx.role === "admin" && (
            <form action={deleteDossier} className="card p-5">
              <input type="hidden" name="id" value={d.id} />
              <button className="btn-danger">Supprimer le dossier et ses projets</button>
            </form>
          )}
        </aside>
      </div>
    </div>
  );
}
