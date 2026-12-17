"use client";

import { useEffect, useState } from "react";
import type { ReportingInput } from "@/lib/reporting/types";
import { fyLabel, ymLabel, ymOf, type ReportingView } from "@/lib/reporting/engine";
import { fyMonths, sectorKpis, sectorOf } from "@/lib/reporting/sectors";
import { fmtEur, fmtPct } from "@/lib/format";
import { NumberField, Section } from "@/components/forecast/fields";
import type { Unit } from "@/components/forecast/FinTable";
import { bilanSlides, diagnosticBlocks, type Block } from "./sections";
import type { RUpdate } from "./DataPanel";

function UnitToggle({ unit, setUnit }: { unit: Unit; setUnit: (u: Unit) => void }) {
  return (
    <div className="flex rounded-md border border-slate-200 bg-white p-0.5 text-sm">
      {(["eur", "keur"] as const).map((u) => <button key={u} className={`btn py-1 ${unit === u ? "bg-slate-100" : "text-slate-500"}`} onClick={() => setUnit(u)}>{u === "eur" ? "€" : "k€"}</button>)}
    </div>
  );
}

function Notes({ r, k, update, readOnly, label = "Commentaire" }: { r: ReportingInput; k?: string; update: RUpdate; readOnly: boolean; label?: string }) {
  if (!k) return null;
  return (
    <div className="mt-4">
      <span className="label">{label}</span>
      <textarea disabled={readOnly} className="input min-h-[70px]" value={r.comments[k] ?? ""} onChange={(e) => update((d) => { d.comments = { ...d.comments, [k]: e.target.value }; })} />
    </div>
  );
}

export function DiagnosticScreen({ r, v, update, readOnly }: { r: ReportingInput; v: ReportingView; update: RUpdate; readOnly: boolean }) {
  const [unit, setUnit] = useState<Unit>("keur");
  const blocks = diagnosticBlocks(r, v, unit, "#2449b0");
  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3 text-sm text-slate-600">
        <UnitToggle unit={unit} setUnit={setUnit} />
        Analyse des exercices jusqu'à {fyLabel(v.ref!.fy, r.fiscalStartMonth)} (mois de référence {ymLabel(v.ref!.ym)}).
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        {blocks.map((b) => (
          <div key={b.key} className={b.key === "d_cr" || b.key === "d_sig" || b.key === "d_bilan" || b.key === "d_visuels" ? "xl:col-span-2" : ""}>
            <Section title={b.title}>
              <div className="slide-body overflow-x-auto">{b.body}</div>
              <Notes r={r} k={b.notesKey} update={update} readOnly={readOnly} />
            </Section>
          </div>
        ))}
      </div>
    </div>
  );
}

/** Diapositives du rendez-vous bilan, avec notes et mode présentation plein écran */
export function PresentationScreen({ r, v, update, readOnly, companyName, color }: { r: ReportingInput; v: ReportingView; update: RUpdate; readOnly: boolean; companyName: string; color: string }) {
  const [unit, setUnit] = useState<Unit>("keur");
  const slides = bilanSlides(r, v, unit, color);
  const [i, setI] = useState(0);
  const [show, setShow] = useState(false);
  const cur = slides[Math.min(i, slides.length - 1)];

  useEffect(() => {
    if (!show) return;
    const h = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") setI((x) => Math.min(slides.length - 1, x + 1));
      if (e.key === "ArrowLeft" || e.key === "PageUp") setI((x) => Math.max(0, x - 1));
      if (e.key === "Escape") setShow(false);
    };
    window.addEventListener("keydown", h);
    document.documentElement.requestFullscreen?.().catch(() => undefined);
    return () => { window.removeEventListener("keydown", h); if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined); };
  }, [show, slides.length]);

  if (!cur) return null;
  const SlideFrame = ({ big }: { big?: boolean }) => (
    <div className={`flex aspect-[16/9] w-full flex-col overflow-hidden rounded-lg bg-white ${big ? "" : "border border-slate-200 shadow-sm"}`}>
      <div className="flex items-center justify-between px-8 pt-6" style={{ color }}>
        <span className="text-xs font-semibold uppercase tracking-[0.2em]">{companyName}</span>
        <span className="text-xs text-slate-400">{i + 1} / {slides.length}</span>
      </div>
      <h2 className="px-8 pt-2 text-2xl font-semibold text-slate-900">{cur.title}</h2>
      <div className="mx-8 mt-2 h-0.5 w-16" style={{ background: color }} />
      <div className={`slide-body flex-1 overflow-auto px-8 py-4 ${big ? "slide-big" : ""}`}>
        <div className={r.comments[cur.notesKey ?? ""]?.trim() ? "grid h-full grid-cols-[1fr_260px] gap-6" : ""}>
          <div className="min-w-0">{cur.body}</div>
          {r.comments[cur.notesKey ?? ""]?.trim() && (
            <aside className="rounded-md bg-slate-50 p-4 text-[13px] text-slate-700">
              <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider" style={{ color }}>Points clés</div>
              <p className="whitespace-pre-line">{r.comments[cur.notesKey!]}</p>
            </aside>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <UnitToggle unit={unit} setUnit={setUnit} />
        <span className="text-sm text-slate-600">Exercice {fyLabel(v.ref!.fy, r.fiscalStartMonth)} comparé aux exercices précédents</span>
        <button className="btn-primary ml-auto" onClick={() => setShow(true)}>▶ Présenter</button>
      </div>
      <div className="grid gap-5 xl:grid-cols-[220px_1fr]">
        <ol className="space-y-1">
          {slides.map((sl, k) => (
            <li key={sl.key}>
              <button onClick={() => setI(k)} className={`flex w-full gap-2 rounded px-2 py-1.5 text-left text-sm ${k === i ? "bg-brand-50 text-brand-700" : "text-slate-600 hover:bg-white"}`}>
                <span className="w-5 text-xs text-slate-400">{k + 1}</span>{sl.title}
                {r.comments[sl.notesKey ?? ""]?.trim() && <span className="ml-auto text-xs text-emerald-600" title="Notes saisies">●</span>}
              </button>
            </li>
          ))}
        </ol>
        <div>
          <SlideFrame />
          <div className="mt-2 flex justify-between">
            <button className="btn-ghost" disabled={i === 0} onClick={() => setI(i - 1)}>← Précédente</button>
            <button className="btn-ghost" disabled={i === slides.length - 1} onClick={() => setI(i + 1)}>Suivante →</button>
          </div>
          <Notes r={r} k={cur.notesKey} update={update} readOnly={readOnly} label="Points clés à présenter (affichés à droite de la diapositive)" />
        </div>
      </div>
      {show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900 p-6" onClick={() => setI((x) => Math.min(slides.length - 1, x + 1))}>
          <div className="w-full max-w-[1500px]" onClick={(e) => e.stopPropagation()}><SlideFrame big /></div>
          <button className="absolute right-4 top-4 rounded bg-white/10 px-3 py-1 text-sm text-white" onClick={(e) => { e.stopPropagation(); setShow(false); }}>Quitter (Échap)</button>
          <div className="absolute bottom-4 text-xs text-white/60">← → pour naviguer</div>
        </div>
      )}
    </div>
  );
}

/** Indicateurs de gestion du secteur et saisie des données hors comptabilité */
export function SectorScreen({ r, v, update, readOnly }: { r: ReportingInput; v: ReportingView; update: RUpdate; readOnly: boolean }) {
  const def = sectorOf(r.sector);
  const ref = v.ref!;
  const [fy, setFy] = useState(ref.fy);
  const s = r.fiscalStartMonth;
  const ymsYtd = fyMonths(r, ref.fy, ref.idx);
  const ymsPrev = fyMonths(r, ref.fy - 1, ref.idx);
  const mPrev = v.months.find((m) => m.fy === ref.fy - 1 && m.idx === ref.idx);
  const before = (ym: string) => { const i = v.months.findIndex((m) => m.ym === ym); return i > 0 ? v.months[i - 1].bs.cash : null; };
  const cols = [
    { label: ymLabel(ref.ym), k: sectorKpis(r, [ref.ym], ref.pl, ref.bs, before(ref.ym)) },
    { label: `Cumul ${fyLabel(ref.fy, s)}`, k: sectorKpis(r, ymsYtd, v.ytd, ref.bs, before(ymsYtd[0])) },
    ...(v.ytdPrev && mPrev ? [{ label: "Même période N-1", k: sectorKpis(r, ymsPrev, v.ytdPrev, mPrev.bs, before(ymsPrev[0])) }] : []),
  ];
  const fmt = (u: string, x: number | null) => x === null ? "—" : u === "%" ? fmtPct(x) : u === "€" ? fmtEur(x) : `${x.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}${u ? ` ${u}` : ""}`;
  const monthsOfFy = Array.from({ length: 12 }, (_, i) => ymOf(fy, i, s));
  if (!def.kpis.length) {
    return <div className="card p-6 text-sm text-slate-600">Aucun modèle sectoriel : choisissez un secteur dans « Données et mapping » pour obtenir des indicateurs de gestion propres à l'activité.</div>;
  }
  return (
    <div className="space-y-5">
      <Section title={`Indicateurs de gestion — ${def.label}`} hint={def.description}>
        <table className="table-fin">
          <thead><tr><th>Indicateur</th>{cols.map((c) => <th key={c.label}>{c.label}</th>)}<th className="!text-left">Calcul</th></tr></thead>
          <tbody>
            {def.kpis.map((k, i) => (
              <tr key={k.key}><td>{k.label}</td>{cols.map((c) => <td key={c.label}>{fmt(k.unit, c.k[i].value)}</td>)}<td className="!text-left text-xs text-slate-500">{k.formula}</td></tr>
            ))}
          </tbody>
        </table>
      </Section>
      {def.inputs.length > 0 && (
        <Section title="Données de gestion" hint="Informations hors comptabilité nécessaires aux indicateurs, mois par mois" action={
          <select className="input w-auto" value={fy} onChange={(e) => setFy(Number(e.target.value))}>
            {[...new Set([...v.fiscalYears, ref.fy + 1])].map((y) => <option key={y} value={y}>Exercice {fyLabel(y, s)}</option>)}
          </select>
        }>
          <fieldset disabled={readOnly} className="overflow-x-auto">
            <table className="text-sm">
              <thead><tr><th className="pr-3 text-left text-xs font-medium uppercase text-slate-500">Donnée</th>{monthsOfFy.map((ym) => <th key={ym} className="px-1 text-xs font-medium text-slate-500">{ymLabel(ym).replace(/ \d{4}$/, "")}</th>)}</tr></thead>
              <tbody>
                {def.inputs.map((inp) => (
                  <tr key={inp.key}>
                    <td className="whitespace-nowrap pr-3 text-slate-700">{inp.label}<span className="ml-1 text-xs text-slate-400">({inp.agg === "sum" ? "cumul" : inp.agg === "avg" ? "moyenne" : "fin de mois"})</span></td>
                    {monthsOfFy.map((ym) => (
                      <td key={ym} className="px-0.5 py-0.5">
                        <NumberField width="w-20" value={r.external[inp.key]?.[ym] ?? 0} onChange={(n) => update((d) => { d.external = { ...d.external, [inp.key]: { ...(d.external[inp.key] ?? {}), [ym]: n } }; if (!n) delete d.external[inp.key][ym]; })} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </fieldset>
        </Section>
      )}
    </div>
  );
}


export type { Block };
