import type { ReportSettings } from "../forecast/types";

export type PLCat =
  | "revenue" | "consumption" | "externalCharges" | "otherOperating" | "taxes" | "personnel"
  | "depreciation" | "financial" | "exceptional" | "incomeTax";

export type BSCat =
  | "fixedAssets" | "inventory" | "receivables" | "otherAssets" | "cash"
  | "equity" | "provisions" | "financialDebt" | "currentAccounts" | "payables" | "taxSocialDebts" | "otherDebts";

export interface Override {
  id: string;
  /** Préfixe de compte (ex. 6226, 455100) */
  prefix: string;
  category: PLCat | BSCat;
}

export type ReportingFormat = "diagnostic" | "bilan" | "reporting";
export type SectorKey = "general" | "chr" | "hotellerie" | "btp" | "commerce" | "services" | "saas";

export interface ReportingInput {
  version: 1;
  companyName: string;
  /** Format de présentation */
  format: ReportingFormat;
  /** Modèle sectoriel (indicateurs de gestion, découpage du CA) */
  sector: SectorKey;
  /** Données de gestion hors comptabilité : clé de donnée → mois (AAAA-MM) → valeur */
  external: Record<string, Record<string, number>>;
  /** Premier mois de l'exercice (1 = janvier) */
  fiscalStartMonth: number;
  /** Libellés des comptes */
  accounts: Record<string, string>;
  /** Mouvements par mois (AAAA-MM) et par compte : [débit, crédit] */
  months: Record<string, Record<string, [number, number]>>;
  sources: { kind: "pennylane" | "fec"; label: string; at: string }[];
  overrides: Override[];
  budgetProjectId: string | null;
  /** Mois de référence du reporting (AAAA-MM), null = dernier mois disponible */
  refMonth: string | null;
  comments: Record<string, string>;
  report?: ReportSettings;
}

export type PL = Record<PLCat, number>;
export type BS = Record<BSCat, number>;

export interface MonthData {
  ym: string;
  /** Exercice (année de début) */
  fy: number;
  /** Rang du mois dans l'exercice (0 à 11) */
  idx: number;
  pl: PL;
  bs: BS;
}

export interface Derived {
  revenue: number;
  grossMargin: number;
  valueAdded: number;
  ebitda: number;
  ebit: number;
  preTax: number;
  netResult: number;
  caf: number;
}
