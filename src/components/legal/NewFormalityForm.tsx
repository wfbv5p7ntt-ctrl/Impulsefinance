"use client";

import { useMemo, useState } from "react";
import { FAMILIES } from "@/lib/legal/operations";
import { catalogFor } from "@/lib/legal/documents";
import { FORMS } from "@/lib/legal/helpers";
import type { Formality, LegalForm } from "@/lib/legal/types";
import { createFormality } from "@/app/juridique-actions";

interface D { id: string; name: string; form: LegalForm | null }

export function NewFormalityForm({ dossiers, initialDossier }: { dossiers: D[]; initialDossier?: string }) {
  const [family, setFamily] = useState<Formality["family"]>("courantes");
  const [dossierId, setDossierId] = useState(initialDossier ?? "");
  const [newForm, setNewForm] = useState<LegalForm>("SAS");
  const [ops, setOps] = useState<string[]>([]);
  const dossier = dossiers.find((d) => d.id === dossierId);
  const form: LegalForm = family === "constitution" ? newForm : dossier?.form ?? "SAS";
  const catalog = useMemo(() => catalogFor(family, form).filter((o) => !["constitution", "transformation", "refonte"].includes(o.key)), [family, form]);
  const groups = [...new Set(catalog.map((o) => o.group))];
  const needsOps = family === "courantes" || family === "actes";

  return (
    <form action={createFormality} className="space-y-5">
      <section className="card p-5">
        <h2 className="mb-3 font-medium">1. Type de formalité</h2>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {FAMILIES.map((x) => (
            <label key={x.key} className={`cursor-pointer rounded-lg border p-3 text-sm ${family === x.key ? "border-brand-500 bg-brand-50 ring-2 ring-brand-100" : "border-slate-200 hover:border-slate-300"}`}>
              <input type="radio" name="family" value={x.key} className="sr-only" checked={family === x.key} onChange={() => { setFamily(x.key); setOps([]); }} />
              <div className="font-medium text-slate-900">{x.label}</div>
              <div className="mt-1 text-xs text-slate-500">{x.description}</div>
            </label>
          ))}
        </div>
      </section>

      <section className="card p-5">
        <h2 className="mb-3 font-medium">2. Société</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {family === "constitution" ? (
            <>
              <div><label className="label">Dénomination de la société à constituer</label><input name="newName" className="input" required /></div>
              <div><label className="label">Forme</label>
                <select name="newForm" className="input" value={newForm} onChange={(e) => setNewForm(e.target.value as LegalForm)}>
                  {(Object.keys(FORMS) as LegalForm[]).map((k) => <option key={k} value={k}>{FORMS[k].label} — {FORMS[k].long}</option>)}
                </select>
              </div>
              <p className="self-end text-xs text-slate-500">Un dossier est créé pour la nouvelle société.</p>
            </>
          ) : (
            <div className="sm:col-span-2"><label className="label">Dossier</label>
              <select name="dossierId" className="input" required value={dossierId} onChange={(e) => { setDossierId(e.target.value); setOps([]); }}>
                <option value="">Choisir un dossier</option>
                {dossiers.map((d) => <option key={d.id} value={d.id}>{d.name}{d.form ? ` (${FORMS[d.form].label})` : " — dossier permanent à compléter"}</option>)}
              </select>
            </div>
          )}
          <div><label className="label">Mode</label>
            <select name="mode" className="input" defaultValue="complete">
              <option value="complete">Formalité complète : actes, signature, dépôt</option>
              <option value="saisie">Saisir des opérations déjà réalisées</option>
            </select>
          </div>
        </div>
      </section>

      {needsOps && (
        <section className="card p-5">
          <h2 className="mb-3 font-medium">3. Opérations {dossier?.form ? `— ${FORMS[form].label}` : ""}</h2>
          {!dossierId ? <p className="text-sm text-slate-500">Choisissez d'abord le dossier.</p> : (
            <div className="grid gap-x-6 gap-y-4 md:grid-cols-2 xl:grid-cols-3">
              {groups.map((g) => (
                <div key={g}>
                  <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-brand-700">{g}</div>
                  {catalog.filter((o) => o.group === g).map((o) => (
                    <label key={o.key} className="flex items-start gap-2 py-0.5 text-sm">
                      <input type="checkbox" name="operations" value={o.key} className="mt-1" checked={ops.includes(o.key)} onChange={(e) => setOps(e.target.checked ? [...ops, o.key] : ops.filter((k) => k !== o.key))} />
                      {o.label}
                    </label>
                  ))}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <div className="flex justify-end">
        <button className="btn-primary" disabled={needsOps ? ops.length === 0 : family !== "constitution" && !dossierId}>Créer la formalité</button>
      </div>
    </form>
  );
}
