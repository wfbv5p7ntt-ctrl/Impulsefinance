import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getOrgContext, canEdit } from "@/lib/org";
import { ForecastEditor } from "@/components/forecast/ForecastEditor";
import { deleteProject } from "@/app/actions";
import { normalizeForecast } from "@/lib/forecast/defaults";
import { normalizeValuation } from "@/lib/valuation/defaults";
import { ValuationEditor } from "@/components/valuation/ValuationEditor";
import { ReportingEditor } from "@/components/reporting/ReportingEditor";
import { normalizeReporting } from "@/lib/reporting/defaults";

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

  const deleteForm = canEdit(role) && (
    <form action={deleteProject} className="pt-6">
      <input type="hidden" name="id" value={p.id} />
      <input type="hidden" name="dossierId" value={dossier.id} />
      <button className="btn-danger text-xs">Supprimer ce projet</button>
    </form>
  );

  if (p.type === "valorisation" || p.type === "reporting") {
    const { data: fps } = await supabase
      .from("projects")
      .select("id, name, data")
      .eq("dossier_id", dossier.id)
      .eq("type", "previsionnel")
      .order("updated_at", { ascending: false });
    const forecasts = (fps ?? []).map((f) => ({ id: f.id as string, name: f.name as string, data: normalizeForecast(f.data, dossier.name) }));
    if (p.type === "reporting") {
      return (
        <div className="space-y-6">
          <ReportingEditor
            project={{ id: p.id, name: p.name, data: normalizeReporting(p.data, dossier.name) }}
            dossier={{ id: dossier.id, name: dossier.name }}
            readOnly={!canEdit(role)}
            forecasts={forecasts}
            pennylane={!!dossier.pennylane_enabled}
          />
          {deleteForm}
        </div>
      );
    }
    return (
      <div className="space-y-6">
        <ValuationEditor
          project={{ id: p.id, name: p.name, data: normalizeValuation(p.data, dossier.name) }}
          dossier={{ id: dossier.id, name: dossier.name }}
          readOnly={!canEdit(role)}
          forecasts={forecasts}
        />
        {deleteForm}
      </div>
    );
  }
  if (p.type !== "previsionnel") {
    return <div className="card p-6 text-sm text-slate-600">Ce module arrive dans une prochaine version.</div>;
  }
  const data = normalizeForecast(p.data, dossier.name);

  return (
    <div className="space-y-6">
      <ForecastEditor
        project={{ id: p.id, name: p.name, data }}
        dossier={{ id: dossier.id, name: dossier.name }}
        readOnly={!canEdit(role)}
        pennylane={!!dossier.pennylane_enabled}
      />
      {deleteForm}
    </div>
  );
}
