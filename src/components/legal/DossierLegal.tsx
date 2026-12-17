"use client";

import { useEffect, useRef, useState } from "react";
import type { Company } from "@/lib/legal/types";
import { saveDossierLegal } from "@/app/juridique-actions";
import { CompanyEditor } from "./CompanyEditor";

/** Dossier permanent juridique, enregistré automatiquement ; import depuis le RNE (INPI) */
export function DossierLegal({ dossierId, initial, readOnly, inpi }: { dossierId: string; initial: Company; readOnly: boolean; inpi: boolean }) {
  const [c, setC] = useState(initial);
  const [save, setSave] = useState("Enregistré");
  const [msg, setMsg] = useState("");
  const last = useRef(JSON.stringify(initial));

  useEffect(() => {
    if (readOnly) return;
    const snap = JSON.stringify(c);
    if (snap === last.current) return;
    setSave("Modifications…");
    const t = setTimeout(async () => {
      const r = await saveDossierLegal(dossierId, c);
      if (r.ok) last.current = snap;
      setSave(r.ok ? "Enregistré" : "⚠ Échec de l'enregistrement");
    }, 900);
    return () => clearTimeout(t);
  }, [c, dossierId, readOnly]);

  async function importRne() {
    setMsg("Interrogation du registre national des entreprises…");
    const r = await fetch("/api/inpi/rne", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dossierId, siren: c.siren }) });
    const j = await r.json();
    if (!r.ok) { setMsg(j.error ?? "Erreur"); return; }
    const rne = j.company as Partial<Company>;
    // Les personnes déjà saisies sont conservées ; les dirigeants du RNE sont ajoutés s'ils sont nouveaux
    const known = new Set(c.parties.map((p) => (p.kind === "pp" ? `${p.firstName} ${p.lastName}` : p.name).toLowerCase()));
    const newParties = (rne.parties ?? []).filter((p) => !known.has((p.kind === "pp" ? `${p.firstName} ${p.lastName}` : p.name).toLowerCase()));
    const ids = new Set(newParties.map((p) => p.id));
    setC({ ...c, ...rne, parties: [...c.parties, ...newParties], officers: [...c.officers, ...(rne.officers ?? []).filter((o) => ids.has(o.partyId))], holdings: c.holdings, history: c.history, beneficialOwners: c.beneficialOwners, clauses: c.clauses });
    setMsg(`Données du RNE reprises (${newParties.length} dirigeant(s) ajouté(s)). Vérifiez la répartition du capital, non publiée au RNE.`);
  }

  return (
    <section className="card p-5">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-medium">Dossier permanent</h2>
        {msg && <span className="text-xs text-slate-600">{msg}</span>}
        {!readOnly && <button className="btn-ghost text-xs" disabled={!inpi} title={inpi ? "" : "Identifiants INPI à saisir dans Paramètres"} onClick={importRne}>Importer depuis l'INPI (RNE)</button>}
        <span className="text-xs text-slate-400">{readOnly ? "Lecture seule" : save}</span>
      </div>
      <CompanyEditor value={c} onChange={setC} readOnly={readOnly} />
    </section>
  );
}
