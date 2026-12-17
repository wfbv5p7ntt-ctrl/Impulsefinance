"use client";

import { useMemo, useState } from "react";
import type { ForecastInput, ForecastResult, ScenarioKey } from "@/lib/forecast/types";
import { ScenarioAssumptions, ScenarioCashChart, ScenarioTable } from "./ScenarioViews";
import { PERIODICITIES, periodColumns, type Periodicity } from "@/lib/forecast/periods";
import { BALANCE, CASH, FINANCING, PNL, SIG } from "@/lib/forecast/statements";
import { fmtEur, fmtPct } from "@/lib/format";
import { FinTable, type Unit } from "./FinTable";
import { AllCharts, CashChart, ChartCard } from "./charts";

const TABS = ["Synthèse", "Compte de résultat", "SIG", "Trésorerie", "Bilan", "Plan de financement", "Visuels", "Scénarios"] as const;

function Kpi({ label, value, sub, alert }: { label: string; value: string; sub?: string; alert?: boolean }) {
  return (
    <div className={`card p-4 ${alert ? "border-red-200 bg-red-50/40" : ""}`}>
      <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{value}</div>
      {sub && <div className={`text-xs ${alert ? "text-red-700" : "text-slate-500"}`}>{sub}</div>}
    </div>
  );
}

export function Statements({ input, result, all }: { input: ForecastInput; result: ForecastResult; all?: Record<ScenarioKey, ForecastResult> | null }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Synthèse");
  const [period, setPeriod] = useState<Periodicity>("annee");
  const [unit, setUnit] = useState<Unit>("keur");
  const [variations, setVariations] = useState(true);
  const [showReal, setShowReal] = useState(true);

  const ys = result.years;
  const last = ys[ys.length - 1];
  const withHistory = showReal && !!input.history;
  const cols = useMemo(() => periodColumns(input, result, period, withHistory), [input, result, period, withHistory]);
  const realCols = withHistory && period === "annee" ? 1 : 0;
  const varOn = variations && period === "annee";
  const periodic = tab === "Compte de résultat" || tab === "SIG" || tab === "Trésorerie" || tab === "Bilan";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1 border-b border-slate-200">
        {TABS.map((t) => (
          <button key={t} onClick={() => setTab(t)} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === t ? "border-brand-600 text-brand-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
            {t}
          </button>
        ))}
        {result.checks.maxBalanceGap > 1 && (
          <span className="ml-auto rounded bg-red-50 px-2 py-1 text-xs text-red-700">Écart de bilan : {fmtEur(result.checks.maxBalanceGap)}</span>
        )}
      </div>

      {(periodic || tab === "Plan de financement" || tab === "Scénarios") && (
        <div className="flex flex-wrap items-center gap-3 text-sm">
          {periodic && (
            <select className="input w-auto" value={period} onChange={(e) => setPeriod(e.target.value as Periodicity)}>
              {PERIODICITIES.filter((p) => tab !== "Bilan" || p.v !== "cumul").map((p) => <option key={p.v} value={p.v}>{p.l}</option>)}
            </select>
          )}
          <div className="flex rounded-md border border-slate-200 bg-white p-0.5">
            {(["eur", "keur"] as const).map((u) => (
              <button key={u} className={`btn py-1 ${unit === u ? "bg-slate-100 text-slate-900" : "text-slate-500"}`} onClick={() => setUnit(u)}>{u === "eur" ? "€" : "k€"}</button>
            ))}
          </div>
          {tab !== "Scénarios" && (period === "annee" || tab === "Plan de financement") && (
            <label className="flex items-center gap-1.5 text-slate-600"><input type="checkbox" checked={variations} onChange={(e) => setVariations(e.target.checked)} />Variations</label>
          )}
          {input.history && period === "annee" && (tab === "Compte de résultat" || tab === "SIG") && (
            <label className="flex items-center gap-1.5 text-slate-600"><input type="checkbox" checked={showReal} onChange={(e) => setShowReal(e.target.checked)} />{input.history.label}</label>
          )}
        </div>
      )}

      {tab === "Synthèse" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label={`CA ${ys[0].label}`} value={fmtEur(ys[0].revenue)} sub={ys.length > 1 ? `${fmtEur(last.revenue)} en ${last.label}` : undefined} />
            <Kpi label={`EBE ${last.label}`} value={fmtEur(last.ebitda)} sub={`Marge d'EBE ${fmtPct(last.ratios.ebitdaMargin)}`} />
            <Kpi label="Résultat net cumulé" value={fmtEur(ys.reduce((a, y) => a + y.netResult, 0))} sub={`CAF cumulée ${fmtEur(ys.reduce((a, y) => a + y.caf, 0))}`} />
            <Kpi
              label="Point bas de trésorerie"
              value={fmtEur(result.checks.minCash)}
              alert={result.checks.minCash < 0}
              sub={result.checks.minCash < 0 ? `Découvert en ${result.checks.minCashMonth} : financement à prévoir` : result.checks.minCashMonth}
            />
          </div>
          <ChartCard title="Trésorerie mensuelle"><CashChart months={result.months} /></ChartCard>
          <div className="card p-2">
            <FinTable unit={unit} variations={variations} columns={cols.filter((c) => c.kind === "prev").map((c) => c.label)} data={periodColumns(input, result, "annee")} rows={PNL.filter((r) => ["Chiffre d'affaires", "Marge brute", "Excédent brut d'exploitation (EBE)", "Résultat net", "Indicateurs", "EBE (% du CA)", "Capacité d'autofinancement"].includes(r.label))} />
          </div>
        </div>
      )}

      {tab === "Compte de résultat" && <div className="card p-2"><FinTable unit={unit} variations={varOn} realCols={realCols} columns={cols.map((c) => c.label)} data={cols} rows={PNL} /></div>}
      {tab === "SIG" && <div className="card p-2"><FinTable unit={unit} variations={varOn} realCols={realCols} columns={cols.map((c) => c.label)} data={cols} rows={SIG} /></div>}
      {tab === "Trésorerie" && <div className="card p-2"><FinTable unit={unit} variations={varOn} columns={cols.filter((c) => c.kind === "prev").map((c) => c.label)} data={cols.filter((c) => c.kind === "prev")} rows={CASH} /></div>}
      {tab === "Bilan" && <div className="card p-2"><FinTable unit={unit} variations={varOn} columns={cols.filter((c) => c.kind === "prev").map((c) => c.label)} data={cols.filter((c) => c.kind === "prev")} rows={BALANCE} /></div>}
      {tab === "Plan de financement" && <div className="card p-2"><FinTable unit={unit} variations={variations} columns={ys.map((y) => y.label.replace("Exercice ", ""))} data={ys} rows={FINANCING} /></div>}
      {tab === "Visuels" && <AllCharts result={result} />}
      {tab === "Scénarios" && all && (
        <div className="space-y-4">
          <div className="card p-2"><ScenarioTable all={all} unit={unit} /></div>
          <ChartCard title="Trésorerie mensuelle selon le scénario"><ScenarioCashChart all={all} /></ChartCard>
          <div className="card max-w-2xl p-4"><ScenarioAssumptions input={input} /></div>
        </div>
      )}
    </div>
  );
}
