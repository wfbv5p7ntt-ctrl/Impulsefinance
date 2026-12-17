"use client";

import type { ValuationInput, ValuationResult } from "@/lib/valuation/types";
import { fmtEur } from "@/lib/format";
import { NumberField, Section } from "@/components/forecast/fields";
import type { VUpdate } from "./Analysis";
import { ValuationChart } from "./ValuationChart";

export function Synthesis({ v, r, update, readOnly }: { v: ValuationInput; r: ValuationResult; update: VUpdate; readOnly: boolean }) {
  const sel = v.synthesis.selected;
  const included = new Set(r.methods.filter((m) => sel[m.key]?.on && !(m.key === "dcf" && r.dcf.error)).map((m) => m.key));
  const wTot = r.methods.filter((m) => included.has(m.key)).reduce((a, m) => a + Math.max(0, sel[m.key].weight), 0);
  const s = r.synthesis;
  const adjusted = v.synthesis.retained !== null;
  return (
    <fieldset disabled={readOnly} className="space-y-6">
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <Section title="Méthodes retenues" hint={`${included.size} méthode(s) sur ${r.methods.length}`}>
          <table className="w-full text-sm">
            <thead><tr className="text-xs uppercase tracking-wide text-slate-500"><th className="pb-2 text-left">Méthode</th><th className="pb-2 text-right">Valeur des titres</th><th className="pb-2 text-right">Poids</th><th className="pb-2 text-right">Part</th></tr></thead>
            <tbody>
              {r.methods.map((m) => {
                const st = sel[m.key] ?? { on: false, weight: 1 };
                const disabled = m.key === "dcf" && !!r.dcf.error;
                return (
                  <tr key={m.key} className={`border-t border-slate-100 ${st.on ? "" : "text-slate-400"}`}>
                    <td className="py-2">
                      <label className="flex items-center gap-2">
                        <input type="checkbox" disabled={disabled} checked={st.on && !disabled} onChange={(e) => update((d) => { d.synthesis.selected = { ...d.synthesis.selected, [m.key]: { weight: st.weight || 1, on: e.target.checked } }; })} />
                        {m.label}
                      </label>
                      {disabled && <span className="ml-6 text-xs text-amber-700">{r.dcf.error}</span>}
                    </td>
                    <td className="py-2 text-right tabular-nums">{fmtEur(m.value)}</td>
                    <td className="py-2 pl-3 text-right"><NumberField value={st.weight} width="ml-auto w-20" disabled={!st.on} onChange={(n) => update((d) => { d.synthesis.selected = { ...d.synthesis.selected, [m.key]: { on: st.on, weight: Math.max(0, n) } }; })} /></td>
                    <td className="py-2 pl-3 text-right tabular-nums text-xs">{included.has(m.key) && wTot > 0 ? `${Math.round((st.weight / wTot) * 100)} %` : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Section>

        <div className="space-y-4 xl:sticky xl:top-20 xl:self-start">
          <div className="card p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-wide text-slate-500">Valeur retenue des titres</span>
              {adjusted && <span className="rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-700">Valeur arrêtée</span>}
            </div>
            <div className="mt-1 text-3xl font-semibold tabular-nums">{fmtEur(s.retained)}</div>
            {adjusted && <div className={`text-sm ${s.retained - s.weighted >= 0 ? "text-emerald-700" : "text-red-600"}`}>{s.retained - s.weighted >= 0 ? "+" : ""}{fmtEur(s.retained - s.weighted)} par rapport à la moyenne pondérée ({fmtEur(s.weighted)})</div>}
            <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
              <div><div className="text-xs text-slate-500">Fourchette basse</div><div className="font-medium tabular-nums">{fmtEur(s.low)}</div></div>
              <div className="text-right"><div className="text-xs text-slate-500">Fourchette haute</div><div className="font-medium tabular-nums">{fmtEur(s.high)}</div></div>
            </div>
            <div className="mt-4 flex items-center gap-2">
              <span className="text-sm text-slate-600">Arrêter à</span>
              <NumberField value={Math.round(s.retained)} suffix="€" width="w-40" onChange={(n) => update((d) => { d.synthesis.retained = n; })} />
              {adjusted && <button type="button" className="btn-ghost text-xs" onClick={() => update((d) => { d.synthesis.retained = null; })}>Moyenne pondérée</button>}
            </div>
          </div>
        </div>
      </div>

      <Section title="Comparaison des méthodes">
        <ValuationChart methods={r.methods} included={included} low={s.low} high={s.high} retained={s.retained} />
      </Section>

      <Section title="Conclusion de l'évaluateur">
        <textarea className="input min-h-[120px]" value={v.synthesis.comment} onChange={(e) => update((d) => { d.synthesis.comment = e.target.value; })} placeholder="Justification des méthodes retenues, des pondérations et de la valeur arrêtée…" />
      </Section>
    </fieldset>
  );
}
