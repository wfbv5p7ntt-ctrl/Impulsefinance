import type { BalanceSheet, ForecastInput, ForecastResult, HistoryPL, MonthRow } from "./types";

export type Periodicity = "annee" | "semestre" | "trimestre" | "mois" | "cumul";

export const PERIODICITIES: { v: Periodicity; l: string }[] = [
  { v: "annee", l: "Par exercice" },
  { v: "semestre", l: "Par semestre" },
  { v: "trimestre", l: "Par trimestre" },
  { v: "mois", l: "Par mois" },
  { v: "cumul", l: "Par mois (cumul de l'exercice)" },
];

/** Colonne d'état financier : agrégat de flux sur une période + bilan de fin de période. */
export interface PeriodCol {
  label: string;
  kind: "prev" | "real";
  revenue: number;
  salesOfGoods: number;
  production: number;
  consumption: number;
  grossMargin: number;
  externalCharges: number;
  valueAdded: number;
  taxes: number;
  salaries: number;
  socialCharges: number;
  personnel: number;
  ebitda: number;
  depreciation: number;
  operatingResult: number;
  interest: number;
  financialResult: number;
  exceptionalResult: number;
  preTaxResult: number;
  incomeTax: number;
  socialContribution: number;
  netResult: number;
  caf: number;
  cashIn: MonthRow["cashIn"];
  cashOut: MonthRow["cashOut"];
  netCashFlow: number;
  cashStart: number;
  cashEnd: number;
  balance: BalanceSheet | null;
  ebitdaMargin: number;
  netMargin: number;
  grossMarginRate: number;
}

const FLOW_KEYS = [
  "revenue", "consumption", "externalCharges", "taxes", "salaries", "socialCharges", "ebitda",
  "depreciation", "operatingResult", "interest", "exceptionalResult", "preTaxResult", "incomeTax", "socialContribution", "netResult", "netCashFlow",
] as const;

function addObj<T extends Record<string, number>>(a: T, b: T): T {
  const out = { ...a };
  for (const k in b) (out as any)[k] = (a[k] ?? 0) + b[k];
  return out;
}

function fromMonths(label: string, ms: MonthRow[], cashStart: number): PeriodCol {
  const z: any = {};
  for (const k of FLOW_KEYS) z[k] = ms.reduce((s, m) => s + (m as any)[k], 0);
  const salesOfGoods = ms.reduce((s, m) => s + m.revenueByKind.marchandises, 0);
  const cashIn = ms.slice(1).reduce((acc, m) => addObj(acc, m.cashIn), { ...ms[0].cashIn });
  const cashOut = ms.slice(1).reduce((acc, m) => addObj(acc, m.cashOut), { ...ms[0].cashOut });
  const last = ms[ms.length - 1];
  return finish({
    label,
    kind: "prev",
    ...z,
    salesOfGoods,
    cashIn,
    cashOut,
    cashStart,
    cashEnd: last.cashEnd,
    balance: last.balance,
  });
}

function finish(c: any): PeriodCol {
  c.production = c.revenue - c.salesOfGoods;
  c.grossMargin = c.revenue - c.consumption;
  c.valueAdded = c.grossMargin - c.externalCharges;
  c.personnel = c.salaries + c.socialCharges;
  c.financialResult = -c.interest;
  c.caf = c.netResult + c.depreciation;
  c.ebitdaMargin = c.revenue ? c.ebitda / c.revenue : 0;
  c.netMargin = c.revenue ? c.netResult / c.revenue : 0;
  c.grossMarginRate = c.revenue ? c.grossMargin / c.revenue : 0;
  return c as PeriodCol;
}

export function historyCol(h: HistoryPL): PeriodCol {
  const ebitda = h.revenue - h.consumption - h.externalCharges - h.taxes - h.salaries - h.socialCharges;
  const operatingResult = ebitda - h.depreciation;
  const preTaxResult = operatingResult + h.financialResult + h.exceptionalResult;
  const zeroIn = { customers: 0, loans: 0, capital: 0, currentAccounts: 0, exceptional: 0, total: 0 };
  const zeroOut = { suppliers: 0, salaries: 0, socialCharges: 0, vat: 0, taxes: 0, incomeTax: 0, investments: 0, loanPrincipal: 0, interest: 0, dividends: 0, openingDebts: 0, exceptional: 0, total: 0 };
  const c = finish({
    label: h.label,
    kind: "real",
    revenue: h.revenue,
    salesOfGoods: 0,
    consumption: h.consumption,
    externalCharges: h.externalCharges,
    taxes: h.taxes,
    salaries: h.salaries,
    socialCharges: h.socialCharges,
    ebitda,
    depreciation: h.depreciation,
    operatingResult,
    interest: -h.financialResult,
    exceptionalResult: h.exceptionalResult,
    preTaxResult,
    incomeTax: h.incomeTax,
    socialContribution: 0,
    netResult: preTaxResult - h.incomeTax,
    netCashFlow: 0,
    cashIn: zeroIn,
    cashOut: zeroOut,
    cashStart: 0,
    cashEnd: 0,
    balance: null,
  });
  return c;
}

export function periodColumns(input: ForecastInput, r: ForecastResult, p: Periodicity, withHistory = false): PeriodCol[] {
  const size = { annee: 12, semestre: 6, trimestre: 3, mois: 1, cumul: 1 }[p];
  const cols: PeriodCol[] = [];
  if (withHistory && input.history && p === "annee") cols.push(historyCol(input.history));
  let cashStart = input.opening.cash;
  for (let i = 0; i < r.months.length; i += size) {
    const y = Math.floor(i / 12);
    const ms = p === "cumul" ? r.months.slice(y * 12, i + 1) : r.months.slice(i, i + size);
    let label: string;
    if (p === "annee") label = r.years[y].label.replace("Exercice ", "");
    else if (p === "mois" || p === "cumul") label = r.months[i].label;
    else {
      const k = Math.floor((i % 12) / size) + 1;
      label = `${p === "semestre" ? "S" : "T"}${k} ${r.years[y].label.replace("Exercice ", "")}`;
    }
    const start = p === "cumul" ? (y === 0 ? input.opening.cash : r.months[y * 12 - 1].cashEnd) : cashStart;
    cols.push(fromMonths(label, ms, start));
    cashStart = r.months[Math.min(i + size, r.months.length) - 1].cashEnd;
  }
  return cols;
}
