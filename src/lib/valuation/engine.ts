import type { ForecastResult, HistoryPL } from "../forecast/types";
import type { CapBase, HistBS, MethodResult, MultipleBase, NormativePL, ValuationInput, ValuationResult } from "./types";

export const MULTIPLE_LABELS: Record<MultipleBase, string> = {
  revenue: "Chiffre d'affaires",
  ebitda: "EBE",
  ebit: "Résultat d'exploitation",
  netResult: "Résultat net (PER)",
};
export const CAP_LABELS: Record<CapBase, string> = {
  ebitda: "EBE",
  ebit: "Résultat d'exploitation",
  netResult: "Résultat net",
  caf: "Capacité d'autofinancement",
};

/** IS normatif (taux réduit PME optionnel) */
function normativeTax(preTax: number, sme: boolean): number {
  if (preTax <= 0) return 0;
  const low = sme ? Math.min(preTax, 42500) : 0;
  return low * 0.15 + (preTax - low) * 0.25;
}

function fromPL(pl: HistoryPL): NormativePL {
  const personnel = pl.salaries + pl.socialCharges;
  const ebitda = pl.revenue - pl.consumption - pl.externalCharges - pl.taxes - personnel;
  const ebit = ebitda - pl.depreciation;
  const preTax = ebit + pl.financialResult + pl.exceptionalResult;
  const netResult = preTax - pl.incomeTax;
  return {
    revenue: pl.revenue, consumption: pl.consumption, externalCharges: pl.externalCharges, taxes: pl.taxes, personnel,
    ebitda, depreciation: pl.depreciation, ebit, financialResult: pl.financialResult, exceptionalResult: pl.exceptionalResult,
    preTax, incomeTax: pl.incomeTax, netResult, caf: netResult + pl.depreciation,
  };
}

function recompute(p: NormativePL): NormativePL {
  const ebitda = p.revenue - p.consumption - p.externalCharges - p.taxes - p.personnel;
  const ebit = ebitda - p.depreciation;
  const preTax = ebit + p.financialResult + p.exceptionalResult;
  const netResult = preTax - p.incomeTax;
  return { ...p, ebitda, ebit, preTax, netResult, caf: netResult + p.depreciation };
}

/** Annuité : valeur actuelle de 1 € versé chaque année pendant n ans au taux r (%) */
export function annuityFactor(ratePct: number, years: number): number {
  const r = ratePct / 100;
  if (years <= 0) return 0;
  return r === 0 ? years : (1 - Math.pow(1 + r, -years)) / r;
}

export function methodCatalog(input: ValuationInput): { key: string; family: MethodResult["family"]; label: string }[] {
  return [
    { key: "patrimoniale", family: "patrimoniale", label: input.methods.patrimonial.goodwill ? "Patrimoniale (ANCC + goodwill)" : "Patrimoniale (ANCC)" },
    ...input.methods.multiples.map((m) => ({ key: `mult-${m.id}`, family: "comparables" as const, label: `Multiple ${MULTIPLE_LABELS[m.base]} × ${String(m.multiple).replace(".", ",")}` })),
    ...input.methods.capitalisation.map((c) => ({ key: `cap-${c.id}`, family: "rentabilite" as const, label: `Capitalisation ${CAP_LABELS[c.base]} à ${String(c.rate).replace(".", ",")} %` })),
    { key: "reprenabilite", family: "reprenabilite", label: "Reprenabilité" },
    { key: "dcf", family: "dcf", label: "Actualisation des flux (DCF)" },
  ];
}

export function computeValuation(input: ValuationInput, forecast?: ForecastResult | null): ValuationResult {
  const n = input.years.length;
  const t = input.normative.marginalTaxRate / 100;

  // --- Retraitements
  const originalYears = input.years.map((y) => fromPL(y.pl));
  const restatedYears = originalYears.map((orig, i) => {
    const p = { ...orig };
    let taxable = 0;
    for (const r of input.restatements) {
      const impact = r.amounts[i] ?? 0;
      if (!impact) continue;
      if (r.line === "revenue" || r.line === "financialResult" || r.line === "exceptionalResult") p[r.line] += impact;
      else p[r.line] -= impact; // charge : un impact positif réduit la charge
      if (r.taxEffect) taxable += impact;
    }
    p.incomeTax = Math.max(0, p.incomeTax + taxable * t);
    return recompute(p);
  });

  // --- Normatif : moyenne pondérée des exercices retraités
  const wsum = input.weights.reduce((a, w) => a + Math.max(0, w), 0) || 1;
  const avg = (f: (p: NormativePL) => number) => restatedYears.reduce((a, p, i) => a + f(p) * Math.max(0, input.weights[i] ?? 0), 0) / wsum;
  const base: NormativePL = recompute({
    revenue: avg((p) => p.revenue), consumption: avg((p) => p.consumption), externalCharges: avg((p) => p.externalCharges),
    taxes: avg((p) => p.taxes), personnel: avg((p) => p.personnel), ebitda: 0, depreciation: avg((p) => p.depreciation), ebit: 0,
    financialResult: avg((p) => p.financialResult), exceptionalResult: input.normative.excludeExceptional ? 0 : avg((p) => p.exceptionalResult),
    preTax: 0, incomeTax: 0, netResult: 0, caf: 0,
  });
  const normative = recompute({ ...base, incomeTax: normativeTax(base.preTax, input.normative.smeReducedRate) });

  // --- Passage valeur d'entreprise → valeur des titres (dernier bilan)
  const lastBS: HistBS | null = n ? input.years[n - 1].bs : null;
  const netDebt = lastBS ? lastBS.financialDebt + (input.bridge.currentAccountsAsDebt ? lastBS.currentAccounts : 0) - lastBS.cash : 0;
  const adjustmentsTotal = input.bridge.adjustments.reduce((a, x) => a + x.amount, 0);
  const toEquity = (ev: number) => ev - netDebt + adjustmentsTotal;

  // --- Patrimoniale
  const pm = input.methods.patrimonial;
  const anc = lastBS ? lastBS.equity : 0;
  const revaluations = pm.revaluations.reduce((a, x) => a + x.amount, 0);
  const ancc = anc + revaluations;
  const superProfit = normative.netResult - ancc * (pm.assetReturnRate / 100);
  const goodwill = pm.goodwill ? Math.max(0, superProfit) * annuityFactor(pm.discountRate, pm.years) : 0;
  const patrimonial = { anc, revaluations, ancc, superProfit, goodwill, value: ancc + goodwill };

  // --- Multiples
  const baseValue = (b: MultipleBase | CapBase) => (b === "revenue" ? normative.revenue : b === "ebitda" ? normative.ebitda : b === "ebit" ? normative.ebit : b === "caf" ? normative.caf : normative.netResult);
  const multiples: MethodResult[] = input.methods.multiples.map((m) => {
    const raw = baseValue(m.base) * m.multiple;
    const isEquity = m.base === "netResult";
    return { key: `mult-${m.id}`, family: "comparables", label: `Multiple ${MULTIPLE_LABELS[m.base]} × ${String(m.multiple).replace(".", ",")}`, ev: isEquity ? null : raw, value: isEquity ? raw + adjustmentsTotal : toEquity(raw) };
  });

  // --- Capitalisation (rentabilité)
  const capitalisation: MethodResult[] = input.methods.capitalisation.map((c) => {
    const raw = c.rate > 0 ? baseValue(c.base) / (c.rate / 100) : 0;
    const isEquity = c.base === "netResult" || c.base === "caf";
    return { key: `cap-${c.id}`, family: "rentabilite", label: `Capitalisation ${CAP_LABELS[c.base]} à ${String(c.rate).replace(".", ",")} %`, ev: isEquity ? null : raw, value: isEquity ? raw + adjustmentsTotal : toEquity(raw) };
  });

  // --- Reprenabilité : dette qu'un repreneur peut rembourser avec les flux de la cible
  const bo = input.methods.buyout;
  const freeFlow = normative.caf - bo.maintenanceCapex - bo.existingLoanRepayments;
  const annualCapacity = Math.max(0, freeFlow) * (bo.debtShare / 100);
  const factor = annuityFactor(bo.loanRate, bo.loanYears);
  const debt = annualCapacity * factor;
  const value = bo.equityShare < 100 ? debt / (1 - bo.equityShare / 100) : 0;
  const buyout = { freeFlow, annualCapacity, factor, debt, equity: value - debt, value };

  // --- DCF
  const d = input.methods.dcf;
  const r = d.discountRate / 100;
  const g = d.perpetualGrowth / 100;
  const raw: { label: string; fcf: number }[] = [];
  if (d.source === "previsionnel" && forecast) {
    forecast.years.slice(0, d.years).forEach((y) => {
      // Flux disponible avant financement : CAF + intérêts nets d'impôt − investissements − variation du BFR
      raw.push({ label: y.label.replace("Exercice ", ""), fcf: y.caf + y.interest * (1 - 0.25) - y.financingPlan.investments - y.financingPlan.wcnChange });
    });
  } else {
    const startYear = Number(input.valuationDate.slice(0, 4)) || new Date().getFullYear();
    for (let i = 1; i <= d.years; i++) {
      const growth = Math.pow(1 + d.growth / 100, i);
      const revenue = normative.revenue * growth;
      const prevRevenue = normative.revenue * Math.pow(1 + d.growth / 100, i - 1);
      // CAF opérationnelle (hors résultat financier) qui croît avec l'activité
      const caf = (normative.netResult - normative.financialResult * (1 - 0.25) + normative.depreciation) * growth;
      raw.push({ label: String(startYear + i), fcf: caf - d.maintenanceCapex - (d.wcPct / 100) * (revenue - prevRevenue) });
    }
  }
  const flows = raw.map((f, i) => {
    const fcf = d.overrides[i] ?? f.fcf;
    return { label: f.label, fcf, discounted: fcf / Math.pow(1 + r, i + 1) };
  });
  let error: string | null = null;
  let terminal = 0;
  if (r <= g) error = "Le taux d'actualisation doit être supérieur à la croissance perpétuelle.";
  else if (flows.length) terminal = (flows[flows.length - 1].fcf * (1 + g)) / (r - g);
  if (d.source === "previsionnel" && !forecast) error = "Choisissez un prévisionnel du dossier.";
  const terminalDiscounted = flows.length ? terminal / Math.pow(1 + r, flows.length) : 0;
  const ev = error ? 0 : flows.reduce((a, f) => a + f.discounted, 0) + terminalDiscounted;
  const dcf = { flows, terminal, terminalDiscounted, ev, value: error ? 0 : toEquity(ev), error };

  // --- Synthèse
  const methods: MethodResult[] = [
    { key: "patrimoniale", family: "patrimoniale", label: methodCatalog(input)[0].label, value: patrimonial.value, ev: null },
    ...multiples,
    ...capitalisation,
    { key: "reprenabilite", family: "reprenabilite", label: "Reprenabilité", value: buyout.value, ev: null },
    { key: "dcf", family: "dcf", label: "Actualisation des flux (DCF)", value: dcf.value, ev: dcf.ev },
  ];
  const chosen = methods.filter((m) => input.synthesis.selected[m.key]?.on && !(m.key === "dcf" && error));
  const wTot = chosen.reduce((a, m) => a + Math.max(0, input.synthesis.selected[m.key].weight), 0);
  const weighted = wTot > 0 ? chosen.reduce((a, m) => a + m.value * Math.max(0, input.synthesis.selected[m.key].weight), 0) / wTot : 0;
  const vals = chosen.map((m) => m.value);
  const synthesis = {
    weighted,
    low: vals.length ? Math.min(...vals) : 0,
    high: vals.length ? Math.max(...vals) : 0,
    retained: input.synthesis.retained ?? weighted,
    count: chosen.length,
  };

  return { restatedYears, originalYears, normative, lastBS, netDebt, adjustmentsTotal, patrimonial, multiples, capitalisation, buyout, dcf, methods, synthesis };
}
