"use client";

import { useState } from "react";
import type { CapBase, MultipleBase, ValuationInput, ValuationResult } from "@/lib/valuation/types";
import { CAP_LABELS, MULTIPLE_LABELS } from "@/lib/valuation/engine";
import { uid } from "@/lib/forecast/defaults";
import { fmtEur } from "@/lib/format";
import { NumberField, RemoveButton, Section, TextField } from "@/components/forecast/fields";
import type { VUpdate } from "./Analysis";

export const FAMILIES = [
  ["patrimoniale", "Patrimoniale"],
  ["comparables", "Multiples"],
  ["rentabilite", "Rentabilité"],
  ["reprenabilite", "Reprenabilité"],
  ["dcf", "Flux actualisés (DCF)"],
] as const;

/** Ligne de calcul « libellé ……… montant » */
export function Calc({ rows }: { rows: [string, number | string, ("op" | "total")?][] }) {
  return (
    <div className="space-y-1 rounded-md bg-slate-50 p-3 text-sm">
      {rows.map(([l, v, k], i) => (
        <div key={i} className={`flex justify-between gap-4 ${k === "total" ? "border-t border-slate-200 pt-1 font-semibold text-slate-900" : "text-slate-600"}`}>
          <span>{l}</span>
          <span className="tabular-nums">{typeof v === "number" ? fmtEur(v) : v}</span>
        </div>
      ))}
    </div>
  );
}

function ValueCard({ title, value, sub }: { title: string; value: number; sub?: string }) {
  return (
    <div className="card p-5">
      <div className="text-xs uppercase tracking-wide text-slate-500">{title}</div>
      <div className="mt-1 text-3xl font-semibold tabular-nums text-slate-900">{fmtEur(value)}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </div>
  );
}

function Bridge({ v, r, update }: { v: ValuationInput; r: ValuationResult; update: VUpdate }) {
  return (
    <Section title="De la valeur d'entreprise à la valeur des titres" hint={`Dernier bilan : ${v.years[v.years.length - 1]?.label ?? "—"}`}>
      <Calc rows={[
        ["Emprunts et dettes financières", r.lastBS?.financialDebt ?? 0],
        ...(v.bridge.currentAccountsAsDebt ? [["+ Comptes courants d'associés", r.lastBS?.currentAccounts ?? 0] as [string, number]] : []),
        ["− Trésorerie", r.lastBS?.cash ?? 0],
        [r.netDebt >= 0 ? "= Endettement financier net" : "= Trésorerie nette", Math.abs(r.netDebt), "total"],
      ]} />
      <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={v.bridge.currentAccountsAsDebt} onChange={(e) => update((d) => { d.bridge.currentAccountsAsDebt = e.target.checked; })} />Traiter les comptes courants d'associés comme une dette</label>
      <div className="mt-4">
        <div className="mb-1 flex items-center justify-between">
          <span className="label mb-0">Ajustements sur la valeur des titres</span>
          <button type="button" className="btn-ghost whitespace-nowrap text-xs text-brand-700" onClick={() => update((d) => { d.bridge.adjustments.push({ id: uid(), label: "Ajustement", amount: 0 }); })}>+ Ajouter</button>
        </div>
        {v.bridge.adjustments.map((a, i) => (
          <div key={a.id} className="mb-1 flex items-center gap-2">
            <TextField value={a.label} onChange={(s) => update((d) => { d.bridge.adjustments[i].label = s; })} className="flex-1" />
            <NumberField value={a.amount} suffix="€" width="w-32" onChange={(n) => update((d) => { d.bridge.adjustments[i].amount = n; })} />
            <RemoveButton onClick={() => update((d) => { d.bridge.adjustments.splice(i, 1); })} />
          </div>
        ))}
        <p className="text-xs text-slate-500">Ex. provisions nettes d'impôt, actifs hors exploitation, dividendes à verser. Ces ajustements s'appliquent à toutes les méthodes passant par la valeur d'entreprise.</p>
      </div>
    </Section>
  );
}

export function Methods({ v, r, update, readOnly, forecasts }: {
  v: ValuationInput;
  r: ValuationResult;
  update: VUpdate;
  readOnly: boolean;
  forecasts: { id: string; name: string }[];
}) {
  const [fam, setFam] = useState<(typeof FAMILIES)[number][0]>("patrimoniale");
  const pm = v.methods.patrimonial;
  const bo = v.methods.buyout;
  const dcf = v.methods.dcf;
  const toEquityRows = (ev: number): [string, number, ("op" | "total")?][] => [
    ["Valeur d'entreprise", ev],
    [r.netDebt >= 0 ? "− Endettement financier net" : "+ Trésorerie nette", Math.abs(r.netDebt)],
    ...(r.adjustmentsTotal ? [["± Ajustements", r.adjustmentsTotal] as [string, number]] : []),
    ["= Valeur des titres", ev - r.netDebt + r.adjustmentsTotal, "total"],
  ];

  return (
    <fieldset disabled={readOnly} className="space-y-5">
      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        {FAMILIES.map(([k, l]) => (
          <button key={k} type="button" onClick={() => setFam(k)} className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${fam === k ? "border-brand-600 text-brand-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>{l}</button>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          {fam === "patrimoniale" && (
            <>
              <Section title="1. Actif net comptable">
                <Calc rows={[["Capitaux propres du dernier bilan", r.patrimonial.anc, "total"]]} />
              </Section>
              <Section title="2. Actif net comptable corrigé" hint="Plus ou moins-values latentes, nettes d'impôt le cas échéant" action={
                <button type="button" className="btn-ghost text-brand-700" onClick={() => update((d) => { d.methods.patrimonial.revaluations.push({ id: uid(), label: "Réévaluation", amount: 0 }); })}>+ Correction</button>
              }>
                {pm.revaluations.map((a, i) => (
                  <div key={a.id} className="mb-2 flex items-center gap-2">
                    <TextField value={a.label} onChange={(s) => update((d) => { d.methods.patrimonial.revaluations[i].label = s; })} className="flex-1" />
                    <NumberField value={a.amount} suffix="€" width="w-36" onChange={(n) => update((d) => { d.methods.patrimonial.revaluations[i].amount = n; })} />
                    <RemoveButton onClick={() => update((d) => { d.methods.patrimonial.revaluations.splice(i, 1); })} />
                  </div>
                ))}
                <Calc rows={[["Actif net comptable", r.patrimonial.anc], ["+ Corrections", r.patrimonial.revaluations], ["= ANCC", r.patrimonial.ancc, "total"]]} />
              </Section>
              <Section title="3. Goodwill (rente abrégée)" action={
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={pm.goodwill} onChange={(e) => update((d) => { d.methods.patrimonial.goodwill = e.target.checked; })} />Inclure</label>
              }>
                {pm.goodwill ? (
                  <>
                    <div className="mb-3 flex flex-wrap gap-4 text-sm">
                      <label className="flex items-center gap-2">Rémunération de l'actif<NumberField value={pm.assetReturnRate} suffix="%" width="w-20" onChange={(n) => update((d) => { d.methods.patrimonial.assetReturnRate = n; })} /></label>
                      <label className="flex items-center gap-2">Actualisation<NumberField value={pm.discountRate} suffix="%" width="w-20" onChange={(n) => update((d) => { d.methods.patrimonial.discountRate = n; })} /></label>
                      <label className="flex items-center gap-2">Durée (ans)<NumberField value={pm.years} width="w-16" onChange={(n) => update((d) => { d.methods.patrimonial.years = Math.max(1, Math.round(n)); })} /></label>
                    </div>
                    <Calc rows={[
                      ["Résultat net normatif", r.normative.netResult],
                      [`− Rémunération de l'ANCC (${pm.assetReturnRate} %)`, r.patrimonial.ancc * pm.assetReturnRate / 100],
                      ["= Superbénéfice annuel", r.patrimonial.superProfit],
                      [`Goodwill (actualisé sur ${pm.years} ans à ${pm.discountRate} %)`, r.patrimonial.goodwill, "total"],
                    ]} />
                  </>
                ) : <p className="text-sm text-slate-500">Valeur = ANCC. Activez le goodwill si l'entreprise dégage une rentabilité supérieure à la rémunération normale de ses actifs.</p>}
              </Section>
            </>
          )}

          {fam === "comparables" && (
            <Section title="Multiples" hint="Appliqués aux agrégats normatifs ; le multiple de résultat net (PER) donne directement la valeur des titres" action={
              <button type="button" className="btn-ghost text-brand-700" onClick={() => update((d) => { d.methods.multiples.push({ id: uid(), base: "ebitda", multiple: 4 }); })}>+ Multiple</button>
            }>
              <div className="space-y-4">
                {v.methods.multiples.map((m, i) => {
                  const res = r.multiples[i];
                  const baseVal = m.base === "revenue" ? r.normative.revenue : m.base === "ebitda" ? r.normative.ebitda : m.base === "ebit" ? r.normative.ebit : r.normative.netResult;
                  return (
                    <div key={m.id} className="rounded-md border border-slate-200 p-3">
                      <div className="mb-2 flex items-center gap-2">
                        <select className="input w-56" value={m.base} onChange={(e) => update((d) => { d.methods.multiples[i].base = e.target.value as MultipleBase; })}>
                          {Object.entries(MULTIPLE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                        </select>
                        <span className="text-slate-400">×</span>
                        <NumberField value={m.multiple} width="w-24" onChange={(n) => update((d) => { d.methods.multiples[i].multiple = n; })} />
                        {m.base === "revenue" && <span className="text-xs text-slate-500">({Math.round(m.multiple * 100)} % du CA)</span>}
                        <span className="ml-auto" />
                        <RemoveButton onClick={() => update((d) => { d.methods.multiples.splice(i, 1); })} />
                      </div>
                      {res && (m.base === "netResult"
                        ? <Calc rows={[[`Résultat net normatif × ${m.multiple}`, baseVal * m.multiple], ...(r.adjustmentsTotal ? [["± Ajustements", r.adjustmentsTotal] as [string, number]] : []), ["= Valeur des titres", res.value, "total"]]} />
                        : <Calc rows={[[`${MULTIPLE_LABELS[m.base]} normatif`, baseVal], ...toEquityRows(res.ev ?? 0)]} />)}
                    </div>
                  );
                })}
              </div>
            </Section>
          )}

          {fam === "rentabilite" && (
            <Section title="Capitalisation de la rentabilité" hint="Valeur = agrégat normatif ÷ taux de capitalisation (taux de rendement attendu par l'investisseur)" action={
              <button type="button" className="btn-ghost text-brand-700" onClick={() => update((d) => { d.methods.capitalisation.push({ id: uid(), base: "netResult", rate: 15 }); })}>+ Assiette</button>
            }>
              <div className="space-y-4">
                {v.methods.capitalisation.map((c, i) => {
                  const res = r.capitalisation[i];
                  const baseVal = c.base === "ebitda" ? r.normative.ebitda : c.base === "ebit" ? r.normative.ebit : c.base === "caf" ? r.normative.caf : r.normative.netResult;
                  const raw = c.rate > 0 ? baseVal / (c.rate / 100) : 0;
                  return (
                    <div key={c.id} className="rounded-md border border-slate-200 p-3">
                      <div className="mb-2 flex items-center gap-2">
                        <select className="input w-56" value={c.base} onChange={(e) => update((d) => { d.methods.capitalisation[i].base = e.target.value as CapBase; })}>
                          {Object.entries(CAP_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                        </select>
                        <span className="text-slate-400">÷</span>
                        <NumberField value={c.rate} suffix="%" width="w-24" onChange={(n) => update((d) => { d.methods.capitalisation[i].rate = n; })} />
                        <span className="ml-auto" />
                        <RemoveButton onClick={() => update((d) => { d.methods.capitalisation.splice(i, 1); })} />
                      </div>
                      {res && (c.base === "netResult" || c.base === "caf"
                        ? <Calc rows={[[`${CAP_LABELS[c.base]} normatif ÷ ${c.rate} %`, raw], ...(r.adjustmentsTotal ? [["± Ajustements", r.adjustmentsTotal] as [string, number]] : []), ["= Valeur des titres", res.value, "total"]]} />
                        : <Calc rows={[[`${CAP_LABELS[c.base]} normatif`, baseVal], ...toEquityRows(raw)]} />)}
                    </div>
                  );
                })}
              </div>
            </Section>
          )}

          {fam === "reprenabilite" && (
            <>
              <Section title="1. Flux disponible pour le repreneur">
                <div className="mb-3 flex flex-wrap gap-4 text-sm">
                  <label className="flex items-center gap-2">Investissements de maintien / an<NumberField value={bo.maintenanceCapex} suffix="€" width="w-32" onChange={(n) => update((d) => { d.methods.buyout.maintenanceCapex = n; })} /></label>
                  <label className="flex items-center gap-2">Emprunts existants / an<NumberField value={bo.existingLoanRepayments} suffix="€" width="w-32" onChange={(n) => update((d) => { d.methods.buyout.existingLoanRepayments = n; })} /></label>
                  <label className="flex items-center gap-2">Part affectée à la dette<NumberField value={bo.debtShare} suffix="%" width="w-20" onChange={(n) => update((d) => { d.methods.buyout.debtShare = n; })} /></label>
                </div>
                <Calc rows={[
                  ["CAF normative", r.normative.caf],
                  ["− Investissements de maintien", bo.maintenanceCapex],
                  ["− Remboursements d'emprunts existants", bo.existingLoanRepayments],
                  ["= Flux disponible", r.buyout.freeFlow],
                  [`× ${bo.debtShare} % = capacité de remboursement annuelle`, r.buyout.annualCapacity, "total"],
                ]} />
              </Section>
              <Section title="2. Financement de l'acquisition">
                <div className="mb-3 flex flex-wrap gap-4 text-sm">
                  <label className="flex items-center gap-2">Durée de l'emprunt (ans)<NumberField value={bo.loanYears} width="w-16" onChange={(n) => update((d) => { d.methods.buyout.loanYears = Math.max(1, Math.round(n)); })} /></label>
                  <label className="flex items-center gap-2">Taux<NumberField value={bo.loanRate} suffix="%" width="w-20" onChange={(n) => update((d) => { d.methods.buyout.loanRate = n; })} /></label>
                  <label className="flex items-center gap-2">Apport du repreneur<NumberField value={bo.equityShare} suffix="%" width="w-20" onChange={(n) => update((d) => { d.methods.buyout.equityShare = Math.min(95, Math.max(0, n)); })} /></label>
                </div>
                <Calc rows={[
                  ["Capacité de remboursement annuelle", r.buyout.annualCapacity],
                  ["× Facteur d'annuité", r.buyout.factor.toLocaleString("fr-FR", { maximumFractionDigits: 3 })],
                  ["= Dette finançable", r.buyout.debt],
                  [`+ Apport du repreneur (${bo.equityShare} % du prix)`, r.buyout.equity],
                  ["= Prix finançable", r.buyout.value, "total"],
                ]} />
              </Section>
            </>
          )}

          {fam === "dcf" && (
            <>
              <Section title="1. Flux de trésorerie disponibles">
                <div className="mb-4 flex flex-wrap items-center gap-4 text-sm">
                  <select className="input w-auto" value={dcf.source} onChange={(e) => update((d) => { d.methods.dcf.source = e.target.value as "normatif" | "previsionnel"; d.methods.dcf.overrides = []; })}>
                    <option value="normatif">À partir du normatif</option>
                    <option value="previsionnel">À partir d'un prévisionnel du dossier</option>
                  </select>
                  {dcf.source === "previsionnel" && (
                    <select className="input w-auto" value={dcf.forecastProjectId ?? ""} onChange={(e) => update((d) => { d.methods.dcf.forecastProjectId = e.target.value || null; })}>
                      <option value="">— Choisir —</option>
                      {forecasts.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                    </select>
                  )}
                  <label className="flex items-center gap-2">Horizon (ans)<NumberField value={dcf.years} width="w-16" onChange={(n) => update((d) => { d.methods.dcf.years = Math.min(10, Math.max(1, Math.round(n))); })} /></label>
                  {dcf.source === "normatif" && (
                    <>
                      <label className="flex items-center gap-2">Croissance<NumberField value={dcf.growth} suffix="%" width="w-20" onChange={(n) => update((d) => { d.methods.dcf.growth = n; })} /></label>
                      <label className="flex items-center gap-2">Investissements / an<NumberField value={dcf.maintenanceCapex} suffix="€" width="w-28" onChange={(n) => update((d) => { d.methods.dcf.maintenanceCapex = n; })} /></label>
                      <label className="flex items-center gap-2">BFR<NumberField value={dcf.wcPct} suffix="% CA" width="w-24" onChange={(n) => update((d) => { d.methods.dcf.wcPct = n; })} /></label>
                    </>
                  )}
                </div>
                {dcf.source === "previsionnel" && forecasts.length === 0 && <p className="mb-3 text-sm text-amber-700">Aucun prévisionnel dans ce dossier : créez-en un pour l'utiliser ici.</p>}
                <div className="overflow-x-auto">
                  <table className="table-fin">
                    <thead><tr><th>en €</th>{r.dcf.flows.map((f) => <th key={f.label}>{f.label}</th>)}<th>Valeur terminale</th></tr></thead>
                    <tbody>
                      <tr>
                        <td>Flux disponible <span className="text-xs text-slate-400">(modifiable)</span></td>
                        {r.dcf.flows.map((f, i) => (
                          <td key={i}><NumberField value={Math.round(f.fcf)} width="ml-auto w-28" onChange={(n) => update((d) => { const o = [...d.methods.dcf.overrides]; o[i] = n; d.methods.dcf.overrides = o; })} /></td>
                        ))}
                        <td>{fmtEur(r.dcf.terminal)}</td>
                      </tr>
                      <tr className="total"><td>Valeur actualisée</td>{r.dcf.flows.map((f, i) => <td key={i}>{fmtEur(f.discounted)}</td>)}<td>{fmtEur(r.dcf.terminalDiscounted)}</td></tr>
                    </tbody>
                  </table>
                </div>
                {dcf.overrides.some((x) => x !== null && x !== undefined) && (
                  <button type="button" className="btn-ghost mt-2 text-xs" onClick={() => update((d) => { d.methods.dcf.overrides = []; })}>Revenir aux flux calculés</button>
                )}
                <p className="mt-2 text-xs text-slate-500">
                  {dcf.source === "normatif"
                    ? "Flux = CAF normative hors résultat financier (croissant au taux indiqué) − investissements − variation du BFR."
                    : "Flux = CAF du prévisionnel + intérêts nets d'impôt − investissements − variation du BFR (scénario sélectionné dans le prévisionnel)."}
                </p>
              </Section>
              <Section title="2. Actualisation">
                <div className="mb-3 flex flex-wrap gap-4 text-sm">
                  <label className="flex items-center gap-2">Taux d'actualisation (CMPC)<NumberField value={dcf.discountRate} suffix="%" width="w-20" onChange={(n) => update((d) => { d.methods.dcf.discountRate = n; })} /></label>
                  <label className="flex items-center gap-2">Croissance perpétuelle<NumberField value={dcf.perpetualGrowth} suffix="%" width="w-20" onChange={(n) => update((d) => { d.methods.dcf.perpetualGrowth = n; })} /></label>
                </div>
                {r.dcf.error ? <p className="rounded bg-amber-50 p-3 text-sm text-amber-800">{r.dcf.error}</p> : (
                  <Calc rows={[
                    ["Somme des flux actualisés", r.dcf.flows.reduce((a, f) => a + f.discounted, 0)],
                    ["+ Valeur terminale actualisée", r.dcf.terminalDiscounted],
                    ...toEquityRows(r.dcf.ev),
                  ]} />
                )}
                {!r.dcf.error && r.dcf.ev > 0 && (
                  <p className="mt-2 text-xs text-slate-500">La valeur terminale représente {Math.round((r.dcf.terminalDiscounted / r.dcf.ev) * 100)} % de la valeur d'entreprise.</p>
                )}
              </Section>
            </>
          )}

          <Section title="Commentaire sur cette approche">
            <textarea className="input min-h-[90px]" value={v.comments[fam] ?? ""} onChange={(e) => update((d) => { d.comments = { ...d.comments, [fam]: e.target.value }; })} />
          </Section>
        </div>

        <div className="space-y-6 xl:sticky xl:top-20 xl:self-start">
          {fam === "patrimoniale" && <ValueCard title="Valeur patrimoniale des titres" value={r.patrimonial.value} sub={`ANCC ${fmtEur(r.patrimonial.ancc)}${pm.goodwill ? ` + goodwill ${fmtEur(r.patrimonial.goodwill)}` : ""}`} />}
          {fam === "comparables" && r.multiples.length > 0 && <ValueCard title="Valeur moyenne par les multiples" value={r.multiples.reduce((a, m) => a + m.value, 0) / r.multiples.length} sub={`${r.multiples.length} multiple(s)`} />}
          {fam === "rentabilite" && r.capitalisation.length > 0 && <ValueCard title="Valeur moyenne par la rentabilité" value={r.capitalisation.reduce((a, m) => a + m.value, 0) / r.capitalisation.length} />}
          {fam === "reprenabilite" && <ValueCard title="Prix finançable par un repreneur" value={r.buyout.value} sub="Dette finançable + apport" />}
          {fam === "dcf" && <ValueCard title="Valeur des titres (DCF)" value={r.dcf.value} sub={r.dcf.error ?? `Valeur d'entreprise ${fmtEur(r.dcf.ev)}`} />}
          {fam !== "patrimoniale" && fam !== "reprenabilite" && <Bridge v={v} r={r} update={update} />}
        </div>
      </div>
    </fieldset>
  );
}
