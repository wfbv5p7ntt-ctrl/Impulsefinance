import type { HistBS, HistYear, ValuationInput } from "./types";
import type { HistoryPL, ReportSettings } from "../forecast/types";
import { defaultReport, uid } from "../forecast/defaults";

export const DIAGNOSTIC: { key: string; title: string; hint: string; fields: [string, string][] }[] = [
  { key: "presentation", title: "Présentation de l'entreprise", hint: "Identité, activité, gouvernance, capital", fields: [
    ["denomination", "Dénomination sociale"], ["forme", "Forme juridique"], ["creation", "Date de création"],
    ["activite", "Activité et produits"], ["capital", "Actionnariat et répartition du capital"], ["dirigeants", "Dirigeants et rôles clés"],
  ] },
  { key: "marche", title: "Marché et environnement", hint: "Taille, tendances, réglementation", fields: [
    ["taille", "Taille et dynamique du marché"], ["tendances", "Tendances et facteurs de croissance"], ["cycle", "Cyclicité et saisonnalité"], ["risques_marche", "Risques sectoriels"],
  ] },
  { key: "concurrence", title: "Positionnement concurrentiel", hint: "Concurrents, avantages, barrières", fields: [
    ["concurrents", "Principaux concurrents"], ["avantages", "Avantages concurrentiels"], ["barrieres", "Barrières à l'entrée"], ["prix", "Politique de prix"],
  ] },
  { key: "clients", title: "Clients et commercial", hint: "Concentration, contrats, récurrence", fields: [
    ["portefeuille", "Portefeuille clients"], ["concentration", "Concentration (part des 5 premiers clients)"], ["contrats", "Contrats et récurrence"], ["commercial", "Organisation commerciale"],
  ] },
  { key: "moyens", title: "Moyens d'exploitation", hint: "Locaux, équipements, fournisseurs", fields: [
    ["locaux", "Locaux et bail"], ["equipements", "Équipements et investissements"], ["fournisseurs", "Fournisseurs clés et dépendances"], ["si", "Systèmes d'information"],
  ] },
  { key: "humain", title: "Capital humain", hint: "Équipe, dépendance au dirigeant", fields: [
    ["effectif", "Effectif et organisation"], ["cles", "Personnes clés"], ["dependance", "Dépendance au dirigeant"], ["social", "Climat social et rémunérations"],
  ] },
  { key: "juridique", title: "Juridique, fiscal et réglementaire", hint: "Litiges, conformité, engagements", fields: [
    ["litiges", "Litiges en cours"], ["fiscal", "Situation fiscale et sociale"], ["engagements", "Engagements hors bilan"], ["autorisations", "Autorisations et agréments"], ["pi", "Propriété intellectuelle"],
  ] },
  { key: "swot", title: "SWOT et incidence sur la valeur", hint: "Synthèse du diagnostic", fields: [
    ["forces", "Forces"], ["faiblesses", "Faiblesses"], ["opportunites", "Opportunités"], ["menaces", "Menaces"], ["incidence", "Incidence sur la valeur"], ["prime", "Prime ou décote envisagée"],
  ] },
];

export const PL_LINES: { key: keyof HistoryPL | "personnel"; label: string; charge: boolean }[] = [
  { key: "revenue", label: "Chiffre d'affaires", charge: false },
  { key: "consumption", label: "Achats consommés", charge: true },
  { key: "externalCharges", label: "Charges externes", charge: true },
  { key: "taxes", label: "Impôts et taxes", charge: true },
  { key: "personnel", label: "Frais de personnel", charge: true },
  { key: "depreciation", label: "Dotations aux amortissements et provisions", charge: true },
  { key: "financialResult", label: "Résultat financier", charge: false },
  { key: "exceptionalResult", label: "Résultat exceptionnel", charge: false },
];

export const BS_LINES: { key: keyof HistBS; label: string; side: "actif" | "passif" }[] = [
  { key: "fixedAssetsNet", label: "Immobilisations nettes", side: "actif" },
  { key: "inventory", label: "Stocks", side: "actif" },
  { key: "receivables", label: "Créances clients", side: "actif" },
  { key: "otherAssets", label: "Autres créances", side: "actif" },
  { key: "cash", label: "Trésorerie", side: "actif" },
  { key: "equity", label: "Capitaux propres", side: "passif" },
  { key: "provisions", label: "Provisions pour risques et charges", side: "passif" },
  { key: "financialDebt", label: "Emprunts et dettes financières", side: "passif" },
  { key: "currentAccounts", label: "Comptes courants d'associés", side: "passif" },
  { key: "operatingDebts", label: "Dettes fournisseurs, fiscales et sociales", side: "passif" },
  { key: "otherDebts", label: "Autres dettes", side: "passif" },
];

export const emptyPL = (label = ""): HistoryPL => ({
  label, revenue: 0, consumption: 0, externalCharges: 0, taxes: 0, salaries: 0, socialCharges: 0,
  depreciation: 0, financialResult: 0, exceptionalResult: 0, incomeTax: 0,
});

export const emptyBS = (): HistBS => ({
  fixedAssetsNet: 0, inventory: 0, receivables: 0, otherAssets: 0, cash: 0,
  equity: 0, provisions: 0, financialDebt: 0, currentAccounts: 0, operatingDebts: 0, otherDebts: 0,
});

export const newYear = (label: string): HistYear => ({ id: uid(), label, pl: emptyPL(label), bs: emptyBS() });

export const DEFAULT_VALUATION_ATTESTATION = `À la demande de {mandant}, nous avons procédé à l'évaluation des titres de {societe} à la date du {date}.

Notre intervention a été réalisée conformément aux normes professionnelles de l'Ordre des experts-comptables applicables aux missions d'évaluation, selon les termes de notre lettre de mission. Elle s'appuie sur les comptes annuels des exercices présentés, sur les informations et explications communiquées par la direction et sur le diagnostic figurant dans le présent rapport.

Nous avons mis en œuvre plusieurs méthodes d'évaluation, décrites dans ce rapport, dont nous avons retenu et pondéré celles qui nous paraissent les plus pertinentes au regard des caractéristiques de l'entreprise. Ces travaux conduisent à une valeur des titres de {valeur}, comprise dans une fourchette de {bas} à {haut}.

Cette valeur constitue une estimation à la date d'évaluation et ne préjuge pas du prix qui pourrait résulter d'une négociation entre les parties. Nous n'avons pas audité les informations utilisées.

Ce rapport est destiné à l'usage exclusif de {mandant} dans le cadre de [objet de la mission]. Il ne peut être communiqué à des tiers sans notre accord écrit.`;

export const VALUATION_SECTIONS: { key: string; label: string; group: string }[] = [
  { key: "sommaire", label: "Sommaire", group: "Introduction" },
  { key: "attestation", label: "Lettre de l'évaluateur", group: "Introduction" },
  { key: "synthese", label: "Synthèse de la valorisation", group: "Introduction" },
  { key: "diagnostic", label: "Diagnostic de l'entreprise", group: "Diagnostic" },
  { key: "swot", label: "SWOT et incidence sur la valeur", group: "Diagnostic" },
  { key: "historique", label: "Comptes historiques", group: "Analyse financière" },
  { key: "retraitements", label: "Retraitements et normatif", group: "Analyse financière" },
  { key: "patrimoniale", label: "Approche patrimoniale", group: "Méthodes" },
  { key: "comparables", label: "Approche par les multiples", group: "Méthodes" },
  { key: "rentabilite", label: "Approche par la rentabilité", group: "Méthodes" },
  { key: "reprenabilite", label: "Approche par la reprenabilité", group: "Méthodes" },
  { key: "dcf", label: "Actualisation des flux (DCF)", group: "Méthodes" },
  { key: "fin", label: "Conclusion et page de fin", group: "Conclusion" },
];

export function defaultValuationReport(): ReportSettings {
  return {
    ...defaultReport(),
    title: "Évaluation",
    subtitle: "Rapport d'évaluation des titres",
    attestation: DEFAULT_VALUATION_ATTESTATION,
    sections: Object.fromEntries(VALUATION_SECTIONS.map((s) => [s.key, true])),
  };
}

export function emptyValuation(companyName = ""): ValuationInput {
  const y = new Date().getFullYear();
  const m1 = uid();
  const c1 = uid();
  return {
    version: 1,
    companyName,
    valuationDate: `${y}-12-31`,
    diagnostic: { denomination: companyName },
    years: [newYear(`${y - 2}`), newYear(`${y - 1}`)],
    restatements: [],
    weights: [1, 2],
    normative: { excludeExceptional: true, marginalTaxRate: 25, smeReducedRate: true },
    bridge: { currentAccountsAsDebt: true, adjustments: [] },
    methods: {
      patrimonial: { revaluations: [], goodwill: false, assetReturnRate: 5, discountRate: 12, years: 5 },
      multiples: [{ id: m1, base: "ebitda", multiple: 4 }, { id: uid(), base: "ebit", multiple: 5 }],
      capitalisation: [{ id: c1, base: "netResult", rate: 15 }],
      buyout: { maintenanceCapex: 0, existingLoanRepayments: 0, debtShare: 70, loanYears: 7, loanRate: 4.5, equityShare: 30 },
      dcf: { source: "normatif", forecastProjectId: null, years: 5, growth: 2, maintenanceCapex: 0, wcPct: 10, discountRate: 12, perpetualGrowth: 1.5, overrides: [] },
    },
    synthesis: {
      selected: { patrimoniale: { on: true, weight: 1 }, [`mult-${m1}`]: { on: true, weight: 2 }, [`cap-${c1}`]: { on: true, weight: 1 } },
      retained: null,
      comment: "",
    },
    comments: {},
    report: defaultValuationReport(),
  };
}

export function normalizeValuation(raw: unknown, companyName = ""): ValuationInput {
  const b = emptyValuation(companyName);
  const s = (raw ?? {}) as Partial<ValuationInput>;
  const report = { ...defaultValuationReport(), ...(s.report ?? {}) };
  report.sections = { ...defaultValuationReport().sections, ...(s.report?.sections ?? {}) };
  const years = (s.years ?? b.years).map((y) => ({ ...y, pl: { ...emptyPL(y.label), ...y.pl }, bs: { ...emptyBS(), ...y.bs } }));
  return {
    ...b,
    ...s,
    diagnostic: { ...b.diagnostic, ...(s.diagnostic ?? {}) },
    years,
    restatements: (s.restatements ?? []).map((r) => ({ ...r, amounts: years.map((_, i) => r.amounts?.[i] ?? 0) })),
    weights: years.map((_, i) => s.weights?.[i] ?? 1),
    normative: { ...b.normative, ...(s.normative ?? {}) },
    bridge: { ...b.bridge, ...(s.bridge ?? {}) },
    methods: {
      patrimonial: { ...b.methods.patrimonial, ...(s.methods?.patrimonial ?? {}) },
      multiples: s.methods?.multiples ?? b.methods.multiples,
      capitalisation: s.methods?.capitalisation ?? b.methods.capitalisation,
      buyout: { ...b.methods.buyout, ...(s.methods?.buyout ?? {}) },
      dcf: { ...b.methods.dcf, ...(s.methods?.dcf ?? {}) },
    },
    synthesis: { ...b.synthesis, ...(s.synthesis ?? {}) },
    comments: s.comments ?? {},
    report,
  };
}
