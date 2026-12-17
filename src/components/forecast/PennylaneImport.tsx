"use client";

import { useState } from "react";
import type { OpeningBalance } from "@/lib/forecast/types";
import { fmtEur } from "@/lib/format";

function defaultPeriod(start: string) {
  const [y, m] = start.split("-").map(Number);
  const end = new Date(Date.UTC(y, m - 1, 0)); // veille du premier mois
  const begin = new Date(Date.UTC(end.getUTCFullYear() - 1, end.getUTCMonth() + 1, 1));
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  return { start: iso(begin), end: iso(end) };
}

export function PennylaneImport({ projectId, enabled, startDate, onImport }: {
  projectId: string;
  enabled: boolean;
  startDate: string;
  onImport: (o: Partial<OpeningBalance>) => void;
}) {
  const [open, setOpen] = useState(false);
  const p = defaultPeriod(startDate);
  const [period, setPeriod] = useState(p);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  if (!enabled) {
    return <span className="text-xs text-slate-400" title="Ajoutez le jeton Pennylane depuis la page du dossier">Pennylane non connecté</span>;
  }

  async function run() {
    setBusy(true);
    setMsg(null);
    const res = await fetch("/api/pennylane/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ projectId, periodStart: period.start, periodEnd: period.end }),
    });
    const json = await res.json();
    setBusy(false);
    if (!res.ok) return setMsg(json.error ?? "Erreur");
    onImport(json.opening);
    setMsg(
      `${json.accountsCount} comptes importés. Capitaux propres comptables : ${fmtEur(json.equityInBooks)}.` +
        (json.existingLoans > 0 ? ` Emprunts au bilan : ${fmtEur(json.existingLoans)} — à saisir en « Existant » avec taux et durée restante.` : ""),
    );
  }

  return (
    <div className="relative">
      <button type="button" className="btn-ghost text-brand-700" onClick={() => setOpen(!open)}>Importer de Pennylane</button>
      {open && (
        <div className="absolute right-0 z-20 mt-1 w-80 space-y-3 rounded-lg border border-slate-200 bg-white p-4 text-sm shadow-lg">
          <div className="font-medium">Balance de l'exercice clos</div>
          <div className="flex gap-2">
            <input type="date" className="input" value={period.start} onChange={(e) => setPeriod({ ...period, start: e.target.value })} />
            <input type="date" className="input" value={period.end} onChange={(e) => setPeriod({ ...period, end: e.target.value })} />
          </div>
          <button type="button" className="btn-primary" disabled={busy} onClick={run}>{busy ? "Import…" : "Importer"}</button>
          {msg && <p className="text-xs text-slate-600">{msg}</p>}
        </div>
      )}
    </div>
  );
}
