"use client";

import { useState } from "react";
import type { HistoryPL } from "@/lib/forecast/types";
import type { HistBS, NormativePL, PLLine, ValuationInput, ValuationResult } from "@/lib/valuation/types";
import { BS_LINES, DIAGNOSTIC, PL_LINES, newYear } from "@/lib/valuation/defaults";
import { uid } from "@/lib/forecast/defaults";
import type { MappedBalance } from "@/lib/pennylane";
import { fmtEur } from "@/lib/format";
import { NumberField, RemoveButton, Section, TextField } from "@/components/forecast/fields";
import { fmtUnit } from "@/components/forecast/FinTable";

export type VUpdate = (fn: (d: ValuationInput) => void) => void;

const Th = ({ children, className = "" }: { children?: React.ReactNode; className?: string }) => (
  <th className={`px-2 pb-2 text-xs font-medium uppercase tracking-wide text-slate-500 ${className}`}>{children}</th>
);

// ------------------------------------------------------------------ Diagnostic

export function Diagnostic({ v, update }: { v: ValuationInput; update: VUpdate }) {
  const [sec, setSec] = useState(DIAGNOSTIC[0].key);
  const current = DIAGNOSTIC.find((d) => d.key === sec)!;
  const filled = (d: (typeof DIAGNOSTIC)[number]) => d.fields.filter(([k]) => (v.diagnostic[k] ?? "").trim()).length;
  const total = DIAGNOSTIC.reduce((a, d) => a + d.fields.length, 0);
  const done = DIAGNOSTIC.reduce((a, d) => a + filled(d), 0);
  return (
    <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
      <div className="space-y-3">
        <div className="card p-3">
          <div className="flex justify-between text-xs text-slate-500"><span>Progression</span><span>{Math.round((done / total) * 100)} %</span></div>
          <div className="mt-1 h-1.5 rounded bg-slate-100"><div className="h-1.5 rounded bg-brand-600" style={{ width: `${(done / total) * 100}%` }} /></div>
        </div>
        <nav className="space-y-1">
          {DIAGNOSTIC.map((d) => (
            <button key={d.key} onClick={() => setSec(d.key)} className={`flex w-full items-center justify-between rounded-md border px-3 py-2 text-left text-sm ${sec === d.key ? "border-brand-500 bg-brand-50 text-brand-700" : "border-transparent text-slate-600 hover:bg-white"}`}>
              {d.title}
              <span className={`text-xs ${filled(d) === d.fields.length ? "text-emerald-600" : "text-slate-400"}`}>{filled(d)}/{d.fields.length}</span>
            </button>
          ))}
        </nav>
      </div>
      <Section title={current.title} hint={current.hint}>
        <div className="space-y-4">
          {current.fields.map(([k, label]) => (
            <div key={k}>
              <label className="label">{label}</label>
              <textarea className="input min-h-[72px]" value={v.diagnostic[k] ?? ""} onChange={(e) => update((d) => { d.diagnostic[k] = e.target.value; })} />
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

// ------------------------------------------------------------------ Import Pennylane d'un exercice

function YearImport({ projectId, onImport }: { projectId: string; onImport: (m: MappedBalance) => void }) {
  const [open, setOpen] = useState(false);
  const [p, setP] = useState({ start: "", end: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <div className="relative">
      <button type="button" className="text-[11px] font-medium text-brand-700 hover:underline" onClick={() => setOpen(!open)}>Pennylane</button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-72 space-y-2 rounded-lg border border-slate-200 bg-white p-3 text-left text-sm font-normal normal-case tracking-normal shadow-xl">
          <div className="font-medium text-slate-800">Balance de l'exercice</div>
          <input type="date" className="input" value={p.start} onChange={(e) => setP({ ...p, start: e.target.value })} />
          <input type="date" className="input" value={p.end} onChange={(e) => setP({ ...p, end: e.target.value })} />
          <button type="button" className="btn-primary" disabled={busy || !p.start || !p.end} onClick={async () => {
            setBusy(true); setErr(null);
            const res = await fetch("/api/pennylane/import", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ projectId, periodStart: p.start, periodEnd: p.end }) });
            const json = await res.json();
            setBusy(false);
            if (!res.ok) return setErr(json.error ?? "Erreur");
            onImport(json);
            setOpen(false);
          }}>{busy ? "Import…" : "Importer"}</button>
          {err && <p className="text-xs text-red-600">{err}</p>}
          <p className="text-xs text-slate-500">Nécessite le jeton Pennylane du dossier.</p>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Historique, retraitements, normatif

const PL_ROWS: { key: keyof HistoryPL; label: string }[] = [
  { key: "revenue", label: "Chiffre d'affaires" },
  { key: "consumption", label: "Achats consommés" },
  { key: "externalCharges", label: "Charges externes" },
  { key: "taxes", label: "Impôts et taxes" },
  { key: "salaries", label: "Salaires et rémunérations" },
  { key: "socialCharges", label: "Charges sociales" },
  { key: "depreciation", label: "Dotations aux amortissements et provisions" },
  { key: "financialResult", label: "Résultat financier (+/−)" },
  { key: "exceptionalResult", label: "Résultat exceptionnel (+/−)" },
  { key: "incomeTax", label: "Impôt sur les sociétés" },
];

const AGG: { key: keyof NormativePL; label: string; total?: boolean }[] = [
  { key: "revenue", label: "Chiffre d'affaires", total: true },
  { key: "consumption", label: "Achats consommés" },
  { key: "externalCharges", label: "Charges externes" },
  { key: "taxes", label: "Impôts et taxes" },
  { key: "personnel", label: "Frais de personnel" },
  { key: "ebitda", label: "EBE", total: true },
  { key: "depreciation", label: "Dotations" },
  { key: "ebit", label: "Résultat d'exploitation", total: true },
  { key: "financialResult", label: "Résultat financier" },
  { key: "exceptionalResult", label: "Résultat exceptionnel" },
  { key: "incomeTax", label: "Impôt sur les sociétés" },
  { key: "netResult", label: "Résultat net", total: true },
  { key: "caf", label: "Capacité d'autofinancement" },
];
const CHARGES = new Set(["consumption", "externalCharges", "taxes", "personnel", "depreciation", "incomeTax"]);
const sign = (k: string, v: number) => (CHARGES.has(k) ? -v : v);

export function FinancialAnalysis({ v, r, update, readOnly, projectId }: { v: ValuationInput; r: ValuationResult; update: VUpdate; readOnly: boolean; projectId: string }) {
  const n = v.years.length;
  const [sub, setSub] = useState<"historique" | "retraitements" | "normatif">("historique");
  return (
    <div className="space-y-5">
      <div className="flex gap-1">
        {([["historique", "Comptes historiques"], ["retraitements", "Retraitements"], ["normatif", "États normatifs"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setSub(k)} className={`btn ${sub === k ? "bg-brand-50 text-brand-700" : "text-slate-500 hover:bg-slate-100"}`}>{l}</button>
        ))}
      </div>

      {sub === "historique" && (
        <fieldset disabled={readOnly} className="space-y-6">
          <Section title="Compte de résultat" hint="Montants en euros ; charges en positif" action={!readOnly && n < 5 && (
            <button className="btn-ghost text-brand-700" onClick={() => update((d) => {
              const last = d.years[d.years.length - 1];
              const label = last ? String(Number(last.label) + 1 || "Nouvel exercice") : String(new Date().getFullYear() - 1);
              d.years.push(newYear(label));
              d.weights.push(1);
              d.restatements.forEach((x) => x.amounts.push(0));
            })}>+ Exercice</button>
          )}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <Th className="text-left">Exercice</Th>
                    {v.years.map((y, i) => (
                      <Th key={y.id} className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <input className="input w-24 py-1 text-right text-xs font-semibold" value={y.label} onChange={(e) => update((d) => { d.years[i].label = e.target.value; d.years[i].pl.label = e.target.value; })} />
                          {!readOnly && <YearImport projectId={projectId} onImport={(m) => update((d) => { d.years[i].pl = { ...m.history, label: d.years[i].label }; d.years[i].bs = m.valuationBS; })} />}
                          {!readOnly && n > 1 && <RemoveButton onClick={() => update((d) => { d.years.splice(i, 1); d.weights.splice(i, 1); d.restatements.forEach((x) => x.amounts.splice(i, 1)); })} />}
                        </div>
                      </Th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {PL_ROWS.map((row) => (
                    <tr key={row.key}>
                      <td className="py-1 pr-3 text-slate-700">{row.label}</td>
                      {v.years.map((y, i) => (
                        <td key={y.id} className="py-1 pl-2"><NumberField value={y.pl[row.key] as number} width="ml-auto w-36" onChange={(x) => update((d) => { (d.years[i].pl as any)[row.key] = x; })} /></td>
                      ))}
                    </tr>
                  ))}
                  {(["ebitda", "netResult"] as const).map((k) => (
                    <tr key={k} className="font-semibold">
                      <td className="border-t border-slate-200 py-1.5 pr-3">{k === "ebitda" ? "EBE" : "Résultat net"}</td>
                      {r.originalYears.map((p, i) => <td key={i} className="border-t border-slate-200 py-1.5 pr-3 text-right tabular-nums">{fmtEur(p[k])}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>

          <Section title="Bilan de clôture" hint="Le dernier exercice sert à l'approche patrimoniale et au calcul de la dette nette">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <tbody>
                  {BS_LINES.map((row, idx) => (
                    <tr key={row.key}>
                      <td className={`py-1 pr-3 text-slate-700 ${idx === 5 ? "border-t border-slate-200 pt-3" : ""}`}>{row.label}</td>
                      {v.years.map((y, i) => (
                        <td key={y.id} className={`py-1 pl-2 ${idx === 5 ? "border-t border-slate-200 pt-3" : ""}`}><NumberField value={y.bs[row.key]} width="ml-auto w-36" onChange={(x) => update((d) => { d.years[i].bs[row.key as keyof HistBS] = x; })} /></td>
                      ))}
                    </tr>
                  ))}
                  <tr className="text-xs text-slate-500">
                    <td className="pt-2">Écart actif − passif</td>
                    {v.years.map((y) => {
                      const a = BS_LINES.filter((l) => l.side === "actif").reduce((s, l) => s + y.bs[l.key], 0);
                      const p = BS_LINES.filter((l) => l.side === "passif").reduce((s, l) => s + y.bs[l.key], 0);
                      return <td key={y.id} className={`pt-2 pr-3 text-right tabular-nums ${Math.abs(a - p) > 1 ? "text-red-600" : "text-emerald-600"}`}>{Math.abs(a - p) > 1 ? fmtEur(a - p) : "équilibré"}</td>;
                    })}
                  </tr>
                </tbody>
              </table>
            </div>
          </Section>
        </fieldset>
      )}

      {sub === "retraitements" && (
        <fieldset disabled={readOnly} className="space-y-6">
          <Section title="Retraitements" hint="Impact sur le résultat : + améliore, − dégrade (ex. rémunération normative du dirigeant, loyer à la valeur de marché, charges non récurrentes)" action={!readOnly && (
            <button className="btn-ghost text-brand-700" onClick={() => update((d) => { d.restatements.push({ id: uid(), label: "Nouveau retraitement", line: "personnel", amounts: d.years.map(() => 0), taxEffect: true }); })}>+ Retraitement</button>
          )}>
            {v.restatements.length === 0 ? <p className="text-sm text-slate-500">Aucun retraitement : le normatif reprend les comptes tels quels.</p> : (
              <table className="w-full text-sm">
                <thead><tr><Th className="text-left">Libellé</Th><Th className="text-left">Ligne</Th>{v.years.map((y) => <Th key={y.id} className="text-right">{y.label}</Th>)}<Th>Effet IS</Th><Th /></tr></thead>
                <tbody>
                  {v.restatements.map((x, i) => (
                    <tr key={x.id}>
                      <td className="py-1 pr-2"><TextField value={x.label} onChange={(s) => update((d) => { d.restatements[i].label = s; })} /></td>
                      <td className="py-1 pr-2">
                        <select className="input w-52" value={x.line} onChange={(e) => update((d) => { d.restatements[i].line = e.target.value as PLLine; })}>
                          {PL_LINES.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
                        </select>
                      </td>
                      {v.years.map((y, yi) => <td key={y.id} className="py-1 pl-2"><NumberField value={x.amounts[yi] ?? 0} width="ml-auto w-32" onChange={(a) => update((d) => { d.restatements[i].amounts[yi] = a; })} /></td>)}
                      <td className="py-1 text-center"><input type="checkbox" checked={x.taxEffect} onChange={(e) => update((d) => { d.restatements[i].taxEffect = e.target.checked; })} /></td>
                      <td className="py-1"><RemoveButton onClick={() => update((d) => { d.restatements.splice(i, 1); })} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <div className="mt-4 flex items-center gap-3 text-sm text-slate-600">
              Taux d'IS pour l'effet d'impôt
              <NumberField value={v.normative.marginalTaxRate} suffix="%" width="w-24" onChange={(a) => update((d) => { d.normative.marginalTaxRate = a; })} />
            </div>
          </Section>

          <Section title="Compte de résultat avant et après retraitements">
            <div className="overflow-x-auto">
              <table className="table-fin">
                <thead>
                  <tr><th />{v.years.map((y) => <th key={y.id} colSpan={3} className="!text-center">{y.label}</th>)}</tr>
                  <tr><th>en k€</th>{v.years.flatMap((y) => [<th key={y.id + "a"}>Comptable</th>, <th key={y.id + "b"} className="bg-brand-50 text-brand-700">Retraitement</th>, <th key={y.id + "c"}>Retraité</th>])}</tr>
                </thead>
                <tbody>
                  {AGG.map((a) => (
                    <tr key={a.key} className={a.total ? "total" : ""}>
                      <td>{a.label}</td>
                      {v.years.flatMap((y, i) => {
                        const o = sign(a.key, r.originalYears[i][a.key]);
                        const rr = sign(a.key, r.restatedYears[i][a.key]);
                        return [
                          <td key={y.id + "a"}>{fmtUnit(o, "keur")}</td>,
                          <td key={y.id + "b"} className="bg-brand-50/40 text-brand-700">{Math.abs(rr - o) > 0.5 ? `${rr - o > 0 ? "+" : ""}${fmtUnit(rr - o, "keur")}` : "–"}</td>,
                          <td key={y.id + "c"}>{fmtUnit(rr, "keur")}</td>,
                        ];
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
        </fieldset>
      )}

      {sub === "normatif" && (
        <fieldset disabled={readOnly} className="grid gap-6 xl:grid-cols-[1fr_340px]">
          <Section title="Compte de résultat normatif" hint="Moyenne pondérée des exercices retraités ; IS recalculé sur le résultat normatif">
            <table className="table-fin">
              <thead><tr><th>en k€</th>{v.years.map((y) => <th key={y.id}>{y.label} retraité</th>)}<th className="bg-brand-50 text-brand-700">Normatif</th></tr></thead>
              <tbody>
                {AGG.map((a) => (
                  <tr key={a.key} className={a.total ? "total" : ""}>
                    <td>{a.label}</td>
                    {r.restatedYears.map((p, i) => <td key={i}>{fmtUnit(sign(a.key, p[a.key]), "keur")}</td>)}
                    <td className="bg-brand-50/40 font-semibold">{fmtUnit(sign(a.key, r.normative[a.key]), "keur")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Section>
          <div className="space-y-6">
            <Section title="Pondération des exercices">
              <div className="space-y-2 text-sm">
                {v.years.map((y, i) => {
                  const tot = v.weights.reduce((a, w) => a + Math.max(0, w), 0) || 1;
                  return (
                    <div key={y.id} className="flex items-center justify-between gap-2">
                      <span>{y.label}</span>
                      <span className="ml-auto text-xs text-slate-400">{Math.round((Math.max(0, v.weights[i]) / tot) * 100)} %</span>
                      <NumberField value={v.weights[i]} width="w-20" onChange={(w) => update((d) => { d.weights[i] = Math.max(0, w); })} />
                    </div>
                  );
                })}
                <div className="flex gap-2 pt-2">
                  <button type="button" className="btn-ghost text-xs" onClick={() => update((d) => { d.weights = d.years.map(() => 1); })}>Égale</button>
                  <button type="button" className="btn-ghost text-xs" onClick={() => update((d) => { d.weights = d.years.map((_, i) => i + 1); })}>Croissante</button>
                  <button type="button" className="btn-ghost text-xs" onClick={() => update((d) => { d.weights = d.years.map((_, i) => (i === d.years.length - 1 ? 1 : 0)); })}>Dernier exercice</button>
                </div>
              </div>
            </Section>
            <Section title="Options">
              <div className="space-y-2 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" checked={v.normative.excludeExceptional} onChange={(e) => update((d) => { d.normative.excludeExceptional = e.target.checked; })} />Exclure le résultat exceptionnel</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={v.normative.smeReducedRate} onChange={(e) => update((d) => { d.normative.smeReducedRate = e.target.checked; })} />IS normatif au taux réduit PME (15 % jusqu'à 42 500 €)</label>
              </div>
            </Section>
          </div>
        </fieldset>
      )}
    </div>
  );
}
