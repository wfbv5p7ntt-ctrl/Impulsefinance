"use client";

import type { ForecastInput, RevenueLine } from "@/lib/forecast/types";
import { uid } from "@/lib/forecast/defaults";
import { MonthSelect, NumberField, RemoveButton, Section, TextField } from "./fields";
import { PennylaneImport } from "./PennylaneImport";

export type Update = (fn: (d: ForecastInput) => void) => void;

const MONTH_INITIALS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const KINDS: { v: RevenueLine["kind"]; l: string }[] = [
  { v: "services", l: "Prestations de services" },
  { v: "production", l: "Production vendue" },
  { v: "marchandises", l: "Ventes de marchandises" },
];
const VAT = [20, 10, 5.5, 2.1, 0];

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

  return (
    <fieldset disabled={readOnly} className="space-y-6">
      <Section title="Paramètres généraux">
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
            <select className="input w-32" value={f.years} onChange={(e) => update((d) => {
              d.years = Number(e.target.value);
              d.revenues.forEach((r) => { r.growth = Array.from({ length: d.years - 1 }, (_, i) => r.growth[i] ?? 0); });
            })}>
              {[1, 2, 3, 4, 5, 7, 10].map((y) => <option key={y} value={y}>{y} an{y > 1 ? "s" : ""}</option>)}
            </select>
          </div>
        </div>
      </Section>

      <Section title="Chiffre d'affaires" hint="Montants HT de l'exercice 1, croissance pour les exercices suivants" action={add("Ligne de CA", () => update((d) => {
        d.revenues.push({ id: uid(), name: "Nouvelle activité", kind: "services", year1Amount: 0, growth: Array(d.years - 1).fill(0), seasonality: [], vatRate: 20, costRate: 0 });
      }))}>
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
                    <label className="label">Nature</label>
                    <select className="input w-52" value={r.kind} onChange={(e) => update((d) => { d.revenues[i].kind = e.target.value as RevenueLine["kind"]; })}>
                      {KINDS.map((k) => <option key={k.v} value={k.v}>{k.l}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">CA exercice 1</label>
                    <NumberField value={r.year1Amount} suffix="€" width="w-36" onChange={(n) => update((d) => { d.revenues[i].year1Amount = n; })} />
                  </div>
                  {r.growth.map((g, gi) => (
                    <div key={gi}>
                      <label className="label">Croiss. ex. {gi + 2}</label>
                      <NumberField value={g} suffix="%" width="w-24" onChange={(n) => update((d) => { d.revenues[i].growth[gi] = n; })} />
                    </div>
                  ))}
                  <div>
                    <label className="label">TVA</label>
                    <VatSelect value={r.vatRate} onChange={(n) => update((d) => { d.revenues[i].vatRate = n; })} />
                  </div>
                  <div>
                    <label className="label">Coût d'achat</label>
                    <NumberField value={r.costRate} suffix="%" width="w-24" onChange={(n) => update((d) => { d.revenues[i].costRate = n; })} />
                  </div>
                  <RemoveButton onClick={() => update((d) => { d.revenues.splice(i, 1); })} />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  <label className="flex items-center gap-2 text-slate-600">
                    <input type="checkbox" checked={r.seasonality.length === 12} onChange={(e) => update((d) => {
                      d.revenues[i].seasonality = e.target.checked ? Array(12).fill(1) : [];
                    })} />
                    Saisonnalité (poids par mois civil)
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

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="BFR et fiscalité">
          <div className="grid grid-cols-2 gap-4 text-sm">
            <label className="flex items-center justify-between gap-2">Délai clients (jours)<NumberField value={f.wc.clientDays} width="w-20" onChange={(n) => update((d) => { d.wc.clientDays = n; })} /></label>
            <label className="flex items-center justify-between gap-2">Délai fournisseurs (jours)<NumberField value={f.wc.supplierDays} width="w-20" onChange={(n) => update((d) => { d.wc.supplierDays = n; })} /></label>
            <label className="flex items-center justify-between gap-2">Stock (jours d'achats)<NumberField value={f.wc.stockDays} width="w-20" onChange={(n) => update((d) => { d.wc.stockDays = n; })} /></label>
            <label className="flex items-center justify-between gap-2">Paiement IS (mois après clôture)<NumberField value={f.tax.paymentDelayMonths} width="w-20" onChange={(n) => update((d) => { d.tax.paymentDelayMonths = n; })} /></label>
            <label className="flex items-center justify-between gap-2">IS taux réduit<NumberField value={f.tax.reducedRate} suffix="%" width="w-20" onChange={(n) => update((d) => { d.tax.reducedRate = n; })} /></label>
            <label className="flex items-center justify-between gap-2">Plafond taux réduit<NumberField value={f.tax.reducedCeiling} suffix="€" width="w-28" onChange={(n) => update((d) => { d.tax.reducedCeiling = n; })} /></label>
            <label className="flex items-center justify-between gap-2">IS taux normal<NumberField value={f.tax.normalRate} suffix="%" width="w-20" onChange={(n) => update((d) => { d.tax.normalRate = n; })} /></label>
            <label className="flex items-center justify-between gap-2">Dividendes (% du résultat)<NumberField value={f.payoutRatio} suffix="%" width="w-20" onChange={(n) => update((d) => { d.payoutRatio = n; })} /></label>
          </div>
          <p className="mt-3 text-xs text-slate-500">TVA au réel mensuel (payée M+1), charges sociales payées M+1, IS payé en une fois après la clôture.</p>
        </Section>

        <Section title="Bilan d'ouverture" hint="Dernier bilan clos. Les capitaux propres sont déduits." action={readOnly ? null : <PennylaneImport projectId={projectId} enabled={pennylane} startDate={f.startDate} onImport={(o) => update((d) => { d.opening = { ...d.opening, ...o }; })} />}>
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
    </fieldset>
  );
}
