"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { ValuationInput } from "@/lib/valuation/types";
import { computeValuation } from "@/lib/valuation/engine";
import { VALUATION_SECTIONS, DEFAULT_VALUATION_ATTESTATION, defaultValuationReport } from "@/lib/valuation/defaults";
import type { ForecastInput } from "@/lib/forecast/types";
import { applyScenario } from "@/lib/forecast/scenarios";
import { computeForecast } from "@/lib/forecast/engine";
import { fmtEur } from "@/lib/format";
import { STATUS_LABEL, useAutosave } from "@/components/useAutosave";
import { ReportPanel } from "@/components/forecast/ReportPanel";
import { Diagnostic, FinancialAnalysis } from "./Analysis";
import { Methods } from "./Methods";
import { Synthesis } from "./Synthesis";

const VIEWS = [["diag", "Diagnostic"], ["analyse", "Analyse financière"], ["methodes", "Méthodes"], ["synthese", "Synthèse"], ["rapport", "Rapport"]] as const;

export function ValuationEditor({ project, dossier, readOnly, forecasts }: {
  project: { id: string; name: string; data: ValuationInput };
  dossier: { id: string; name: string };
  readOnly: boolean;
  forecasts: { id: string; name: string; data: ForecastInput }[];
}) {
  const [name, setName] = useState(project.name);
  const [data, setData] = useState<ValuationInput>(project.data);
  const [view, setView] = useState<(typeof VIEWS)[number][0]>("analyse");
  const status = useAutosave(project.id, name, data, readOnly);

  const update = (fn: (d: ValuationInput) => void) => setData((prev) => { const next = structuredClone(prev); fn(next); return next; });

  const forecast = useMemo(() => {
    const f = forecasts.find((x) => x.id === data.methods.dcf.forecastProjectId);
    if (data.methods.dcf.source !== "previsionnel" || !f) return null;
    try { return computeForecast(applyScenario(f.data, f.data.scenarios.active)); } catch { return null; }
  }, [forecasts, data.methods.dcf.forecastProjectId, data.methods.dcf.source]);
  const result = useMemo(() => computeValuation(data, forecast), [data, forecast]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <Link href={`/dossiers/${dossier.id}`} className="text-sm text-slate-500 hover:text-slate-800">← {dossier.name}</Link>
          <input className="mt-1 block w-[28rem] max-w-full rounded border border-transparent bg-transparent px-1 text-2xl font-semibold text-slate-900 hover:border-slate-200 focus:border-brand-500 focus:outline-none" value={name} disabled={readOnly} onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="text-slate-500">Date d'évaluation</span>
          <input type="date" className="input w-40" disabled={readOnly} value={data.valuationDate} onChange={(e) => update((d) => { d.valuationDate = e.target.value; })} />
        </div>
        <div className="ml-auto flex items-center gap-3">
          <div className="text-right">
            <div className="text-xs text-slate-500">Valeur retenue</div>
            <div className="text-lg font-semibold tabular-nums text-brand-700">{result.synthesis.count ? fmtEur(result.synthesis.retained) : "—"}</div>
          </div>
          <span className="text-xs text-slate-400">{readOnly ? "Lecture seule" : STATUS_LABEL[status]}</span>
        </div>
      </div>

      <div className="flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-white p-1">
        {VIEWS.map(([k, l], i) => (
          <button key={k} onClick={() => setView(k)} className={`btn flex-1 justify-center ${view === k ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-slate-50"}`}>
            <span className="text-xs opacity-60">{i + 1}</span> {l}
          </button>
        ))}
      </div>

      {view === "diag" && <fieldset disabled={readOnly}><Diagnostic v={data} update={update} /></fieldset>}
      {view === "analyse" && <FinancialAnalysis v={data} r={result} update={update} readOnly={readOnly} projectId={project.id} />}
      {view === "methodes" && <Methods v={data} r={result} update={update} readOnly={readOnly} forecasts={forecasts.map((f) => ({ id: f.id, name: f.name }))} />}
      {view === "synthese" && <Synthesis v={data} r={result} update={update} readOnly={readOnly} />}
      {view === "rapport" && (
        <ReportPanel
          report={data.report ?? defaultValuationReport()}
          set={(fn) => update((d) => { d.report = d.report ?? defaultValuationReport(); fn(d.report); })}
          readOnly={readOnly}
          projectId={project.id}
          saved={readOnly || status === "saved"}
          sections={VALUATION_SECTIONS}
          commentable={["synthese", "historique", "retraitements"]}
          defaultAttestation={DEFAULT_VALUATION_ATTESTATION}
          attestationTitle="Lettre de l'évaluateur"
          variablesHint="{societe} {date} {valeur} {bas} {haut} {mandant} {cabinet}"
        />
      )}
    </div>
  );
}
