"use client";

import type { ForecastInput, RevenueLine, RevenueMode, ScenarioAdjust } from "@/lib/forecast/types";
import { newRevenueLine, uid } from "@/lib/forecast/defaults";
import { yearLabel } from "@/lib/forecast/engine";
import { fmtEur } from "@/lib/format";
import { MonthSelect, NumberField, RemoveButton, Section, TextField } from "./fields";
import { PennylaneImport, type ImportChoice } from "./PennylaneImport";

export type Update = (fn: (d: ForecastInput) => void) => void;

const MONTH_INITIALS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const KINDS: { v: RevenueLine["kind"]; l: string }[] = [
  { v: "services", l: "Prestations de services" },
  { v: "production", l: "Production vendue" },
  { v: "marchandises", l: "Ventes de marchandises" },
];
const VAT = [20, 10, 5.5, 2.1, 0];
const MODES: { v: RevenueMode; l: string; d: string }[] = [
  { v: "croissance", l: "Montant et croissance", d: "CA de l'exercice 1 puis taux de croissance annuels" },
  { v: "manuel", l: "Montants par exercice", d: "Vous saisissez le CA HT de chaque exercice" },
  { v: "volume_prix", l: "Volume × prix unitaire", d: "Quantités vendues multipliées par un prix HT" },
  { v: "pct_ligne", l: "% d'une autre ligne", d: "Remises, pénalités, ventes additionnelles…" },
];

export const STEPS = [
  ["h-general", "Paramètres"],
  ["h-ca", "Chiffre d'affaires"],
  ["h-charges", "Charges externes et taxes"],
  ["h-personnel", "Personnel"],
  ["h-invest", "Investissements"],
  ["h-financement", "Financements"],
  ["h-exceptionnel", "Exceptionnel"],
  ["h-bfr", "BFR, IS et dividendes"],
  ["h-ouverture", "Bilan d'ouverture et réel N-1"],
  ["h-scenarios", "Scénarios"],
] as const;

function resizeYears(d: ForecastInput, years: number) {
  const fit = (a: number[], n: number) => Array.from({ length: n }, (_, i) => a[i] ?? a[a.length - 1] ?? 0);
  d.years = years;
  d.revenues.forEach((r) => {
    r.growth = Array.from({ length: years - 1 }, (_, i) => r.growth[i] ?? 0);
    r.amounts = fit(r.amounts, years);
    r.volumes = fit(r.volumes, years);
    r.prices = fit(r.prices, years);
  });
}

export function applyImport(d: ForecastInput, c: ImportChoice) {
  if (c.opening) d.opening = { ...d.opening, ...c.data.opening };
  if (c.history) d.history = { ...c.data.history, label: c.periodLabel };
  if (c.prefill) {
    d.revenues = c.data.suggested.revenues.map((r) => newRevenueLine(d.years, { ...r, growth: Array(d.years - 1).fill(0) }));
    d.expenses = c.data.suggested.expenses;
    d.staff = c.data.suggested.staff;
    d.taxesAnnual = c.data.suggested.taxesAnnual;
  }
}

function VatSelect({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <select className="input w-24" value={value} onChange={(e) => onChange(Number(e.target.value))}>
      {VAT.map((v) => <option key={v} value={v}>{String(v).replace(".", ",")} %</option>)}
    </select>
  );
}

const Th = ({ children, className = "" }: { children?: React.ReactNode; className?: string }) => (
  <th className={`pb-2 pr-3 text-left text-xs font-medium uppercase tracking-wide text-slate-500 ${className}`}>{children}</th>
);

export function Hypotheses({ f, update, readOnly, projectId, pennylane }: { f: ForecastInput; update: Update; readOnly: boolean; projectId: string; pennylane: boolean }) {
  const N = f.years * 12;
  const add = (label: string, onClick: () => void) =>
    readOnly ? null : <button type="button" className="btn-ghost text-brand-700" onClick={onClick}>+ {label}</button>;
  const yl = (y: number) => yearLabel(f.startDate, y).replace("Exercice ", "");

  return (
    <div className="grid gap-6 lg:grid-cols-[210px_1fr]">
    <nav className="hidden lg:block">
      <ol className="sticky top-20 space-y-0.5 text-sm">
        {STEPS.map(([id, label], i) => (
          <li key={id}>
            <a href={`#${id}`} className="flex gap-2 rounded px-2 py-1.5 text-slate-600 hover:bg-white hover:text-brand-700">
              <span className="w-5 text-xs tabular-nums text-slate-400">{String(i + 1).padStart(2, "0")}</span>{label}
            </a>
          </li>
        ))}
      </ol>
    </nav>
    <fieldset disabled={readOnly} className="min-w-0 space-y-6">
      <div id="h-general" className="scroll-mt-20" />
      <Section title="Paramètres généraux" action={readOnly ? null : <PennylaneImport projectId={projectId} enabled={pennylane} startDate={f.startDate} onImport={(c) => update((d) => applyImport(d, c))} />}>
        <div className="flex flex-wrap gap-6">
          <div>
            <label className="label">Société</label>
            <TextField value={f.companyName} onChange={(v) => update((d) => { d.companyName = v; })} className="w-72" />
          </div>
          <div>
            <label className="label">Premier mois</label>
            <input type="month" className="input w-40" value={f.startDate} onChange={(e) => update((d) => { d.startDate = e.target.value; })} />
          </div>
          <div>
            <label className="label">Durée</label>
            <select className="input w-32" value={f.years} onChange={(e) => update((d) => resizeYears(d, Number(e.target.value)))}>
              {[1, 2, 3, 4, 5, 7, 10].map((y) => <option key={y} value={y}>{y} an{y > 1 ? "s" : ""}</option>)}
            </select>
          </div>
        </div>
      </Section>

      <div id="h-ca" className="scroll-mt-20" />
      <Section title="Chiffre d'affaires" hint="Une ligne par activité ; les montants négatifs (remises, pénalités) sont admis" action={add("Ligne de CA", () => update((d) => { d.revenues.push(newRevenueLine(d.years)); }))}>
        {f.revenues.length === 0 ? <p className="text-sm text-slate-500">Aucune ligne de chiffre d'affaires.</p> : (
          <div className="space-y-4">
            {f.revenues.map((r, i) => (
              <div key={r.id} className="rounded-md border border-slate-200 p-3">
                <div className="flex flex-wrap items-end gap-3">
                  <div className="min-w-[220px] flex-1">
                    <label className="label">Activité</label>
                    <TextField value={r.name} onChange={(v) => update((d) => { d.revenues[i].name = v; })} />
                  </div>
                  <div>
                    <label className="label">Méthode</label>
                    <select className="input w-56" value={r.mode} title={MODES.find((m) => m.v === r.mode)?.d} onChange={(e) => update((d) => { d.revenues[i].mode = e.target.value as RevenueMode; })}>
                      {MODES.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">Catégorie SIG</label>
                    <select className="input w-52" value={r.kind} onChange={(e) => update((d) => { d.revenues[i].kind = e.target.value as RevenueLine["kind"]; })}>
                      {KINDS.map((k) => <option key={k.v} value={k.v}>{k.l}</option>)}
                    </select>
                  </div>
                  <RemoveButton onClick={() => update((d) => { d.revenues.splice(i, 1); })} />
                </div>

                <div className="mt-3 flex flex-wrap items-end gap-3 rounded bg-slate-50 p-3">
                  {r.mode === "croissance" && (
                    <>
                      <div>
                        <label className="label">CA {yl(0)}</label>
                        <NumberField value={r.year1Amount} suffix="€" width="w-36" onChange={(n) => update((d) => { d.revenues[i].year1Amount = n; })} />
                      </div>
                      {r.growth.map((g, gi) => (
                        <div key={gi}>
                          <label className="label">Croiss. {yl(gi + 1)}</label>
                          <NumberField value={g} suffix="%" width="w-24" onChange={(n) => update((d) => { d.revenues[i].growth[gi] = n; })} />
                        </div>
                      ))}
                    </>
                  )}
                  {r.mode === "manuel" && r.amounts.map((a, ai) => (
                    <div key={ai}>
                      <label className="label">CA {yl(ai)}</label>
                      <NumberField value={a} suffix="€" width="w-36" onChange={(n) => update((d) => { d.revenues[i].amounts[ai] = n; })} />
                    </div>
                  ))}
                  {r.mode === "volume_prix" && (
                    <table className="text-sm">
                      <thead>
                        <tr>
                          <th className="pr-3 text-left"><input className="input w-32 py-1 text-xs" value={r.unitLabel} onChange={(e) => update((d) => { d.revenues[i].unitLabel = e.target.value; })} title="Unité (jours, colis, abonnés…)" /></th>
                          {r.volumes.map((_, yi) => <th key={yi} className="pr-3 text-right text-xs font-medium uppercase tracking-wide text-slate-500">{yl(yi)}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        <tr><td className="pr-3 text-slate-600">Volumes</td>{r.volumes.map((v, yi) => <td key={yi} className="py-0.5 pr-3"><NumberField value={v} width="w-28" onChange={(n) => update((d) => { d.revenues[i].volumes[yi] = n; })} /></td>)}</tr>
                        <tr><td className="pr-3 text-slate-600">Prix unitaire HT</td>{r.prices.map((v, yi) => <td key={yi} className="py-0.5 pr-3"><NumberField value={v} suffix="€" width="w-28" onChange={(n) => update((d) => { d.revenues[i].prices[yi] = n; })} /></td>)}</tr>
                        <tr><td className="pr-3 text-xs text-slate-500">CA HT</td>{r.volumes.map((v, yi) => <td key={yi} className="pr-3 text-right text-xs tabular-nums text-slate-500">{fmtEur(v * (r.prices[yi] ?? 0))}</td>)}</tr>
                      </tbody>
                    </table>
                  )}
                  {r.mode === "pct_ligne" && (
                    <>
                      <div>
                        <label className="label">Ligne de référence</label>
                        <select className="input w-64" value={r.refId ?? ""} onChange={(e) => update((d) => { d.revenues[i].refId = e.target.value || null; })}>
                          <option value="">— Choisir —</option>
                          {f.revenues.filter((o) => o.id !== r.id).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="label">Pourcentage</label>
                        <NumberField value={r.pct} suffix="%" width="w-24" onChange={(n) => update((d) => { d.revenues[i].pct = n; })} />
                      </div>
                      <p className="text-xs text-slate-500">Saisissez un % négatif pour une remise ou une pénalité.</p>
                    </>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap items-end gap-3">
                  <div>
                    <label className="label">TVA</label>
                    <VatSelect value={r.vatRate} onChange={(n) => update((d) => { d.revenues[i].vatRate = n; })} />
                  </div>
                  <div>
                    <label className="label">Coût variable</label>
                    <NumberField value={r.costRate} suffix="%" width="w-24" onChange={(n) => update((d) => { d.revenues[i].costRate = n; })} />
                  </div>
                  <div>
                    <label className="label">Encaissement</label>
                    <select className="input w-44" value={r.clientDays === null ? "" : r.clientDays} onChange={(e) => update((d) => { d.revenues[i].clientDays = e.target.value === "" ? null : Number(e.target.value); })}>
                      <option value="">Délai général ({f.wc.clientDays} j)</option>
                      <option value="0">Comptant</option>
                      <option value="30">30 jours</option>
                      <option value="45">45 jours</option>
                      <option value="60">60 jours</option>
                      <option value="90">90 jours</option>
                    </select>
                  </div>
                  <label className="flex items-center gap-2 pb-2 text-sm text-slate-600">
                    <input type="checkbox" checked={r.seasonality.length === 12} onChange={(e) => update((d) => {
                      d.revenues[i].seasonality = e.target.checked ? Array(12).fill(1) : [];
                    })} />
                    Saisonnalité
                  </label>
                  {r.seasonality.length === 12 && r.seasonality.map((w, wi) => (
                    <div key={wi} className="flex flex-col items-center">
                      <span className="text-[10px] text-slate-400">{MONTH_INITIALS[wi]}</span>
                      <NumberField value={w} width="w-14" onChange={(n) => update((d) => { d.revenues[i].seasonality[wi] = Math.max(0, n); })} />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </Section>

      <div id="h-charges" className="scroll-mt-20" />
      <Section title="Charges externes" hint="Fixes (montant annuel HT) ou variables (% du CA)" action={add("Charge", () => update((d) => {
        d.expenses.push({ id: uid(), name: "Nouvelle charge", category: "", mode: "fixe", annualAmount: 0, pctOfRevenue: 0, growth: 0, vatRate: 20 });
      }))}>
        {f.expenses.length === 0 ? <p className="text-sm text-slate-500">Aucune charge externe.</p> : (
          <table className="w-full">
            <thead><tr><Th>Libellé</Th><Th>Type</Th><Th>Montant</Th><Th>Évol. / an</Th><Th>TVA</Th><Th /></tr></thead>
            <tbody>
              {f.expenses.map((e, i) => (
                <tr key={e.id} className="align-top">
                  <td className="py-1 pr-3"><TextField value={e.name} onChange={(v) => update((d) => { d.expenses[i].name = v; })} /></td>
                  <td className="py-1 pr-3">
                    <select className="input w-32" value={e.mode} onChange={(ev) => update((d) => { d.expenses[i].mode = ev.target.value as "fixe" | "pct_ca"; })}>
                      <option value="fixe">Fixe</option>
                      <option value="pct_ca">% du CA</option>
                    </select>
                  </td>
                  <td className="py-1 pr-3">
                    {e.mode === "fixe"
                      ? <NumberField value={e.annualAmount} suffix="€" width="w-36" onChange={(n) => update((d) => { d.expenses[i].annualAmount = n; })} />
                      : <NumberField value={e.pctOfRevenue} suffix="%" width="w-36" onChange={(n) => update((d) => { d.expenses[i].pctOfRevenue = n; })} />}
                  </td>
                  <td className="py-1 pr-3">
                    <NumberField value={e.growth} suffix="%" width="w-24" disabled={e.mode !== "fixe"} onChange={(n) => update((d) => { d.expenses[i].growth = n; })} />
                  </td>
                  <td className="py-1 pr-3"><VatSelect value={e.vatRate} onChange={(n) => update((d) => { d.expenses[i].vatRate = n; })} /></td>
                  <td className="py-1"><RemoveButton onClick={() => update((d) => { d.expenses.splice(i, 1); })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="mt-4 flex items-center gap-3 border-t border-slate-100 pt-4">
          <label className="text-sm text-slate-600">Impôts et taxes annuels (CFE, CVAE, formation…)</label>
          <NumberField value={f.taxesAnnual} suffix="€" width="w-36" onChange={(n) => update((d) => { d.taxesAnnual = n; })} />
        </div>
      </Section>

      <div id="h-personnel" className="scroll-mt-20" />
      <Section title="Personnel" hint="Salaire brut annuel par personne ; charges patronales en % du brut" action={add("Poste", () => update((d) => {
        d.staff.push({ id: uid(), name: "Nouveau poste", count: 1, grossAnnual: 0, employerRate: 42, raise: 2, startMonth: 0, endMonth: null });
      }))}>
        {f.staff.length === 0 ? <p className="text-sm text-slate-500">Aucun salarié.</p> : (
          <table className="w-full">
            <thead><tr><Th>Poste</Th><Th>Nb</Th><Th>Brut annuel</Th><Th>Charges</Th><Th>Augm. / an</Th><Th>Entrée</Th><Th>Sortie</Th><Th /></tr></thead>
            <tbody>
              {f.staff.map((s, i) => (
                <tr key={s.id}>
                  <td className="py-1 pr-3"><TextField value={s.name} onChange={(v) => update((d) => { d.staff[i].name = v; })} /></td>
                  <td className="py-1 pr-3"><NumberField value={s.count} width="w-16" onChange={(n) => update((d) => { d.staff[i].count = n; })} /></td>
                  <td className="py-1 pr-3"><NumberField value={s.grossAnnual} suffix="€" width="w-32" onChange={(n) => update((d) => { d.staff[i].grossAnnual = n; })} /></td>
                  <td className="py-1 pr-3"><NumberField value={s.employerRate} suffix="%" width="w-20" onChange={(n) => update((d) => { d.staff[i].employerRate = n; })} /></td>
                  <td className="py-1 pr-3"><NumberField value={s.raise} suffix="%" width="w-20" onChange={(n) => update((d) => { d.staff[i].raise = n; })} /></td>
                  <td className="py-1 pr-3"><MonthSelect start={f.startDate} months={N} value={s.startMonth} onChange={(m) => update((d) => { d.staff[i].startMonth = m ?? 0; })} /></td>
                  <td className="py-1 pr-3"><MonthSelect start={f.startDate} months={N} value={s.endMonth} allowNone onChange={(m) => update((d) => { d.staff[i].endMonth = m; })} /></td>
                  <td className="py-1"><RemoveButton onClick={() => update((d) => { d.staff.splice(i, 1); })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <div id="h-invest" className="scroll-mt-20" />
      <Section title="Investissements" hint="Montant HT, amortissement linéaire" action={add("Investissement", () => update((d) => {
        d.investments.push({ id: uid(), name: "Nouvel investissement", amount: 0, month: 0, years: 5, vatRate: 20 });
      }))}>
        {f.investments.length === 0 ? <p className="text-sm text-slate-500">Aucun investissement.</p> : (
          <table className="w-full">
            <thead><tr><Th>Libellé</Th><Th>Montant HT</Th><Th>Date</Th><Th>Durée amort. (ans)</Th><Th>TVA</Th><Th /></tr></thead>
            <tbody>
              {f.investments.map((v, i) => (
                <tr key={v.id}>
                  <td className="py-1 pr-3"><TextField value={v.name} onChange={(s) => update((d) => { d.investments[i].name = s; })} /></td>
                  <td className="py-1 pr-3"><NumberField value={v.amount} suffix="€" width="w-36" onChange={(n) => update((d) => { d.investments[i].amount = n; })} /></td>
                  <td className="py-1 pr-3"><MonthSelect start={f.startDate} months={N} value={v.month} onChange={(m) => update((d) => { d.investments[i].month = m ?? 0; })} /></td>
                  <td className="py-1 pr-3"><NumberField value={v.years} width="w-20" onChange={(n) => update((d) => { d.investments[i].years = Math.max(0, n); })} /></td>
                  <td className="py-1 pr-3"><VatSelect value={v.vatRate} onChange={(n) => update((d) => { d.investments[i].vatRate = n; })} /></td>
                  <td className="py-1"><RemoveButton onClick={() => update((d) => { d.investments.splice(i, 1); })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <div id="h-financement" className="scroll-mt-20" />
      <Section title="Financements" hint="Emprunts (annuités constantes, différé possible) et apports" action={
        <div className="flex gap-1">
          {add("Emprunt", () => update((d) => {
            d.loans.push({ id: uid(), name: "Emprunt bancaire", amount: 0, month: 0, rate: 4, durationMonths: 60, deferMonths: 0, existing: false });
          }))}
          {add("Apport", () => update((d) => {
            d.fundings.push({ id: uid(), name: "Augmentation de capital", kind: "capital", amount: 0, month: 0 });
          }))}
        </div>
      }>
        {f.loans.length > 0 && (
          <table className="mb-5 w-full">
            <thead><tr><Th>Emprunt</Th><Th>Capital</Th><Th>Date</Th><Th>Taux</Th><Th>Durée (mois)</Th><Th>Différé (mois)</Th><Th>Existant</Th><Th /></tr></thead>
            <tbody>
              {f.loans.map((l, i) => (
                <tr key={l.id}>
                  <td className="py-1 pr-3"><TextField value={l.name} onChange={(s) => update((d) => { d.loans[i].name = s; })} /></td>
                  <td className="py-1 pr-3"><NumberField value={l.amount} suffix="€" width="w-36" onChange={(n) => update((d) => { d.loans[i].amount = n; })} /></td>
                  <td className="py-1 pr-3"><MonthSelect start={f.startDate} months={N} value={l.month} onChange={(m) => update((d) => { d.loans[i].month = m ?? 0; })} /></td>
                  <td className="py-1 pr-3"><NumberField value={l.rate} suffix="%" width="w-20" onChange={(n) => update((d) => { d.loans[i].rate = n; })} /></td>
                  <td className="py-1 pr-3"><NumberField value={l.durationMonths} width="w-20" onChange={(n) => update((d) => { d.loans[i].durationMonths = Math.max(1, Math.round(n)); })} /></td>
                  <td className="py-1 pr-3"><NumberField value={l.deferMonths} width="w-20" onChange={(n) => update((d) => { d.loans[i].deferMonths = Math.max(0, Math.round(n)); })} /></td>
                  <td className="py-1 pr-3 text-center">
                    <input type="checkbox" title="Emprunt déjà au bilan d'ouverture (capital restant dû)" checked={l.existing} onChange={(e) => update((d) => { d.loans[i].existing = e.target.checked; })} />
                  </td>
                  <td className="py-1"><RemoveButton onClick={() => update((d) => { d.loans.splice(i, 1); })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {f.fundings.length > 0 && (
          <table className="w-full">
            <thead><tr><Th>Apport</Th><Th>Nature</Th><Th>Montant</Th><Th>Date</Th><Th /></tr></thead>
            <tbody>
              {f.fundings.map((x, i) => (
                <tr key={x.id}>
                  <td className="py-1 pr-3"><TextField value={x.name} onChange={(s) => update((d) => { d.fundings[i].name = s; })} /></td>
                  <td className="py-1 pr-3">
                    <select className="input w-52" value={x.kind} onChange={(e) => update((d) => { d.fundings[i].kind = e.target.value as "capital" | "compte_courant"; })}>
                      <option value="capital">Capital social</option>
                      <option value="compte_courant">Compte courant d'associé</option>
                    </select>
                  </td>
                  <td className="py-1 pr-3"><NumberField value={x.amount} suffix="€" width="w-36" onChange={(n) => update((d) => { d.fundings[i].amount = n; })} /></td>
                  <td className="py-1 pr-3"><MonthSelect start={f.startDate} months={N} value={x.month} onChange={(m) => update((d) => { d.fundings[i].month = m ?? 0; })} /></td>
                  <td className="py-1"><RemoveButton onClick={() => update((d) => { d.fundings.splice(i, 1); })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {f.loans.length === 0 && f.fundings.length === 0 && <p className="text-sm text-slate-500">Aucun financement.</p>}
      </Section>

      <div id="h-exceptionnel" className="scroll-mt-20" />
      <Section title="Exceptionnel" hint="Cessions, indemnités, litiges… (hors TVA)" action={add("Élément", () => update((d) => {
        d.exceptionals.push({ id: uid(), name: "Élément exceptionnel", kind: "produit", amount: 0, month: 0 });
      }))}>
        {f.exceptionals.length === 0 ? <p className="text-sm text-slate-500">Aucun élément exceptionnel.</p> : (
          <table className="w-full">
            <thead><tr><Th>Libellé</Th><Th>Nature</Th><Th>Montant</Th><Th>Date</Th><Th /></tr></thead>
            <tbody>
              {f.exceptionals.map((x, i) => (
                <tr key={x.id}>
                  <td className="py-1 pr-3"><TextField value={x.name} onChange={(v) => update((d) => { d.exceptionals[i].name = v; })} /></td>
                  <td className="py-1 pr-3">
                    <select className="input w-36" value={x.kind} onChange={(e) => update((d) => { d.exceptionals[i].kind = e.target.value as "produit" | "charge"; })}>
                      <option value="produit">Produit</option>
                      <option value="charge">Charge</option>
                    </select>
                  </td>
                  <td className="py-1 pr-3"><NumberField value={x.amount} suffix="€" width="w-36" onChange={(n) => update((d) => { d.exceptionals[i].amount = n; })} /></td>
                  <td className="py-1 pr-3"><MonthSelect start={f.startDate} months={N} value={x.month} onChange={(m) => update((d) => { d.exceptionals[i].month = m ?? 0; })} /></td>
                  <td className="py-1"><RemoveButton onClick={() => update((d) => { d.exceptionals.splice(i, 1); })} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Section>

      <div id="h-bfr" className="scroll-mt-20" />
      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="BFR, IS et dividendes">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <label className="flex items-center justify-between gap-2">Délai clients (jours)<NumberField value={f.wc.clientDays} width="w-20" onChange={(n) => update((d) => { d.wc.clientDays = n; })} /></label>
            <label className="flex items-center justify-between gap-2">Délai fournisseurs (jours)<NumberField value={f.wc.supplierDays} width="w-20" onChange={(n) => update((d) => { d.wc.supplierDays = n; })} /></label>
            <label className="flex items-center justify-between gap-2">Stock (jours d'achats)<NumberField value={f.wc.stockDays} width="w-20" onChange={(n) => update((d) => { d.wc.stockDays = n; })} /></label>
            <label className="col-span-2 flex items-start gap-2"><input type="checkbox" className="mt-1" checked={f.tax.smeOwnership !== false} onChange={(e) => update((d) => { d.tax.smeOwnership = e.target.checked; })} /><span>Capital entièrement libéré et détenu à 75 % au moins par des personnes physiques<span className="block text-xs text-slate-500">Conditionne le taux réduit (CA &lt; 10 M€) et l'exonération de la contribution sociale de 3,3 % (CA ≤ 7,63 M€)</span></span></label>
            <label className="col-span-2 flex items-center gap-2"><input type="checkbox" checked={f.tax.installments !== false} onChange={(e) => update((d) => { d.tax.installments = e.target.checked; })} />Acomptes d'IS trimestriels (25 % de l'IS N-1, dispense sous 3 000 €)</label>
            <label className="flex items-center justify-between gap-2">Solde d'IS (mois après clôture ; 5 si clôture au 31/12)<NumberField value={f.tax.paymentDelayMonths} width="w-20" onChange={(n) => update((d) => { d.tax.paymentDelayMonths = n; })} /></label>
            <label className="flex items-center justify-between gap-2">IS taux réduit<NumberField value={f.tax.reducedRate} suffix="%" width="w-20" onChange={(n) => update((d) => { d.tax.reducedRate = n; })} /></label>
            <label className="flex items-center justify-between gap-2">Plafond taux réduit<NumberField value={f.tax.reducedCeiling} suffix="€" width="w-28" onChange={(n) => update((d) => { d.tax.reducedCeiling = n; })} /></label>
            <label className="flex items-center justify-between gap-2">IS taux normal<NumberField value={f.tax.normalRate} suffix="%" width="w-20" onChange={(n) => update((d) => { d.tax.normalRate = n; })} /></label>
            <label className="flex items-center justify-between gap-2">Dividendes (% du résultat)<NumberField value={f.payoutRatio} suffix="%" width="w-20" onChange={(n) => update((d) => { d.payoutRatio = n; })} /></label>
          </div>
          <p className="mt-3 text-xs text-slate-500">TVA au réel mensuel (payée M+1), charges sociales payées M+1. Acomptes d'IS aux 3e, 6e, 9e et 12e mois de l'exercice, calculés sur l'IS de l'exercice précédent (réel N-1 pour le premier exercice) ; solde ou remboursement après la clôture. Contribution sociale sur l'IS : 3,3 % de l'IS au-delà de 763 000 €, payée avec l'IS (acomptes et solde).</p>
        </Section>

        <div id="h-ouverture" className="scroll-mt-20" />
        <Section title="Bilan d'ouverture" hint="Dernier bilan clos. Les capitaux propres sont déduits.">
          <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
            {([
              ["fixedAssetsNet", "Immobilisations nettes"],
              ["existingDepreciation", "Dotation annuelle existante"],
              ["inventory", "Stocks"],
              ["receivables", "Créances clients"],
              ["otherAssets", "Autres créances"],
              ["cash", "Trésorerie"],
              ["payables", "Dettes fournisseurs"],
              ["taxSocialDebts", "Dettes fiscales et sociales"],
              ["otherDebts", "Autres dettes (dont c/c)"],
            ] as const).map(([k, l]) => (
              <label key={k} className="flex items-center justify-between gap-2">
                {l}
                <NumberField value={f.opening[k]} suffix="€" width="w-36" onChange={(n) => update((d) => { d.opening[k] = n; })} />
              </label>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">Les emprunts en cours se saisissent dans Financements avec la case « Existant » (capital restant dû).</p>
        </Section>
      </div>

      <Section title="Compte de résultat réel N-1" hint="Colonne de comparaison dans les états et le rapport" action={
        readOnly ? null : f.history
          ? <button type="button" className="btn-danger" onClick={() => update((d) => { d.history = null; })}>Retirer</button>
          : <button type="button" className="btn-ghost text-brand-700" onClick={() => update((d) => { d.history = { label: "Réel N-1", revenue: 0, consumption: 0, externalCharges: 0, taxes: 0, salaries: 0, socialCharges: 0, depreciation: 0, financialResult: 0, exceptionalResult: 0, incomeTax: 0 }; })}>+ Saisir à la main</button>
      }>
        {!f.history ? <p className="text-sm text-slate-500">Aucun réel. Utilisez « Repartir de Pennylane » ou saisissez-le à la main.</p> : (
          <div className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm md:grid-cols-3">
            <label className="flex items-center justify-between gap-2">Libellé<TextField value={f.history.label} className="w-36" onChange={(v) => update((d) => { d.history!.label = v; })} /></label>
            {([
              ["revenue", "Chiffre d'affaires"], ["consumption", "Achats consommés"], ["externalCharges", "Charges externes"],
              ["taxes", "Impôts et taxes"], ["salaries", "Salaires"], ["socialCharges", "Charges sociales"],
              ["depreciation", "Dotations"], ["financialResult", "Résultat financier"], ["exceptionalResult", "Résultat exceptionnel"], ["incomeTax", "IS"],
            ] as const).map(([k, l]) => (
              <label key={k} className="flex items-center justify-between gap-2">{l}
                <NumberField value={f.history![k]} suffix="€" width="w-32" onChange={(n) => update((d) => { d.history![k] = n; })} />
              </label>
            ))}
          </div>
        )}
      </Section>

      <div id="h-scenarios" className="scroll-mt-20" />
      <Section title="Scénarios" hint="Écarts appliqués aux hypothèses ci-dessus (scénario central) ; le scénario affiché se choisit en haut de page">
        <table className="w-full max-w-2xl">
          <thead><tr><Th>Écart</Th><Th className="text-right text-red-600">Pessimiste</Th><Th className="text-right text-emerald-700">Optimiste</Th></tr></thead>
          <tbody>
            {([
              ["revenuePct", "Chiffre d'affaires", "%"],
              ["variableCostPts", "Taux de coût variable (points)", "pt"],
              ["expensesPct", "Charges externes fixes", "%"],
              ["staffPct", "Masse salariale", "%"],
              ["clientDaysDelta", "Délai d'encaissement clients", "j"],
            ] as [keyof ScenarioAdjust, string, string][]).map(([k, l, u]) => (
              <tr key={k}>
                <td className="py-1 pr-3 text-sm text-slate-700">{l}</td>
                <td className="py-1 pr-3"><NumberField value={f.scenarios.pessimiste[k]} suffix={u} width="ml-auto w-28" onChange={(n) => update((d) => { d.scenarios.pessimiste[k] = n; })} /></td>
                <td className="py-1"><NumberField value={f.scenarios.optimiste[k]} suffix={u} width="ml-auto w-28" onChange={(n) => update((d) => { d.scenarios.optimiste[k] = n; })} /></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 text-xs text-slate-500">Les écarts de CA s'appliquent à toutes les lignes et à tous les exercices (volumes pour les lignes volume × prix) ; les lignes en % d'une autre ligne suivent leur référence.</p>
      </Section>
    </fieldset>
    </div>
  );
}
