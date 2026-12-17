import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOrgContext, canEdit } from "@/lib/org";
import { ForecastEditor } from "@/components/forecast/ForecastEditor";
import { deleteProject } from "@/app/actions";
import { emptyForecast } from "@/lib/forecast/defaults";
import type { ForecastInput } from "@/lib/forecast/types";

export default async function ProjectPage({ params }: { params: { id: string } }) {
  const ctx = await getOrgContext();
  const supabase = createClient();
  const { data: p } = await supabase
    .from("projects")
    .select("id, name, type, data, org_id, dossiers(id, name, pennylane_enabled)")
    .eq("id", params.id)
    .maybeSingle();
  if (!p) notFound();
  const dossier = p.dossiers as any;
  const role = ctx.orgs.find((o) => o.id === p.org_id)?.role ?? "lecture";

  if (p.type !== "previsionnel") {
    return <div className="card p-6 text-sm text-slate-600">Ce module arrive dans une prochaine version.</div>;
  }
  // Complète les champs ajoutés dans les versions ultérieures du modèle
  const base = emptyForecast(dossier.name);
  const stored = (p.data ?? {}) as Partial<ForecastInput>;
  const data: ForecastInput = {
    ...base,
    ...stored,
    opening: { ...base.opening, ...(stored.opening ?? {}) },
    wc: { ...base.wc, ...(stored.wc ?? {}) },
    tax: { ...base.tax, ...(stored.tax ?? {}) },
  };

  return (
    <div className="space-y-6">
      <ForecastEditor
        project={{ id: p.id, name: p.name, data }}
        dossier={{ id: dossier.id, name: dossier.name }}
        readOnly={!canEdit(role)}
        pennylane={!!dossier.pennylane_enabled}
      />
      {canEdit(role) && (
        <form action={deleteProject} className="pt-6">
          <input type="hidden" name="id" value={p.id} />
          <input type="hidden" name="dossierId" value={dossier.id} />
          <button className="btn-danger text-xs">Supprimer ce projet</button>
        </form>
      )}
    </div>
  );
}
