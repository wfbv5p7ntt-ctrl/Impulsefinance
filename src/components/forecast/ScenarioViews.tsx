import type { ForecastResult, ScenarioKey } from "@/lib/forecast/types";
import { SCENARIO_LABELS, SCENARIO_ROWS } from "@/lib/forecast/scenarios";
import { fmtPct } from "@/lib/format";
import { fmtUnit, type Unit } from "./FinTable";

const KEYS: ScenarioKey[] = ["pessimiste", "central", "optimiste"];
const COLORS: Record<ScenarioKey, string> = { pessimiste: "#d64545", central: "#2449b0", optimiste: "#0f9d76" };

export function ScenarioTable({ all, unit = "keur", compact }: { all: Record<ScenarioKey, ForecastResult>; unit?: Unit; compact?: boolean }) {
  const years = all.central.years;
  const cell = compact ? "!px-1.5 !py-[3px] text-[10px]" : "";
  return (
    <div className={compact ? "" : "overflow-x-auto"}>
      <table className={`table-fin ${compact ? "w-full text-[10px]" : ""}`}>
        <thead>
          <tr>
            <th className={cell} />
            {years.map((y) => <th key={y.index} colSpan={3} className={`${cell} !text-center`}>{y.label.replace("Exercice ", "")}</th>)}
          </tr>
          <tr>
            <th className={`${cell} ${compact ? "min-w-[110px]" : "min-w-[220px]"}`}>{unit === "keur" ? "en k€" : "en €"}</th>
            {years.flatMap((y) => KEYS.map((k) => (
              <th key={`${y.index}${k}`} className={cell} style={{ color: COLORS[k] }}>{compact ? SCENARIO_LABELS[k].slice(0, 4) + "." : SCENARIO_LABELS[k]}</th>
            )))}
          </tr>
        </thead>
        <tbody>
          {SCENARIO_ROWS.map((r) => (
            <tr key={r.label}>
              <td className={cell}>{r.label}</td>
              {years.flatMap((y) => KEYS.map((k) => {
                const v = r.get(all[k], y.index) as number;
                return (
                  <td key={`${y.index}${k}`} className={`${cell} ${k === "central" ? "bg-slate-50 font-medium" : ""} ${v < -0.5 && r.kind !== "pct" ? "text-red-600" : ""}`}>
                    {r.kind === "pct" ? fmtPct(v) : fmtUnit(v, unit)}
                  </td>
                );
              }))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function ScenarioCashChart({ all }: { all: Record<ScenarioKey, ForecastResult> }) {
  const W = 900, H = 240, L = 64, R = 12, T = 24, B = 28;
  const months = all.central.months;
  const vals = KEYS.flatMap((k) => all[k].months.map((m) => m.cashEnd));
  const lo = Math.min(0, ...vals), hi = Math.max(0, ...vals);
  const y = (v: number) => T + ((hi - v) * (H - T - B)) / (hi - lo || 1);
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, months.length - 1);
  const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Trésorerie par scénario">
      {[hi, (hi + lo) / 2, lo].map((t, i) => (
        <g key={i}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e2e8f0" />
          <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#64748b">{nf.format(t / 1000)} k€</text>
        </g>
      ))}
      <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} stroke="#94a3b8" />
      {KEYS.map((k) => (
        <path key={k} d={all[k].months.map((m, i) => `${i ? "L" : "M"}${x(i)},${y(m.cashEnd)}`).join(" ")} fill="none" stroke={COLORS[k]} strokeWidth={k === "central" ? 2.4 : 1.6} strokeDasharray={k === "central" ? undefined : "5 3"} />
      ))}
      {months.map((m, i) => i % 12 === 0 && <text key={i} x={x(i)} y={H - 8} fontSize="11" fill="#64748b">{m.label}</text>)}
      <g fontSize="11" fill="#64748b">
        {KEYS.map((k, i) => (
          <g key={k}>
            <line x1={L + i * 120} x2={L + i * 120 + 16} y1={8} y2={8} stroke={COLORS[k]} strokeWidth="2" strokeDasharray={k === "central" ? undefined : "5 3"} />
            <text x={L + i * 120 + 20} y={12}>{SCENARIO_LABELS[k]}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}

export function ScenarioAssumptions({ input, compact }: { input: { scenarios: { pessimiste: any; optimiste: any } }; compact?: boolean }) {
  const rows: [string, string, (n: number) => string][] = [
    ["revenuePct", "Chiffre d'affaires", (n) => `${n > 0 ? "+" : ""}${n} %`],
    ["variableCostPts", "Taux de coût variable", (n) => `${n > 0 ? "+" : ""}${n} pt`],
    ["expensesPct", "Charges externes fixes", (n) => `${n > 0 ? "+" : ""}${n} %`],
    ["staffPct", "Masse salariale", (n) => `${n > 0 ? "+" : ""}${n} %`],
    ["clientDaysDelta", "Délai d'encaissement clients", (n) => `${n > 0 ? "+" : ""}${n} j`],
  ];
  const c = compact ? "px-2 py-1 text-[11px]" : "px-3 py-1.5 text-sm";
  return (
    <table className="w-full border-collapse">
      <thead><tr>
        <th className={`${c} border-b border-slate-300 text-left font-medium text-slate-600`}>Écart par rapport au scénario central</th>
        <th className={`${c} border-b border-slate-300 text-right font-medium`} style={{ color: COLORS.pessimiste }}>Pessimiste</th>
        <th className={`${c} border-b border-slate-300 text-right font-medium`} style={{ color: COLORS.optimiste }}>Optimiste</th>
      </tr></thead>
      <tbody>
        {rows.map(([k, l, f]) => (
          <tr key={k}>
            <td className={`${c} border-b border-slate-100`}>{l}</td>
            <td className={`${c} border-b border-slate-100 text-right tabular-nums`}>{f(input.scenarios.pessimiste[k])}</td>
            <td className={`${c} border-b border-slate-100 text-right tabular-nums`}>{f(input.scenarios.optimiste[k])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
