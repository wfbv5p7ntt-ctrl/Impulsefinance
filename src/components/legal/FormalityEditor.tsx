"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Company, Formality, FormalityStatus } from "@/lib/legal/types";
import { FAMILIES, levelOf, opOf } from "@/lib/legal/operations";
import { ORGAN_TITLE, buildDocuments, catalogFor, companyAfter, missingCount, opsOf, organOf, resolutionsOf } from "@/lib/legal/documents";
import { FORMS, normalizeCompany, partyName, partyOf } from "@/lib/legal/helpers";
import { STATUS } from "@/lib/legal/status";
import { applyFormality, saveFormality, setFormalityStatus } from "@/app/juridique-actions";
import { CompanyEditor } from "./CompanyEditor";
import { DocPreview } from "./DocPreview";
import { FieldInput, Labeled, PartySelect } from "./fields";

type Step = "societe" | "operations" | "decision" | "documents" | "signature" | "depot" | "cloture";
const STEPS: { k: Step; l: string }[] = [
  { k: "societe", l: "Société" }, { k: "operations", l: "Opérations" }, { k: "decision", l: "Décision" },
  { k: "documents", l: "Actes" }, { k: "signature", l: "Signature" }, { k: "depot", l: "Dépôt INPI" }, { k: "cloture", l: "Clôture" },
];


interface Props {
  id: string;
  initialTitle: string;
  initial: Formality;
  initialStatus: FormalityStatus;
  dossier: { id: string; name: string; legal: unknown; pennylane: boolean };
  integrations: { yousign: boolean; yousignEnv: string; inpi: boolean; inpiEnv: string };
  readOnly: boolean;
}

export function FormalityEditor({ id, initialTitle, initial, initialStatus, dossier, integrations, readOnly }: Props) {
  const [f, setF] = useState<Formality>(initial);
  const [title, setTitle] = useState(initialTitle);
  const [status, setStatus] = useState<FormalityStatus>(initialStatus);
  const [step, setStep] = useState<Step>(initial.family === "constitution" ? "societe" : "operations");
  const [save, setSave] = useState<"saved" | "dirty" | "saving" | "error">("saved");
  const last = useRef(JSON.stringify([initialTitle, initial]));
  const locked = readOnly || f.applied;

  useEffect(() => {
    if (readOnly) return;
    const snap = JSON.stringify([title, f]);
    if (snap === last.current) return;
    setSave("dirty");
    const t = setTimeout(async () => {
      setSave("saving");
      const r = await saveFormality(id, title, f);
      if (r.ok) last.current = snap;
      setSave(r.ok ? "saved" : "error");
    }, 900);
    return () => clearTimeout(t);
  }, [f, title, id, readOnly]);

  const up = (patch: Partial<Formality>) => setF((x) => ({ ...x, ...patch }));
  const steps = f.mode === "saisie" ? STEPS.filter((s) => ["societe", "operations", "decision", "cloture"].includes(s.k)) : STEPS;
  const docs = useMemo(() => (f.mode === "complete" ? buildDocuments(f) : []), [f]);
  const changeStatus = async (s: FormalityStatus) => { setStatus(s); await setFormalityStatus(id, s); };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <input className="min-w-[320px] flex-1 rounded-md border border-transparent bg-transparent px-1 text-xl font-semibold text-slate-900 hover:border-slate-200 focus:border-brand-500 focus:outline-none"
          value={title} disabled={readOnly} onChange={(e) => setTitle(e.target.value)} />
        <select className={`rounded-full border-0 px-3 py-1 text-xs font-medium ${STATUS[status].c}`} value={status} disabled={readOnly} onChange={(e) => changeStatus(e.target.value as FormalityStatus)}>
          {(Object.keys(STATUS) as FormalityStatus[]).map((s) => <option key={s} value={s}>{STATUS[s].l}</option>)}
        </select>
        <span className={`text-xs ${save === "error" ? "text-red-600" : "text-slate-400"}`}>
          {readOnly ? "Lecture seule" : { saved: "Enregistré", dirty: "Modifications…", saving: "Enregistrement…", error: "⚠ Échec de l'enregistrement" }[save]}
        </span>
      </div>
      <div className="text-sm text-slate-500">
        {dossier.name} · {FORMS[f.company.form].label} · {FAMILIES.find((x) => x.key === f.family)?.label} · {f.mode === "complete" ? "formalité complète" : "saisie d'opérations déjà réalisées"}
        {f.applied && <span className="ml-2 rounded bg-emerald-50 px-1.5 py-0.5 text-xs text-emerald-700">Dossier permanent mis à jour</span>}
      </div>

      <nav className="flex flex-wrap gap-1 rounded-lg bg-white p-1 shadow-sm ring-1 ring-slate-200">
        {steps.map((s, i) => (
          <button key={s.k} onClick={() => setStep(s.k)}
            className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm ${step === s.k ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
            <span className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] ${step === s.k ? "bg-white/20" : "bg-slate-100"}`}>{i + 1}</span>{s.l}
            {s.k === "documents" && docs.length > 0 && <span className="text-xs opacity-75">({docs.length})</span>}
          </button>
        ))}
      </nav>

      {step === "societe" && (
        <section className="card p-5">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto font-medium">{f.family === "constitution" ? "Société à constituer" : "Situation de la société avant les opérations"}</h2>
            {f.family !== "constitution" && !locked && (
              <button className="btn-ghost text-xs" onClick={() => confirm("Remplacer ces données par celles du dossier permanent ?") && up({ company: normalizeCompany(dossier.legal, dossier.name) })}>
                Recharger depuis le dossier permanent
              </button>
            )}
          </div>
          {f.family !== "constitution" && <p className="mb-4 text-xs text-slate-500">Copie du dossier permanent au moment de la formalité : les modifications faites ici ne touchent que cette formalité. Le dossier permanent est mis à jour à la clôture.</p>}
          <CompanyEditor value={f.company} onChange={(company) => up({ company })} readOnly={locked} constitution={f.family === "constitution"} />
        </section>
      )}

      {step === "operations" && <OperationsStep f={f} setF={setF} locked={locked} dossier={dossier} />}
      {step === "decision" && <DecisionStep f={f} up={up} locked={locked} />}
      {step === "documents" && <DocumentsStep id={id} f={f} up={up} docs={docs} locked={locked} />}
      {step === "signature" && <SignatureStep id={id} f={f} setF={setF} docs={docs} integrations={integrations} readOnly={readOnly} onStatus={setStatus} />}
      {step === "depot" && <DepotStep id={id} f={f} setF={setF} integrations={integrations} readOnly={readOnly} onStatus={setStatus} />}
      {step === "cloture" && <ClotureStep id={id} f={f} setF={setF} readOnly={readOnly} onStatus={setStatus} />}

      <div className="flex justify-between">
        {steps.findIndex((s) => s.k === step) > 0 ? <button className="btn-ghost" onClick={() => setStep(steps[steps.findIndex((s) => s.k === step) - 1].k)}>← Précédent</button> : <span />}
        {steps.findIndex((s) => s.k === step) < steps.length - 1 && <button className="btn-primary" onClick={() => setStep(steps[steps.findIndex((s) => s.k === step) + 1].k)}>Suivant →</button>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Opérations

function OperationsStep({ f, setF, locked, dossier }: { f: Formality; setF: React.Dispatch<React.SetStateAction<Formality>>; locked: boolean; dossier: Props["dossier"] }) {
  const catalog = catalogFor(f.family, f.company.form).filter((o) => !f.operations.includes(o.key));
  const [adding, setAdding] = useState("");
  const [pl, setPl] = useState<string>("");
  const setAnswer = (op: string, k: string, v: any) => setF((x) => ({ ...x, answers: { ...x.answers, [op]: { ...(x.answers[op] ?? {}), [k]: v } } }));

  async function importPennylane() {
    const a = f.answers.comptes ?? {};
    if (!a.exerciceDebut || !a.exerciceFin) { setPl("Renseignez d'abord les dates d'exercice."); return; }
    setPl("Lecture de la balance Pennylane…");
    const r = await fetch("/api/pennylane/juridique", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dossierId: dossier.id, periodStart: a.exerciceDebut, periodEnd: a.exerciceFin }) });
    const j = await r.json();
    if (!r.ok) { setPl(j.error ?? "Erreur"); return; }
    const v = j.values;
    setF((x) => ({ ...x, answers: { ...x.answers, comptes: { ...(x.answers.comptes ?? {}), resultat: v.resultat, chiffreAffaires: v.chiffreAffaires, capitauxPropres: v.capitauxPropres, reportANouveau: v.reportANouveau, reserveLegale: v.reserveLegale } } }));
    setPl(`Repris de Pennylane : résultat ${v.resultat.toLocaleString("fr-FR")} €, CA ${v.chiffreAffaires.toLocaleString("fr-FR")} €, capitaux propres ${v.capitauxPropres.toLocaleString("fr-FR")} €. À contrôler avec la liasse.`);
  }

  return (
    <div className="space-y-4">
      {opsOf(f).map((op) => {
        const a = f.answers[op.key] ?? {};
        const level = levelOf(op, a, f.company);
        return (
          <section key={op.key} className="card">
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 px-5 py-3">
              <h2 className="font-medium">{op.label}</h2>
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-slate-500">{level === "ordinaire" ? "Décision ordinaire" : level === "extraordinaire" ? "Décision extraordinaire" : "Décision du dirigeant"}</span>
              {op.registry && <span className="rounded bg-violet-50 px-1.5 py-0.5 text-xs text-violet-700">Formalité au registre</span>}
              {op.publication && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-xs text-amber-700">Annonce légale</span>}
              {op.key === "comptes" && dossier.pennylane && !locked && <button className="btn-ghost ml-auto text-xs" onClick={importPennylane}>Reprendre de Pennylane</button>}
              {!locked && f.operations.length > 1 && !["constitution", "transformation", "refonte"].includes(op.key) && (
                <button className={`btn-danger text-xs ${op.key === "comptes" && dossier.pennylane ? "" : "ml-auto"}`} onClick={() => setF((x) => ({ ...x, operations: x.operations.filter((k) => k !== op.key) }))}>Retirer</button>
              )}
            </div>
            {op.key === "comptes" && pl && <p className="border-b border-slate-100 bg-sky-50 px-5 py-2 text-xs text-sky-800">{pl}</p>}
            <div className="grid gap-3 p-5 sm:grid-cols-2">
              {op.fields(f.company).map((field) => (
                <FieldInput key={field.key} field={field} value={a[field.key]} company={f.company} answers={a} disabled={locked} onChange={(v) => setAnswer(op.key, field.key, v)} />
              ))}
            </div>
          </section>
        );
      })}
      {!locked && catalog.length > 0 && (
        <div className="card flex flex-wrap items-end gap-2 p-4">
          <Labeled label="Ajouter une opération à cette formalité">
            <select className="input min-w-[360px]" value={adding} onChange={(e) => setAdding(e.target.value)}>
              <option value="">—</option>
              {[...new Set(catalog.map((o) => o.group))].map((g) => (
                <optgroup key={g} label={g}>{catalog.filter((o) => o.group === g).map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}</optgroup>
              ))}
            </select>
          </Labeled>
          <button className="btn-primary" disabled={!adding} onClick={() => {
            const op = opOf(adding);
            if (!op) return;
            const defs = Object.fromEntries(op.fields(f.company).filter((x) => x.def !== undefined || x.type === "list").map((x) => [x.key, x.def ?? []]));
            setF((x) => ({ ...x, operations: [...x.operations, adding], answers: { ...x.answers, [adding]: { ...defs, ...(x.answers[adding] ?? {}) } } }));
            setAdding("");
          }}>Ajouter</button>
        </div>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Décision

function DecisionStep({ f, up, locked }: { f: Formality; up: (p: Partial<Formality>) => void; locked: boolean }) {
  const d = f.decision;
  const set = (patch: Partial<Formality["decision"]>) => up({ decision: { ...d, ...patch } });
  const organ = organOf(f);
  const sole = FORMS[f.company.form].sole;
  const res = resolutionsOf(f);
  const r = f.answers._rapport ?? {};
  const setR = (k: string, v: string) => up({ answers: { ...f.answers, _rapport: { ...r, [k]: v } } });
  const holders = [...new Set(f.company.holdings.map((h) => h.partyId))];
  const hasComptes = f.operations.includes("comptes");
  const hasExtra = opsOf(f).some((o) => levelOf(o, f.answers[o.key] ?? {}, f.company) === "extraordinaire");

  return (
    <div className="space-y-4">
      <section className="card p-5">
        <h2 className="mb-1 font-medium">Organe et modalités</h2>
        <p className="mb-4 text-sm text-slate-500">Acte principal : <strong>{ORGAN_TITLE[organ]}</strong>{res.manager.length > 0 && res.collective.length > 0 ? " + décisions du dirigeant" : ""}</p>
        <fieldset disabled={locked} className="grid gap-3 sm:grid-cols-3">
          <Labeled label="Date de la décision"><input className="input" type="date" value={d.date} onChange={(e) => set({ date: e.target.value })} /></Labeled>
          <Labeled label="Heure"><input className="input" type="time" value={d.time} onChange={(e) => set({ time: e.target.value })} /></Labeled>
          <Labeled label="Lieu"><input className="input" placeholder="au siège social" value={d.place} onChange={(e) => set({ place: e.target.value })} /></Labeled>
          {!sole && f.family !== "constitution" && (
            <Labeled label="Forme de la décision collective">
              <select className="input" value={d.form} onChange={(e) => set({ form: e.target.value as any })}>
                <option value="assemblee">Assemblée générale</option>
                <option value="acte_unanime">Acte sous seing privé signé par tous les associés</option>
                <option value="consultation_ecrite">Consultation écrite</option>
              </select>
            </Labeled>
          )}
          {!sole && d.form === "assemblee" && (
            <>
              <Labeled label="Président de séance"><PartySelect company={f.company} value={d.chairId} onChange={(v) => set({ chairId: v })} /></Labeled>
              <Labeled label="Secrétaire (facultatif)"><input className="input" value={d.secretary} onChange={(e) => set({ secretary: e.target.value })} /></Labeled>
              <Labeled label="Date de convocation"><input className="input" type="date" value={d.convocationDate} onChange={(e) => set({ convocationDate: e.target.value })} /></Labeled>
              {f.company.auditors.length > 0 && <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={d.auditorCalled} onChange={(e) => set({ auditorCalled: e.target.checked })} /> Commissaire aux comptes convoqué</label>}
            </>
          )}
        </fieldset>
      </section>

      {!sole && d.form === "assemblee" && f.family !== "constitution" && (
        <section className="card p-5">
          <h2 className="mb-3 font-medium">Feuille de présence</h2>
          <table className="w-full text-sm">
            <tbody>
              {holders.map((pid) => {
                const att = d.attendance.find((x) => x.partyId === pid) ?? { partyId: pid, status: "present" as const, proxyName: "" };
                const setAtt = (p: Partial<typeof att>) => set({ attendance: [...d.attendance.filter((x) => x.partyId !== pid), { ...att, ...p }] });
                return (
                  <tr key={pid} className="border-t border-slate-100">
                    <td className="py-2">{partyName(partyOf(f.company, pid))}</td>
                    <td className="w-48"><select className="input" disabled={locked} value={att.status} onChange={(e) => setAtt({ status: e.target.value as any })}><option value="present">Présent</option><option value="represente">Représenté</option><option value="absent">Absent</option></select></td>
                    <td className="w-64 pl-2">{att.status === "represente" && <input className="input" disabled={locked} placeholder="Mandataire" value={att.proxyName} onChange={(e) => setAtt({ proxyName: e.target.value })} />}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {!sole && d.form === "assemblee" && res.collective.length > 0 && (
        <section className="card p-5">
          <h2 className="mb-1 font-medium">Votes</h2>
          <p className="mb-3 text-xs text-slate-500">Laisser vide pour une adoption à l'unanimité. Sinon, indiquer le nombre de voix.</p>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs uppercase text-slate-500"><th>Résolution</th><th className="w-24">Pour</th><th className="w-24">Contre</th><th className="w-24">Abstention</th></tr></thead>
            <tbody>
              {res.collective.map((r, i) => {
                const v = d.votes[r.key];
                const setV = (k: "pour" | "contre" | "abstention", n: string) => {
                  const cur = v ?? { pour: 0, contre: 0, abstention: 0 };
                  const next = { ...cur, [k]: Number(n) || 0 };
                  set({ votes: { ...d.votes, [r.key]: next.pour + next.contre + next.abstention ? next : undefined } });
                };
                return (
                  <tr key={r.key} className="border-t border-slate-100">
                    <td className="py-1.5 pr-2">{i + 1}. {r.title}</td>
                    {(["pour", "contre", "abstention"] as const).map((k) => (
                      <td key={k} className="pr-1"><input className="input text-right" type="number" disabled={locked} value={v?.[k] || ""} onChange={(e) => setV(k, e.target.value)} /></td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {f.mode === "complete" && (hasComptes || hasExtra) && (
        <section className="card p-5">
          <h2 className="mb-3 font-medium">Rapport{hasComptes ? " de gestion" : ""} — rédaction du cabinet</h2>
          <fieldset disabled={locked} className="grid gap-3">
            {hasComptes && (
              <>
                <Labeled label="Activité et résultats de l'exercice"><textarea className="input min-h-[90px]" value={r.activite ?? ""} onChange={(e) => setR("activite", e.target.value)} /></Labeled>
                <Labeled label="Événements importants survenus depuis la clôture"><textarea className="input" value={r.evenements ?? ""} onChange={(e) => setR("evenements", e.target.value)} /></Labeled>
                <Labeled label="Évolution prévisible et perspectives"><textarea className="input" value={r.perspectives ?? ""} onChange={(e) => setR("perspectives", e.target.value)} /></Labeled>
                <Labeled label="Recherche et développement"><textarea className="input" value={r.recherche ?? ""} onChange={(e) => setR("recherche", e.target.value)} /></Labeled>
                <Labeled label="Délais de paiement fournisseurs et clients (art. D. 441-6)"><textarea className="input" value={r.delais ?? ""} onChange={(e) => setR("delais", e.target.value)} /></Labeled>
              </>
            )}
            {hasExtra && <Labeled label="Exposé des motifs des décisions extraordinaires"><textarea className="input" value={r.motifs ?? ""} onChange={(e) => setR("motifs", e.target.value)} /></Labeled>}
          </fieldset>
        </section>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Actes

function DocumentsStep({ id, f, up, docs, locked }: { id: string; f: Formality; up: (p: Partial<Formality>) => void; docs: ReturnType<typeof buildDocuments>; locked: boolean }) {
  const [sel, setSel] = useState(docs[0]?.key ?? "");
  const [editing, setEditing] = useState(false);
  const doc = docs.find((d) => d.key === sel) ?? docs[0];
  if (f.mode === "saisie") return <p className="card p-5 text-sm text-slate-500">Mode saisie : aucun acte n'est généré.</p>;
  const res = resolutionsOf(f);
  const all = [...res.collective, ...res.manager].filter((r) => r.key !== "pouvoirs");
  const totalMissing = docs.reduce((s, d) => s + missingCount(d), 0);

  return (
    <div className="grid gap-4 lg:grid-cols-[300px_1fr]">
      <aside className="space-y-3">
        <div className="card divide-y divide-slate-100">
          {docs.map((d) => {
            const m = missingCount(d);
            return (
              <button key={d.key} onClick={() => { setSel(d.key); setEditing(false); }} className={`flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm ${doc?.key === d.key && !editing ? "bg-brand-50 text-brand-800" : "hover:bg-slate-50"}`}>
                <span className="flex-1">{d.title}</span>
                {d.sign && <span title="À signer" className="text-xs text-slate-400">✍</span>}
                {m > 0 && <span className="rounded-full bg-amber-100 px-1.5 text-xs text-amber-800">{m}</span>}
              </button>
            );
          })}
        </div>
        <div className={`rounded-md px-3 py-2 text-xs ${totalMissing ? "bg-amber-50 text-amber-800" : "bg-emerald-50 text-emerald-800"}`}>
          {totalMissing ? `${totalMissing} information(s) à compléter, surlignées dans les actes.` : "Toutes les informations sont renseignées."}
        </div>
        <a className="btn-primary w-full justify-center" href={`/api/formalites/${id}/documents?format=zip`}>Tout télécharger (Word + PDF)</a>
        {!locked && <button className="btn-ghost w-full justify-center" onClick={() => setEditing(true)}>Personnaliser le texte des résolutions</button>}
        <p className="text-xs text-slate-400">Modèles rédigés par Impulse Finance. Relecture par un juriste du cabinet avant signature.</p>
      </aside>
      <div className="space-y-3">
        {editing ? (
          <div className="card space-y-4 p-5">
            <div className="flex items-center"><h2 className="font-medium">Texte des résolutions</h2><button className="btn-ghost ml-auto" onClick={() => setEditing(false)}>Revenir à l'aperçu</button></div>
            <p className="text-xs text-slate-500">Paragraphes séparés par une ligne vide. Un texte personnalisé n'est plus mis à jour automatiquement quand les données changent.</p>
            {all.map((r) => {
              const over = f.overrides[r.key];
              return (
                <div key={r.key}>
                  <div className="mb-1 flex items-center gap-2 text-sm font-medium">{r.title}
                    {over !== undefined && <button className="text-xs font-normal text-brand-700 hover:underline" onClick={() => { const o = { ...f.overrides }; delete o[r.key]; up({ overrides: o }); }}>Rétablir le texte généré</button>}
                  </div>
                  <textarea className={`input min-h-[120px] font-serif ${over !== undefined ? "border-amber-300" : ""}`} value={over ?? r.text.join("\n\n")} onChange={(e) => up({ overrides: { ...f.overrides, [r.key]: e.target.value } })} />
                </div>
              );
            })}
          </div>
        ) : doc ? (
          <>
            <div className="flex gap-2">
              <a className="btn-ghost" href={`/api/formalites/${id}/documents?key=${doc.key}&format=docx`}>Word</a>
              <a className="btn-ghost" href={`/api/formalites/${id}/documents?key=${doc.key}&format=pdf`}>PDF</a>
              <a className="btn-ghost" target="_blank" href={`/api/formalites/${id}/documents?key=${doc.key}&format=pdf&inline=1`}>Ouvrir le PDF</a>
            </div>
            <DocPreview doc={doc} />
          </>
        ) : <p className="card p-5 text-sm text-slate-500">Aucun acte pour ces opérations.</p>}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Signature

function SignatureStep({ id, f, setF, docs, integrations, readOnly, onStatus }: {
  id: string; f: Formality; setF: React.Dispatch<React.SetStateAction<Formality>>; docs: ReturnType<typeof buildDocuments>;
  integrations: Props["integrations"]; readOnly: boolean; onStatus: (s: FormalityStatus) => void;
}) {
  const signable = docs.filter((d) => d.sign);
  const partyIds = [...new Set(signable.flatMap((d) => d.blocks.flatMap((b) => (b.t === "signatures" ? b.signers.map((s) => s.partyId).filter(Boolean) as string[] : []))))];
  const [chosen, setChosen] = useState<string[]>(signable.map((d) => d.key));
  const [signers, setSigners] = useState(() => partyIds.map((pid) => {
    const p = partyOf(f.company, pid);
    return { partyId: pid, firstName: p?.kind === "pp" ? p.firstName : p?.kind === "pm" ? p.repFirstName : "", lastName: p?.kind === "pp" ? p.lastName : p?.kind === "pm" ? p.repLastName : "", email: p?.email ?? "", phone: p?.phone ?? "" };
  }));
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const s = f.signature;

  async function send() {
    setBusy(true); setMsg("Envoi des actes à Yousign…");
    const r = await fetch(`/api/formalites/${id}/signature`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ signers, documents: chosen }) });
    const j = await r.json();
    setBusy(false);
    if (!r.ok) { setMsg(j.error ?? "Erreur"); return; }
    setF((x) => ({ ...x, signature: j.signature }));
    onStatus("signature");
    setMsg("Demande envoyée : chaque signataire reçoit un e-mail de Yousign.");
  }
  async function refresh() {
    const r = await fetch(`/api/formalites/${id}/signature`);
    const j = await r.json();
    if (r.ok) { setF((x) => ({ ...x, signature: j.signature })); setMsg(`État Yousign : ${j.remote ?? j.signature.status}`); } else setMsg(j.error);
  }

  return (
    <div className="space-y-4">
      <section className="card p-5">
        <div className="mb-3 flex items-center gap-2">
          <h2 className="font-medium">Signature électronique Yousign</h2>
          <span className={`rounded px-1.5 py-0.5 text-xs ${integrations.yousign ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>
            {integrations.yousign ? (integrations.yousignEnv === "prod" ? "Production" : "Bac à sable") : "Non configuré"}
          </span>
          {s.requestId && <span className="ml-auto text-xs text-slate-500">Demande {s.requestId.slice(0, 8)}… — {{ aucune: "aucune", brouillon: "brouillon", en_cours: "en cours", signee: "signée", refusee: "refusée", expiree: "expirée" }[s.status]}</span>}
        </div>
        {!integrations.yousign && <p className="mb-3 rounded bg-amber-50 px-3 py-2 text-sm text-amber-800">Un administrateur doit saisir la clé API Yousign dans Paramètres › Intégrations.</p>}

        <div className="mb-4">
          <div className="label">Actes à signer</div>
          {signable.length === 0 && <p className="text-sm text-slate-500">Aucun acte à signer.</p>}
          {signable.map((d) => (
            <label key={d.key} className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={readOnly || s.status === "en_cours"} checked={chosen.includes(d.key)} onChange={(e) => setChosen(e.target.checked ? [...chosen, d.key] : chosen.filter((k) => k !== d.key))} /> {d.title}</label>
          ))}
        </div>
        <div className="label">Signataires</div>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-slate-500"><th>Personne</th><th>Prénom</th><th>Nom</th><th>E-mail</th><th>Mobile (+33…)</th><th>État</th></tr></thead>
          <tbody>
            {signers.map((sg, i) => {
              const st = s.signers.find((x) => x.partyId === sg.partyId)?.status;
              const set = (p: Partial<typeof sg>) => setSigners(signers.map((x, j) => (j === i ? { ...x, ...p } : x)));
              return (
                <tr key={sg.partyId} className="border-t border-slate-100">
                  <td className="py-1.5 pr-2">{partyName(partyOf(f.company, sg.partyId))}</td>
                  <td className="pr-1"><input className="input" value={sg.firstName} disabled={readOnly} onChange={(e) => set({ firstName: e.target.value })} /></td>
                  <td className="pr-1"><input className="input" value={sg.lastName} disabled={readOnly} onChange={(e) => set({ lastName: e.target.value })} /></td>
                  <td className="pr-1"><input className="input" type="email" value={sg.email} disabled={readOnly} onChange={(e) => set({ email: e.target.value })} /></td>
                  <td className="pr-1"><input className="input" value={sg.phone} disabled={readOnly} onChange={(e) => set({ phone: e.target.value })} /></td>
                  <td className="text-xs text-slate-500">{st === "signe" ? "✔ signé" : st ? "en attente" : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {!readOnly && <button className="btn-primary" disabled={busy || !integrations.yousign || s.status === "en_cours" || !chosen.length} onClick={send}>Envoyer en signature</button>}
          {s.requestId && <button className="btn-ghost" onClick={refresh}>Actualiser l'état</button>}
          {s.signedFiles.length > 0 && <a className="btn-ghost" href={`/api/formalites/${id}/signes`}>Télécharger les actes signés</a>}
          {msg && <span className="text-sm text-slate-600">{msg}</span>}
        </div>
      </section>
      {!readOnly && (
        <section className="card flex flex-wrap items-center gap-3 p-5 text-sm">
          <span className="text-slate-600">Actes signés en dehors de Yousign (signature manuscrite) :</span>
          <button className="btn-ghost" onClick={() => { setF((x) => ({ ...x, signature: { ...x.signature, status: "signee" } })); onStatus("signe"); setFormalityStatus(id, "signe"); }}>Marquer comme signés</button>
        </section>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Dépôt

function DepotStep({ id, f, setF, integrations, readOnly, onStatus }: { id: string; f: Formality; setF: React.Dispatch<React.SetStateAction<Formality>>; integrations: Props["integrations"]; readOnly: boolean; onStatus: (s: FormalityStatus) => void }) {
  const kinds = [...new Set(opsOf(f).map((o) => o.registry).filter(Boolean))] as string[];
  const label: Record<string, string> = { creation: "Immatriculation", modification: "Inscription modificative", cessation: "Radiation / cessation", depot_comptes: "Dépôt des comptes annuels", depot_actes: "Dépôt d'actes" };
  const [comment, setComment] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const pubs = opsOf(f).filter((o) => o.publication);

  async function create() {
    setBusy(true); setMsg("Connexion au guichet unique…");
    const r = await fetch(`/api/formalites/${id}/depot`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ comment }) });
    const j = await r.json();
    setBusy(false);
    if (j.depot) setF((x) => ({ ...x, depot: j.depot }));
    if (!r.ok) { setMsg(j.error ?? "Erreur"); return; }
    onStatus("depot");
    setMsg("Brouillon créé : joignez les pièces signées et réglez les frais sur le guichet unique.");
    if (j.url) window.open(j.url, "_blank");
  }
  const setDepotStatus = (status: Formality["depot"]["status"]) => setF((x) => ({ ...x, depot: { ...x.depot, status, log: [...x.depot.log, { at: new Date().toISOString(), message: `Statut : ${status}` }] } }));

  return (
    <div className="space-y-4">
      <section className="card p-5">
        <div className="mb-3 flex items-center gap-2">
          <h2 className="font-medium">Guichet unique de l'INPI</h2>
          <span className={`rounded px-1.5 py-0.5 text-xs ${integrations.inpi ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{integrations.inpi ? (integrations.inpiEnv === "prod" ? "Production" : "Démonstration") : "Non configuré"}</span>
        </div>
        {kinds.length === 0 ? <p className="text-sm text-slate-500">Ces opérations ne nécessitent pas de formalité au registre (transcription au registre des décisions uniquement).</p> : (
          <>
            <ul className="mb-3 list-disc pl-5 text-sm">{kinds.map((k) => <li key={k}>{label[k]}</li>)}</ul>
            <Labeled label="Observations pour le dossier INPI"><textarea className="input" value={comment} disabled={readOnly} onChange={(e) => setComment(e.target.value)} /></Labeled>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {!readOnly && <button className="btn-primary" disabled={busy || !integrations.inpi} onClick={create}>Créer le brouillon sur le guichet unique</button>}
              <a className="btn-ghost" target="_blank" href={integrations.inpiEnv === "prod" ? "https://procedures.inpi.fr" : "https://guichet-unique-demo.inpi.fr"}>Ouvrir le guichet unique</a>
              <select className="input w-auto" disabled={readOnly} value={f.depot.status} onChange={(e) => setDepotStatus(e.target.value as any)}>
                <option value="a_preparer">À préparer</option><option value="brouillon_inpi">Brouillon INPI</option><option value="depose">Déposé</option><option value="valide">Validé par le greffe</option><option value="rejete">Rejeté / régularisation</option>
              </select>
              {msg && <span className="text-sm text-slate-600">{msg}</span>}
            </div>
            {f.depot.inpiId && <p className="mt-2 text-sm">N° de formalité INPI : <strong>{f.depot.inpiId}</strong></p>}
            <p className="mt-3 text-xs text-slate-400">La structure envoyée suit l'API mandataire de l'INPI ; à valider sur l'environnement de démonstration avant la production.</p>
          </>
        )}
      </section>
      {pubs.length > 0 && (
        <section className="card p-5 text-sm">
          <h2 className="mb-2 font-medium">Annonce légale</h2>
          <p className="text-slate-600">Le texte de l'annonce est généré dans l'onglet « Actes » (document « Annonce légale »). L'attestation de parution est à joindre au dossier INPI.</p>
        </section>
      )}
      {f.depot.log.length > 0 && (
        <section className="card p-5">
          <h2 className="mb-2 font-medium">Journal</h2>
          <ul className="space-y-1 text-sm">{[...f.depot.log].reverse().map((l, i) => <li key={i}><span className="text-slate-400">{new Date(l.at).toLocaleString("fr-FR")}</span> — {l.message}</li>)}</ul>
        </section>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Clôture

function ClotureStep({ id, f, setF, readOnly, onStatus }: { id: string; f: Formality; setF: React.Dispatch<React.SetStateAction<Formality>>; readOnly: boolean; onStatus: (s: FormalityStatus) => void }) {
  const after: Company = companyAfter(f);
  const [msg, setMsg] = useState("");
  const diff: [string, string, string][] = [];
  const cmp = (l: string, a: unknown, b: unknown) => { const x = String(a ?? ""), y = String(b ?? ""); if (x !== y) diff.push([l, x || "—", y || "—"]); };
  cmp("Dénomination", f.company.name, after.name);
  cmp("Forme", f.company.form, after.form);
  cmp("Capital", f.company.capital, after.capital);
  cmp("Siège", [f.company.address.line, f.company.address.zip, f.company.address.city].join(" "), [after.address.line, after.address.zip, after.address.city].join(" "));
  cmp("Objet", f.company.purpose, after.purpose);
  cmp("Clôture de l'exercice", f.company.fiscalYearEnd, after.fiscalYearEnd);
  cmp("Durée", f.company.duration, after.duration);
  cmp("Dirigeants", f.company.officers.map((o) => `${partyName(partyOf(f.company, o.partyId))} (${o.role})`).join(", "), after.officers.map((o) => `${partyName(partyOf(after, o.partyId))} (${o.role})`).join(", "));
  cmp("Commissaires aux comptes", f.company.auditors.map((a) => a.name).join(", "), after.auditors.map((a) => a.name).join(", "));
  cmp("Répartition du capital", f.company.holdings.map((h) => `${partyName(partyOf(f.company, h.partyId))} ${h.shares}`).join(", "), after.holdings.map((h) => `${partyName(partyOf(after, h.partyId))} ${h.shares}`).join(", "));

  async function apply() {
    if (!confirm("Mettre à jour le dossier permanent avec les effets de cette formalité ?")) return;
    const r = await applyFormality(id);
    if (!r.ok) { setMsg(r.error ?? "Erreur"); return; }
    setF((x) => ({ ...x, applied: true }));
    onStatus("cloture");
    setMsg("Dossier permanent mis à jour et opération ajoutée à l'historique.");
  }

  return (
    <section className="card p-5">
      <h2 className="mb-1 font-medium">Mise à jour du dossier permanent (chaînage)</h2>
      <p className="mb-4 text-sm text-slate-500">Les effets des opérations sont reportés dans le dossier permanent de la société ; la prochaine formalité part de cette situation.</p>
      {diff.length === 0 ? <p className="text-sm text-slate-500">Aucune donnée du dossier permanent n'est modifiée par ces opérations ; l'opération sera ajoutée à l'historique.</p> : (
        <table className="mb-4 w-full text-sm">
          <thead><tr className="text-left text-xs uppercase text-slate-500"><th className="py-1">Rubrique</th><th>Avant</th><th>Après</th></tr></thead>
          <tbody>{diff.map(([l, a, b]) => <tr key={l} className="border-t border-slate-100 align-top"><td className="py-1.5 pr-3 font-medium">{l}</td><td className="pr-3 text-slate-500">{a}</td><td className="text-emerald-700">{b}</td></tr>)}</tbody>
        </table>
      )}
      <div className="flex items-center gap-3">
        {!readOnly && <button className="btn-primary" disabled={f.applied} onClick={apply}>{f.applied ? "Dossier permanent déjà mis à jour" : "Clôturer et mettre à jour le dossier permanent"}</button>}
        {msg && <span className="text-sm text-slate-600">{msg}</span>}
      </div>
    </section>
  );
}
