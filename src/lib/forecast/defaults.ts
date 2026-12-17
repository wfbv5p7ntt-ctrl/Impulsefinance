import type { ForecastInput, ReportSettings, RevenueLine, Scenarios } from "./types";

export const uid = () => Math.random().toString(36).slice(2, 10);

export function nextYearStart(): string {
  const d = new Date();
  return `${d.getFullYear() + 1}-01`;
}

export function newRevenueLine(years: number, patch: Partial<RevenueLine> = {}): RevenueLine {
  return {
    id: uid(),
    name: "Nouvelle activité",
    kind: "services",
    mode: "croissance",
    year1Amount: 0,
    growth: Array(Math.max(0, years - 1)).fill(0),
    amounts: Array(years).fill(0),
    volumes: Array(years).fill(0),
    prices: Array(years).fill(0),
    unitLabel: "unités",
    refId: null,
    pct: 0,
    clientDays: null,
    seasonality: [],
    vatRate: 20,
    costRate: 0,
    ...patch,
  };
}

export const DEFAULT_ATTESTATION = `À la demande de la direction de {societe}, nous avons établi les informations financières prévisionnelles ci-jointes, couvrant la période du {debut} au {fin} : compte de résultat, plan de trésorerie, bilan et plan de financement prévisionnels. Elles font apparaître pour le premier exercice un chiffre d'affaires de {ca1} et un résultat net de {rn1}.

Notre intervention a été conduite selon les normes professionnelles de l'Ordre des experts-comptables applicables aux missions sans assurance, conformément à notre lettre de mission.

Les hypothèses retenues relèvent de la responsabilité de la direction ; elles sont présentées dans la partie « Hypothèses » du présent dossier. Nous avons traduit ces hypothèses en données chiffrées et contrôlé la cohérence arithmétique des états entre eux, sans vérifier le bien-fondé des hypothèses elles-mêmes. Ces travaux ne constituent ni un audit ni un examen limité.

Les prévisions portent sur des événements futurs par nature incertains : les résultats effectifs pourront s'en écarter de manière significative. Nous n'exprimons en conséquence aucune assurance sur leur réalisation.

Ce document est établi à l'usage exclusif de {societe} et de ses partenaires financiers dans le cadre de [objet : demande de financement…]. Il ne peut être diffusé à d'autres fins sans notre accord.`;

export const REPORT_SECTIONS: { key: string; label: string; group: string }[] = [
  { key: "sommaire", label: "Sommaire", group: "Introduction" },
  { key: "attestation", label: "Attestation de l'expert-comptable", group: "Introduction" },
  { key: "presentation", label: "Présentation de la société", group: "Introduction" },
  { key: "synthese", label: "Résumé exécutif", group: "Introduction" },
  { key: "visuels", label: "Visuels", group: "Introduction" },
  { key: "scenarios", label: "Scénarios et sensibilité", group: "Introduction" },
  { key: "cr", label: "Compte de résultat", group: "États financiers" },
  { key: "sig", label: "Soldes intermédiaires de gestion", group: "États financiers" },
  { key: "tresorerie", label: "Plan de trésorerie (annuel)", group: "États financiers" },
  { key: "bilan", label: "Bilan", group: "États financiers" },
  { key: "financement", label: "Plan de financement", group: "États financiers" },
  { key: "h_ca", label: "Chiffre d'affaires", group: "Hypothèses" },
  { key: "h_charges", label: "Charges externes et taxes", group: "Hypothèses" },
  { key: "h_personnel", label: "Personnel et effectifs", group: "Hypothèses" },
  { key: "h_invest", label: "Investissements", group: "Hypothèses" },
  { key: "h_financement", label: "Financements", group: "Hypothèses" },
  { key: "a_cr_mensuel", label: "Compte de résultat mensuel", group: "Annexes" },
  { key: "a_treso_mensuelle", label: "Plan de trésorerie mensuel", group: "Annexes" },
  { key: "fin", label: "Conclusion et page de fin", group: "Annexes" },
];

export function defaultReport(): ReportSettings {
  return {
    title: "Prévisionnel",
    subtitle: "Business plan",
    coverColor: "",
    coverImage: null,
    showClientLogo: false,
    clientLogo: null,
    draft: true,
    confidential: true,
    presentation: "",
    attestation: DEFAULT_ATTESTATION,
    conclusion: "",
    comments: {},
    sections: Object.fromEntries(REPORT_SECTIONS.map((s) => [s.key, !s.key.startsWith("a_")])),
    unit: "keur",
  };
}

/** Complète des données enregistrées avec une version antérieure du modèle. */
export function defaultScenarios(): Scenarios {
  return {
    active: "central",
    pessimiste: { revenuePct: -15, variableCostPts: 2, expensesPct: 5, staffPct: 0, clientDaysDelta: 15 },
    optimiste: { revenuePct: 10, variableCostPts: -1, expensesPct: 0, staffPct: 0, clientDaysDelta: 0 },
  };
}

export function normalizeForecast(raw: unknown, companyName = ""): ForecastInput {
  const base = emptyForecast(companyName);
  const s = (raw ?? {}) as Partial<ForecastInput>;
  const years = s.years ?? base.years;
  const report = { ...defaultReport(), ...(s.report ?? {}) };
  report.sections = { ...defaultReport().sections, ...(s.report?.sections ?? {}) };
  return {
    ...base,
    ...s,
    revenues: (s.revenues ?? []).map((r) => newRevenueLine(years, { ...r, id: r.id })),
    exceptionals: s.exceptionals ?? [],
    history: s.history ?? null,
    scenarios: {
      ...defaultScenarios(),
      ...(s.scenarios ?? {}),
      pessimiste: { ...defaultScenarios().pessimiste, ...(s.scenarios?.pessimiste ?? {}) },
      optimiste: { ...defaultScenarios().optimiste, ...(s.scenarios?.optimiste ?? {}) },
    },
    opening: { ...base.opening, ...(s.opening ?? {}) },
    wc: { ...base.wc, ...(s.wc ?? {}) },
    tax: { ...base.tax, ...(s.tax ?? {}) },
    report,
  };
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
    exceptionals: [],
    history: null,
    scenarios: defaultScenarios(),
    report: defaultReport(),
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
    tax: { reducedRate: 15, reducedCeiling: 42500, normalRate: 25, paymentDelayMonths: 5, installments: true, smeOwnership: true },
    payoutRatio: 0,
  };
}

/** Jeu d'exemple : création d'une société de services avec un peu de négoce. */
export function demoForecast(): ForecastInput {
  const f = emptyForecast("Société exemple");
  const conseil = newRevenueLine(3, { name: "Prestations de conseil", mode: "volume_prix", volumes: [600, 680, 740], prices: [600, 615, 630], unitLabel: "jours" });
  f.revenues = [
    conseil,
    newRevenueLine(3, { name: "Vente de matériel", kind: "marchandises", year1Amount: 120000, growth: [10, 10], seasonality: [6, 7, 9, 9, 8, 8, 6, 3, 10, 11, 11, 12], costRate: 55, clientDays: 30 }),
    newRevenueLine(3, { name: "Remises commerciales", mode: "pct_ligne", refId: conseil.id, pct: -2 }),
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
