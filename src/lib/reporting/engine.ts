import type { ForecastInput, ForecastResult } from "../forecast/types";
import type { BS, BSCat, Derived, MonthData, PL, PLCat, ReportingInput } from "./types";
import { BS_CATS, PL_CATS, baseAccount, defaultBSCategory, defaultPLCategory, isPLCat, overrideFor } from "./mapping";

export const emptyPL = (): PL => ({ revenue: 0, consumption: 0, externalCharges: 0, otherOperating: 0, taxes: 0, personnel: 0, depreciation: 0, financial: 0, exceptional: 0, incomeTax: 0 });
export const emptyBS = (): BS => ({ fixedAssets: 0, inventory: 0, receivables: 0, otherAssets: 0, cash: 0, equity: 0, provisions: 0, financialDebt: 0, currentAccounts: 0, payables: 0, taxSocialDebts: 0, otherDebts: 0 });

const PL_SIGN = Object.fromEntries(PL_CATS.map((c) => [c.key, c.sign])) as Record<PLCat, 1 | -1>;
const ASSET = new Set(BS_CATS.filter((c) => c.side === "actif").map((c) => c.key));

export function fiscalOf(ym: string, startMonth: number) {
  const y = Number(ym.slice(0, 4));
  const m = Number(ym.slice(5, 7));
  const fy = m >= startMonth ? y : y - 1;
  return { fy, idx: (m - startMonth + 12) % 12 };
}

/** AAAA-MM du rang idx de l'exercice fy */
export function ymOf(fy: number, idx: number, startMonth: number) {
  const m0 = startMonth - 1 + idx;
  return `${fy + Math.floor(m0 / 12)}-${String((m0 % 12) + 1).padStart(2, "0")}`;
}

const MONTHS_FR = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];
export const ymLabel = (ym: string) => `${MONTHS_FR[Number(ym.slice(5, 7)) - 1]} ${ym.slice(0, 4)}`;
export const fyLabel = (fy: number, startMonth: number) => (startMonth === 1 ? `${fy}` : `${fy}/${String(fy + 1).slice(2)}`);

export function plCategory(acct: string, input: Pick<ReportingInput, "overrides">): PLCat | null {
  const def = defaultPLCategory(acct);
  if (!def) return null;
  const o = overrideFor(acct, input.overrides);
  return o && isPLCat(o.category) ? o.category : def;
}

/** Données mensuelles : compte de résultat du mois et bilan de fin de mois (cumul depuis le début de l'exercice). */
export function computeMonths(input: ReportingInput): MonthData[] {
  const yms = Object.keys(input.months).sort();
  const out: MonthData[] = [];
  let cum: Record<string, number> = {};
  let curFy: number | null = null;
  for (const ym of yms) {
    const { fy, idx } = fiscalOf(ym, input.fiscalStartMonth);
    if (fy !== curFy) { cum = {}; curFy = fy; }
    const pl = emptyPL();
    for (const [acct, [d, c]] of Object.entries(input.months[ym])) {
      cum[acct] = (cum[acct] ?? 0) + d - c;
      const cat = plCategory(acct, input);
      if (cat) pl[cat] += PL_SIGN[cat] === 1 ? c - d : d - c;
    }
    const bs = emptyBS();
    for (const [acct, bal] of Object.entries(cum)) {
      if (Math.abs(bal) < 0.005) continue;
      const n = baseAccount(acct);
      const o = n[0] === "6" || n[0] === "7" ? null : overrideFor(acct, input.overrides);
      const cat: BSCat = o && !isPLCat(o.category) ? (o.category as BSCat) : defaultBSCategory(acct, bal);
      bs[cat] += ASSET.has(cat) ? bal : -bal;
    }
    out.push({ ym, fy, idx, pl, bs });
  }
  return out;
}

export function derive(pl: PL): Derived {
  const grossMargin = pl.revenue - pl.consumption;
  const valueAdded = grossMargin - pl.externalCharges;
  const ebitda = valueAdded + pl.otherOperating - pl.taxes - pl.personnel;
  const ebit = ebitda - pl.depreciation;
  const preTax = ebit + pl.financial + pl.exceptional;
  const netResult = preTax - pl.incomeTax;
  return { revenue: pl.revenue, grossMargin, valueAdded, ebitda, ebit, preTax, netResult, caf: netResult + pl.depreciation };
}

export function sumPL(list: PL[]): PL {
  const s = emptyPL();
  for (const p of list) for (const k in s) s[k as PLCat] += p[k as PLCat];
  return s;
}

/** Budget mensuel issu d'un prévisionnel (scénario choisi), indexé par AAAA-MM */
export function budgetFromForecast(f: ForecastInput, r: ForecastResult): Record<string, { pl: PL; cash: number }> {
  const [y, m] = f.startDate.split("-").map(Number);
  const out: Record<string, { pl: PL; cash: number }> = {};
  r.months.forEach((row, i) => {
    const m0 = m - 1 + i;
    const ym = `${y + Math.floor(m0 / 12)}-${String((m0 % 12) + 1).padStart(2, "0")}`;
    out[ym] = {
      pl: {
        revenue: row.revenue, consumption: row.consumption, externalCharges: row.externalCharges, otherOperating: 0,
        taxes: row.taxes, personnel: row.salaries + row.socialCharges, depreciation: row.depreciation,
        financial: -row.interest, exceptional: row.exceptionalResult, incomeTax: row.incomeTax,
      },
      cash: row.cashEnd,
    };
  });
  return out;
}

export interface ReportingView {
  months: MonthData[];
  ref: MonthData | null;
  /** Exercices disponibles (année de début), croissants */
  fiscalYears: number[];
  /** Cumul à date de l'exercice du mois de référence, et même période N-1 */
  ytd: PL;
  ytdPrev: PL | null;
  ytdBudget: PL | null;
  month: PL;
  monthPrev: PL | null;
  monthBudget: PL | null;
  /** Atterrissage : réel à date + budget des mois restants */
  landing: PL | null;
  fullBudget: PL | null;
  fullPrev: PL | null;
  budget: Record<string, { pl: PL; cash: number }> | null;
}

export function buildView(input: ReportingInput, budget: Record<string, { pl: PL; cash: number }> | null): ReportingView {
  const months = computeMonths(input);
  const ref = (input.refMonth && months.find((m) => m.ym === input.refMonth)) || months[months.length - 1] || null;
  const fiscalYears = [...new Set(months.map((m) => m.fy))].sort();
  if (!ref) {
    return { months, ref, fiscalYears, ytd: emptyPL(), ytdPrev: null, ytdBudget: null, month: emptyPL(), monthPrev: null, monthBudget: null, landing: null, fullBudget: null, fullPrev: null, budget };
  }
  const s = input.fiscalStartMonth;
  const inFy = (fy: number, upTo: number) => months.filter((m) => m.fy === fy && m.idx <= upTo);
  const ytd = sumPL(inFy(ref.fy, ref.idx).map((m) => m.pl));
  const prevMonths = inFy(ref.fy - 1, ref.idx);
  const ytdPrev = prevMonths.length ? sumPL(prevMonths.map((m) => m.pl)) : null;
  const monthPrevData = months.find((m) => m.fy === ref.fy - 1 && m.idx === ref.idx);
  const fullPrevMonths = months.filter((m) => m.fy === ref.fy - 1);
  const b = (idx: number) => budget?.[ymOf(ref.fy, idx, s)]?.pl;
  const hasBudget = !!budget && Array.from({ length: 12 }, (_, i) => b(i)).some(Boolean);
  const ytdBudget = hasBudget ? sumPL(Array.from({ length: ref.idx + 1 }, (_, i) => b(i) ?? emptyPL())) : null;
  const fullBudget = hasBudget ? sumPL(Array.from({ length: 12 }, (_, i) => b(i) ?? emptyPL())) : null;
  const landing = hasBudget ? sumPL([ytd, ...Array.from({ length: 11 - ref.idx }, (_, i) => b(ref.idx + 1 + i) ?? emptyPL())]) : null;
  return {
    months, ref, fiscalYears, ytd, ytdPrev, ytdBudget,
    month: ref.pl,
    monthPrev: monthPrevData?.pl ?? null,
    monthBudget: hasBudget ? b(ref.idx) ?? emptyPL() : null,
    landing, fullBudget,
    fullPrev: fullPrevMonths.length === 12 ? sumPL(fullPrevMonths.map((m) => m.pl)) : null,
    budget,
  };
}

export interface Indicators {
  revenueTTM: number;
  grossMarginRate: number;
  ebitdaRate: number;
  netRate: number;
  dso: number;
  dpo: number;
  stockDays: number;
  wcn: number;
  wcnDays: number;
  netDebt: number;
  gearing: number;
  liquidity: number;
  equity: number;
  cash: number;
}

/** Indicateurs au mois de référence ; flux sur 12 mois glissants. Délais calculés sur des montants TTC (TVA 20 %). */
export function indicators(months: MonthData[], ref: MonthData): Indicators {
  const i = months.indexOf(ref);
  const window = months.slice(Math.max(0, i - 11), i + 1);
  const ttm = sumPL(window.map((m) => m.pl));
  const scale = 12 / window.length; // annualise si moins de 12 mois disponibles
  const d = derive(ttm);
  const rev = ttm.revenue * scale;
  const purchases = (ttm.consumption + ttm.externalCharges) * scale;
  const b = ref.bs;
  const wcn = b.inventory + b.receivables + b.otherAssets - b.payables - b.taxSocialDebts - b.otherDebts;
  const netDebt = b.financialDebt + b.currentAccounts - b.cash;
  const shortLiab = b.payables + b.taxSocialDebts + b.otherDebts;
  return {
    revenueTTM: rev,
    grossMarginRate: ttm.revenue ? d.grossMargin / ttm.revenue : 0,
    ebitdaRate: ttm.revenue ? d.ebitda / ttm.revenue : 0,
    netRate: ttm.revenue ? d.netResult / ttm.revenue : 0,
    dso: rev > 0 ? (b.receivables / (rev * 1.2)) * 365 : 0,
    dpo: purchases > 0 ? (b.payables / (purchases * 1.2)) * 365 : 0,
    stockDays: ttm.consumption > 0 ? (b.inventory / (ttm.consumption * scale)) * 365 : 0,
    wcn,
    wcnDays: rev > 0 ? (wcn / rev) * 365 : 0,
    netDebt,
    gearing: b.equity > 0 ? netDebt / b.equity : 0,
    liquidity: shortLiab > 0 ? (b.inventory + b.receivables + b.otherAssets + b.cash) / shortLiab : 0,
    equity: b.equity,
    cash: b.cash,
  };
}

/** Principaux clients (débits 411 = facturé TTC) ou fournisseurs (crédits 401) d'un exercice */
export function topPartners(input: ReportingInput, fy: number, kind: "clients" | "fournisseurs", limit = 10) {
  const prefix = kind === "clients" ? "411" : "401";
  const totals: Record<string, number> = {};
  for (const [ym, accts] of Object.entries(input.months)) {
    if (fiscalOf(ym, input.fiscalStartMonth).fy !== fy) continue;
    for (const [acct, [d, c]] of Object.entries(accts)) {
      const n = baseAccount(acct);
      if (!n.startsWith(prefix)) continue;
      // Compte collectif sans auxiliaire : regroupé
      const key = acct.includes(":") || n.replace(/0+$/, "").length > 3 ? acct : `${prefix}*`;
      totals[key] = (totals[key] ?? 0) + (kind === "clients" ? d : c);
    }
  }
  const list = Object.entries(totals)
    .filter(([, v]) => v > 0)
    .map(([acct, amount]) => ({ acct, name: acct === `${prefix}*` ? (kind === "clients" ? "Clients divers" : "Fournisseurs divers") : input.accounts[acct] ?? acct, amount }))
    .sort((a, b) => b.amount - a.amount);
  const total = list.reduce((a, x) => a + x.amount, 0);
  return { list: list.slice(0, limit), total, count: list.length };
}

/** Synthèse d'un exercice : compte de résultat cumulé et bilan du dernier mois disponible */
export interface YearData { fy: number; months: number; pl: PL; bs: BS; lastYm: string }

export function yearlyData(months: MonthData[]): YearData[] {
  const fys = [...new Set(months.map((m) => m.fy))].sort();
  return fys.map((fy) => {
    const ms = months.filter((m) => m.fy === fy);
    return { fy, months: ms.length, pl: sumPL(ms.map((m) => m.pl)), bs: ms[ms.length - 1].bs, lastYm: ms[ms.length - 1].ym };
  });
}

export const wcnOf = (b: BS) => b.inventory + b.receivables + b.otherAssets - b.payables - b.taxSocialDebts - b.otherDebts;

/**
 * Tableau de financement entre deux bilans : la variation de trésorerie est expliquée exactement par
 * CAF − investissements nets − variation du BFR + variation de l'endettement + variation des provisions + autres variations des capitaux propres.
 */
export function financingTable(prev: BS, cur: BS, pl: PL) {
  const d = derive(pl);
  const investments = cur.fixedAssets - prev.fixedAssets + pl.depreciation;
  const wcnChange = wcnOf(cur) - wcnOf(prev);
  const debtChange = cur.financialDebt + cur.currentAccounts - prev.financialDebt - prev.currentAccounts;
  const provisionsChange = cur.provisions - prev.provisions;
  const equityOther = cur.equity - prev.equity - d.netResult;
  const cashChange = d.caf - investments - wcnChange + debtChange + provisionsChange + equityOther;
  return { caf: d.caf, investments, wcnChange, debtChange, provisionsChange, equityOther, cashChange, cashCheck: cur.cash - prev.cash };
}
