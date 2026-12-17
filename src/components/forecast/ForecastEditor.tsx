"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { computeForecast } from "@/lib/forecast/engine";
import { SCENARIO_LABELS, applyScenario, computeAllScenarios } from "@/lib/forecast/scenarios";
import type { ScenarioKey } from "@/lib/forecast/types";
import { DEFAULT_ATTESTATION, REPORT_SECTIONS, defaultReport, demoForecast } from "@/lib/forecast/defaults";
import type { ForecastInput } from "@/lib/forecast/types";
import { saveProject } from "@/app/actions";
import { Hypotheses } from "./Hypotheses";
import { Statements } from "./Statements";
import { ReportPanel } from "./ReportPanel";

export function ForecastEditor({ project, dossier, readOnly, pennylane }: {
  project: { id: string; name: string; data: ForecastInput };
  dossier: { id: string; name: string };
  readOnly: boolean;
  pennylane: boolean;
}) {
  const [name, setName] = useState(project.name);
  const [data, setData] = useState<ForecastInput>(project.data);
  const [view, setView] = useState<"hyp" | "res" | "rapport">("hyp");
  const [status, setStatus] = useState<"saved" | "dirty" | "saving" | "error">("saved");
  const lastSaved = useRef(JSON.stringify([project.name, project.data]));

  const result = useMemo(() => {
    try {
      return computeForecast(applyScenario(data, data.scenarios.active));
    } catch {
      return null;
    }
  }, [data]);
  const allScenarios = useMemo(() => {
    if (view !== "res") return null;
    try { return computeAllScenarios(data); } catch { return null; }
  }, [data, view]);

  // Sauvegarde automatique (1 s après la dernière modification)
  useEffect(() => {
    if (readOnly) return;
    const snapshot = JSON.stringify([name, data]);
    if (snapshot === lastSaved.current) return;
    setStatus("dirty");
    const t = setTimeout(async () => {
      setStatus("saving");
      const r = await saveProject(project.id, name, data);
      if (r.ok) lastSaved.current = snapshot;
      setStatus(r.ok ? "saved" : "error");
    }, 1000);
    return () => clearTimeout(t);
  }, [data, name, project.id, readOnly]);

  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (status !== "saved") e.preventDefault(); };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [status]);

  const update = (fn: (d: ForecastInput) => void) => {
    setData((prev) => {
      const next = structuredClone(prev);
      fn(next);
      return next;
    });
  };

  const isEmpty = data.revenues.length === 0 && data.expenses.length === 0 && data.staff.length === 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <Link href={`/dossiers/${dossier.id}`} className="text-sm text-slate-500 hover:text-slate-800">← {dossier.name}</Link>
          <input
            className="mt-1 block w-[28rem] max-w-full rounded border border-transparent bg-transparent px-1 text-2xl font-semibold text-slate-900 hover:border-slate-200 focus:border-brand-500 focus:outline-none"
            value={name}
            disabled={readOnly}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span className="text-xs text-slate-400">
            {readOnly ? "Lecture seule" : { saved: "Enregistré", dirty: "Modifications…", saving: "Enregistrement…", error: "⚠ Échec de l'enregistrement" }[status]}
          </span>
          {!readOnly && isEmpty && (
            <button className="btn-ghost" onClick={() => setData({ ...demoForecast(), companyName: data.companyName || dossier.name, report: data.report })}>Charger un exemple</button>
          )}
          <div className="flex items-center rounded-md border border-slate-200 bg-white p-0.5" title="Scénario utilisé pour les états, le rapport et l'export">
            {(["pessimiste", "central", "optimiste"] as ScenarioKey[]).map((k) => (
              <button
                key={k}
                disabled={readOnly}
                onClick={() => update((d) => { d.scenarios.active = k; })}
                className={`btn py-1 text-xs ${data.scenarios.active === k ? (k === "pessimiste" ? "bg-red-50 text-red-700" : k === "optimiste" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-900") : "text-slate-500"}`}
              >
                {SCENARIO_LABELS[k]}
              </button>
            ))}
          </div>
          <a className="btn-ghost" href={`/api/projets/${project.id}/export`}>Exporter Excel</a>
          <div className="flex rounded-md border border-slate-200 bg-white p-0.5">
            <button className={`btn ${view === "hyp" ? "bg-brand-600 text-white" : "text-slate-600"}`} onClick={() => setView("hyp")}>Hypothèses</button>
            <button className={`btn ${view === "res" ? "bg-brand-600 text-white" : "text-slate-600"}`} onClick={() => setView("res")}>États financiers</button>
            <button className={`btn ${view === "rapport" ? "bg-brand-600 text-white" : "text-slate-600"}`} onClick={() => setView("rapport")}>Rapport</button>
          </div>
        </div>
      </div>

      {view === "hyp" && <Hypotheses f={data} update={update} readOnly={readOnly} projectId={project.id} pennylane={pennylane} />}
      {view === "res" && (result
        ? <Statements input={applyScenario(data, data.scenarios.active)} result={result} all={allScenarios} />
        : <div className="card p-6 text-sm text-red-600">Les hypothèses ne permettent pas le calcul. Vérifiez les montants saisis.</div>)}
      {view === "rapport" && (
        <ReportPanel
          report={data.report ?? defaultReport()}
          set={(fn) => update((d) => { d.report = d.report ?? defaultReport(); fn(d.report); })}
          readOnly={readOnly}
          projectId={project.id}
          saved={readOnly || status === "saved"}
          sections={REPORT_SECTIONS}
          commentable={["synthese", "visuels", "scenarios", "cr", "sig", "tresorerie", "bilan", "financement", "h_ca", "h_charges", "h_personnel", "h_invest", "h_financement"]}
          defaultAttestation={DEFAULT_ATTESTATION}
          attestationTitle="Attestation de l'expert-comptable"
          variablesHint="{societe} {debut} {fin} {ca1} {rn1} {cabinet}"
          presentation={{ title: "Présentation de la société", hint: "Activité, historique, dirigeants, marché, projet financé…" }}
        />
      )}
    </div>
  );
}
