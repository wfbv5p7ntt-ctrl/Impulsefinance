import type { ForecastResult, MonthRow, YearSummary } from "@/lib/forecast/types";

const nfK = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const k = (v: number) => `${nfK.format(v / 1000)} k€`;
const BRAND = "#2449b0";
const BRAND_LIGHT = "#9fb6ee";
const POS = "#0f9d76";
const NEG = "#d64545";
const GRID = "#e2e8f0";
const TEXT = "#64748b";

function scale(min: number, max: number, top: number, bottom: number) {
  const lo = Math.min(0, min);
  const hi = Math.max(0, max);
  const span = hi - lo || 1;
  return (v: number) => top + ((hi - v) * (bottom - top)) / span;
}

function Axis({ y, values, x0, x1 }: { y: (v: number) => number; values: number[]; x0: number; x1: number }) {
  return (
    <>
      {values.map((t, i) => (
        <g key={i}>
          <line x1={x0} x2={x1} y1={y(t)} y2={y(t)} stroke={t === 0 ? "#94a3b8" : GRID} />
          <text x={x0 - 6} y={y(t) + 4} textAnchor="end" fontSize="11" fill={TEXT}>{k(t)}</text>
        </g>
      ))}
    </>
  );
}

const ticks = (min: number, max: number) => {
  const lo = Math.min(0, min), hi = Math.max(0, max);
  return [hi, (hi + lo) / 2, lo].filter((v, i, a) => a.indexOf(v) === i);
};

export function ChartCard({ title, children, note }: { title: string; children: React.ReactNode; note?: string }) {
  return (
    <figure className="card break-inside-avoid p-4">
      <figcaption className="mb-2 text-sm font-medium text-slate-800">{title}</figcaption>
      {children}
      {note && <p className="mt-1 text-xs text-slate-500">{note}</p>}
    </figure>
  );
}

export function CashChart({ months }: { months: MonthRow[] }) {
  const W = 900, H = 240, L = 64, R = 12, T = 12, B = 28;
  const vals = months.map((m) => m.cashEnd);
  const flows = months.map((m) => m.netCashFlow);
  const y = scale(Math.min(...vals, ...flows), Math.max(...vals, ...flows), T, H - B);
  const step = (W - L - R) / Math.max(1, months.length);
  const x = (i: number) => L + step * i + step / 2;
  const path = vals.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Trésorerie">
      <Axis y={y} values={ticks(Math.min(...vals, ...flows), Math.max(...vals, ...flows))} x0={L} x1={W - R} />
      {flows.map((f, i) => (
        <rect key={i} x={x(i) - step * 0.3} width={step * 0.6} y={Math.min(y(f), y(0))} height={Math.abs(y(f) - y(0))} fill={f >= 0 ? BRAND_LIGHT : "#f3b3b3"} />
      ))}
      <path d={path} fill="none" stroke={BRAND} strokeWidth="2.2" />
      {months.map((m, i) => i % 12 === 0 && <text key={i} x={x(i)} y={H - 8} fontSize="11" fill={TEXT}>{m.label}</text>)}
      <g fontSize="11" fill={TEXT}>
        <rect x={W - 260} y={4} width="10" height="10" fill={BRAND_LIGHT} /><text x={W - 245} y={13}>Flux net du mois</text>
        <line x1={W - 140} x2={W - 124} y1={9} y2={9} stroke={BRAND} strokeWidth="2.2" /><text x={W - 118} y={13}>Trésorerie de clôture</text>
      </g>
    </svg>
  );
}

export function RevenueEbitdaChart({ years }: { years: YearSummary[] }) {
  const W = 600, H = 240, L = 64, R = 40, T = 16, B = 28;
  const max = Math.max(...years.map((y) => Math.max(y.revenue, y.ebitda)));
  const min = Math.min(...years.map((y) => Math.min(0, y.ebitda)));
  const y = scale(min, max, T, H - B);
  const g = (W - L - R) / years.length;
  const bw = Math.min(46, g / 3);
  const mMax = Math.max(0.01, ...years.map((v) => v.ratios.ebitdaMargin));
  const ym = (v: number) => T + (1 - v / (mMax * 1.2)) * (H - B - T);
  const line = years.map((v, i) => `${i ? "L" : "M"}${L + g * i + g / 2},${ym(v.ratios.ebitdaMargin)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="CA et EBE">
      <Axis y={y} values={ticks(min, max)} x0={L} x1={W - R} />
      {years.map((v, i) => {
        const cx = L + g * i + g / 2;
        return (
          <g key={i}>
            <rect x={cx - bw - 2} width={bw} y={y(v.revenue)} height={y(0) - y(v.revenue)} fill={BRAND} rx="2" />
            <rect x={cx + 2} width={bw} y={Math.min(y(v.ebitda), y(0))} height={Math.abs(y(0) - y(v.ebitda))} fill={v.ebitda >= 0 ? POS : NEG} rx="2" />
            <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fill={TEXT}>{v.label.replace("Exercice ", "")}</text>
            <text x={cx + 30} y={ym(v.ratios.ebitdaMargin) - 6} fontSize="11" fill="#b45309">{(v.ratios.ebitdaMargin * 100).toFixed(1).replace(".", ",")} %</text>
          </g>
        );
      })}
      <path d={line} fill="none" stroke="#d97706" strokeWidth="2" strokeDasharray="4 3" />
      <g fontSize="11" fill={TEXT}>
        <rect x={L} y={0} width="10" height="10" fill={BRAND} /><text x={L + 14} y={9}>Chiffre d'affaires</text>
        <rect x={L + 120} y={0} width="10" height="10" fill={POS} /><text x={L + 134} y={9}>EBE</text>
        <line x1={L + 172} x2={L + 188} y1={5} y2={5} stroke="#d97706" strokeWidth="2" strokeDasharray="4 3" /><text x={L + 192} y={9}>Marge d'EBE</text>
      </g>
    </svg>
  );
}

/** Cascade : chaque barre part du cumul précédent ; les barres « total » partent de zéro. */
export function Waterfall({ steps, width = 900 }: { steps: { label: string; value: number; total?: boolean }[]; width?: number }) {
  const W = width, H = width < 800 ? 300 : 260, L = 64, R = 12, T = 16, B = 44;
  let run = 0;
  const bars = steps.map((s) => {
    const from = s.total ? 0 : run;
    const to = s.total ? s.value : run + s.value;
    run = to;
    return { ...s, from, to };
  });
  const all = bars.flatMap((b) => [b.from, b.to]);
  const y = scale(Math.min(...all), Math.max(...all), T, H - B);
  const g = (W - L - R) / bars.length;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Cascade">
      <Axis y={y} values={ticks(Math.min(...all), Math.max(...all))} x0={L} x1={W - R} />
      {bars.map((b, i) => {
        const x = L + g * i + g * 0.15;
        const color = b.total ? BRAND : b.value >= 0 ? POS : NEG;
        return (
          <g key={i}>
            <rect x={x} width={g * 0.7} y={Math.min(y(b.from), y(b.to))} height={Math.max(1, Math.abs(y(b.from) - y(b.to)))} fill={color} rx="2" />
            <text x={x + g * 0.35} y={Math.min(y(b.from), y(b.to)) - 4} textAnchor="middle" fontSize="10" fill="#334155">
              {b.total ? "" : b.value >= 0 ? "+" : ""}{nfK.format(b.value / 1000)}
            </text>
            <text x={x + g * 0.35} y={H - 26} textAnchor="middle" fontSize="10" fill={TEXT}>
              {b.label.length > 14 ? b.label.slice(0, 13) + "…" : b.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function resultWaterfall(y: YearSummary) {
  return [
    { label: "Chiffre d'affaires", value: y.revenue, total: true },
    { label: "Coûts variables", value: -y.consumption },
    { label: "Charges externes", value: -y.externalCharges },
    { label: "Impôts et taxes", value: -y.taxes },
    { label: "Personnel", value: -(y.salaries + y.socialCharges) },
    { label: "EBE", value: y.ebitda, total: true },
    { label: "Amortissements", value: -y.depreciation },
    { label: "Financier", value: -y.interest },
    { label: "Exceptionnel", value: y.exceptionalResult },
    { label: "IS", value: -y.incomeTax },
    { label: "Résultat net", value: y.netResult, total: true },
  ];
}

export function ebitdaBridge(a: YearSummary, b: YearSummary) {
  return [
    { label: `EBE ${a.label.replace("Exercice ", "")}`, value: a.ebitda, total: true },
    { label: "Chiffre d'affaires", value: b.revenue - a.revenue },
    { label: "Coûts variables", value: -(b.consumption - a.consumption) },
    { label: "Charges externes", value: -(b.externalCharges - a.externalCharges) },
    { label: "Impôts et taxes", value: -(b.taxes - a.taxes) },
    { label: "Personnel", value: -(b.salaries + b.socialCharges - a.salaries - a.socialCharges) },
    { label: `EBE ${b.label.replace("Exercice ", "")}`, value: b.ebitda, total: true },
  ];
}

export function WcnChart({ months }: { months: MonthRow[] }) {
  const W = 900, H = 220, L = 64, R = 12, T = 20, B = 28;
  const series = [
    { name: "BFR", color: BRAND, w: 2.4, get: (m: MonthRow) => m.balance.inventory + m.balance.receivables + m.balance.vatCredit + m.balance.incomeTaxReceivable - m.balance.payables - m.balance.socialDebts - m.balance.vatDue - m.balance.incomeTaxDue },
    { name: "Créances clients", color: POS, w: 1.4, get: (m: MonthRow) => m.balance.receivables },
    { name: "Stocks", color: "#7c3aed", w: 1.4, get: (m: MonthRow) => m.balance.inventory },
    { name: "Dettes d'exploitation", color: NEG, w: 1.4, get: (m: MonthRow) => -(m.balance.payables + m.balance.socialDebts + m.balance.vatDue + m.balance.incomeTaxDue) },
  ];
  const all = series.flatMap((s) => months.map(s.get));
  const y = scale(Math.min(...all), Math.max(...all), T, H - B);
  const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, months.length - 1);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="BFR">
      <Axis y={y} values={ticks(Math.min(...all), Math.max(...all))} x0={L} x1={W - R} />
      {series.map((s) => (
        <path key={s.name} d={months.map((m, i) => `${i ? "L" : "M"}${x(i)},${y(s.get(m))}`).join(" ")} fill="none" stroke={s.color} strokeWidth={s.w} />
      ))}
      {months.map((m, i) => i % 12 === 0 && <text key={i} x={x(i)} y={H - 8} fontSize="11" fill={TEXT}>{m.label}</text>)}
      <g fontSize="11" fill={TEXT}>
        {series.map((s, i) => (
          <g key={s.name}>
            <line x1={L + i * 150} x2={L + i * 150 + 16} y1={6} y2={6} stroke={s.color} strokeWidth="2" />
            <text x={L + i * 150 + 20} y={10}>{s.name}</text>
          </g>
        ))}
      </g>
    </svg>
  );
}

export function AllCharts({ result }: { result: ForecastResult }) {
  const ys = result.years;
  const last = ys[ys.length - 1];
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="lg:col-span-2"><ChartCard title="Trésorerie mensuelle"><CashChart months={result.months} /></ChartCard></div>
      <ChartCard title="Chiffre d'affaires et EBE"><RevenueEbitdaChart years={ys} /></ChartCard>
      {ys.length > 1
        ? <ChartCard title={`Passage de l'EBE ${ys[0].label.replace("Exercice ", "")} à ${last.label.replace("Exercice ", "")}`}><Waterfall width={600} steps={ebitdaBridge(ys[0], last)} /></ChartCard>
        : <div />}
      <div className="lg:col-span-2"><ChartCard title={`Du chiffre d'affaires au résultat net — ${last.label}`}><Waterfall steps={resultWaterfall(last)} /></ChartCard></div>
      <div className="lg:col-span-2"><ChartCard title="Besoin en fonds de roulement"><WcnChart months={result.months} /></ChartCard></div>
    </div>
  );
}
