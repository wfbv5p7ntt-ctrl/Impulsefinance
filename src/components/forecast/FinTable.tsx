import type { StatementRow } from "@/lib/forecast/statements";
import { fmtPct } from "@/lib/format";

const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export type Unit = "eur" | "keur";

export function fmtUnit(v: number, unit: Unit) {
  if (unit === "keur") return Math.abs(v) < 50 ? "–" : nf1.format(v / 1000);
  return Math.abs(v) < 0.5 ? "–" : nf0.format(Math.round(v));
}

export function FinTable<T>({ columns, rows, data, unit = "eur", variations = false, realCols = 0, compact = false }: {
  columns: string[];
  rows: StatementRow<T>[];
  data: T[];
  unit?: Unit;
  variations?: boolean;
  /** Nombre de colonnes « réel » en tête (affichées en grisé) */
  realCols?: number;
  compact?: boolean;
}) {
  // En mode compact (rapport), les variations ne portent que sur les années prévisionnelles
  const varStart = compact ? realCols : 0;
  const varPairs = variations ? data.slice(varStart + 1).map((_, i) => [varStart + i, varStart + i + 1] as const) : [];
  const cell = compact ? "!px-1.5 !py-[3px] text-[10px]" : "";
  return (
    <div className={compact ? "" : "overflow-x-auto"}>
      <table className={`table-fin ${compact ? "w-full text-[10px]" : ""}`}>
        <thead>
          <tr>
            <th className={`${compact ? "min-w-[120px]" : "min-w-[220px]"} ${cell}`}>{unit === "keur" ? "en k€" : "en €"}</th>
            {columns.map((c, i) => <th key={c + i} className={`${cell} ${i < realCols ? "italic text-slate-400" : ""}`}>{c}</th>)}
            {varPairs.map(([a, b]) => <th key={`v${a}`} className={`${cell} bg-brand-50 text-brand-700`}>{compact ? `Δ ${columns[b]}` : `Var. ${columns[a]}→${columns[b]}`}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.filter((r) => !r.hideIfZero || data.some((d) => Math.abs(r.get(d)) > 0.5)).map((r, i) => r.kind === "section" ? (
            <tr key={i} className="section"><td className={cell} colSpan={columns.length + varPairs.length + 1}>{r.label}</td></tr>
          ) : (
            <tr key={i} className={r.kind === "total" ? "total" : ""}>
              <td className={`${cell} ${r.kind === "total" ? "" : r.kind === "sub" ? "pl-8 text-slate-500" : "pl-5"}`}>{r.label}</td>
              {data.map((d, j) => {
                const raw = r.get(d);
                const v = r.neg ? -raw : raw;
                return (
                  <td key={j} className={`${cell} ${j < realCols ? "italic text-slate-400" : v < -0.5 && r.kind !== "pct" ? "text-red-600" : ""}`}>
                    {r.kind === "pct" ? fmtPct(raw) : r.kind === "num" ? nf1.format(raw) : fmtUnit(v, unit)}
                  </td>
                );
              })}
              {varPairs.map(([a, b]) => {
                const d = (r.neg ? -1 : 1) * (r.get(data[b]) - r.get(data[a]));
                const good = d >= 0;
                return (
                  <td key={`v${a}`} className={`${cell} bg-brand-50/40 ${Math.abs(d) < 1e-9 ? "" : good ? "text-emerald-700" : "text-red-600"}`}>
                    {r.kind === "pct"
                      ? `${d >= 0 ? "+" : ""}${nf1.format(d * 100)} pt`
                      : r.kind === "num"
                        ? `${d >= 0 ? "+" : ""}${nf1.format(d)}`
                        : `${d > 0 ? "+" : ""}${fmtUnit(d, unit)}`}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
