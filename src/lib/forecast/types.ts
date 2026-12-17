// Hypothèses du prévisionnel. Montants HT en euros sauf mention contraire.
// Les index de mois partent de 0 (= premier mois du premier exercice prévisionnel).

export interface RevenueLine {
  id: string;
  name: string;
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
  opening: OpeningBalance;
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
  preTaxResult: number;
  incomeTax: number;
  netResult: number;
  // Trésorerie
  cashIn: { customers: number; loans: number; capital: number; currentAccounts: number; total: number };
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
  preTaxResult: number;
  incomeTax: number;
  netResult: number;
  caf: number;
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
  checks: { maxBalanceGap: number; minCash: number; minCashMonth: string };
}
