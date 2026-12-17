import type { MethodResult } from "@/lib/valuation/types";

const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** Barres horizontales des méthodes, fourchette des méthodes retenues et valeur arrêtée. */
export function ValuationChart({ methods, included, low, high, retained, color = "#2449b0" }: {
  methods: MethodResult[];
  included: Set<string>;
  low: number;
  high: number;
  retained: number;
  color?: string;
}) {
  const rows = methods;
  const W = 900, L = 280, R = 70, rowH = 30, T = 24;
  const H = T + rows.length * rowH + 30;
  const max = Math.max(1, ...rows.map((m) => m.value), retained) * 1.08;
  const min = Math.min(0, ...rows.map((m) => m.value));
  const x = (v: number) => L + ((v - min) * (W - L - R)) / (max - min);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Comparaison des méthodes">
      {included.size > 0 && <rect x={x(low)} y={T - 10} width={Math.max(2, x(high) - x(low))} height={rows.length * rowH + 14} fill={color} opacity="0.07" />}
      {rows.map((m, i) => {
        const on = included.has(m.key);
        const y = T + i * rowH;
        return (
          <g key={m.key}>
            <text x={L - 10} y={y + rowH / 2} textAnchor="end" fontSize="12" fill={on ? "#1e293b" : "#94a3b8"}>{m.label.length > 40 ? m.label.slice(0, 39) + "…" : m.label}</text>
            <rect x={Math.min(x(0), x(m.value))} y={y + 6} width={Math.abs(x(m.value) - x(0))} height={rowH - 12} rx="3" fill={on ? color : "#cbd5e1"} />
            <text x={x(Math.max(0, m.value)) + 6} y={y + rowH / 2 + 4} fontSize="11" fill={on ? "#334155" : "#94a3b8"}>{nf.format(m.value / 1000)} k€</text>
          </g>
        );
      })}
      <line x1={x(retained)} x2={x(retained)} y1={T - 14} y2={T + rows.length * rowH + 4} stroke="#d97706" strokeWidth="2.5" />
      <text x={x(retained)} y={H - 6} textAnchor="middle" fontSize="12" fontWeight="600" fill="#b45309">Valeur retenue {nf.format(retained / 1000)} k€</text>
    </svg>
  );
}
