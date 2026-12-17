import type { HistoryPL, ReportSettings } from "../forecast/types";

/** Bilan simplifié d'un exercice clos */
export interface HistBS {
  fixedAssetsNet: number;
  inventory: number;
  receivables: number;
  otherAssets: number;
  cash: number;
  equity: number;
  provisions: number;
  financialDebt: number;
  currentAccounts: number;
  operatingDebts: number;
  otherDebts: number;
}

export interface HistYear {
  id: string;
  label: string;
  pl: HistoryPL;
  bs: HistBS;
}

/** Lignes du compte de résultat sur lesquelles porte un retraitement */
export type PLLine =
  | "revenue" | "consumption" | "externalCharges" | "taxes" | "personnel"
  | "depreciation" | "financialResult" | "exceptionalResult";

export interface Restatement {
  id: string;
  label: string;
  line: PLLine;
  /** Impact sur le résultat, par exercice historique (+ améliore, − dégrade) */
  amounts: number[];
  /** Soumis à l'IS (effet d'impôt au taux marginal) */
  taxEffect: boolean;
}

export interface LabeledAmount {
  id: string;
  label: string;
  amount: number;
}

export type MultipleBase = "revenue" | "ebitda" | "ebit" | "netResult";
export interface MultipleLine { id: string; base: MultipleBase; multiple: number }

export type CapBase = "ebitda" | "ebit" | "netResult" | "caf";
export interface CapLine { id: string; base: CapBase; rate: number }

export interface ValuationInput {
  version: 1;
  companyName: string;
  valuationDate: string;
  diagnostic: Record<string, string>;
  years: HistYear[];
  restatements: Restatement[];
  /** Poids de chaque exercice dans le normatif (même ordre que years) */
  weights: number[];
  normative: {
    excludeExceptional: boolean;
    /** Taux marginal pour l'effet d'impôt des retraitements (%) */
    marginalTaxRate: number;
    /** IS normatif : taux réduit PME applicable */
    smeReducedRate: boolean;
  };
  bridge: {
    /** Comptes courants d'associés traités comme dette financière */
    currentAccountsAsDebt: boolean;
    adjustments: LabeledAmount[];
  };
  methods: {
    patrimonial: {
      revaluations: LabeledAmount[];
      goodwill: boolean;
      /** Rémunération normale de l'actif (%) */
      assetReturnRate: number;
      /** Taux d'actualisation de la rente (%) */
      discountRate: number;
      years: number;
    };
    multiples: MultipleLine[];
    capitalisation: CapLine[];
    buyout: {
      maintenanceCapex: number;
      existingLoanRepayments: number;
      /** Part du flux affectée au remboursement (%) */
      debtShare: number;
      loanYears: number;
      loanRate: number;
      /** Apport du repreneur en % du prix */
      equityShare: number;
    };
    dcf: {
      source: "normatif" | "previsionnel";
      forecastProjectId: string | null;
      years: number;
      /** Croissance annuelle des flux sur l'horizon explicite (source normative) */
      growth: number;
      maintenanceCapex: number;
      /** BFR normatif en % du CA (source normative) */
      wcPct: number;
      discountRate: number;
      perpetualGrowth: number;
      /** Flux saisis à la main (null = calculé) */
      overrides: (number | null)[];
    };
  };
  synthesis: {
    selected: Record<string, { on: boolean; weight: number }>;
    retained: number | null;
    comment: string;
  };
  comments: Record<string, string>;
  report?: ReportSettings;
}

export interface NormativePL {
  revenue: number;
  consumption: number;
  externalCharges: number;
  taxes: number;
  personnel: number;
  ebitda: number;
  depreciation: number;
  ebit: number;
  financialResult: number;
  exceptionalResult: number;
  preTax: number;
  incomeTax: number;
  netResult: number;
  caf: number;
}

export interface MethodResult {
  key: string;
  family: "patrimoniale" | "comparables" | "rentabilite" | "reprenabilite" | "dcf";
  label: string;
  /** Valeur des titres */
  value: number;
  /** Valeur d'entreprise, si la méthode passe par elle */
  ev: number | null;
}

export interface ValuationResult {
  restatedYears: NormativePL[];
  originalYears: NormativePL[];
  normative: NormativePL;
  lastBS: HistBS | null;
  netDebt: number;
  adjustmentsTotal: number;
  patrimonial: { anc: number; revaluations: number; ancc: number; superProfit: number; goodwill: number; value: number };
  multiples: MethodResult[];
  capitalisation: MethodResult[];
  buyout: { freeFlow: number; annualCapacity: number; factor: number; debt: number; equity: number; value: number };
  dcf: { flows: { label: string; fcf: number; discounted: number }[]; terminal: number; terminalDiscounted: number; ev: number; value: number; error: string | null };
  methods: MethodResult[];
  synthesis: { weighted: number; low: number; high: number; retained: number; count: number };
}
