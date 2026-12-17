import type { ReportingFormat, ReportingInput } from "./types";
import { defaultReport } from "../forecast/defaults";
import type { ReportSettings } from "../forecast/types";

export const FORMATS: { key: ReportingFormat; label: string; description: string }[] = [
  { key: "diagnostic", label: "Diagnostic financier", description: "Analyse complète sur plusieurs exercices : évolution de l'activité, rentabilité, structure financière, trésorerie." },
  { key: "bilan", label: "Présentation bilan", description: "Support du rendez-vous de fin d'exercice : un thème par diapositive, comparé aux exercices précédents, avec vos notes." },
  { key: "reporting", label: "Reporting mensuel", description: "Indicateurs clés du mois, comparaison au budget et à N-1, atterrissage de l'exercice." },
];

type SectionDef = { key: string; label: string; group: string };

export const DIAGNOSTIC_SECTIONS: SectionDef[] = [
  { key: "sommaire", label: "Sommaire", group: "Introduction" },
  { key: "d_synthese", label: "Indicateurs clés par exercice", group: "Introduction" },
  { key: "d_visuels", label: "Évolution de l'activité", group: "Introduction" },
  { key: "d_cr", label: "Compte de résultat par exercice", group: "Rentabilité" },
  { key: "d_sig", label: "Soldes intermédiaires de gestion", group: "Rentabilité" },
  { key: "secteur", label: "Indicateurs de gestion du secteur", group: "Rentabilité" },
  { key: "d_bilan", label: "Bilan par exercice", group: "Structure financière" },
  { key: "d_financement", label: "Tableau de financement", group: "Structure financière" },
  { key: "d_structure", label: "Trésorerie et structure financière", group: "Structure financière" },
  { key: "indicateurs", label: "Ratios", group: "Structure financière" },
  { key: "clients", label: "Principaux clients et fournisseurs", group: "Structure financière" },
  { key: "fin", label: "Conclusion et page de fin", group: "Conclusion" },
];

export const BILAN_SECTIONS: SectionDef[] = [
  { key: "sommaire", label: "Sommaire", group: "Introduction" },
  { key: "p_cr", label: "Compte de résultat", group: "Résultat de l'exercice" },
  { key: "p_bridge", label: "Du résultat N-1 au résultat N", group: "Résultat de l'exercice" },
  { key: "p_ca", label: "Chiffre d'affaires et marge", group: "Résultat de l'exercice" },
  { key: "p_personnel", label: "Charges de personnel", group: "Résultat de l'exercice" },
  { key: "p_externes", label: "Charges externes", group: "Résultat de l'exercice" },
  { key: "p_autres", label: "Autres éléments du résultat", group: "Résultat de l'exercice" },
  { key: "secteur", label: "Indicateurs de gestion du secteur", group: "Résultat de l'exercice" },
  { key: "p_bilan", label: "Bilan", group: "Situation financière" },
  { key: "p_financement", label: "Tableau de financement", group: "Situation financière" },
  { key: "p_tresorerie", label: "Trésorerie", group: "Situation financière" },
  { key: "fin", label: "Conclusion et page de fin", group: "Conclusion" },
];

export function sectionsFor(format: ReportingFormat): SectionDef[] {
  return format === "diagnostic" ? DIAGNOSTIC_SECTIONS : format === "bilan" ? BILAN_SECTIONS : REPORTING_SECTIONS;
}

export const REPORTING_SECTIONS: SectionDef[] = [
  { key: "sommaire", label: "Sommaire", group: "Introduction" },
  { key: "synthese", label: "Faits marquants et indicateurs clés", group: "Introduction" },
  { key: "visuels", label: "Visuels", group: "Introduction" },
  { key: "cr_budget", label: "Compte de résultat : réel et budget", group: "Activité et résultat" },
  { key: "cr_n1", label: "Compte de résultat : comparatif N-1", group: "Activité et résultat" },
  { key: "atterrissage", label: "Atterrissage de l'exercice", group: "Activité et résultat" },
  { key: "cr_mensuel", label: "Compte de résultat mensuel", group: "Activité et résultat" },
  { key: "bilan", label: "Bilan", group: "Situation financière" },
  { key: "tresorerie", label: "Trésorerie et BFR", group: "Situation financière" },
  { key: "indicateurs", label: "Indicateurs", group: "Situation financière" },
  { key: "secteur", label: "Indicateurs de gestion du secteur", group: "Situation financière" },
  { key: "clients", label: "Principaux clients et fournisseurs", group: "Situation financière" },
  { key: "fin", label: "Page de fin", group: "Conclusion" },
];

export const DEFAULT_REPORTING_COMMENT = `Au {mois}, le chiffre d'affaires cumulé de l'exercice s'établit à {ca_cumul}, soit {ecart_n1} par rapport à la même période de l'exercice précédent. L'EBE cumulé atteint {ebe_cumul}.

La trésorerie de fin de mois s'élève à {tresorerie}.

[Faits marquants du mois, points d'attention et actions proposées.]`;

export const DEFAULT_PERIOD_COMMENT = `Au cours de l'exercice {exercice}, le chiffre d'affaires s'établit à {ca} ({ecart_n1} par rapport à l'exercice précédent) et l'excédent brut d'exploitation à {ebe}. Le résultat net ressort à {resultat}.

La trésorerie de clôture s'élève à {tresorerie}.

[Analyse, points d'attention et recommandations.]`;

const TITLES: Record<ReportingFormat, [string, string]> = {
  diagnostic: ["Diagnostic financier", "Analyse des comptes"],
  bilan: ["Présentation des comptes", "Rendez-vous bilan"],
  reporting: ["Reporting", "Tableau de bord mensuel"],
};

export function defaultReportingReport(format: ReportingFormat = "reporting"): ReportSettings {
  return {
    ...defaultReport(),
    title: TITLES[format][0],
    subtitle: TITLES[format][1],
    draft: false,
    attestation: format === "reporting" ? DEFAULT_REPORTING_COMMENT : DEFAULT_PERIOD_COMMENT,
    sections: Object.fromEntries(sectionsFor(format).map((s) => [s.key, s.key !== "cr_mensuel"])),
  };
}

export function emptyReporting(companyName = "", format: ReportingFormat = "reporting", sector: ReportingInput["sector"] = "general"): ReportingInput {
  return {
    version: 1,
    companyName,
    format,
    sector,
    external: {},
    fiscalStartMonth: 1,
    accounts: {},
    months: {},
    sources: [],
    overrides: [],
    budgetProjectId: null,
    refMonth: null,
    comments: {},
    report: defaultReportingReport(format),
  };
}

export function normalizeReporting(raw: unknown, companyName = ""): ReportingInput {
  const s = (raw ?? {}) as Partial<ReportingInput>;
  const format = s.format ?? "reporting";
  const b = emptyReporting(companyName, format, s.sector ?? "general");
  const report = { ...defaultReportingReport(format), ...(s.report ?? {}) };
  report.sections = { ...defaultReportingReport(format).sections, ...(s.report?.sections ?? {}) };
  return { ...b, ...s, format, sector: s.sector ?? "general", external: s.external ?? {}, accounts: s.accounts ?? {}, months: s.months ?? {}, sources: s.sources ?? [], overrides: s.overrides ?? [], comments: s.comments ?? {}, report };
}

/** Fusionne des mouvements importés : les mois importés remplacent les mois existants. */
export function mergeMonths(d: ReportingInput, accounts: Record<string, string>, months: ReportingInput["months"]) {
  Object.assign(d.accounts, accounts);
  for (const [ym, v] of Object.entries(months)) d.months[ym] = v;
}
