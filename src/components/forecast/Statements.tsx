"use client";

import { useState } from "react";
import type { ForecastResult, MonthRow, YearSummary } from "@/lib/forecast/types";
import { fmt, fmtEur, fmtK, fmtPct } from "@/lib/format";

type Row = { label: string; get: (x: any) => number; kind?: "total" | "section" | "pct"; neg?: boolean };

function FinTable({ columns, rows, data }: { columns: string[]; rows: Row[]; data: any[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="table-fin">
        <thead>
          <tr>
            <th className="min-w-[260px]" />
            {columns.map((c) => <th key={c}>{c}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => r.kind === "section" ? (
            <tr key={i} className="section"><td colSpan={columns.length + 1}>{r.label}</td></tr>
          ) : (
            <tr key={i} className={r.kind === "total" ? "total" : ""}>
              <td className={r.kind === "total" ? "" : "pl-6"}>{r.label}</td>
              {data.map((d, j) => {
                const v = r.get(d);
                return (
                  <td key={j} className={v < -0.5 && r.kind !== "pct" ? "text-red-600" : ""}>
                    {r.kind === "pct" ? fmtPct(v) : fmt(r.neg ? -v : v)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const pnlRows: Row[] = [
  { label: "Ventes de marchandises", get: (y) => y.salesOfGoods ?? y.revenueByKind?.marchandises },
  { label: "Production vendue (biens et services)", get: (y) => y.production ?? y.revenue - y.revenueByKind?.marchandises },
  { label: "Chiffre d'affaires", get: (y) => y.revenue, kind: "total" },
  { label: "Achats consommés", get: (y) => y.consumption, neg: true },
  { label: "Marge brute", get: (y) => y.revenue - y.consumption, kind: "total" },
  { label: "Charges externes", get: (y) => y.externalCharges, neg: true },
  { label: "Valeur ajoutée", get: (y) => y.revenue - y.consumption - y.externalCharges, kind: "total" },
  { label: "Impôts et taxes", get: (y) => y.taxes, neg: true },
  { label: "Salaires bruts", get: (y) => y.salaries, neg: true },
  { label: "Charges sociales", get: (y) => y.socialCharges, neg: true },
  { label: "Excédent brut d'exploitation", get: (y) => y.ebitda, kind: "total" },
  { label: "Dotations aux amortissements", get: (y) => y.depreciation, neg: true },
  { label: "Résultat d'exploitation", get: (y) => y.operatingResult, kind: "total" },
  { label: "Charges financières", get: (y) => y.interest, neg: true },
  { label: "Résultat courant avant impôt", get: (y) => y.preTaxResult, kind: "total" },
  { label: "Impôt sur les sociétés", get: (y) => y.incomeTax, neg: true },
  { label: "Résultat net", get: (y) => y.netResult, kind: "total" },
];

const ratioRows: Row[] = [
  { label: "Indicateurs", get: () => 0, kind: "section" },
  { label: "Marge d'EBE", get: (y: YearSummary) => y.ratios.ebitdaMargin, kind: "pct" },
  { label: "Marge nette", get: (y: YearSummary) => y.ratios.netMargin, kind: "pct" },
  { label: "Capacité d'autofinancement", get: (y: YearSummary) => y.caf },
  { label: "Seuil de rentabilité (CA)", get: (y: YearSummary) => y.ratios.breakEvenRevenue },
  { label: "BFR fin d'exercice", get: (y: YearSummary) => y.workingCapitalNeed },
];

const cashRows: Row[] = [
  { label: "Encaissements", get: () => 0, kind: "section" },
  { label: "Clients (TTC)", get: (m: MonthRow) => m.cashIn.customers },
  { label: "Emprunts", get: (m: MonthRow) => m.cashIn.loans },
  { label: "Apports en capital", get: (m: MonthRow) => m.cashIn.capital },
  { label: "Comptes courants", get: (m: MonthRow) => m.cashIn.currentAccounts },
  { label: "Total encaissements", get: (m: MonthRow) => m.cashIn.total, kind: "total" },
  { label: "Décaissements", get: () => 0, kind: "section" },
  { label: "Fournisseurs et charges (TTC)", get: (m: MonthRow) => m.cashOut.suppliers },
  { label: "Salaires", get: (m: MonthRow) => m.cashOut.salaries },
  { label: "Charges sociales", get: (m: MonthRow) => m.cashOut.socialCharges },
  { label: "TVA reversée", get: (m: MonthRow) => m.cashOut.vat },
  { label: "Impôts et taxes", get: (m: MonthRow) => m.cashOut.taxes },
  { label: "Impôt sur les sociétés", get: (m: MonthRow) => m.cashOut.incomeTax },
  { label: "Investissements (TTC)", get: (m: MonthRow) => m.cashOut.investments },
  { label: "Remboursement d'emprunts", get: (m: MonthRow) => m.cashOut.loanPrincipal },
  { label: "Intérêts", get: (m: MonthRow) => m.cashOut.interest },
  { label: "Dividendes", get: (m: MonthRow) => m.cashOut.dividends },
  { label: "Dettes d'ouverture réglées", get: (m: MonthRow) => m.cashOut.openingDebts },
  { label: "Total décaissements", get: (m: MonthRow) => m.cashOut.total, kind: "total" },
  { label: "Solde du mois", get: (m: MonthRow) => m.netCashFlow, kind: "total" },
  { label: "Trésorerie fin de mois", get: (m: MonthRow) => m.cashEnd, kind: "total" },
];

const balanceRows: Row[] = [
  { label: "Actif", get: () => 0, kind: "section" },
  { label: "Immobilisations brutes", get: (y: YearSummary) => y.balance.fixedAssetsGross },
  { label: "Amortissements cumulés", get: (y: YearSummary) => y.balance.depreciationCum, neg: true },
  { label: "Immobilisations nettes", get: (y: YearSummary) => y.balance.fixedAssetsNet, kind: "total" },
  { label: "Stocks", get: (y: YearSummary) => y.balance.inventory },
  { label: "Créances clients", get: (y: YearSummary) => y.balance.receivables },
  { label: "Crédit de TVA", get: (y: YearSummary) => y.balance.vatCredit },
  { label: "Autres créances", get: (y: YearSummary) => y.balance.otherAssets },
  { label: "Trésorerie", get: (y: YearSummary) => y.balance.cash },
  { label: "Total actif", get: (y: YearSummary) => y.balance.totalAssets, kind: "total" },
  { label: "Passif", get: () => 0, kind: "section" },
  { label: "Capitaux propres", get: (y: YearSummary) => y.balance.equity, kind: "total" },
  { label: "dont résultat de l'exercice", get: (y: YearSummary) => y.balance.resultOfYear },
  { label: "Emprunts", get: (y: YearSummary) => y.balance.loans },
  { label: "Comptes courants d'associés", get: (y: YearSummary) => y.balance.currentAccounts },
  { label: "Dettes fournisseurs", get: (y: YearSummary) => y.balance.payables },
  { label: "Dettes sociales", get: (y: YearSummary) => y.balance.socialDebts },
  { label: "TVA à payer", get: (y: YearSummary) => y.balance.vatDue },
  { label: "IS à payer", get: (y: YearSummary) => y.balance.incomeTaxDue },
  { label: "Autres dettes", get: (y: YearSummary) => y.balance.otherDebts },
  { label: "Total passif", get: (y: YearSummary) => y.balance.totalLiabilities, kind: "total" },
];

const fpRows: Row[] = [
  { label: "Ressources", get: () => 0, kind: "section" },
  { label: "Capacité d'autofinancement", get: (y: YearSummary) => y.financingPlan.caf },
  { label: "Apports en capital", get: (y: YearSummary) => y.financingPlan.capital },
  { label: "Comptes courants d'associés", get: (y: YearSummary) => y.financingPlan.currentAccounts },
  { label: "Emprunts nouveaux", get: (y: YearSummary) => y.financingPlan.newLoans },
  { label: "Total ressources", get: (y: YearSummary) => y.financingPlan.totalResources, kind: "total" },
  { label: "Emplois", get: () => 0, kind: "section" },
  { label: "Investissements HT", get: (y: YearSummary) => y.financingPlan.investments },
  { label: "Remboursements d'emprunts", get: (y: YearSummary) => y.financingPlan.loanRepayments },
  { label: "Dividendes versés", get: (y: YearSummary) => y.financingPlan.dividends },
  { label: "Variation du BFR", get: (y: YearSummary) => y.financingPlan.wcnChange },
  { label: "Total emplois", get: (y: YearSummary) => y.financingPlan.totalUses, kind: "total" },
  { label: "Variation de trésorerie", get: (y: YearSummary) => y.financingPlan.cashChange, kind: "total" },
];

function CashChart({ months }: { months: MonthRow[] }) {
  const W = 900, H = 220, P = { l: 56, r: 12, t: 12, b: 28 };
  const vals = months.map((m) => m.cashEnd);
  const max = Math.max(0, ...vals), min = Math.min(0, ...vals);
  const span = max - min || 1;
  const x = (i: number) => P.l + (i * (W - P.l - P.r)) / Math.max(1, months.length - 1);
  const y = (v: number) => P.t + ((max - v) * (H - P.t - P.b)) / span;
  const path = vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  const area = `${path} L${x(vals.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const ticks = [max, (max + min) / 2, min];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Trésorerie de fin de mois">
      {ticks.map((t, i) => (
        <g key={i}>
          <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="#e2e8f0" />
          <text x={P.l - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#64748b">{fmtK(t)}</text>
        </g>
      ))}
      <line x1={P.l} x2={W - P.r} y1={y(0)} y2={y(0)} stroke="#94a3b8" />
      <path d={area} fill="#2f5bd3" opacity="0.08" />
      <path d={path} fill="none" stroke="#2449b0" strokeWidth="2" />
      {months.map((m, i) => i % 12 === 0 && (
        <text key={i} x={x(i)} y={H - 8} fontSize="11" fill="#64748b">{m.label}</text>
      ))}
    </svg>
  );
}

function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="card p-4">
      <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{value}</div>
      {sub && <div className="text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

const TABS = ["Synthèse", "Compte de résultat", "Trésorerie", "Bilan", "Plan de financement"] as const;

export function Statements({ result }: { result: ForecastResult }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Synthèse");
  const [monthly, setMonthly] = useState(false);
  const [cashYear, setCashYear] = useState(0);
  const ys = result.years;
  const last = ys[ys.length - 1];
  const yearCols = ys.map((y) => y.label);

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

      {tab === "Synthèse" && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label={`CA ${ys[0].label}`} value={fmtEur(ys[0].revenue)} sub={ys.length > 1 ? `${fmtEur(last.revenue)} en ${last.label}` : undefined} />
            <Kpi label="EBE cumulé" value={fmtEur(ys.reduce((a, y) => a + y.ebitda, 0))} sub={`Marge d'EBE finale ${fmtPct(last.ratios.ebitdaMargin)}`} />
            <Kpi label="Résultat net cumulé" value={fmtEur(ys.reduce((a, y) => a + y.netResult, 0))} />
            <Kpi
              label="Point bas de trésorerie"
              value={fmtEur(result.checks.minCash)}
              sub={result.checks.minCash < 0 ? `⚠ découvert en ${result.checks.minCashMonth}` : result.checks.minCashMonth}
            />
          </div>
          <div className="card p-4">
            <div className="mb-2 text-sm font-medium">Trésorerie de fin de mois</div>
            <CashChart months={result.months} />
          </div>
          <div className="card p-2">
            <FinTable columns={yearCols} data={ys} rows={[
              { label: "Chiffre d'affaires", get: (y) => y.revenue },
              { label: "EBE", get: (y) => y.ebitda },
              { label: "Résultat net", get: (y) => y.netResult, kind: "total" },
              ...ratioRows,
            ]} />
          </div>
        </div>
      )}

      {tab === "Compte de résultat" && (
        <div className="card p-2">
          <label className="flex items-center gap-2 p-2 text-sm text-slate-600">
            <input type="checkbox" checked={monthly} onChange={(e) => setMonthly(e.target.checked)} /> Détail mensuel
          </label>
          {monthly
            ? <FinTable columns={result.months.map((m) => m.label)} data={result.months} rows={pnlRows} />
            : <FinTable columns={yearCols} data={ys} rows={[...pnlRows, ...ratioRows]} />}
        </div>
      )}

      {tab === "Trésorerie" && (
        <div className="card p-2">
          <div className="flex gap-1 p-2">
            {ys.map((y, i) => (
              <button key={i} onClick={() => setCashYear(i)} className={`btn ${cashYear === i ? "bg-brand-50 text-brand-700" : "text-slate-500 hover:bg-slate-100"}`}>{y.label}</button>
            ))}
          </div>
          {(() => {
            const ms = result.months.slice(cashYear * 12, cashYear * 12 + 12);
            return <FinTable columns={ms.map((m) => m.label)} data={ms} rows={cashRows} />;
          })()}
        </div>
      )}

      {tab === "Bilan" && <div className="card p-2"><FinTable columns={yearCols} data={ys} rows={balanceRows} /></div>}
      {tab === "Plan de financement" && <div className="card p-2"><FinTable columns={yearCols} data={ys} rows={fpRows} /></div>}
    </div>
  );
}
