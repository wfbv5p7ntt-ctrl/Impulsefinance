import type { MonthData, PL } from "@/lib/reporting/types";
import { fyLabel, ymOf } from "@/lib/reporting/engine";

const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const k = (v: number) => `${nf.format(v / 1000)} k€`;
const PALETTE = ["#94a3b8", "#60a5fa", "#2449b0", "#0f9d76", "#7c3aed"];
const MONTH_INITIALS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

function frame(min: number, max: number, T: number, B: number) {
  const lo = Math.min(0, min), hi = Math.max(0, max);
  return (v: number) => T + ((hi - v) * (B - T)) / (hi - lo || 1);
}

/** CA cumulé par mois d'exercice : une courbe par exercice + budget en pointillé */
export function CumulativeChart({ months, startMonth, budget, budgetFy, get = (p) => p.revenue, title = "CA" }: {
  months: MonthData[]; startMonth: number; budget?: Record<string, { pl: PL }> | null; budgetFy?: number; get?: (p: PL) => number; title?: string;
}) {
  const W = 900, H = 260, L = 64, R = 12, T = 28, B = H - 26;
  const fys = [...new Set(months.map((m) => m.fy))].sort().slice(-4);
  const series = fys.map((fy, i) => {
    let s = 0;
    const pts = months.filter((m) => m.fy === fy).sort((a, b) => a.idx - b.idx).map((m) => { s += get(m.pl); return { idx: m.idx, v: s }; });
    return { name: fyLabel(fy, startMonth), color: PALETTE[(PALETTE.length - fys.length + i) % PALETTE.length], pts, dash: false };
  });
  if (budget && budgetFy !== undefined) {
    let s = 0;
    const pts = Array.from({ length: 12 }, (_, idx) => { const b = budget[ymOf(budgetFy, idx, startMonth)]; s += b ? get(b.pl) : 0; return b ? { idx, v: s } : null; }).filter(Boolean) as { idx: number; v: number }[];
    if (pts.length) series.push({ name: `Budget ${fyLabel(budgetFy, startMonth)}`, color: "#d97706", pts, dash: true });
  }
  const all = series.flatMap((s) => s.pts.map((p) => p.v));
  const y = frame(Math.min(0, ...all), Math.max(1, ...all), T, B);
  const x = (i: number) => L + (i * (W - L - R)) / 11;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`${title} cumulé`}>
      {[Math.max(1, ...all), Math.max(1, ...all) / 2, 0].map((t, i) => (
        <g key={i}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="#e2e8f0" /><text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#64748b">{k(t)}</text></g>
      ))}
      {series.map((s) => (
        <path key={s.name} d={s.pts.map((p, i) => `${i ? "L" : "M"}${x(p.idx)},${y(p.v)}`).join(" ")} fill="none" stroke={s.color} strokeWidth={s.dash ? 2 : 2.4} strokeDasharray={s.dash ? "6 4" : undefined} />
      ))}
      {Array.from({ length: 12 }, (_, i) => <text key={i} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#64748b">{MONTH_INITIALS[(startMonth - 1 + i) % 12]}</text>)}
      <g fontSize="11" fill="#64748b">
        {series.map((s, i) => (
          <g key={s.name}>
            <line x1={L + i * 130} x2={L + i * 130 + 16} y1={10} y2={10} stroke={s.color} strokeWidth="2.4" strokeDasharray={s.dash ? "6 4" : undefined} />
            <text x={L + i * 130 + 20} y={14}>{s.name}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}

/** Barres mensuelles (mois N et N-1) */
export function MonthlyBars({ months, current: ref, get, startMonth, budget }: { months: MonthData[]; current: MonthData; get: (p: PL) => number; startMonth: number; budget?: Record<string, { pl: PL }> | null }) {
  const W = 900, H = 240, L = 64, R = 12, T = 26, B = H - 26;
  const cur = Array.from({ length: 12 }, (_, i) => months.find((m) => m.fy === ref.fy && m.idx === i));
  const prev = Array.from({ length: 12 }, (_, i) => months.find((m) => m.fy === ref.fy - 1 && m.idx === i));
  const bud = Array.from({ length: 12 }, (_, i) => budget?.[ymOf(ref.fy, i, startMonth)]);
  const vals = [...cur, ...prev].map((m) => (m ? get(m.pl) : 0)).concat(bud.map((b) => (b ? get(b.pl) : 0)));
  const y = frame(Math.min(0, ...vals), Math.max(1, ...vals), T, B);
  const g = (W - L - R) / 12;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Évolution mensuelle">
      {[Math.max(1, ...vals), 0, Math.min(0, ...vals)].filter((v, i, a) => a.indexOf(v) === i).map((t, i) => (
        <g key={i}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#94a3b8" : "#e2e8f0"} /><text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#64748b">{k(t)}</text></g>
      ))}
      {Array.from({ length: 12 }, (_, i) => {
        const cx = L + g * i + g / 2;
        const bw = g * 0.32;
        const p = prev[i] ? get(prev[i]!.pl) : null;
        const c = cur[i] ? get(cur[i]!.pl) : null;
        const b = bud[i] ? get(bud[i]!.pl) : null;
        return (
          <g key={i}>
            {p !== null && <rect x={cx - bw - 1} width={bw} y={Math.min(y(p), y(0))} height={Math.abs(y(p) - y(0))} fill="#cbd5e1" />}
            {c !== null && <rect x={cx + 1} width={bw} y={Math.min(y(c), y(0))} height={Math.abs(y(c) - y(0))} fill={i === ref.idx ? "#d97706" : "#2449b0"} />}
            {b !== null && <line x1={cx - bw - 3} x2={cx + bw + 3} y1={y(b)} y2={y(b)} stroke="#d97706" strokeWidth="2" strokeDasharray="3 2" />}
            <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fill="#64748b">{MONTH_INITIALS[(startMonth - 1 + i) % 12]}</text>
          </g>
        );
      })}
      <g fontSize="11" fill="#64748b">
        <rect x={L} y={4} width="10" height="10" fill="#cbd5e1" /><text x={L + 14} y={13}>{fyLabel(ref.fy - 1, startMonth)}</text>
        <rect x={L + 90} y={4} width="10" height="10" fill="#2449b0" /><text x={L + 104} y={13}>{fyLabel(ref.fy, startMonth)}</text>
        {budget && <><line x1={L + 180} x2={L + 196} y1={9} y2={9} stroke="#d97706" strokeWidth="2" strokeDasharray="3 2" /><text x={L + 200} y={13}>Budget</text></>}
      </g>
    </svg>
  );
}

/** Trésorerie de fin de mois et BFR */
export function BalanceLines({ months, series }: { months: MonthData[]; series: { name: string; color: string; get: (m: MonthData) => number; dash?: boolean; width?: number }[] }) {
  const W = 900, H = 240, L = 64, R = 12, T = 26, B = H - 26;
  const all = series.flatMap((s) => months.map(s.get)).filter(Number.isFinite);
  const y = frame(Math.min(0, ...all), Math.max(1, ...all), T, B);
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, months.length - 1);
  // Les valeurs non finies (mois sans donnée) interrompent la courbe
  const path = (get: (m: MonthData) => number) => {
    let pen = false;
    return months.map((m, i) => {
      const v = get(m);
      if (!Number.isFinite(v)) { pen = false; return ""; }
      const cmd = `${pen ? "L" : "M"}${x(i)},${y(v)}`;
      pen = true;
      return cmd;
    }).join(" ");
  };
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Évolution">
      {[Math.max(1, ...all), 0, Math.min(0, ...all)].filter((v, i, a) => a.indexOf(v) === i).map((t, i) => (
        <g key={i}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#94a3b8" : "#e2e8f0"} /><text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#64748b">{k(t)}</text></g>
      ))}
      {series.map((s) => (
        <path key={s.name} d={path(s.get)} fill="none" stroke={s.color} strokeWidth={s.width ?? 2} strokeDasharray={s.dash ? "6 4" : undefined} />
      ))}
      {months.map((m, i) => (months.length <= 12 || m.idx === 0) && (
        <text key={m.ym} x={x(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="#64748b">{months.length <= 12 ? MONTH_INITIALS[Number(m.ym.slice(5)) - 1] : m.ym.slice(0, 4)}</text>
      ))}
      <g fontSize="11" fill="#64748b">
        {series.map((s, i) => (
          <g key={s.name}>
            <line x1={L + i * 160} x2={L + i * 160 + 16} y1={10} y2={10} stroke={s.color} strokeWidth="2" strokeDasharray={s.dash ? "6 4" : undefined} />
            <text x={L + i * 160 + 20} y={14}>{s.name}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}

/** Barres horizontales : top clients ou fournisseurs */
export function TopBars({ list, total, color = "#2449b0" }: { list: { name: string; amount: number }[]; total: number; color?: string }) {
  const W = 900, rowH = 26, L = 260, R = 120;
  const H = list.length * rowH + 8;
  const max = Math.max(1, ...list.map((x) => x.amount));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Classement">
      {list.map((x, i) => (
        <g key={x.name + i}>
          <text x={L - 10} y={i * rowH + 17} textAnchor="end" fontSize="12" fill="#1e293b">{x.name.length > 34 ? x.name.slice(0, 33) + "…" : x.name}</text>
          <rect x={L} y={i * rowH + 5} width={((W - L - R) * x.amount) / max} height={rowH - 10} rx="3" fill={color} />
          <text x={L + ((W - L - R) * x.amount) / max + 6} y={i * rowH + 17} fontSize="11" fill="#334155">{k(x.amount)} · {total ? Math.round((x.amount / total) * 100) : 0} %</text>
        </g>
      ))}
    </svg>
  );
}
