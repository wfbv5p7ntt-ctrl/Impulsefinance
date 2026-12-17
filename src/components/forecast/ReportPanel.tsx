"use client";

import type { ForecastInput, ReportSettings } from "@/lib/forecast/types";
import { DEFAULT_ATTESTATION, REPORT_SECTIONS, defaultReport } from "@/lib/forecast/defaults";
import { ImageInput } from "@/components/ImageInput";
import { Section } from "./fields";
import type { Update } from "./Hypotheses";

const COMMENTABLE = ["synthese", "visuels", "scenarios", "cr", "sig", "tresorerie", "bilan", "financement", "h_ca", "h_charges", "h_personnel", "h_invest", "h_financement"];

export function ReportPanel({ f, update, readOnly, projectId, saved }: { f: ForecastInput; update: Update; readOnly: boolean; projectId: string; saved: boolean }) {
  const r = f.report ?? defaultReport();
  const set = (fn: (r: ReportSettings) => void) => update((d) => { d.report = d.report ?? defaultReport(); fn(d.report); });
  const groups = [...new Set(REPORT_SECTIONS.map((s) => s.group))];

  return (
    <fieldset disabled={readOnly} className="grid gap-6 xl:grid-cols-[1fr_360px]">
      <div className="space-y-6">
        <Section title="Page de garde">
          <div className="grid gap-4 md:grid-cols-2">
            <div><span className="label">Titre</span><input className="input" value={r.title} onChange={(e) => set((x) => { x.title = e.target.value; })} /></div>
            <div><span className="label">Sous-titre</span><input className="input" value={r.subtitle} onChange={(e) => set((x) => { x.subtitle = e.target.value; })} /></div>
            <div>
              <span className="label">Couleur de couverture</span>
              <div className="flex items-center gap-2">
                <input type="color" value={r.coverColor || "#1d3a8a"} onChange={(e) => set((x) => { x.coverColor = e.target.value; })} className="h-9 w-14 rounded border border-slate-300" />
                {r.coverColor
                  ? <button type="button" className="btn-ghost text-xs" onClick={() => set((x) => { x.coverColor = ""; })}>Revenir à la charte du cabinet</button>
                  : <span className="text-xs text-slate-500">Charte du cabinet</span>}
              </div>
            </div>
            <div>
              <span className="label">Unité des tableaux</span>
              <select className="input" value={r.unit} onChange={(e) => set((x) => { x.unit = e.target.value as "eur" | "keur"; })}>
                <option value="keur">Milliers d'euros</option>
                <option value="eur">Euros</option>
              </select>
            </div>
            <ImageInput label="Image de couverture" value={r.coverImage} maxSize={1400} onChange={(v) => set((x) => { x.coverImage = v; })} />
            <ImageInput label="Logo du client" value={r.clientLogo} onChange={(v) => set((x) => { x.clientLogo = v; x.showClientLogo = !!v; })} />
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={r.draft} onChange={(e) => set((x) => { x.draft = e.target.checked; })} />Filigrane « Projet »</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={r.confidential} onChange={(e) => set((x) => { x.confidential = e.target.checked; })} />Mention « Confidentiel »</label>
          </div>
        </Section>

        <Section title="Présentation de la société" hint="Activité, historique, dirigeants, marché, projet financé…">
          <textarea className="input min-h-[160px]" value={r.presentation} onChange={(e) => set((x) => { x.presentation = e.target.value; })} />
        </Section>

        <Section title="Attestation de l'expert-comptable" hint="Variables : {societe} {debut} {fin} {ca1} {rn1} {cabinet}" action={
          !readOnly && <button type="button" className="btn-ghost text-xs" onClick={() => set((x) => { x.attestation = DEFAULT_ATTESTATION; })}>Texte par défaut</button>
        }>
          <textarea className="input min-h-[260px] text-[13px] leading-relaxed" value={r.attestation} onChange={(e) => set((x) => { x.attestation = e.target.value; })} />
        </Section>

        <Section title="Commentaires par section" hint="Affichés sous le tableau ou le graphique correspondant">
          <div className="space-y-3">
            {REPORT_SECTIONS.filter((s) => COMMENTABLE.includes(s.key)).map((s) => (
              <div key={s.key}>
                <span className="label">{s.label}</span>
                <textarea className="input" rows={2} value={r.comments[s.key] ?? ""} onChange={(e) => set((x) => { x.comments = { ...x.comments, [s.key]: e.target.value }; })} />
              </div>
            ))}
          </div>
        </Section>

        <Section title="Conclusion">
          <textarea className="input min-h-[100px]" value={r.conclusion} onChange={(e) => set((x) => { x.conclusion = e.target.value; })} />
        </Section>
      </div>

      <aside className="space-y-4 xl:sticky xl:top-20 xl:self-start">
        <div className="card p-4">
          <a
            href={`/rapport/${projectId}`}
            target="_blank"
            rel="noreferrer"
            className={`btn-primary w-full justify-center ${saved ? "" : "pointer-events-none opacity-50"}`}
          >
            Aperçu et export PDF
          </a>
          <p className="mt-2 text-xs text-slate-500">
            {saved ? "Le rapport s'ouvre dans un nouvel onglet ; « Télécharger le PDF » lance l'impression en PDF." : "Enregistrement en cours…"}
          </p>
        </div>
        <div className="card p-4">
          <div className="mb-2 text-sm font-medium">Sections du rapport</div>
          {groups.map((g) => (
            <div key={g} className="mb-3">
              <div className="text-xs font-semibold uppercase tracking-wide text-brand-700">{g}</div>
              {REPORT_SECTIONS.filter((s) => s.group === g).map((s) => (
                <label key={s.key} className="flex items-center gap-2 py-0.5 text-sm text-slate-700">
                  <input type="checkbox" checked={r.sections[s.key] ?? false} onChange={(e) => set((x) => { x.sections = { ...x.sections, [s.key]: e.target.checked }; })} />
                  {s.label}
                </label>
              ))}
            </div>
          ))}
        </div>
      </aside>
    </fieldset>
  );
}
