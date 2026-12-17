"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import type { ReportingInput } from "@/lib/reporting/types";
import type { ForecastInput } from "@/lib/forecast/types";
import { budgetFromForecast, buildView, ymLabel } from "@/lib/reporting/engine";
import { REPORTING_SECTIONS, DEFAULT_REPORTING_COMMENT, defaultReportingReport } from "@/lib/reporting/defaults";
import { applyScenario } from "@/lib/forecast/scenarios";
import { computeForecast } from "@/lib/forecast/engine";
import { STATUS_LABEL, useAutosave } from "@/components/useAutosave";
import { ReportPanel } from "@/components/forecast/ReportPanel";
import { DataPanel } from "./DataPanel";
import { BalanceView, CashView, IndicatorsView, PartnersView, PLView, SynthesisView } from "./Views";

const VIEWS = [
  ["synthese", "Synthèse"], ["cr", "Compte de résultat"], ["bilan", "Bilan"], ["tresorerie", "Trésorerie"],
  ["indicateurs", "Indicateurs"], ["clients", "Clients / fournisseurs"], ["donnees", "Données et mapping"], ["rapport", "Rapport"],
] as const;

export function ReportingEditor({ project, dossier, readOnly, forecasts, pennylane }: {
  project: { id: string; name: string; data: ReportingInput };
  dossier: { id: string; name: string };
  readOnly: boolean;
  forecasts: { id: string; name: string; data: ForecastInput }[];
  pennylane: boolean;
}) {
  const [name, setName] = useState(project.name);
  const [data, setData] = useState<ReportingInput>(project.data);
  const hasData = Object.keys(project.data.months).length > 0;
  const [view, setView] = useState<(typeof VIEWS)[number][0]>(hasData ? "synthese" : "donnees");
  const status = useAutosave(project.id, name, data, readOnly);
  const update = (fn: (d: ReportingInput) => void) => setData((prev) => { const next = structuredClone(prev); fn(next); return next; });

  const budget = useMemo(() => {
    const f = forecasts.find((x) => x.id === data.budgetProjectId);
    if (!f) return null;
    try { return budgetFromForecast(f.data, computeForecast(applyScenario(f.data, f.data.scenarios.active))); } catch { return null; }
  }, [forecasts, data.budgetProjectId]);
  const v = useMemo(() => buildView(data, budget), [data, budget]);
  const yms = v.months.map((m) => m.ym);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <Link href={`/dossiers/${dossier.id}`} className="text-sm text-slate-500 hover:text-slate-800">← {dossier.name}</Link>
          <input className="mt-1 block w-[28rem] max-w-full rounded border border-transparent bg-transparent px-1 text-2xl font-semibold text-slate-900 hover:border-slate-200 focus:border-brand-500 focus:outline-none" value={name} disabled={readOnly} onChange={(e) => setName(e.target.value)} />
        </div>
        {yms.length > 0 && (
          <label className="flex items-center gap-2 text-sm text-slate-600">
            Mois de référence
            <select className="input w-auto" value={v.ref?.ym ?? ""} onChange={(e) => update((d) => { d.refMonth = e.target.value === yms[yms.length - 1] ? null : e.target.value; })}>
              {[...yms].reverse().map((ym) => <option key={ym} value={ym}>{ymLabel(ym)}</option>)}
            </select>
          </label>
        )}
        <span className="ml-auto text-xs text-slate-400">{readOnly ? "Lecture seule" : STATUS_LABEL[status]}</span>
      </div>

      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {VIEWS.map(([k, l]) => (
          <button key={k} onClick={() => setView(k)} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${view === k ? "border-brand-600 text-brand-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>{l}</button>
        ))}
      </div>

      {!v.ref && view !== "donnees" && view !== "rapport" ? (
        <div className="card p-8 text-center text-sm text-slate-600">
          Aucune donnée comptable. <button className="text-brand-700 underline" onClick={() => setView("donnees")}>Importez un FEC ou les mois depuis Pennylane</button>.
        </div>
      ) : (
        <>
          {view === "synthese" && <SynthesisView r={data} v={v} update={update} readOnly={readOnly} />}
          {view === "cr" && <PLView r={data} v={v} />}
          {view === "bilan" && <BalanceView r={data} v={v} />}
          {view === "tresorerie" && <CashView r={data} v={v} />}
          {view === "indicateurs" && <IndicatorsView v={v} />}
          {view === "clients" && <PartnersView r={data} v={v} />}
        </>
      )}
      {view === "donnees" && <DataPanel r={data} update={update} readOnly={readOnly} projectId={project.id} pennylane={pennylane} forecasts={forecasts.map((f) => ({ id: f.id, name: f.name }))} />}
      {view === "rapport" && (
        <ReportPanel
          report={data.report ?? defaultReportingReport()}
          set={(fn) => update((d) => { d.report = d.report ?? defaultReportingReport(); fn(d.report); })}
          readOnly={readOnly}
          projectId={project.id}
          saved={readOnly || status === "saved"}
          sections={REPORTING_SECTIONS}
          commentable={["visuels", "cr_budget", "cr_n1", "atterrissage", "bilan", "tresorerie", "indicateurs", "clients"]}
          defaultAttestation={DEFAULT_REPORTING_COMMENT}
          attestationTitle="Commentaire type du mois (utilisé si le mois n'a pas de commentaire propre)"
          variablesHint="{mois} {ca_mois} {ca_cumul} {ecart_n1} {ecart_budget} {ebe_cumul} {resultat_cumul} {tresorerie} {societe}"
        />
      )}
    </div>
  );
}
