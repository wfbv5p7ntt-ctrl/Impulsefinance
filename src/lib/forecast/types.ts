// Hypothèses du prévisionnel. Montants HT en euros sauf mention contraire.
// Les index de mois partent de 0 (= premier mois du premier exercice prévisionnel).

export type RevenueMode = "croissance" | "manuel" | "volume_prix" | "pct_ligne";

export interface RevenueLine {
  id: string;
  name: string;
  /** Méthode de calcul du CA annuel */
  mode: RevenueMode;
  /** Mode manuel : CA HT par exercice */
  amounts: number[];
  /** Mode volume × prix : volumes et prix unitaires HT par exercice */
  volumes: number[];
  prices: number[];
  unitLabel: string;
  /** Mode % d'une autre ligne */
  refId: string | null;
  pct: number;
  /** Délai d'encaissement propre à la ligne (jours), null = délai clients général */
  clientDays: number | null;
  /** Nature : détermine le classement dans les SIG */
  kind: "marchandises" | "production" | "services";
  /** CA HT de l'exercice 1 */
  year1Amount: number;
  /** Croissance annuelle en % pour les exercices 2, 3, ... (longueur = years - 1) */
  growth: number[];
  /** 12 coefficients de saisonnalité (normalisés automatiquement). Vide = linéaire. */
  seasonality: number[];
  /** Taux de TVA en % */
  vatRate: number;
  /** Coût d'achat consommé (marchandises / matières) en % du CA */
  costRate: number;
}

export interface ExpenseLine {
  id: string;
  name: string;
  category: string;
  mode: "fixe" | "pct_ca";
  /** Montant annuel HT de l'exercice 1 (mode fixe) */
  annualAmount: number;
  /** % du CA total (mode pct_ca) */
  pctOfRevenue: number;
  /** Croissance annuelle en % (mode fixe) */
  growth: number;
  vatRate: number;
}

export interface StaffLine {
  id: string;
  name: string;
  count: number;
  /** Salaire brut annuel par personne, exercice 1 */
  grossAnnual: number;
  /** Taux de charges patronales en % du brut */
  employerRate: number;
  /** Augmentation annuelle en % */
  raise: number;
  startMonth: number;
  /** Dernier mois inclus ; null = jusqu'à la fin */
  endMonth: number | null;
}

export interface Investment {
  id: string;
  name: string;
  amount: number;
  month: number;
  /** Durée d'amortissement linéaire en années (0 = non amortissable, ex. terrain) */
  years: number;
  vatRate: number;
}

export interface Loan {
  id: string;
  name: string;
  /** Capital emprunté, ou capital restant dû si existing = true */
  amount: number;
  month: number;
  /** Taux annuel en % */
  rate: number;
  /** Durée totale en mois (différé compris) */
  durationMonths: number;
  /** Différé d'amortissement en mois (intérêts seuls) */
  deferMonths: number;
  /** Emprunt déjà au bilan d'ouverture : pas d'encaissement */
  existing: boolean;
}

export interface ExceptionalLine {
  id: string;
  name: string;
  kind: "produit" | "charge";
  amount: number;
  month: number;
}

/** Compte de résultat réel du dernier exercice clos (import Pennylane ou saisie) */
export interface HistoryPL {
  label: string;
  revenue: number;
  consumption: number;
  externalCharges: number;
  taxes: number;
  salaries: number;
  socialCharges: number;
  depreciation: number;
  financialResult: number;
  exceptionalResult: number;
  incomeTax: number;
}

export interface ReportSettings {
  title: string;
  subtitle: string;
  coverColor: string;
  coverImage: string | null;
  showClientLogo: boolean;
  clientLogo: string | null;
  draft: boolean;
  confidential: boolean;
  presentation: string;
  attestation: string;
  conclusion: string;
  comments: Record<string, string>;
  sections: Record<string, boolean>;
  unit: "eur" | "keur";
}

export type ScenarioKey = "central" | "pessimiste" | "optimiste";

/** Écarts appliqués aux hypothèses centrales */
export interface ScenarioAdjust {
  /** Variation du chiffre d'affaires (%) */
  revenuePct: number;
  /** Variation du taux de coût variable (points) */
  variableCostPts: number;
  /** Variation des charges externes fixes (%) */
  expensesPct: number;
  /** Variation de la masse salariale (%) */
  staffPct: number;
  /** Allongement du délai d'encaissement clients (jours) */
  clientDaysDelta: number;
}

export interface Scenarios {
  active: ScenarioKey;
  pessimiste: ScenarioAdjust;
  optimiste: ScenarioAdjust;
}

export interface Funding {
  id: string;
  name: string;
  kind: "capital" | "compte_courant";
  amount: number;
  month: number;
}

/** Bilan d'ouverture (dernier bilan clos ou import Pennylane). Les capitaux propres sont déduits. */
export interface OpeningBalance {
  fixedAssetsNet: number;
  /** Dotation annuelle aux amortissements des immobilisations existantes */
  existingDepreciation: number;
  inventory: number;
  receivables: number;
  otherAssets: number;
  cash: number;
  payables: number;
  taxSocialDebts: number;
  /** Autres dettes, dont comptes courants d'associés existants */
  otherDebts: number;
}

export interface ForecastInput {
  version: 1;
  companyName: string;
  /** Premier mois, format AAAA-MM */
  startDate: string;
  years: number;
  revenues: RevenueLine[];
  expenses: ExpenseLine[];
  staff: StaffLine[];
  /** Impôts et taxes annuels (CFE, CVAE, taxe d'apprentissage...) */
  taxesAnnual: number;
  investments: Investment[];
  loans: Loan[];
  fundings: Funding[];
  exceptionals: ExceptionalLine[];
  opening: OpeningBalance;
  history: HistoryPL | null;
  scenarios: Scenarios;
  report?: ReportSettings;
  wc: {
    clientDays: number;
    supplierDays: number;
    /** Stock en jours d'achats consommés */
    stockDays: number;
  };
  tax: {
    /** Taux réduit d'IS (PME) */
    reducedRate: number;
    reducedCeiling: number;
    normalRate: number;
    /** Délai de paiement de l'IS après la clôture, en mois */
    paymentDelayMonths: number;
    /** Quatre acomptes de 25 % de l'IS de l'exercice précédent (mois 3, 6, 9 et 12 de l'exercice) */
    installments: boolean;
    /** Capital entièrement libéré et détenu à 75 % au moins par des personnes physiques (condition PME) */
    smeOwnership: boolean;
  };
  /** % du résultat net distribué l'exercice suivant (mois 6 après clôture) */
  payoutRatio: number;
}

export interface MonthRow {
  label: string;
  year: number;
  revenue: number;
  revenueByKind: Record<RevenueLine["kind"], number>;
  consumption: number;
  purchases: number;
  externalCharges: number;
  taxes: number;
  salaries: number;
  socialCharges: number;
  ebitda: number;
  depreciation: number;
  operatingResult: number;
  interest: number;
  exceptionalResult: number;
  preTaxResult: number;
  /** IS + contribution sociale (comptabilisés à la clôture) */
  incomeTax: number;
  /** dont contribution sociale sur l'IS (3,3 %) */
  socialContribution: number;
  netResult: number;
  headcount: number;
  // Trésorerie
  cashIn: { customers: number; loans: number; capital: number; currentAccounts: number; exceptional: number; total: number };
  cashOut: {
    suppliers: number;
    salaries: number;
    socialCharges: number;
    vat: number;
    taxes: number;
    incomeTax: number;
    investments: number;
    loanPrincipal: number;
    interest: number;
    dividends: number;
    openingDebts: number;
    exceptional: number;
    total: number;
  };
  netCashFlow: number;
  cashEnd: number;
  // Bilan de fin de mois
  balance: BalanceSheet;
}

export interface BalanceSheet {
  fixedAssetsGross: number;
  depreciationCum: number;
  fixedAssetsNet: number;
  inventory: number;
  receivables: number;
  vatCredit: number;
  otherAssets: number;
  cash: number;
  totalAssets: number;
  equity: number;
  shareCapitalAdded: number;
  resultOfYear: number;
  loans: number;
  currentAccounts: number;
  payables: number;
  socialDebts: number;
  vatDue: number;
  incomeTaxDue: number;
  /** Acomptes d'IS versés au-delà de l'IS dû (créance sur l'État) */
  incomeTaxReceivable: number;
  otherDebts: number;
  totalLiabilities: number;
}

export interface YearSummary {
  index: number;
  label: string;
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
  ebitda: number;
  depreciation: number;
  operatingResult: number;
  interest: number;
  exceptionalResult: number;
  preTaxResult: number;
  incomeTax: number;
  socialContribution: number;
  netResult: number;
  caf: number;
  headcount: number;
  fixedCosts: number;
  variableCosts: number;
  balance: BalanceSheet;
  workingCapitalNeed: number;
  financingPlan: {
    caf: number;
    capital: number;
    currentAccounts: number;
    newLoans: number;
    totalResources: number;
    investments: number;
    loanRepayments: number;
    dividends: number;
    wcnChange: number;
    totalUses: number;
    cashChange: number;
  };
  ratios: {
    ebitdaMargin: number;
    netMargin: number;
    breakEvenRevenue: number;
    gearing: number;
  };
}

export interface ForecastResult {
  months: MonthRow[];
  years: YearSummary[];
  /** CA mensuel HT par ligne (même ordre que input.revenues) */
  revenueByLine: number[][];
  checks: { maxBalanceGap: number; minCash: number; minCashMonth: string };
}
