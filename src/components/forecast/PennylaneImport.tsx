"use client";

import { useState } from "react";
import type { MappedBalance } from "@/lib/pennylane";
import { fmtEur } from "@/lib/format";

function defaultPeriod(start: string) {
  const [y, m] = start.split("-").map(Number);
  const end = new Date(Date.UTC(y, m - 1, 0)); // veille du premier mois
  const begin = new Date(Date.UTC(end.getUTCFullYear() - 1, end.getUTCMonth() + 1, 1));
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return { start: iso(begin), end: iso(end) };
}

export interface ImportChoice {
  data: MappedBalance;
  opening: boolean;
  history: boolean;
  prefill: boolean;
  periodLabel: string;
}

export function PennylaneImport({ projectId, enabled, startDate, onImport }: {
  projectId: string;
  enabled: boolean;
  startDate: string;
  onImport: (c: ImportChoice) => void;
}) {
  const [open, setOpen] = useState(false);
  const [period, setPeriod] = useState(defaultPeriod(startDate));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [data, setData] = useState<MappedBalance | null>(null);
  const [opt, setOpt] = useState({ opening: true, history: true, prefill: false });

  if (!enabled) {
    return <span className="text-xs text-slate-400" title="Ajoutez le jeton Pennylane depuis la page du dossier">Pennylane non connecté</span>;
  }

  async function fetchBalance() {
    setBusy(true);
    setErr(null);
    setData(null);
    const res = await fetch("/api/pennylane/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId, periodStart: period.start, periodEnd: period.end }),
    });
    const json = await res.json();
    setBusy(false);
    if (!res.ok) return setErr(json.error ?? "Erreur");
    setData(json);
  }

  function apply() {
    if (!data) return;
    const y = period.end.slice(0, 4);
    onImport({ data, ...opt, periodLabel: `Réel ${y}` });
    setOpen(false);
    setData(null);
  }

  return (
    <div className="relative">
      <button type="button" className="btn-primary" onClick={() => setOpen(!open)}>Repartir de Pennylane</button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-[26rem] space-y-3 rounded-lg border border-slate-200 bg-white p-4 text-sm shadow-xl">
          <div className="font-medium">Balance du dernier exercice clos</div>
          <div className="flex gap-2">
            <input type="date" className="input" value={period.start} onChange={(e) => setPeriod({ ...period, start: e.target.value })} />
            <input type="date" className="input" value={period.end} onChange={(e) => setPeriod({ ...period, end: e.target.value })} />
          </div>
          <button type="button" className="btn-ghost border border-slate-200" disabled={busy} onClick={fetchBalance}>
            {busy ? "Lecture de la balance…" : "Lire la balance"}
          </button>
          {err && <p className="rounded bg-red-50 p-2 text-xs text-red-700">{err}</p>}
          {data && (
            <div className="space-y-2 rounded-md bg-slate-50 p-3">
              <p className="text-xs text-slate-600">
                {data.accountsCount} comptes · CA {fmtEur(data.history.revenue)} · capitaux propres {fmtEur(data.equityInBooks)}
                {data.existingLoans > 0 && <> · emprunts {fmtEur(data.existingLoans)} (à saisir en « Existant » avec taux et durée restante)</>}
              </p>
              <label className="flex gap-2"><input type="checkbox" checked={opt.opening} onChange={(e) => setOpt({ ...opt, opening: e.target.checked })} />Bilan d'ouverture</label>
              <label className="flex gap-2"><input type="checkbox" checked={opt.history} onChange={(e) => setOpt({ ...opt, history: e.target.checked })} />Compte de résultat réel en colonne de comparaison</label>
              <label className="flex gap-2">
                <input type="checkbox" checked={opt.prefill} onChange={(e) => setOpt({ ...opt, prefill: e.target.checked })} />
                <span>Pré-remplir les hypothèses ({data.suggested.revenues.length} lignes de CA, {data.suggested.expenses.length} charges, masse salariale, taxes) — <b>remplace</b> la saisie actuelle</span>
              </label>
              <button type="button" className="btn-primary" onClick={apply}>Appliquer</button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
