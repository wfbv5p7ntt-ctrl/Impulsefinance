"use client";

import { useState } from "react";
import type { Branding } from "@/lib/branding";
import { saveBranding } from "@/app/actions";
import { ImageInput } from "./ImageInput";

export function BrandingForm({ initial }: { initial: Branding }) {
  const [b, setB] = useState(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const set = (k: keyof Branding, v: string | null) => setB({ ...b, [k]: v });
  return (
    <section className="card lg:col-span-2">
      <div className="border-b border-slate-200 px-5 py-3">
        <div className="font-medium">Charte des rapports</div>
        <p className="text-xs text-slate-500">Appliquée par défaut à tous les rapports PDF du cabinet (page de garde, en-têtes, signature).</p>
      </div>
      <div className="grid gap-5 p-5 md:grid-cols-2">
        <ImageInput label="Logo du cabinet" value={b.logo} onChange={(v) => set("logo", v)} />
        <div>
          <span className="label">Couleur principale</span>
          <div className="flex items-center gap-2">
            <input type="color" value={b.color} onChange={(e) => set("color", e.target.value)} className="h-9 w-14 rounded border border-slate-300" />
            <input className="input w-32" value={b.color} onChange={(e) => set("color", e.target.value)} />
          </div>
        </div>
        <div><span className="label">Nom affiché</span><input className="input" value={b.firmName} onChange={(e) => set("firmName", e.target.value)} /></div>
        <div><span className="label">Ville (signature)</span><input className="input" value={b.city} onChange={(e) => set("city", e.target.value)} /></div>
        <div><span className="label">Signataire</span><input className="input" value={b.signatoryName} onChange={(e) => set("signatoryName", e.target.value)} placeholder="Prénom Nom" /></div>
        <div><span className="label">Qualité</span><input className="input" value={b.signatoryTitle} onChange={(e) => set("signatoryTitle", e.target.value)} /></div>
        <div className="md:col-span-2"><span className="label">Adresse et coordonnées</span><textarea className="input" rows={2} value={b.address} onChange={(e) => set("address", e.target.value)} placeholder="Adresse, téléphone, e-mail, n° d'inscription à l'Ordre" /></div>
        <div className="md:col-span-2"><span className="label">Pied de page</span><input className="input" value={b.footer} onChange={(e) => set("footer", e.target.value)} placeholder="Société d'expertise comptable inscrite au Tableau de l'Ordre…" /></div>
        <div className="md:col-span-2"><span className="label">Texte de la page de fin</span><textarea className="input" rows={3} value={b.closingText} onChange={(e) => set("closingText", e.target.value)} placeholder="Présentation du cabinet, contact…" /></div>
      </div>
      <div className="flex items-center gap-3 border-t border-slate-200 px-5 py-3">
        <button className="btn-primary" onClick={async () => {
          const r = await saveBranding(b as unknown as Record<string, unknown>);
          setMsg(r.ok ? "Charte enregistrée." : r.error ?? "Erreur");
        }}>Enregistrer la charte</button>
        {msg && <span className="text-sm text-slate-600">{msg}</span>}
      </div>
    </section>
  );
}
