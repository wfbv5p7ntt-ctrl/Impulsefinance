"use client";

import { useState } from "react";
import type { Auditor, BeneficialOwner, Company, LegalForm, Officer, OfficerRole, Party } from "@/lib/legal/types";
import { FORMS, ROLE_LABEL, eur, newLegalPerson, newNaturalPerson, partyName, sharesOf, totalShares, uidL } from "@/lib/legal/helpers";
import { AddressInput, Labeled, PartySelect } from "./fields";

type Tab = "identite" | "personnes" | "capital" | "dirigeants" | "cac" | "be" | "clauses" | "historique";
const TABS: { k: Tab; l: string }[] = [
  { k: "identite", l: "Identité" }, { k: "personnes", l: "Personnes" }, { k: "capital", l: "Répartition du capital" },
  { k: "dirigeants", l: "Dirigeants" }, { k: "cac", l: "Commissaires aux comptes" }, { k: "be", l: "Bénéficiaires effectifs" },
  { k: "clauses", l: "Clauses statutaires" }, { k: "historique", l: "Historique" },
];

/** Dossier permanent juridique : identité, associés, capital, dirigeants, CAC, bénéficiaires effectifs */
export function CompanyEditor({ value, onChange, readOnly, constitution }: { value: Company; onChange: (c: Company) => void; readOnly?: boolean; constitution?: boolean }) {
  const [tab, setTab] = useState<Tab>("identite");
  const c = value;
  const set = <K extends keyof Company>(k: K, v: Company[K]) => onChange({ ...c, [k]: v });
  const fm = FORMS[c.form];
  const roles: OfficerRole[] = ["SAS", "SASU"].includes(c.form) ? ["president", "dg", "dgd"] : ["gerant"];
  const total = totalShares(c);
  const tabs = constitution ? TABS.filter((t) => t.k !== "historique" && t.k !== "cac") : TABS;

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-1 border-b border-slate-200">
        {tabs.map((t) => (
          <button key={t.k} type="button" onClick={() => setTab(t.k)}
            className={`-mb-px border-b-2 px-3 py-2 text-sm ${tab === t.k ? "border-brand-600 font-medium text-brand-700" : "border-transparent text-slate-500 hover:text-slate-800"}`}>
            {t.l}
          </button>
        ))}
      </div>
      <fieldset disabled={readOnly} className="space-y-4">
        {tab === "identite" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Labeled label="Dénomination"><input className="input" value={c.name} onChange={(e) => set("name", e.target.value.toUpperCase())} /></Labeled>
            <Labeled label="Sigle"><input className="input" value={c.acronym} onChange={(e) => set("acronym", e.target.value)} /></Labeled>
            <Labeled label="Forme">
              <select className="input" value={c.form} onChange={(e) => set("form", e.target.value as LegalForm)}>
                {(Object.keys(FORMS) as LegalForm[]).map((k) => <option key={k} value={k}>{FORMS[k].label} — {FORMS[k].long}</option>)}
              </select>
            </Labeled>
            <Labeled label="SIREN"><input className="input" value={c.siren} onChange={(e) => set("siren", e.target.value.replace(/\D/g, "").slice(0, 9))} /></Labeled>
            <Labeled label="Capital social (€)"><input className="input text-right" type="number" value={c.capital} onChange={(e) => set("capital", Number(e.target.value))} /></Labeled>
            <Labeled label={`Valeur nominale d'une ${fm.title1} (€)`}><input className="input text-right" type="number" step="any" value={c.nominal} onChange={(e) => set("nominal", Number(e.target.value))} /></Labeled>
            <Labeled label="Siège social" wide><AddressInput value={c.address} onChange={(a) => set("address", a)} /></Labeled>
            <Labeled label="Objet social" wide><textarea className="input min-h-[80px]" value={c.purpose} onChange={(e) => set("purpose", e.target.value)} /></Labeled>
            <Labeled label="Durée (années)"><input className="input" type="number" value={c.duration} onChange={(e) => set("duration", Number(e.target.value))} /></Labeled>
            <Labeled label="Clôture de l'exercice (JJ/MM)"><input className="input" value={c.fiscalYearEnd} onChange={(e) => set("fiscalYearEnd", e.target.value)} /></Labeled>
            <Labeled label="Greffe (RCS de…)"><input className="input" value={c.rcsCity} onChange={(e) => set("rcsCity", e.target.value)} /></Labeled>
            <Labeled label="Code APE"><input className="input" value={c.ape} onChange={(e) => set("ape", e.target.value)} /></Labeled>
            {!constitution && <Labeled label="Date d'immatriculation"><input className="input" type="date" value={c.immatDate} onChange={(e) => set("immatDate", e.target.value)} /></Labeled>}
            {!constitution && <Labeled label="Date des statuts à jour"><input className="input" type="date" value={c.statutsDate} onChange={(e) => set("statutsDate", e.target.value)} /></Labeled>}
            <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={c.variableCapital} onChange={(e) => set("variableCapital", e.target.checked)} /> Capital variable</label>
            <Labeled label="Notes internes" wide><textarea className="input" value={c.notes} onChange={(e) => set("notes", e.target.value)} /></Labeled>
          </div>
        )}

        {tab === "personnes" && (
          <div className="space-y-3">
            <p className="text-sm text-slate-500">Associés, dirigeants et toute personne citée dans les actes. Ils sont ensuite choisis dans les listes.</p>
            {c.parties.map((p, i) => (
              <PartyCard key={p.id} p={p} onChange={(np) => set("parties", c.parties.map((x, j) => (j === i ? np : x)))}
                onRemove={() => onChange({ ...c, parties: c.parties.filter((x) => x.id !== p.id), holdings: c.holdings.filter((h) => h.partyId !== p.id), officers: c.officers.filter((o) => o.partyId !== p.id), beneficialOwners: c.beneficialOwners.filter((b) => b.partyId !== p.id) })} />
            ))}
            {!readOnly && (
              <div className="flex gap-2">
                <button type="button" className="btn-ghost" onClick={() => set("parties", [...c.parties, newNaturalPerson()])}>+ Personne physique</button>
                <button type="button" className="btn-ghost" onClick={() => set("parties", [...c.parties, newLegalPerson()])}>+ Personne morale</button>
              </div>
            )}
          </div>
        )}

        {tab === "capital" && (
          <div className="space-y-3">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs uppercase text-slate-500"><th className="py-1">Titulaire</th><th>Droit</th><th className="text-right">{fm.titles}</th><th className="text-right">%</th><th /></tr></thead>
              <tbody>
                {c.holdings.map((h, i) => (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="py-1.5 pr-2"><PartySelect company={c} value={h.partyId} onChange={(v) => set("holdings", c.holdings.map((x, j) => (j === i ? { ...x, partyId: v } : x)))} /></td>
                    <td className="pr-2">
                      <select className="input" value={h.right} onChange={(e) => set("holdings", c.holdings.map((x, j) => (j === i ? { ...x, right: e.target.value as any } : x)))}>
                        <option value="pleine_propriete">Pleine propriété</option><option value="nue_propriete">Nue-propriété</option><option value="usufruit">Usufruit</option>
                      </select>
                    </td>
                    <td className="w-32 pr-2"><input className="input text-right" type="number" value={h.shares} onChange={(e) => set("holdings", c.holdings.map((x, j) => (j === i ? { ...x, shares: Number(e.target.value) } : x)))} /></td>
                    <td className="w-16 text-right tabular-nums">{total && h.right !== "usufruit" ? ((h.shares / total) * 100).toFixed(2) : "—"}</td>
                    <td className="w-16 text-right">{!readOnly && <button type="button" className="text-xs text-red-500" onClick={() => set("holdings", c.holdings.filter((_, j) => j !== i))}>Retirer</button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!readOnly && <button type="button" className="btn-ghost" onClick={() => set("holdings", [...c.holdings, { partyId: c.parties[0]?.id ?? "", shares: 0, right: "pleine_propriete" }])}>+ Ligne</button>}
            <p className={`text-sm ${Math.abs(total * c.nominal - c.capital) > 0.01 ? "text-amber-600" : "text-slate-500"}`}>
              {total} {fm.titles} × {eur(c.nominal)} = {eur(total * c.nominal)} — capital déclaré {eur(c.capital)}
              {Math.abs(total * c.nominal - c.capital) > 0.01 ? " : écart à corriger" : ""}
            </p>
            <div className="text-xs text-slate-400">{c.parties.filter((p) => sharesOf(c, p.id)).map((p) => `${partyName(p)} : ${sharesOf(c, p.id)}`).join(" · ")}</div>
          </div>
        )}

        {tab === "dirigeants" && (
          <ListEditor<Officer> items={c.officers} readOnly={readOnly} onChange={(v) => set("officers", v)}
            make={() => ({ id: uidL(), partyId: c.parties[0]?.id ?? "", role: roles[0], since: "", duration: "", remuneration: "" })}
            render={(o, up) => (
              <div className="grid gap-2 sm:grid-cols-5">
                <Labeled label="Personne"><PartySelect company={c} value={o.partyId} onChange={(v) => up({ partyId: v })} /></Labeled>
                <Labeled label="Fonction"><select className="input" value={o.role} onChange={(e) => up({ role: e.target.value as OfficerRole })}>{[...roles, "liquidateur" as OfficerRole].map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></Labeled>
                <Labeled label="Depuis le"><input className="input" type="date" value={o.since} onChange={(e) => up({ since: e.target.value })} /></Labeled>
                <Labeled label="Durée du mandat"><input className="input" placeholder="indéterminée" value={o.duration} onChange={(e) => up({ duration: e.target.value })} /></Labeled>
                <Labeled label="Rémunération"><input className="input" value={o.remuneration} onChange={(e) => up({ remuneration: e.target.value })} /></Labeled>
              </div>
            )} addLabel="+ Dirigeant" />
        )}

        {tab === "cac" && (
          <ListEditor<Auditor> items={c.auditors} readOnly={readOnly} onChange={(v) => set("auditors", v)}
            make={() => ({ id: uidL(), kind: "titulaire", name: "", address: { line: "", zip: "", city: "", country: "France" }, since: "", untilExercise: "" })}
            render={(a, up) => (
              <div className="grid gap-2 sm:grid-cols-4">
                <Labeled label="Cabinet ou nom"><input className="input" value={a.name} onChange={(e) => up({ name: e.target.value })} /></Labeled>
                <Labeled label="Qualité"><select className="input" value={a.kind} onChange={(e) => up({ kind: e.target.value as any })}><option value="titulaire">Titulaire</option><option value="suppleant">Suppléant</option></select></Labeled>
                <Labeled label="Nommé le"><input className="input" type="date" value={a.since} onChange={(e) => up({ since: e.target.value })} /></Labeled>
                <Labeled label="Jusqu'à l'AG sur l'exercice"><input className="input" value={a.untilExercise} onChange={(e) => up({ untilExercise: e.target.value })} /></Labeled>
                <div className="sm:col-span-4"><AddressInput value={a.address} onChange={(v) => up({ address: v })} /></div>
              </div>
            )} addLabel="+ Commissaire aux comptes" />
        )}

        {tab === "be" && (
          <ListEditor<BeneficialOwner> items={c.beneficialOwners} readOnly={readOnly} onChange={(v) => set("beneficialOwners", v)}
            make={() => ({ partyId: "", capitalPct: 0, votesPct: 0, nature: "detention_directe" })}
            render={(b, up) => (
              <div className="grid gap-2 sm:grid-cols-4">
                <Labeled label="Personne physique"><PartySelect company={{ ...c, parties: c.parties.filter((p) => p.kind === "pp") }} value={b.partyId} onChange={(v) => up({ partyId: v })} /></Labeled>
                <Labeled label="% du capital"><input className="input text-right" type="number" step="any" value={b.capitalPct} onChange={(e) => up({ capitalPct: Number(e.target.value) })} /></Labeled>
                <Labeled label="% des droits de vote"><input className="input text-right" type="number" step="any" value={b.votesPct} onChange={(e) => up({ votesPct: Number(e.target.value) })} /></Labeled>
                <Labeled label="Modalité du contrôle">
                  <select className="input" value={b.nature} onChange={(e) => up({ nature: e.target.value as any })}>
                    <option value="detention_directe">Détention directe</option><option value="detention_indirecte">Détention indirecte</option>
                    <option value="controle">Contrôle par d'autres moyens</option><option value="representant_legal">Représentant légal (à défaut)</option>
                  </select>
                </Labeled>
              </div>
            )} addLabel="+ Bénéficiaire effectif" />
        )}

        {tab === "clauses" && (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.clauses.agrement} onChange={(e) => set("clauses", { ...c.clauses, agrement: e.target.checked })} /> Clause d'agrément</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.clauses.preemption} onChange={(e) => set("clauses", { ...c.clauses, preemption: e.target.checked })} /> Droit de préemption</label>
            <Labeled label="Inaliénabilité (mois, 0 = aucune)"><input className="input" type="number" value={c.clauses.inalienabiliteMois} onChange={(e) => set("clauses", { ...c.clauses, inalienabiliteMois: Number(e.target.value) })} /></Labeled>
            {["SAS", "SASU"].includes(c.form) && (
              <>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={c.clauses.transfertSiegePresident} onChange={(e) => set("clauses", { ...c.clauses, transfertSiegePresident: e.target.checked })} /> Transfert du siège en France par le Président</label>
                <Labeled label="Majorité des décisions ordinaires"><input className="input" value={c.clauses.majoriteOrdinaire} onChange={(e) => set("clauses", { ...c.clauses, majoriteOrdinaire: e.target.value })} /></Labeled>
                <Labeled label="Majorité des décisions extraordinaires"><input className="input" value={c.clauses.majoriteExtraordinaire} onChange={(e) => set("clauses", { ...c.clauses, majoriteExtraordinaire: e.target.value })} /></Labeled>
              </>
            )}
          </div>
        )}

        {tab === "historique" && (
          c.history.length === 0 ? <p className="text-sm text-slate-500">Aucune opération enregistrée. Les formalités clôturées s'ajoutent ici automatiquement.</p> : (
            <ul className="divide-y divide-slate-100 text-sm">
              {[...c.history].sort((a, b) => b.date.localeCompare(a.date)).map((h, i) => (
                <li key={i} className="flex gap-3 py-2">
                  <span className="w-28 shrink-0 tabular-nums text-slate-500">{h.date ? new Date(h.date).toLocaleDateString("fr-FR") : "—"}</span>
                  <span className="flex-1">{h.label}</span>
                  {h.formalityId && <a className="text-brand-700 hover:underline" href={`/juridique/${h.formalityId}`}>Formalité</a>}
                </li>
              ))}
            </ul>
          )
        )}
      </fieldset>
    </div>
  );
}

function ListEditor<T>({ items, onChange, make, render, addLabel, readOnly }: {
  items: T[]; onChange: (v: T[]) => void; make: () => T; render: (item: T, up: (p: Partial<T>) => void) => React.ReactNode; addLabel: string; readOnly?: boolean;
}) {
  return (
    <div className="space-y-2">
      {items.map((it, i) => (
        <div key={i} className="relative rounded-md border border-slate-200 p-3">
          {render(it, (p) => onChange(items.map((x, j) => (j === i ? { ...x, ...p } : x))))}
          {!readOnly && <button type="button" className="absolute right-2 top-1 text-xs text-red-500" onClick={() => onChange(items.filter((_, j) => j !== i))}>Retirer</button>}
        </div>
      ))}
      {!readOnly && <button type="button" className="btn-ghost" onClick={() => onChange([...items, make()])}>{addLabel}</button>}
    </div>
  );
}

function PartyCard({ p, onChange, onRemove }: { p: Party; onChange: (p: Party) => void; onRemove: () => void }) {
  const [open, setOpen] = useState(!partyName(p).trim());
  const up = (patch: Partial<Party>) => onChange({ ...p, ...patch } as Party);
  return (
    <div className="rounded-md border border-slate-200">
      <div className="flex items-center gap-2 px-3 py-2">
        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">{p.kind === "pp" ? "Personne physique" : "Personne morale"}</span>
        <button type="button" className="flex-1 text-left text-sm font-medium" onClick={() => setOpen(!open)}>{partyName(p) || "Nouvelle personne"}</button>
        <button type="button" className="text-xs text-red-500" onClick={onRemove}>Retirer</button>
      </div>
      {open && (
        <div className="grid gap-2 border-t border-slate-100 p-3 sm:grid-cols-3">
          {p.kind === "pp" ? (
            <>
              <Labeled label="Civilité"><select className="input" value={p.civility} onChange={(e) => up({ civility: e.target.value as any })}><option>M.</option><option>Mme</option></select></Labeled>
              <Labeled label="Prénom(s)"><input className="input" value={p.firstName} onChange={(e) => up({ firstName: e.target.value })} /></Labeled>
              <Labeled label="Nom"><input className="input" value={p.lastName} onChange={(e) => up({ lastName: e.target.value })} /></Labeled>
              <Labeled label="Né(e) le"><input className="input" type="date" value={p.birthDate} onChange={(e) => up({ birthDate: e.target.value })} /></Labeled>
              <Labeled label="à"><input className="input" value={p.birthPlace} onChange={(e) => up({ birthPlace: e.target.value })} /></Labeled>
              <Labeled label="Nationalité"><input className="input" value={p.nationality} onChange={(e) => up({ nationality: e.target.value })} /></Labeled>
              <Labeled label="Nom et prénoms du père"><input className="input" value={p.fatherName} onChange={(e) => up({ fatherName: e.target.value })} /></Labeled>
              <Labeled label="Nom et prénoms de la mère"><input className="input" value={p.motherName} onChange={(e) => up({ motherName: e.target.value })} /></Labeled>
            </>
          ) : (
            <>
              <Labeled label="Dénomination"><input className="input" value={p.name} onChange={(e) => up({ name: e.target.value })} /></Labeled>
              <Labeled label="Forme"><input className="input" value={p.form} onChange={(e) => up({ form: e.target.value })} /></Labeled>
              <Labeled label="Capital (€)"><input className="input" type="number" value={p.capital} onChange={(e) => up({ capital: Number(e.target.value) })} /></Labeled>
              <Labeled label="SIREN"><input className="input" value={p.siren} onChange={(e) => up({ siren: e.target.value })} /></Labeled>
              <Labeled label="RCS de"><input className="input" value={p.rcsCity} onChange={(e) => up({ rcsCity: e.target.value })} /></Labeled>
              <Labeled label="Représentant : civilité"><select className="input" value={p.repCivility} onChange={(e) => up({ repCivility: e.target.value as any })}><option>M.</option><option>Mme</option></select></Labeled>
              <Labeled label="Prénom du représentant"><input className="input" value={p.repFirstName} onChange={(e) => up({ repFirstName: e.target.value })} /></Labeled>
              <Labeled label="Nom du représentant"><input className="input" value={p.repLastName} onChange={(e) => up({ repLastName: e.target.value })} /></Labeled>
              <Labeled label="Qualité"><input className="input" placeholder="Président, Gérant…" value={p.repQuality} onChange={(e) => up({ repQuality: e.target.value })} /></Labeled>
            </>
          )}
          <Labeled label="E-mail (signature)"><input className="input" type="email" value={p.email} onChange={(e) => up({ email: e.target.value })} /></Labeled>
          <Labeled label="Mobile (+33…)"><input className="input" value={p.phone} onChange={(e) => up({ phone: e.target.value })} /></Labeled>
          <div className="sm:col-span-3"><label className="label normal-case tracking-normal">{p.kind === "pp" ? "Domicile" : "Siège"}</label><AddressInput value={p.address} onChange={(a) => up({ address: a })} /></div>
        </div>
      )}
    </div>
  );
}
