import type { ForecastInput } from "./types";

export const uid = () => Math.random().toString(36).slice(2, 10);

export function nextYearStart(): string {
  const d = new Date();
  return `${d.getFullYear() + 1}-01`;
}

export function emptyForecast(companyName = ""): ForecastInput {
  return {
    version: 1,
    companyName,
    startDate: nextYearStart(),
    years: 3,
    revenues: [],
    expenses: [],
    staff: [],
    taxesAnnual: 0,
    investments: [],
    loans: [],
    fundings: [],
    opening: {
      fixedAssetsNet: 0,
      existingDepreciation: 0,
      inventory: 0,
      receivables: 0,
      otherAssets: 0,
      cash: 0,
      payables: 0,
      taxSocialDebts: 0,
      otherDebts: 0,
    },
    wc: { clientDays: 30, supplierDays: 30, stockDays: 0 },
    tax: { reducedRate: 15, reducedCeiling: 42500, normalRate: 25, paymentDelayMonths: 4 },
    payoutRatio: 0,
  };
}

/** Jeu d'exemple : création d'une société de services avec un peu de négoce. */
export function demoForecast(): ForecastInput {
  const f = emptyForecast("Société exemple");
  f.revenues = [
    { id: uid(), name: "Prestations de conseil", kind: "services", year1Amount: 360000, growth: [15, 10], seasonality: [], vatRate: 20, costRate: 0 },
    { id: uid(), name: "Vente de matériel", kind: "marchandises", year1Amount: 120000, growth: [10, 10], seasonality: [6, 7, 9, 9, 8, 8, 6, 3, 10, 11, 11, 12], vatRate: 20, costRate: 55 },
  ];
  f.expenses = [
    { id: uid(), name: "Loyer et charges", category: "Locaux", mode: "fixe", annualAmount: 36000, pctOfRevenue: 0, growth: 2, vatRate: 20 },
    { id: uid(), name: "Honoraires (expert-comptable, avocat)", category: "Honoraires", mode: "fixe", annualAmount: 12000, pctOfRevenue: 0, growth: 2, vatRate: 20 },
    { id: uid(), name: "Assurances", category: "Assurances", mode: "fixe", annualAmount: 4000, pctOfRevenue: 0, growth: 3, vatRate: 0 },
    { id: uid(), name: "Logiciels et télécoms", category: "Informatique", mode: "fixe", annualAmount: 9000, pctOfRevenue: 0, growth: 5, vatRate: 20 },
    { id: uid(), name: "Commissions commerciales", category: "Commercial", mode: "pct_ca", annualAmount: 0, pctOfRevenue: 3, growth: 0, vatRate: 20 },
  ];
  f.staff = [
    { id: uid(), name: "Dirigeant (assimilé salarié)", count: 1, grossAnnual: 60000, employerRate: 42, raise: 3, startMonth: 0, endMonth: null },
    { id: uid(), name: "Consultants", count: 2, grossAnnual: 42000, employerRate: 45, raise: 3, startMonth: 0, endMonth: null },
    { id: uid(), name: "Assistant(e)", count: 1, grossAnnual: 28000, employerRate: 30, raise: 2, startMonth: 6, endMonth: null },
  ];
  f.taxesAnnual = 3000;
  f.investments = [
    { id: uid(), name: "Matériel informatique", amount: 15000, month: 0, years: 3, vatRate: 20 },
    { id: uid(), name: "Agencements", amount: 30000, month: 1, years: 10, vatRate: 20 },
  ];
  f.loans = [
    { id: uid(), name: "Prêt bancaire", amount: 50000, month: 0, rate: 4.2, durationMonths: 60, deferMonths: 6, existing: false },
  ];
  f.fundings = [
    { id: uid(), name: "Capital social", kind: "capital", amount: 30000, month: 0 },
    { id: uid(), name: "Compte courant d'associé", kind: "compte_courant", amount: 20000, month: 0 },
  ];
  f.wc = { clientDays: 45, supplierDays: 30, stockDays: 30 };
  f.payoutRatio = 30;
  return f;
}
