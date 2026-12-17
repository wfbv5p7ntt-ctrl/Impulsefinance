import type { PeriodCol } from "./periods";
import type { YearSummary } from "./types";

export interface StatementRow<T = any> {
  label: string;
  get: (x: T) => number;
  kind?: "total" | "section" | "pct" | "sub" | "num";
  /** Affichage en négatif (charges) */
  neg?: boolean;
  /** Ligne masquée lorsqu'elle est nulle sur toutes les colonnes */
  hideIfZero?: boolean;
}

const sec = (label: string): StatementRow => ({ label, get: () => 0, kind: "section" });

export const PNL: StatementRow<PeriodCol>[] = [
  { label: "Ventes de marchandises", get: (c) => c.salesOfGoods, kind: "sub" },
  { label: "Production vendue (biens et services)", get: (c) => c.production, kind: "sub" },
  { label: "Chiffre d'affaires", get: (c) => c.revenue, kind: "total" },
  { label: "Coûts variables (achats consommés)", get: (c) => c.consumption, neg: true },
  { label: "Marge brute", get: (c) => c.grossMargin, kind: "total" },
  { label: "Charges externes", get: (c) => c.externalCharges, neg: true },
  { label: "Impôts et taxes", get: (c) => c.taxes, neg: true },
  { label: "Frais de personnel", get: (c) => c.personnel, neg: true },
  { label: "Excédent brut d'exploitation (EBE)", get: (c) => c.ebitda, kind: "total" },
  { label: "Dotations aux amortissements", get: (c) => c.depreciation, neg: true },
  { label: "Résultat d'exploitation", get: (c) => c.operatingResult, kind: "total" },
  { label: "Résultat financier", get: (c) => c.financialResult },
  { label: "Résultat exceptionnel", get: (c) => c.exceptionalResult },
  { label: "Impôt sur les sociétés", get: (c) => c.incomeTax, neg: true },
  { label: "dont contribution sociale sur l'IS (3,3 %)", get: (c) => c.socialContribution, neg: true, kind: "sub", hideIfZero: true },
  { label: "Résultat net", get: (c) => c.netResult, kind: "total" },
  sec("Indicateurs"),
  { label: "Marge brute (% du CA)", get: (c) => c.grossMarginRate, kind: "pct" },
  { label: "EBE (% du CA)", get: (c) => c.ebitdaMargin, kind: "pct" },
  { label: "Résultat net (% du CA)", get: (c) => c.netMargin, kind: "pct" },
  { label: "Capacité d'autofinancement", get: (c) => c.caf },
];

export const SIG: StatementRow<PeriodCol>[] = [
  { label: "Ventes de marchandises", get: (c) => c.salesOfGoods },
  { label: "Coût d'achat des marchandises vendues", get: (c) => (c.revenue ? (c.consumption * c.salesOfGoods) / c.revenue : 0), neg: true },
  { label: "Production de l'exercice", get: (c) => c.production },
  { label: "Marge globale", get: (c) => c.grossMargin, kind: "total" },
  { label: "Consommations en provenance des tiers", get: (c) => c.externalCharges, neg: true },
  { label: "Valeur ajoutée", get: (c) => c.valueAdded, kind: "total" },
  { label: "Impôts, taxes et versements assimilés", get: (c) => c.taxes, neg: true },
  { label: "Salaires et traitements", get: (c) => c.salaries, neg: true },
  { label: "Charges sociales", get: (c) => c.socialCharges, neg: true },
  { label: "Excédent brut d'exploitation", get: (c) => c.ebitda, kind: "total" },
  { label: "Dotations aux amortissements", get: (c) => c.depreciation, neg: true },
  { label: "Résultat d'exploitation", get: (c) => c.operatingResult, kind: "total" },
  { label: "Résultat financier", get: (c) => c.financialResult },
  { label: "Résultat courant avant impôts", get: (c) => c.operatingResult + c.financialResult, kind: "total" },
  { label: "Résultat exceptionnel", get: (c) => c.exceptionalResult },
  { label: "Impôt sur les bénéfices", get: (c) => c.incomeTax, neg: true },
  { label: "dont contribution sociale sur l'IS (3,3 %)", get: (c) => c.socialContribution, neg: true, kind: "sub", hideIfZero: true },
  { label: "Résultat de l'exercice", get: (c) => c.netResult, kind: "total" },
];

export const CASH: StatementRow<PeriodCol>[] = [
  { label: "Trésorerie d'ouverture", get: (c) => c.cashStart, kind: "total" },
  sec("Encaissements"),
  { label: "Clients (TTC)", get: (c) => c.cashIn.customers },
  { label: "Emprunts", get: (c) => c.cashIn.loans },
  { label: "Apports en capital", get: (c) => c.cashIn.capital },
  { label: "Comptes courants d'associés", get: (c) => c.cashIn.currentAccounts },
  { label: "Produits exceptionnels", get: (c) => c.cashIn.exceptional },
  { label: "Total encaissements", get: (c) => c.cashIn.total, kind: "total" },
  sec("Décaissements"),
  { label: "Fournisseurs et charges (TTC)", get: (c) => c.cashOut.suppliers },
  { label: "Salaires", get: (c) => c.cashOut.salaries },
  { label: "Charges sociales", get: (c) => c.cashOut.socialCharges },
  { label: "TVA reversée", get: (c) => c.cashOut.vat },
  { label: "Impôts et taxes", get: (c) => c.cashOut.taxes },
  { label: "Impôt sur les sociétés (acomptes et solde)", get: (c) => c.cashOut.incomeTax },
  { label: "Investissements (TTC)", get: (c) => c.cashOut.investments },
  { label: "Remboursement d'emprunts", get: (c) => c.cashOut.loanPrincipal },
  { label: "Intérêts", get: (c) => c.cashOut.interest },
  { label: "Dividendes", get: (c) => c.cashOut.dividends },
  { label: "Charges exceptionnelles", get: (c) => c.cashOut.exceptional },
  { label: "Dettes d'ouverture réglées", get: (c) => c.cashOut.openingDebts },
  { label: "Total décaissements", get: (c) => c.cashOut.total, kind: "total" },
  { label: "Flux net de la période", get: (c) => c.netCashFlow, kind: "total" },
  { label: "Trésorerie de clôture", get: (c) => c.cashEnd, kind: "total" },
];

const b = (f: (x: NonNullable<PeriodCol["balance"]>) => number) => (c: PeriodCol) => (c.balance ? f(c.balance) : 0);

export const BALANCE: StatementRow<PeriodCol>[] = [
  sec("Actif"),
  { label: "Immobilisations brutes", get: b((x) => x.fixedAssetsGross) },
  { label: "Amortissements cumulés", get: b((x) => x.depreciationCum), neg: true },
  { label: "Immobilisations nettes", get: b((x) => x.fixedAssetsNet), kind: "total" },
  { label: "Stocks", get: b((x) => x.inventory) },
  { label: "Créances clients", get: b((x) => x.receivables) },
  { label: "Crédit de TVA", get: b((x) => x.vatCredit) },
  { label: "Créance d'IS (acomptes)", get: b((x) => x.incomeTaxReceivable) },
  { label: "Autres créances", get: b((x) => x.otherAssets) },
  { label: "Trésorerie", get: b((x) => x.cash) },
  { label: "Total actif", get: b((x) => x.totalAssets), kind: "total" },
  sec("Passif"),
  { label: "Capitaux propres", get: b((x) => x.equity), kind: "total" },
  { label: "dont résultat de l'exercice", get: b((x) => x.resultOfYear), kind: "sub" },
  { label: "Emprunts", get: b((x) => x.loans) },
  { label: "Comptes courants d'associés", get: b((x) => x.currentAccounts) },
  { label: "Dettes fournisseurs", get: b((x) => x.payables) },
  { label: "Dettes sociales", get: b((x) => x.socialDebts) },
  { label: "TVA à payer", get: b((x) => x.vatDue) },
  { label: "IS à payer", get: b((x) => x.incomeTaxDue) },
  { label: "Autres dettes", get: b((x) => x.otherDebts) },
  { label: "Total passif", get: b((x) => x.totalLiabilities), kind: "total" },
];

export const FINANCING: StatementRow<YearSummary>[] = [
  sec("Ressources"),
  { label: "Capacité d'autofinancement", get: (y) => y.financingPlan.caf },
  { label: "Apports en capital", get: (y) => y.financingPlan.capital },
  { label: "Comptes courants d'associés", get: (y) => y.financingPlan.currentAccounts },
  { label: "Emprunts nouveaux", get: (y) => y.financingPlan.newLoans },
  { label: "Total ressources", get: (y) => y.financingPlan.totalResources, kind: "total" },
  sec("Emplois"),
  { label: "Investissements HT", get: (y) => y.financingPlan.investments },
  { label: "Remboursements d'emprunts", get: (y) => y.financingPlan.loanRepayments },
  { label: "Dividendes versés", get: (y) => y.financingPlan.dividends },
  { label: "Variation du BFR", get: (y) => y.financingPlan.wcnChange },
  { label: "Total emplois", get: (y) => y.financingPlan.totalUses, kind: "total" },
  { label: "Variation de trésorerie", get: (y) => y.financingPlan.cashChange, kind: "total" },
  sec("Indicateurs"),
  { label: "BFR fin d'exercice", get: (y) => y.workingCapitalNeed },
  { label: "Seuil de rentabilité (CA)", get: (y) => y.ratios.breakEvenRevenue },
  { label: "Effectif moyen (ETP)", get: (y) => y.headcount, kind: "num" },
  { label: "Endettement / capitaux propres", get: (y) => y.ratios.gearing, kind: "pct" },
];
