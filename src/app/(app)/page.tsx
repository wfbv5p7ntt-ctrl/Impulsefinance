import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getOrgContext, canEdit } from "@/lib/org";
import { createDossier } from "@/app/actions";
import { PROJECT_TYPES } from "@/lib/projectTypes";

export default async function Dashboard() {
  const ctx = await getOrgContext();
  const supabase = createClient();
  const { data: dossiers } = await supabase
    .from("dossiers")
    .select("id, name, siren, created_at, projects(id, name, type, updated_at)")
    .eq("org_id", ctx.orgId)
    .order("name");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Dossiers</h1>
          <p className="text-sm text-slate-500">{ctx.orgName} · {dossiers?.length ?? 0} dossier(s)</p>
        </div>
        {canEdit(ctx.role) && (
          <form action={createDossier} className="flex flex-wrap items-end gap-2">
            <div>
              <label className="label">Nouveau dossier</label>
              <input name="name" className="input w-64" placeholder="Raison sociale" required />
            </div>
            <input name="siren" className="input w-36" placeholder="SIREN (facultatif)" />
            <button className="btn-primary">Créer</button>
          </form>
        )}
      </div>

      {!dossiers?.length ? (
        <div className="card p-10 text-center text-sm text-slate-500">
          Aucun dossier pour l'instant. Créez le premier ci-dessus.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {dossiers.map((d: any) => (
            <Link key={d.id} href={`/dossiers/${d.id}`} className="card block p-5 transition hover:border-brand-500 hover:shadow">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900">{d.name}</div>
                  {d.siren && <div className="text-xs text-slate-400">SIREN {d.siren}</div>}
                </div>
                <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{d.projects.length} projet(s)</span>
              </div>
              <ul className="mt-3 space-y-1">
                {d.projects.slice(0, 4).map((p: any) => (
                  <li key={p.id} className="flex items-center gap-2 text-sm text-slate-600">
                    <span className={`h-2 w-2 rounded-full ${PROJECT_TYPES[p.type as keyof typeof PROJECT_TYPES]?.dot}`} />
                    {p.name}
                    <span className="ml-auto text-xs text-slate-400">{PROJECT_TYPES[p.type as keyof typeof PROJECT_TYPES]?.label}</span>
                  </li>
                ))}
              </ul>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
