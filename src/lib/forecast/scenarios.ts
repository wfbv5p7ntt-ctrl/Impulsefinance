import type { ForecastInput, ForecastResult, ScenarioKey } from "./types";
import { computeForecast } from "./engine";

export const SCENARIO_LABELS: Record<ScenarioKey, string> = {
  pessimiste: "Pessimiste",
  central: "Central",
  optimiste: "Optimiste",
};

/** Hypothèses du scénario demandé : les écarts s'appliquent à toutes les lignes et à tous les exercices. */
export function applyScenario(input: ForecastInput, key: ScenarioKey): ForecastInput {
  if (key === "central") return input;
  const a = input.scenarios[key];
  const k = 1 + a.revenuePct / 100;
  const d: ForecastInput = structuredClone(input);
  for (const r of d.revenues) {
    // Les lignes en % d'une autre ligne suivent automatiquement leur référence
    if (r.mode === "croissance") r.year1Amount *= k;
    else if (r.mode === "manuel") r.amounts = r.amounts.map((x) => x * k);
    else if (r.mode === "volume_prix") r.volumes = r.volumes.map((x) => x * k);
    if (r.costRate > 0) r.costRate = Math.max(0, r.costRate + a.variableCostPts);
    if (r.clientDays !== null) r.clientDays = Math.max(0, r.clientDays + a.clientDaysDelta);
  }
  for (const e of d.expenses) if (e.mode === "fixe") e.annualAmount *= 1 + a.expensesPct / 100;
  for (const s of d.staff) s.grossAnnual *= 1 + a.staffPct / 100;
  d.wc.clientDays = Math.max(0, d.wc.clientDays + a.clientDaysDelta);
  return d;
}

export function computeAllScenarios(input: ForecastInput): Record<ScenarioKey, ForecastResult> {
  return {
    pessimiste: computeForecast(applyScenario(input, "pessimiste")),
    central: computeForecast(applyScenario(input, "central")),
    optimiste: computeForecast(applyScenario(input, "optimiste")),
  };
}

export interface ScenarioRow {
  label: string;
  kind?: "pct" | "month";
  get: (r: ForecastResult, y: number) => number | string;
}

export const SCENARIO_ROWS: ScenarioRow[] = [
  { label: "Chiffre d'affaires", get: (r, y) => r.years[y].revenue },
  { label: "EBE", get: (r, y) => r.years[y].ebitda },
  { label: "Marge d'EBE", kind: "pct", get: (r, y) => r.years[y].ratios.ebitdaMargin },
  { label: "Résultat net", get: (r, y) => r.years[y].netResult },
  { label: "Capacité d'autofinancement", get: (r, y) => r.years[y].caf },
  { label: "Trésorerie de clôture", get: (r, y) => r.years[y].balance.cash },
  { label: "Trésorerie minimale de l'exercice", get: (r, y) => Math.min(...r.months.slice(y * 12, y * 12 + 12).map((m) => m.cashEnd)) },
];
