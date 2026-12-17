"use client";

import { Fragment, useState } from "react";
import type { MonthData, ReportingInput } from "@/lib/reporting/types";
import { BS_CATS } from "@/lib/reporting/mapping";
import { derive, fyLabel, indicators, sumPL, topPartners, ymLabel, type ReportingView } from "@/lib/reporting/engine";
import { fmtEur, fmtPct } from "@/lib/format";
import { Section } from "@/components/forecast/fields";
import { fmtUnit, type Unit } from "@/components/forecast/FinTable";
import { PL_ROWS, PLTable, SIG_ROWS, type Col } from "./tables";
import { BalanceLines, CumulativeChart, MonthlyBars, TopBars } from "./charts";

const wcn = (m: MonthData) => m.bs.inventory + m.bs.receivables + m.bs.otherAssets - m.bs.payables - m.bs.taxSocialDebts - m.bs.otherDebts;

function Kpi({ label, value, cmp }: { label: string; value: string; cmp?: { label: string; v: number | null; pct?: boolean }[] }) {
  return (
    <div className="card p-4">
      <div className="text-xs uppercase tracking-wide text-slate-500">{label}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums text-slate-900">{value}</div>
      {cmp?.filter((c) => c.v !== null).map((c) => (
        <div key={c.label} className={`text-xs ${c.v! >= 0 ? "text-emerald-700" : "text-red-600"}`}>{c.v! >= 0 ? "▲" : "▼"} {c.pct ? fmtPct(Math.abs(c.v!)) : fmtEur(Math.abs(c.v!))} <span className="text-slate-500">{c.label}</span></div>
      ))}
    </div>
  );
}

const growth = (a: number, b: number | undefined | null) => (b ? (a - b) / Math.abs(b) : null);

export function SynthesisView({ r, v, update, readOnly }: { r: ReportingInput; v: ReportingView; update: (fn: (d: ReportingInput) => void) => void; readOnly: boolean }) {
  const ref = v.ref!;
  const d = derive(v.ytd);
  const dPrev = v.ytdPrev ? derive(v.ytdPrev) : null;
  const dBud = v.ytdBudget ? derive(v.ytdBudget) : null;
  const ind = indicators(v.months, ref);
  const prevMonthData = v.months[v.months.indexOf(ref) - 1];
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label={`CA de ${ymLabel(ref.ym)}`} value={fmtEur(v.month.revenue)} cmp={[
          { label: "vs N-1", v: v.monthPrev ? growth(v.month.revenue, v.monthPrev.revenue) : null, pct: true },
          { label: "vs budget", v: v.monthBudget ? growth(v.month.revenue, v.monthBudget.revenue) : null, pct: true },
        ]} />
        <Kpi label="CA cumulé de l'exercice" value={fmtEur(d.revenue)} cmp={[
          { label: "vs N-1", v: dPrev ? growth(d.revenue, dPrev.revenue) : null, pct: true },
          { label: "vs budget", v: dBud ? growth(d.revenue, dBud.revenue) : null, pct: true },
        ]} />
        <Kpi label="EBE cumulé" value={fmtEur(d.ebitda)} cmp={[
          { label: "vs N-1", v: dPrev ? d.ebitda - dPrev.ebitda : null },
          { label: "vs budget", v: dBud ? d.ebitda - dBud.ebitda : null },
        ]} />
        <Kpi label={`Trésorerie fin ${ymLabel(ref.ym)}`} value={fmtEur(ref.bs.cash)} cmp={[
          { label: "sur le mois", v: prevMonthData ? ref.bs.cash - prevMonthData.bs.cash : null },
        ]} />
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi label="Résultat net cumulé" value={fmtEur(d.netResult)} cmp={[{ label: "vs N-1", v: dPrev ? d.netResult - dPrev.netResult : null }]} />
        <Kpi label="Marge d'EBE cumulée" value={fmtPct(d.revenue ? d.ebitda / d.revenue : 0)} />
        <Kpi label={`BFR (${Math.round(ind.wcnDays)} jours de CA)`} value={fmtEur(ind.wcn)} />
        <Kpi label={v.landing ? "Atterrissage CA de l'exercice" : "Délai clients"} value={v.landing ? fmtEur(v.landing.revenue) : `${Math.round(ind.dso)} jours`} cmp={v.landing && v.fullBudget ? [{ label: "vs budget annuel", v: growth(v.landing.revenue, v.fullBudget.revenue), pct: true }] : undefined} />
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        <Section title="Chiffre d'affaires cumulé"><CumulativeChart months={v.months} startMonth={r.fiscalStartMonth} budget={v.budget} budgetFy={ref.fy} /></Section>
        <Section title="Chiffre d'affaires mensuel"><MonthlyBars months={v.months} current={ref} startMonth={r.fiscalStartMonth} get={(p) => p.revenue} budget={v.budget} /></Section>
        <Section title="EBE mensuel"><MonthlyBars months={v.months} current={ref} startMonth={r.fiscalStartMonth} get={(p) => derive(p).ebitda} budget={v.budget} /></Section>
        <Section title="Trésorerie de fin de mois"><BalanceLines months={v.months.slice(-24)} series={[{ name: "Trésorerie", color: "#2449b0", get: (m) => m.bs.cash, width: 2.4 }, { name: "Dette financière", color: "#d64545", get: (m) => m.bs.financialDebt }]} /></Section>
      </div>
      <Section title={`Commentaire de ${ymLabel(ref.ym)}`} hint="Repris dans le rapport du mois">
        <textarea disabled={readOnly} className="input min-h-[110px]" value={r.comments[ref.ym] ?? ""} onChange={(e) => update((x) => { x.comments = { ...x.comments, [ref.ym]: e.target.value }; })} placeholder="Faits marquants, points d'attention, actions proposées…" />
      </Section>
    </div>
  );
}

type PLMode = "reel" | "budget" | "n1" | "atterrissage" | "sig";

export function PLView({ r, v }: { r: ReportingInput; v: ReportingView }) {
  const ref = v.ref!;
  const [mode, setMode] = useState<PLMode>("budget");
  const [per, setPer] = useState<"mois" | "trimestre" | "exercice">("mois");
  const [unit, setUnit] = useState<Unit>("keur");
  const s = r.fiscalStartMonth;
  const fy = ref.fy;
  const refL = ymLabel(ref.ym);

  let cols: Col[] = [];
  let groups: { label: string; span: number }[] | undefined;
  if (mode === "reel") {
    if (per === "exercice") {
      cols = v.fiscalYears.map((y) => {
        const ms = v.months.filter((m) => m.fy === y);
        return { kind: "value" as const, label: `${fyLabel(y, s)}${ms.length < 12 ? ` (${ms.length} m)` : ""}`, pl: sumPL(ms.map((m) => m.pl)) };
      });
    } else {
      const ms = v.months.filter((m) => m.fy === fy);
      const size = per === "mois" ? 1 : 3;
      for (let i = 0; i < 12; i += size) {
        const part = ms.filter((m) => m.idx >= i && m.idx < i + size);
        if (!part.length) continue;
        cols.push({ kind: "value", label: per === "mois" ? ymLabel(part[0].ym) : `T${i / 3 + 1}`, pl: sumPL(part.map((m) => m.pl)) });
      }
      cols.push({ kind: "value", label: "Cumul", pl: v.ytd });
    }
  } else if (mode === "budget") {
    groups = [{ label: refL, span: 4 }, { label: `Cumul à fin ${refL}`, span: 4 }];
    cols = [
      { kind: "value", label: "Réel", pl: v.month }, { kind: "value", label: "Budget", pl: v.monthBudget, muted: true },
      { kind: "diff", label: "Écart", a: v.month, b: v.monthBudget }, { kind: "pct", label: "%", a: v.month, b: v.monthBudget },
      { kind: "value", label: "Réel", pl: v.ytd }, { kind: "value", label: "Budget", pl: v.ytdBudget, muted: true },
      { kind: "diff", label: "Écart", a: v.ytd, b: v.ytdBudget }, { kind: "pct", label: "%", a: v.ytd, b: v.ytdBudget },
    ];
  } else if (mode === "n1") {
    groups = [{ label: refL, span: 4 }, { label: `Cumul à fin ${refL}`, span: 4 }];
    cols = [
      { kind: "value", label: "N", pl: v.month }, { kind: "value", label: "N-1", pl: v.monthPrev, muted: true },
      { kind: "diff", label: "Variation", a: v.month, b: v.monthPrev }, { kind: "pct", label: "%", a: v.month, b: v.monthPrev },
      { kind: "value", label: "N", pl: v.ytd }, { kind: "value", label: "N-1", pl: v.ytdPrev, muted: true },
      { kind: "diff", label: "Variation", a: v.ytd, b: v.ytdPrev }, { kind: "pct", label: "%", a: v.ytd, b: v.ytdPrev },
    ];
  } else if (mode === "atterrissage") {
    const rest = v.landing && v.ytd ? Object.fromEntries(Object.entries(v.landing).map(([k, x]) => [k, x - (v.ytd as any)[k]])) as any : null;
    cols = [
      { kind: "value", label: `Réel à fin ${refL}`, pl: v.ytd },
      { kind: "value", label: "Budget des mois restants", pl: rest, muted: true },
      { kind: "value", label: `Atterrissage ${fyLabel(fy, s)}`, pl: v.landing },
      { kind: "value", label: "Budget annuel", pl: v.fullBudget, muted: true },
      { kind: "diff", label: "Écart / budget", a: v.landing, b: v.fullBudget },
      { kind: "value", label: `Réel ${fyLabel(fy - 1, s)}`, pl: v.fullPrev, muted: true },
      { kind: "diff", label: "Écart / N-1", a: v.landing, b: v.fullPrev },
    ];
  } else {
    cols = [
      { kind: "value", label: `Cumul ${refL}`, pl: v.ytd }, { kind: "value", label: "Même période N-1", pl: v.ytdPrev, muted: true },
      { kind: "diff", label: "Variation", a: v.ytd, b: v.ytdPrev },
      { kind: "value", label: `Exercice ${fyLabel(fy - 1, s)}`, pl: v.fullPrev, muted: true },
    ];
  }

  const needBudget = (mode === "budget" || mode === "atterrissage") && !v.budget;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <div className="flex rounded-md border border-slate-200 bg-white p-0.5">
          {([["budget", "Réel / budget"], ["n1", "Comparatif N-1"], ["atterrissage", "Atterrissage"], ["reel", "Réel"], ["sig", "SIG"]] as [PLMode, string][]).map(([k, l]) => (
            <button key={k} className={`btn py-1 ${mode === k ? "bg-brand-600 text-white" : "text-slate-600"}`} onClick={() => setMode(k)}>{l}</button>
          ))}
        </div>
        {mode === "reel" && (
          <select className="input w-auto" value={per} onChange={(e) => setPer(e.target.value as any)}>
            <option value="mois">Par mois</option><option value="trimestre">Par trimestre</option><option value="exercice">Par exercice</option>
          </select>
        )}
        <div className="flex rounded-md border border-slate-200 bg-white p-0.5">
          {(["eur", "keur"] as const).map((u) => <button key={u} className={`btn py-1 ${unit === u ? "bg-slate-100" : "text-slate-500"}`} onClick={() => setUnit(u)}>{u === "eur" ? "€" : "k€"}</button>)}
        </div>
      </div>
      {needBudget && <p className="rounded bg-amber-50 p-3 text-sm text-amber-800">Aucun budget : reliez un prévisionnel du dossier dans « Données et mapping ».</p>}
      <div className="card p-2"><PLTable rows={mode === "sig" ? SIG_ROWS : PL_ROWS} cols={cols} unit={unit} groups={groups} /></div>
    </div>
  );
}

export function BalanceView({ r, v }: { r: ReportingInput; v: ReportingView }) {
  const ref = v.ref!;
  const [fy, setFy] = useState(ref.fy);
  const [unit, setUnit] = useState<Unit>("keur");
  const ms = v.months.filter((m) => m.fy === fy);
  const prevEnd = v.months.filter((m) => m.fy === fy - 1).slice(-1)[0];
  const cols = [...(prevEnd ? [prevEnd] : []), ...ms];
  const total = (m: MonthData, side: "actif" | "passif") => BS_CATS.filter((c) => c.side === side).reduce((s, c) => s + m.bs[c.key], 0);
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-sm">
        <select className="input w-auto" value={fy} onChange={(e) => setFy(Number(e.target.value))}>
          {v.fiscalYears.map((y) => <option key={y} value={y}>Exercice {fyLabel(y, r.fiscalStartMonth)}</option>)}
        </select>
        <div className="flex rounded-md border border-slate-200 bg-white p-0.5">
          {(["eur", "keur"] as const).map((u) => <button key={u} className={`btn py-1 ${unit === u ? "bg-slate-100" : "text-slate-500"}`} onClick={() => setUnit(u)}>{u === "eur" ? "€" : "k€"}</button>)}
        </div>
      </div>
      <div className="card overflow-x-auto p-2">
        <table className="table-fin">
          <thead><tr><th>{unit === "keur" ? "en k€" : "en €"}</th>{cols.map((m, i) => <th key={m.ym} className={i === 0 && prevEnd ? "italic text-slate-400" : ""}>{ymLabel(m.ym)}</th>)}</tr></thead>
          <tbody>
            {(["actif", "passif"] as const).map((side) => (
              <Fragment key={side}>
                <tr className="section"><td colSpan={cols.length + 1}>{side === "actif" ? "Actif" : "Passif"}</td></tr>
                {BS_CATS.filter((c) => c.side === side).map((c) => (
                  <tr key={c.key}><td className="pl-5">{c.label}</td>{cols.map((m) => <td key={m.ym}>{fmtUnit(m.bs[c.key], unit)}</td>)}</tr>
                ))}
                <tr className="total"><td>Total {side}</td>{cols.map((m) => <td key={m.ym}>{fmtUnit(total(m, side), unit)}</td>)}</tr>
              </Fragment>
            ))}
            <tr className="section"><td colSpan={cols.length + 1}>Agrégats</td></tr>
            <tr><td className="pl-5">Besoin en fonds de roulement</td>{cols.map((m) => <td key={m.ym}>{fmtUnit(wcn(m), unit)}</td>)}</tr>
            <tr><td className="pl-5">Endettement financier net</td>{cols.map((m) => <td key={m.ym}>{fmtUnit(m.bs.financialDebt + m.bs.currentAccounts - m.bs.cash, unit)}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">Le résultat de l'exercice en cours est inclus dans les capitaux propres. Un écart actif/passif signale un exercice importé sans ses à-nouveaux.</p>
    </div>
  );
}

export function CashView({ r, v }: { r: ReportingInput; v: ReportingView }) {
  const ms = v.months.slice(-24);
  const budgetCash = (m: MonthData) => v.budget?.[m.ym]?.cash;
  const hasBudget = ms.some((m) => budgetCash(m) !== undefined);
  return (
    <div className="space-y-5">
      <Section title="Trésorerie de fin de mois">
        <BalanceLines months={ms} series={[
          { name: "Trésorerie", color: "#2449b0", get: (m) => m.bs.cash, width: 2.4 },
          ...(hasBudget ? [{ name: "Trésorerie budget", color: "#d97706", get: (m: MonthData) => budgetCash(m) ?? NaN, dash: true }] : []),
          { name: "Dette financière", color: "#d64545", get: (m: MonthData) => m.bs.financialDebt },
        ]} />
      </Section>
      <Section title="Besoin en fonds de roulement">
        <BalanceLines months={ms} series={[
          { name: "BFR", color: "#2449b0", get: wcn, width: 2.4 },
          { name: "Créances clients", color: "#0f9d76", get: (m) => m.bs.receivables },
          { name: "Stocks", color: "#7c3aed", get: (m) => m.bs.inventory },
          { name: "Dettes d'exploitation", color: "#d64545", get: (m) => -(m.bs.payables + m.bs.taxSocialDebts) },
        ]} />
      </Section>
      <div className="card overflow-x-auto p-2">
        <table className="table-fin">
          <thead><tr><th>en k€</th>{ms.slice(-12).map((m) => <th key={m.ym}>{ymLabel(m.ym)}</th>)}</tr></thead>
          <tbody>
            <tr><td>Trésorerie de fin de mois</td>{ms.slice(-12).map((m) => <td key={m.ym}>{fmtUnit(m.bs.cash, "keur")}</td>)}</tr>
            <tr><td>Variation du mois</td>{ms.slice(-12).map((m) => { const i = v.months.indexOf(m); const p = v.months[i - 1]; return <td key={m.ym}>{p ? fmtUnit(m.bs.cash - p.bs.cash, "keur") : "—"}</td>; })}</tr>
            <tr><td>CAF du mois</td>{ms.slice(-12).map((m) => <td key={m.ym}>{fmtUnit(derive(m.pl).caf, "keur")}</td>)}</tr>
            <tr><td>BFR</td>{ms.slice(-12).map((m) => <td key={m.ym}>{fmtUnit(wcn(m), "keur")}</td>)}</tr>
            {hasBudget && <tr><td>Trésorerie budget</td>{ms.slice(-12).map((m) => <td key={m.ym} className="italic text-slate-400">{budgetCash(m) !== undefined ? fmtUnit(budgetCash(m)!, "keur") : "—"}</td>)}</tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function IndicatorsView({ v }: { v: ReportingView }) {
  const ref = v.ref!;
  const i = v.months.indexOf(ref);
  const hist = v.months.slice(Math.max(0, i - 11), i + 1).map((m) => ({ m, x: indicators(v.months, m) }));
  const rows: [string, (x: ReturnType<typeof indicators>) => string][] = [
    ["CA sur 12 mois glissants", (x) => fmtUnit(x.revenueTTM, "keur") + " k€"],
    ["Marge brute", (x) => fmtPct(x.grossMarginRate)],
    ["Marge d'EBE", (x) => fmtPct(x.ebitdaRate)],
    ["Marge nette", (x) => fmtPct(x.netRate)],
    ["Délai clients (jours)", (x) => Math.round(x.dso).toString()],
    ["Délai fournisseurs (jours)", (x) => Math.round(x.dpo).toString()],
    ["Rotation des stocks (jours)", (x) => Math.round(x.stockDays).toString()],
    ["BFR (jours de CA)", (x) => Math.round(x.wcnDays).toString()],
    ["Endettement net / capitaux propres", (x) => fmtPct(x.gearing)],
    ["Liquidité générale", (x) => x.liquidity.toLocaleString("fr-FR", { maximumFractionDigits: 2 })],
  ];
  const cur = hist[hist.length - 1].x;
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {[["Délai clients", `${Math.round(cur.dso)} j`], ["Délai fournisseurs", `${Math.round(cur.dpo)} j`], ["BFR", `${Math.round(cur.wcnDays)} j de CA`], ["Marge d'EBE (12 mois)", fmtPct(cur.ebitdaRate)], ["Endettement net", fmtEur(cur.netDebt)]].map(([l, x]) => (
          <div key={l} className="card p-4"><div className="text-xs uppercase tracking-wide text-slate-500">{l}</div><div className="mt-1 text-xl font-semibold tabular-nums">{x}</div></div>
        ))}
      </div>
      <div className="card overflow-x-auto p-2">
        <table className="table-fin">
          <thead><tr><th>Indicateur</th>{hist.map((h) => <th key={h.m.ym}>{ymLabel(h.m.ym)}</th>)}</tr></thead>
          <tbody>{rows.map(([l, f]) => <tr key={l}><td>{l}</td>{hist.map((h) => <td key={h.m.ym}>{f(h.x)}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">Flux sur 12 mois glissants (annualisés si moins de 12 mois). Délais clients et fournisseurs calculés sur des montants TTC (TVA 20 %).</p>
    </div>
  );
}

export function PartnersView({ r, v }: { r: ReportingInput; v: ReportingView }) {
  const [fy, setFy] = useState(v.ref!.fy);
  const c = topPartners(r, fy, "clients");
  const f = topPartners(r, fy, "fournisseurs");
  return (
    <div className="space-y-5">
      <select className="input w-auto" value={fy} onChange={(e) => setFy(Number(e.target.value))}>
        {v.fiscalYears.map((y) => <option key={y} value={y}>Exercice {fyLabel(y, r.fiscalStartMonth)}</option>)}
      </select>
      <div className="grid gap-5 xl:grid-cols-2">
        {[{ t: "Principaux clients", d: c, color: "#2449b0", note: "Montants facturés TTC (débits des comptes clients)" }, { t: "Principaux fournisseurs", d: f, color: "#7c3aed", note: "Montants facturés TTC (crédits des comptes fournisseurs)" }].map(({ t, d, color, note }) => (
          <Section key={t} title={t} hint={note}>
            {d.list.length === 0 ? <p className="text-sm text-slate-500">Aucun compte auxiliaire détaillé.</p> : (
              <>
                <TopBars list={d.list} total={d.total} color={color} />
                <p className="mt-2 text-xs text-slate-500">
                  Top {d.list.length} : {fmtPct(d.list.reduce((a, x) => a + x.amount, 0) / d.total)} du total ({d.count} comptes) · 1er : {fmtPct(d.list[0].amount / d.total)}
                </p>
              </>
            )}
          </Section>
        ))}
      </div>
    </div>
  );
}
