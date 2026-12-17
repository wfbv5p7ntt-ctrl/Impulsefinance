"use client";

import { useMemo, useState } from "react";
import type { ReportingInput } from "@/lib/reporting/types";
import { parseFec } from "@/lib/reporting/fec";
import { FORMATS, defaultReportingReport, mergeMonths } from "@/lib/reporting/defaults";
import { SECTORS } from "@/lib/reporting/sectors";
import { ALL_CATS, baseAccount, defaultBSCategory, defaultPLCategory, overrideFor, PL_CATS, BS_CATS } from "@/lib/reporting/mapping";
import { fiscalOf, fyLabel, ymOf } from "@/lib/reporting/engine";
import { uid } from "@/lib/forecast/defaults";
import { RemoveButton, Section } from "@/components/forecast/fields";

export type RUpdate = (fn: (d: ReportingInput) => void) => void;

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const INITIALS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];
const catLabel = (k: string) => ALL_CATS.find((c) => c.key === k)?.label ?? k;

function PennylaneMonthly({ projectId, startMonth, update, enabled }: { projectId: string; startMonth: number; update: RUpdate; enabled: boolean }) {
  const thisYear = new Date().getFullYear();
  const [fy, setFy] = useState(startMonth === 1 ? thisYear : thisYear - 1);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  if (!enabled) return <p className="text-sm text-slate-500">Ajoutez le jeton Pennylane du dossier (page du dossier) pour importer automatiquement.</p>;

  async function run() {
    setErr(null);
    const now = new Date();
    const months = Array.from({ length: 12 }, (_, i) => ymOf(fy, i, startMonth)).filter((ym) => ym <= `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`);
    setProgress({ done: 0, total: months.length });
    const accounts: Record<string, string> = {};
    const data: ReportingInput["months"] = {};
    for (let i = 0; i < months.length; i++) {
      const ym = months[i];
      const [y, m] = ym.split("-").map(Number);
      const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
      const res = await fetch("/api/pennylane/rows", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ projectId, periodStart: `${ym}-01`, periodEnd: `${ym}-${String(last).padStart(2, "0")}` }),
      });
      const json = await res.json();
      if (!res.ok) { setErr(`${ym} : ${json.error ?? "erreur"}`); setProgress(null); return; }
      const mm: Record<string, [number, number]> = {};
      for (const r of json.rows as { number: string; label: string; debits: number; credits: number }[]) {
        const acct = r.number.replace(/\s/g, "");
        if (!acct || (!r.debits && !r.credits)) continue;
        accounts[acct] = r.label;
        mm[acct] = [r.debits, r.credits];
      }
      data[ym] = mm;
      setProgress({ done: i + 1, total: months.length });
    }
    update((d) => {
      mergeMonths(d, accounts, data);
      d.sources.push({ kind: "pennylane", label: `Exercice ${fyLabel(fy, startMonth)} (${months.length} mois)`, at: new Date().toISOString() });
    });
    setProgress(null);
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        Exercice
        <select className="input w-auto" value={fy} onChange={(e) => setFy(Number(e.target.value))}>
          {Array.from({ length: 5 }, (_, i) => thisYear - i).map((y) => <option key={y} value={y}>{fyLabel(y, startMonth)}</option>)}
        </select>
        <button type="button" className="btn-primary" disabled={!!progress} onClick={run}>Importer de Pennylane</button>
      </div>
      {progress && (
        <div>
          <div className="h-1.5 rounded bg-slate-100"><div className="h-1.5 rounded bg-brand-600 transition-all" style={{ width: `${(progress.done / progress.total) * 100}%` }} /></div>
          <p className="mt-1 text-xs text-slate-500">Mois {progress.done} / {progress.total}…</p>
        </div>
      )}
      {err && <p className="text-xs text-red-600">{err}</p>}
      <p className="text-xs text-slate-500">Importez les exercices complets, dans l'ordre : les à-nouveaux du premier mois donnent le bilan d'ouverture.</p>
    </div>
  );
}

export function DataPanel({ r, update, readOnly, projectId, pennylane, forecasts }: {
  r: ReportingInput;
  update: RUpdate;
  readOnly: boolean;
  projectId: string;
  pennylane: boolean;
  forecasts: { id: string; name: string }[];
}) {
  const [fecMsg, setFecMsg] = useState<string | null>(null);
  const [filter, setFilter] = useState("");
  const yms = Object.keys(r.months).sort();
  const fys = [...new Set(yms.map((ym) => fiscalOf(ym, r.fiscalStartMonth).fy))].sort();

  // Comptes avec leur classement par défaut et leur reclassement éventuel
  const accounts = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const mm of Object.values(r.months)) for (const [a, [d, c]] of Object.entries(mm)) totals[a] = (totals[a] ?? 0) + d - c;
    const byBase: Record<string, { label: string; total: number }> = {};
    for (const [a, t] of Object.entries(totals)) {
      const b = baseAccount(a);
      byBase[b] = { label: byBase[b]?.label ?? (a.includes(":") ? r.accounts[b] ?? b : r.accounts[a] ?? a), total: (byBase[b]?.total ?? 0) + t };
    }
    return Object.entries(byBase).sort(([a], [b]) => a.localeCompare(b)).map(([acct, x]) => ({
      acct, label: x.label, total: x.total,
      def: defaultPLCategory(acct) ?? defaultBSCategory(acct, x.total),
      ov: overrideFor(acct, r.overrides),
    }));
  }, [r.months, r.accounts, r.overrides]);
  const shown = accounts.filter((a) => !filter || a.acct.startsWith(filter) || a.label.toLowerCase().includes(filter.toLowerCase())).slice(0, 300);

  return (
    <fieldset disabled={readOnly} className="space-y-6">
      <Section title="Format et modèle sectoriel">
        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <span className="label">Format de présentation</span>
            <div className="space-y-2">
              {FORMATS.map((f) => (
                <label key={f.key} className={`flex cursor-pointer gap-3 rounded-md border p-3 ${r.format === f.key ? "border-brand-500 bg-brand-50" : "border-slate-200"}`}>
                  <input type="radio" checked={r.format === f.key} onChange={() => update((d) => {
                    d.format = f.key;
                    // Sections et titres du rapport propres au format (la charte et les textes saisis sont conservés)
                    const def = defaultReportingReport(f.key);
                    d.report = { ...(d.report ?? def), title: def.title, subtitle: def.subtitle, sections: def.sections, attestation: d.report?.attestation && d.report.attestation !== defaultReportingReport(r.format).attestation ? d.report.attestation : def.attestation };
                  })} />
                  <span><span className="block text-sm font-medium">{f.label}</span><span className="text-xs text-slate-500">{f.description}</span></span>
                </label>
              ))}
            </div>
          </div>
          <div>
            <span className="label">Modèle sectoriel</span>
            <select className="input" value={r.sector} onChange={(e) => update((d) => { d.sector = e.target.value as any; })}>
              {SECTORS.map((x) => <option key={x.key} value={x.key}>{x.label}</option>)}
            </select>
            <p className="mt-2 text-xs text-slate-500">{SECTORS.find((x) => x.key === r.sector)?.description}</p>
            {SECTORS.find((x) => x.key === r.sector)!.inputs.length > 0 && (
              <p className="mt-1 text-xs text-slate-500">Données de gestion à saisir dans l'onglet « Gestion » : {SECTORS.find((x) => x.key === r.sector)!.inputs.map((i) => i.label.toLowerCase()).join(", ")}.</p>
            )}
          </div>
        </div>
      </Section>
      <div className="grid gap-6 xl:grid-cols-2">
        <Section title="Importer les données comptables" hint="Pennylane, ou un FEC de n'importe quel logiciel">
          <div className="space-y-5">
            <label className="flex items-center gap-2 text-sm">
              Premier mois de l'exercice
              <select className="input w-auto" value={r.fiscalStartMonth} onChange={(e) => update((d) => { d.fiscalStartMonth = Number(e.target.value); })}>
                {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
              </select>
            </label>
            <div className="rounded-md border border-slate-200 p-3">
              <div className="mb-2 text-sm font-medium">Pennylane (mois par mois)</div>
              <PennylaneMonthly projectId={projectId} startMonth={r.fiscalStartMonth} update={update} enabled={pennylane} />
            </div>
            <div className="rounded-md border border-slate-200 p-3">
              <div className="mb-2 text-sm font-medium">Fichier des écritures comptables (FEC)</div>
              <label className="btn-ghost cursor-pointer border border-slate-200">
                Choisir un FEC (.txt, .csv)
                <input type="file" accept=".txt,.csv,.tsv" className="hidden" onChange={async (e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (!f) return;
                  setFecMsg("Lecture…");
                  try {
                    const buf = await f.arrayBuffer();
                    let text = new TextDecoder("utf-8", { fatal: false }).decode(buf);
                    if (text.includes("\uFFFD")) text = new TextDecoder("windows-1252").decode(buf);
                    const res = parseFec(text);
                    update((d) => {
                      mergeMonths(d, res.accounts, res.months);
                      d.sources.push({ kind: "fec", label: `${f.name} — ${res.lines} lignes, du ${res.firstDate.replace(/(\d{4})(\d{2})(\d{2})/, "$3/$2/$1")} au ${res.lastDate.replace(/(\d{4})(\d{2})(\d{2})/, "$3/$2/$1")}`, at: new Date().toISOString() });
                    });
                    setFecMsg(`${res.lines} lignes importées sur ${Object.keys(res.months).length} mois.`);
                  } catch (err: any) {
                    setFecMsg(err.message ?? "Fichier illisible");
                  }
                }} />
              </label>
              {fecMsg && <p className="mt-2 text-xs text-slate-600">{fecMsg}</p>}
              <p className="mt-2 text-xs text-slate-500">Le fichier est lu dans votre navigateur ; seuls les totaux mensuels par compte sont enregistrés.</p>
            </div>
          </div>
        </Section>

        <Section title="Données disponibles" action={yms.length > 0 && !readOnly && (
          <button type="button" className="btn-danger text-xs" onClick={() => { if (confirm("Supprimer toutes les données importées ?")) update((d) => { d.months = {}; d.accounts = {}; d.sources = []; }); }}>Tout effacer</button>
        )}>
          {fys.length === 0 ? <p className="text-sm text-slate-500">Aucune donnée importée.</p> : (
            <table className="text-sm">
              <tbody>
                {fys.map((fy) => (
                  <tr key={fy}>
                    <td className="pr-3 font-medium">{fyLabel(fy, r.fiscalStartMonth)}</td>
                    {Array.from({ length: 12 }, (_, i) => {
                      const ym = ymOf(fy, i, r.fiscalStartMonth);
                      const has = !!r.months[ym];
                      return <td key={i} className="p-0.5"><span title={ym} className={`flex h-6 w-6 items-center justify-center rounded text-[10px] ${has ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-400"}`}>{INITIALS[(r.fiscalStartMonth - 1 + i) % 12]}</span></td>;
                    })}
                    <td className="pl-2">
                      {!readOnly && <button type="button" className="text-xs text-slate-400 hover:text-red-600" onClick={() => update((d) => { for (const ym of Object.keys(d.months)) if (fiscalOf(ym, d.fiscalStartMonth).fy === fy) delete d.months[ym]; })}>effacer</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {r.sources.length > 0 && (
            <ul className="mt-4 space-y-1 text-xs text-slate-500">
              {r.sources.slice(-6).reverse().map((s, i) => <li key={i}>{new Date(s.at).toLocaleDateString("fr-FR")} · {s.kind === "fec" ? "FEC" : "Pennylane"} · {s.label}</li>)}
            </ul>
          )}
          <div className="mt-5 border-t border-slate-100 pt-4">
            <label className="label">Budget (prévisionnel du dossier)</label>
            <select className="input" value={r.budgetProjectId ?? ""} onChange={(e) => update((d) => { d.budgetProjectId = e.target.value || null; })}>
              <option value="">Aucun budget</option>
              {forecasts.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
            <p className="mt-1 text-xs text-slate-500">Les mois du prévisionnel (scénario sélectionné) servent de budget mois par mois.</p>
          </div>
        </Section>
      </div>

      <Section title="Mapping des comptes" hint="Classement automatique selon le plan comptable général ; reclassez un compte ou une racine de comptes si besoin">
        {r.overrides.length > 0 && (
          <div className="mb-4 space-y-1">
            <div className="label">Reclassements</div>
            {r.overrides.map((o, i) => (
              <div key={o.id} className="flex items-center gap-2 text-sm">
                <input className="input w-32" value={o.prefix} onChange={(e) => update((d) => { d.overrides[i].prefix = e.target.value; })} placeholder="Racine" />
                <span className="text-slate-400">→</span>
                <select className="input w-80" value={o.category} onChange={(e) => update((d) => { d.overrides[i].category = e.target.value as any; })}>
                  <optgroup label="Compte de résultat">{PL_CATS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</optgroup>
                  <optgroup label="Bilan">{BS_CATS.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}</optgroup>
                </select>
                <RemoveButton onClick={() => update((d) => { d.overrides.splice(i, 1); })} />
              </div>
            ))}
          </div>
        )}
        <div className="mb-2 flex items-center gap-2">
          <input className="input w-64" placeholder="Filtrer (numéro ou libellé)" value={filter} onChange={(e) => setFilter(e.target.value)} />
          {!readOnly && <button type="button" className="btn-ghost text-brand-700" onClick={() => update((d) => { d.overrides.push({ id: uid(), prefix: filter.replace(/\D/g, "") || "6", category: "externalCharges" }); })}>+ Reclassement</button>}
          <span className="ml-auto text-xs text-slate-400">{accounts.length} comptes</span>
        </div>
        <div className="max-h-[420px] overflow-y-auto rounded border border-slate-200">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><tr><th className="px-2 py-1.5 text-left">Compte</th><th className="px-2 text-left">Libellé</th><th className="px-2 text-left">Classement</th><th className="px-2" /></tr></thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.acct} className="border-t border-slate-100">
                  <td className="px-2 py-1 font-mono text-xs">{a.acct}</td>
                  <td className="px-2 py-1 text-slate-600">{a.label}</td>
                  <td className="px-2 py-1">{a.ov ? <span className="text-brand-700">{catLabel(a.ov.category)} <span className="text-xs text-slate-400">(reclassé)</span></span> : <span className="text-slate-600">{catLabel(a.def)}</span>}</td>
                  <td className="px-2 py-1 text-right">
                    {!readOnly && !a.ov && (
                      <button type="button" className="text-xs text-brand-700 hover:underline" onClick={() => update((d) => { d.overrides.push({ id: uid(), prefix: a.acct, category: a.def as any }); })}>reclasser</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </fieldset>
  );
}
