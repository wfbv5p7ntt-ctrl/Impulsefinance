import type {
  BalanceSheet,
  ForecastInput,
  ForecastResult,
  Loan,
  MonthRow,
  YearSummary,
} from "./types";

const MONTHS_FR = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

function parseStart(start: string): { year: number; month: number } {
  const [y, m] = start.split("-").map(Number);
  return { year: y || new Date().getFullYear(), month: m >= 1 && m <= 12 ? m : 1 };
}

export function monthLabel(start: string, m: number): string {
  const s = parseStart(start);
  const idx = s.month - 1 + m;
  return `${MONTHS_FR[idx % 12]} ${s.year + Math.floor(idx / 12)}`;
}

export function yearLabel(start: string, y: number): string {
  const s = parseStart(start);
  const first = s.month - 1 + y * 12;
  const last = first + 11;
  const fy = s.year + Math.floor(first / 12);
  const ly = s.year + Math.floor(last / 12);
  return fy === ly ? `Exercice ${fy}` : `Exercice ${fy}/${String(ly).slice(2)}`;
}

/** Répartit un montant payé avec un délai en jours (convention : mois de 30 jours). */
function schedule(target: number[], amount: number, month: number, days: number) {
  if (amount === 0) return;
  const q = Math.max(0, days) / 30;
  const whole = Math.floor(q);
  const frac = q - whole;
  const a = month + whole;
  if (a < target.length) target[a] += amount * (1 - frac);
  if (frac > 0 && a + 1 < target.length) target[a + 1] += amount * frac;
}

interface LoanSchedule {
  disbursement: number[];
  interest: number[];
  principal: number[];
  outstanding: number[]; // fin de mois
}

export function loanSchedule(loan: Loan, n: number): LoanSchedule {
  const disbursement = new Array(n).fill(0);
  const interest = new Array(n).fill(0);
  const principal = new Array(n).fill(0);
  const outstanding = new Array(n).fill(0);
  const r = loan.rate / 100 / 12;
  const first = loan.existing ? loan.month : loan.month + 1; // première échéance
  const defer = Math.max(0, Math.min(loan.deferMonths, loan.durationMonths - 1));
  const nAmort = Math.max(1, loan.durationMonths - defer);
  const annuity = r === 0 ? loan.amount / nAmort : (loan.amount * r) / (1 - Math.pow(1 + r, -nAmort));

  if (!loan.existing && loan.month >= 0 && loan.month < n) disbursement[loan.month] = loan.amount;

  let crd = loan.existing ? loan.amount : 0;
  for (let m = 0; m < n; m++) {
    if (!loan.existing && m === loan.month) crd = loan.amount;
    const k = m - first; // rang de l'échéance
    if (k >= 0 && k < loan.durationMonths && crd > 1e-9) {
      const i = crd * r;
      let p = k < defer ? 0 : annuity - i;
      if (k === loan.durationMonths - 1 || p > crd) p = crd;
      interest[m] = i;
      principal[m] = p;
      crd -= p;
    }
    outstanding[m] = crd;
  }
  return { disbursement, interest, principal, outstanding };
}

/** CA HT mensuel de chaque ligne, selon son mode de calcul. */
export function computeRevenueLines(input: ForecastInput, n: number, startMonth: number): number[][] {
  const lines = input.revenues;
  const memo = new Map<number, number[]>();
  const weights = (seasonality: number[], m: number) => {
    const cal = (startMonth - 1 + m) % 12;
    const total = seasonality.length === 12 ? sum(seasonality) : 0;
    return total > 0 ? seasonality[cal] / total : 1 / 12;
  };
  const resolve = (li: number, depth: number): number[] => {
    const cached = memo.get(li);
    if (cached) return cached;
    const line = lines[li];
    const out = new Array(n).fill(0);
    if (line.mode === "pct_ligne") {
      const ref = lines.findIndex((l) => l.id === line.refId);
      if (ref >= 0 && ref !== li && depth < lines.length) {
        const base = resolve(ref, depth + 1);
        for (let m = 0; m < n; m++) out[m] = (base[m] * line.pct) / 100;
      }
    } else {
      for (let m = 0; m < n; m++) {
        const y = Math.floor(m / 12);
        let annual = 0;
        if (line.mode === "manuel") annual = line.amounts[y] ?? 0;
        else if (line.mode === "volume_prix") annual = (line.volumes[y] ?? 0) * (line.prices[y] ?? 0);
        else {
          annual = line.year1Amount;
          for (let i = 0; i < y; i++) annual *= 1 + (line.growth[i] ?? 0) / 100;
        }
        out[m] = annual * weights(line.seasonality, m);
      }
    }
    memo.set(li, out);
    return out;
  };
  return lines.map((_, li) => resolve(li, 0));
}

export const CSB_RATE = 3.3;
export const CSB_ALLOWANCE = 763000;
export const CSB_EXEMPT_REVENUE = 7630000;
export const REDUCED_RATE_REVENUE = 10000000;

/**
 * IS de l'exercice et contribution sociale sur l'IS (CGI art. 219 et 235 ter ZC).
 * - Taux réduit : CA HT < 10 M€ et capital libéré détenu à 75 % par des personnes physiques.
 * - Contribution sociale : 3,3 % de l'IS après abattement de 763 000 € ; exonération si CA ≤ 7 630 000 €
 *   et même condition de détention.
 */
export function corporateTax(taxable: number, revenue: number, input: ForecastInput): { is: number; csb: number } {
  if (taxable <= 0) return { is: 0, csb: 0 };
  const { reducedRate, reducedCeiling, normalRate } = input.tax;
  const sme = input.tax.smeOwnership !== false;
  const reduced = sme && revenue < REDUCED_RATE_REVENUE;
  const low = reduced ? Math.min(taxable, reducedCeiling) : 0;
  const is = (low * reducedRate + Math.max(0, taxable - low) * normalRate) / 100;
  return { is, csb: csbOn(is, revenue, input) };
}

export function csbOn(is: number, revenue: number, input: ForecastInput): number {
  const exempt = input.tax.smeOwnership !== false && revenue <= CSB_EXEMPT_REVENUE;
  return exempt ? 0 : (Math.max(0, is - CSB_ALLOWANCE) * CSB_RATE) / 100;
}

function sum(a: number[]) {
  return a.reduce((s, x) => s + x, 0);
}

export function computeForecast(input: ForecastInput): ForecastResult {
  const years = Math.max(1, Math.min(10, Math.round(input.years)));
  const N = years * 12;
  const PAD = N + 24; // paiements qui tombent après l'horizon
  const start = parseStart(input.startDate);
  const o = input.opening;

  // Échéanciers de décaissement / encaissement
  const collections = new Array(PAD).fill(0);
  const supplierPay = new Array(PAD).fill(0);
  const socialPay = new Array(PAD).fill(0);
  const vatPay = new Array(PAD).fill(0);
  const isPay = new Array(PAD).fill(0);
  const divPay = new Array(PAD).fill(0);

  const loans = input.loans.map((l) => loanSchedule(l, N));
  const existingLoansOpening = input.loans.filter((l) => l.existing).reduce((s, l) => s + l.amount, 0);

  const openingEquity =
    o.fixedAssetsNet + o.inventory + o.receivables + o.otherAssets + o.cash -
    (o.payables + o.taxSocialDebts + o.otherDebts + existingLoansOpening);

  // Dettes d'ouverture réglées / créances encaissées le premier mois
  collections[0] += o.receivables;

  // Variables d'état
  let cash = o.cash;
  let inventory = o.inventory;
  let receivables = o.receivables;
  let payables = o.payables;
  let socialDebts = o.taxSocialDebts;
  let vatDue = 0;
  let vatCredit = 0;
  let isDue = 0; // net : négatif = acomptes versés en excédent (créance)
  let isBase = input.history?.incomeTax ?? 0; // IS de référence pour les acomptes
  let csbBase = input.history ? csbOn(input.history.incomeTax, input.history.revenue, input) : 0;
  let acomptesYear = 0;
  let yearRevenue = 0;
  let fixedGross = o.fixedAssetsNet;
  let depCum = 0;
  let existingNetLeft = o.fixedAssetsNet;
  let cumCapital = 0;
  let currentAccounts = 0;
  let equityMoves = 0; // résultats cumulés - dividendes versés
  let lossCarry = 0;
  let yearResult = 0;
  let yearPreTax = 0;

  const revenueByLine = computeRevenueLines(input, N, start.month);
  const months: MonthRow[] = [];

  for (let m = 0; m < N; m++) {
    const y = Math.floor(m / 12);

    // --- Chiffre d'affaires & coûts variables
    const byKind = { marchandises: 0, production: 0, services: 0 };
    let revenue = 0;
    let vatCollected = 0;
    let consumption = 0;
    let consumptionVat = 0;
    input.revenues.forEach((line, li) => {
      const amount = revenueByLine[li][m];
      const vat = (amount * line.vatRate) / 100;
      byKind[line.kind] += amount;
      revenue += amount;
      vatCollected += vat;
      schedule(collections, amount + vat, m, line.clientDays ?? input.wc.clientDays);
      const cost = (amount * line.costRate) / 100;
      consumption += cost;
      consumptionVat += (cost * line.vatRate) / 100;
    });
    receivables += revenue + vatCollected;

    // Stocks : achats = consommation + variation de stock
    const stockTarget = (consumption * Math.max(0, input.wc.stockDays)) / 30;
    const purchases = Math.max(0, consumption + stockTarget - inventory);
    inventory = inventory + purchases - consumption;
    const avgPurchaseVat = consumption > 0 ? consumptionVat / consumption : 0.2;
    const purchasesVat = purchases * avgPurchaseVat;

    // --- Charges externes
    let externalCharges = 0;
    let externalVat = 0;
    for (const e of input.expenses) {
      const amount = e.mode === "pct_ca"
        ? (revenue * e.pctOfRevenue) / 100
        : (e.annualAmount * Math.pow(1 + e.growth / 100, y)) / 12;
      externalCharges += amount;
      externalVat += (amount * e.vatRate) / 100;
    }
    const supplierTTC = purchases + purchasesVat + externalCharges + externalVat;
    schedule(supplierPay, supplierTTC, m, input.wc.supplierDays);
    payables += supplierTTC;

    // --- Personnel
    let salaries = 0;
    let socialCharges = 0;
    let headcount = 0;
    for (const s of input.staff) {
      if (m < s.startMonth || (s.endMonth !== null && m > s.endMonth)) continue;
      headcount += s.count;
      const gross = (s.grossAnnual * s.count * Math.pow(1 + s.raise / 100, y)) / 12;
      salaries += gross;
      socialCharges += (gross * s.employerRate) / 100;
    }
    socialPay[m + 1] += socialCharges; // charges sociales payées M+1
    socialDebts += socialCharges;

    const taxes = input.taxesAnnual / 12;

    // --- Investissements & amortissements
    let investHT = 0;
    let investVat = 0;
    let depreciation = 0;
    for (const inv of input.investments) {
      if (inv.month === m) {
        investHT += inv.amount;
        investVat += (inv.amount * inv.vatRate) / 100;
      }
      if (inv.years > 0 && m >= inv.month && m < inv.month + inv.years * 12) {
        depreciation += inv.amount / (inv.years * 12);
      }
    }
    if (existingNetLeft > 0 && o.existingDepreciation > 0) {
      const d = Math.min(existingNetLeft, o.existingDepreciation / 12);
      depreciation += d;
      existingNetLeft -= d;
    }
    fixedGross += investHT;
    depCum += depreciation;

    // --- Emprunts
    let interest = 0;
    let principal = 0;
    let newLoans = 0;
    let loansOutstanding = 0;
    for (const s of loans) {
      interest += s.interest[m];
      principal += s.principal[m];
      newLoans += s.disbursement[m];
      loansOutstanding += s.outstanding[m];
    }

    // --- Apports
    let capital = 0;
    let cc = 0;
    for (const f of input.fundings) {
      if (f.month !== m) continue;
      if (f.kind === "capital") capital += f.amount;
      else cc += f.amount;
    }
    cumCapital += capital;
    currentAccounts += cc;

    // --- Exceptionnel
    let excIn = 0;
    let excOut = 0;
    for (const x of input.exceptionals ?? []) {
      if (x.month !== m) continue;
      if (x.kind === "produit") excIn += x.amount;
      else excOut += x.amount;
    }
    const exceptionalResult = excIn - excOut;

    // --- Résultat
    const ebitda = revenue - consumption - externalCharges - taxes - salaries - socialCharges;
    const operatingResult = ebitda - depreciation;
    const preTaxResult = operatingResult - interest + exceptionalResult;
    yearPreTax += preTaxResult;

    // Acomptes d'IS : 25 % de l'IS de l'exercice précédent, dispense si celui-ci est inférieur à 3 000 €
    // Acomptes de contribution sociale : mêmes échéances, 25 % de la contribution de référence
    yearRevenue += revenue;
    if (input.tax.installments !== false && m % 3 === 2) {
      const a = (isBase >= 3000 ? isBase / 4 : 0) + csbBase / 4;
      isPay[m] += a;
      acomptesYear += a;
    }

    let incomeTax = 0;
    let socialContribution = 0;
    if (m % 12 === 11) {
      const taxable = yearPreTax - lossCarry;
      let isOnly = 0;
      if (taxable > 0) {
        const t = corporateTax(taxable, yearRevenue, input);
        isOnly = t.is;
        socialContribution = t.csb;
        incomeTax = t.is + t.csb;
        lossCarry = 0;
      } else {
        lossCarry = -taxable;
      }
      csbBase = socialContribution;
      // Solde (ou remboursement de l'excédent d'acomptes) après la clôture
      isPay[m + Math.min(12, Math.max(1, Math.round(input.tax.paymentDelayMonths)))] += incomeTax - acomptesYear;
      isDue += incomeTax;
      isBase = isOnly;
      acomptesYear = 0;
      yearRevenue = 0;
    }
    const netResult = preTaxResult - incomeTax;
    yearResult += netResult;
    equityMoves += netResult;

    if (m % 12 === 11) {
      const div = Math.max(0, yearResult) * (input.payoutRatio / 100);
      divPay[m + 6] += div;
    }

    // --- TVA (régime réel mensuel : déclarée et payée M+1)
    const vatNet = vatCollected - purchasesVat - externalVat - investVat - vatCredit;
    if (vatNet > 0) {
      vatPay[m + 1] += vatNet;
      vatDue += vatNet;
      vatCredit = 0;
    } else {
      vatCredit = -vatNet;
    }

    // --- Flux de trésorerie du mois
    const openingDebts = m === 0 ? o.payables + o.taxSocialDebts : 0;
    if (m === 0) {
      payables -= o.payables;
      socialDebts -= o.taxSocialDebts;
    }
    const cashIn = {
      customers: collections[m],
      loans: newLoans,
      capital,
      currentAccounts: cc,
      exceptional: excIn,
      total: 0,
    };
    cashIn.total = cashIn.customers + cashIn.loans + cashIn.capital + cashIn.currentAccounts + cashIn.exceptional;

    const cashOut = {
      suppliers: supplierPay[m],
      salaries,
      socialCharges: socialPay[m],
      vat: vatPay[m],
      taxes,
      incomeTax: isPay[m],
      investments: investHT + investVat,
      loanPrincipal: principal,
      interest,
      dividends: divPay[m],
      openingDebts,
      exceptional: excOut,
      total: 0,
    };
    cashOut.total =
      cashOut.suppliers + cashOut.salaries + cashOut.socialCharges + cashOut.vat + cashOut.taxes +
      cashOut.incomeTax + cashOut.investments + cashOut.loanPrincipal + cashOut.interest +
      cashOut.dividends + cashOut.openingDebts + cashOut.exceptional;

    receivables -= collections[m];
    payables -= supplierPay[m];
    socialDebts -= socialPay[m];
    vatDue -= vatPay[m];
    isDue -= isPay[m];
    equityMoves -= divPay[m];

    const netCashFlow = cashIn.total - cashOut.total;
    cash += netCashFlow;

    const fixedNet = fixedGross - depCum;
    const equity = openingEquity + cumCapital + equityMoves;
    const incomeTaxDue = Math.max(0, isDue);
    const incomeTaxReceivable = Math.max(0, -isDue);
    const totalAssets = fixedNet + inventory + receivables + vatCredit + incomeTaxReceivable + o.otherAssets + cash;
    const totalLiabilities =
      equity + loansOutstanding + currentAccounts + payables + socialDebts + vatDue + incomeTaxDue + o.otherDebts;

    const balance: BalanceSheet = {
      fixedAssetsGross: fixedGross,
      depreciationCum: depCum,
      fixedAssetsNet: fixedNet,
      inventory,
      receivables,
      vatCredit,
      otherAssets: o.otherAssets,
      cash,
      totalAssets,
      equity,
      shareCapitalAdded: cumCapital,
      resultOfYear: yearResult,
      loans: loansOutstanding,
      currentAccounts,
      payables,
      socialDebts,
      vatDue,
      incomeTaxDue,
      incomeTaxReceivable,
      otherDebts: o.otherDebts,
      totalLiabilities,
    };

    months.push({
      label: monthLabel(input.startDate, m),
      year: y,
      revenue,
      revenueByKind: byKind,
      consumption,
      purchases,
      externalCharges,
      taxes,
      salaries,
      socialCharges,
      ebitda,
      depreciation,
      operatingResult,
      interest,
      exceptionalResult,
      preTaxResult,
      incomeTax,
      socialContribution,
      netResult,
      headcount,
      cashIn,
      cashOut,
      netCashFlow,
      cashEnd: cash,
      balance,
    });

    if (m % 12 === 11) {
      yearResult = 0;
      yearPreTax = 0;
    }
  }

  // --- Synthèses annuelles
  const wcn = (b: BalanceSheet) =>
    b.inventory + b.receivables + b.vatCredit + b.incomeTaxReceivable - b.payables - b.socialDebts - b.vatDue - b.incomeTaxDue;
  let prevWcn = o.inventory + o.receivables - o.payables - o.taxSocialDebts;

  const yearsOut: YearSummary[] = [];
  for (let y = 0; y < years; y++) {
    const ms = months.slice(y * 12, y * 12 + 12);
    const s = (f: (r: MonthRow) => number) => ms.reduce((acc, r) => acc + f(r), 0);
    const revenue = s((r) => r.revenue);
    const salesOfGoods = s((r) => r.revenueByKind.marchandises);
    const consumption = s((r) => r.consumption);
    const externalCharges = s((r) => r.externalCharges);
    const netResult = s((r) => r.netResult);
    const depreciation = s((r) => r.depreciation);
    const balance = ms[ms.length - 1].balance;
    const w = wcn(balance);

    const caf = netResult + depreciation;
    const capital = s((r) => r.cashIn.capital);
    const currentAccounts = s((r) => r.cashIn.currentAccounts);
    const newLoans = s((r) => r.cashIn.loans);
    const loanRepayments = s((r) => r.cashOut.loanPrincipal);
    const dividends = s((r) => r.cashOut.dividends);
    // La TVA sur investissements transite par le BFR (crédit de TVA)
    const investmentsHT = input.investments
      .filter((i) => i.month >= y * 12 && i.month < y * 12 + 12)
      .reduce((a, i) => a + i.amount, 0);
    const wcnChange = w - prevWcn;
    prevWcn = w;

    const variable = consumption + input.expenses
      .filter((e) => e.mode === "pct_ca")
      .reduce((a, e) => a + (revenue * e.pctOfRevenue) / 100, 0);
    const exceptionalResult = s((r) => r.exceptionalResult);
    const fixedCosts = revenue - variable - (s((r) => r.preTaxResult) - exceptionalResult);
    const cmRate = revenue > 0 ? (revenue - variable) / revenue : 0;

    yearsOut.push({
      index: y,
      label: yearLabel(input.startDate, y),
      revenue,
      salesOfGoods,
      production: revenue - salesOfGoods,
      consumption,
      grossMargin: revenue - consumption,
      externalCharges,
      valueAdded: revenue - consumption - externalCharges,
      taxes: s((r) => r.taxes),
      salaries: s((r) => r.salaries),
      socialCharges: s((r) => r.socialCharges),
      ebitda: s((r) => r.ebitda),
      depreciation,
      operatingResult: s((r) => r.operatingResult),
      interest: s((r) => r.interest),
      exceptionalResult,
      preTaxResult: s((r) => r.preTaxResult),
      incomeTax: s((r) => r.incomeTax),
      socialContribution: s((r) => r.socialContribution),
      netResult,
      caf,
      headcount: s((r) => r.headcount) / 12,
      fixedCosts,
      variableCosts: variable,
      balance,
      workingCapitalNeed: w,
      financingPlan: {
        caf,
        capital,
        currentAccounts,
        newLoans,
        totalResources: caf + capital + currentAccounts + newLoans,
        investments: investmentsHT,
        loanRepayments,
        dividends,
        wcnChange,
        totalUses: investmentsHT + loanRepayments + dividends + wcnChange,
        cashChange: s((r) => r.netCashFlow),
      },
      ratios: {
        ebitdaMargin: revenue > 0 ? s((r) => r.ebitda) / revenue : 0,
        netMargin: revenue > 0 ? netResult / revenue : 0,
        breakEvenRevenue: cmRate > 0 ? fixedCosts / cmRate : 0,
        gearing: balance.equity > 0 ? balance.loans / balance.equity : 0,
      },
    });
  }

  let maxGap = 0;
  let minCash = Infinity;
  let minCashMonth = "";
  for (const r of months) {
    maxGap = Math.max(maxGap, Math.abs(r.balance.totalAssets - r.balance.totalLiabilities));
    if (r.cashEnd < minCash) {
      minCash = r.cashEnd;
      minCashMonth = r.label;
    }
  }

  return { months, years: yearsOut, revenueByLine, checks: { maxBalanceGap: maxGap, minCash, minCashMonth } };
}
