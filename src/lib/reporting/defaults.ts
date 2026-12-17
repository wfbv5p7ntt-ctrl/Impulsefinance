import type { ReportingInput } from "./types";
import { defaultReport } from "../forecast/defaults";
import type { ReportSettings } from "../forecast/types";

export const REPORTING_SECTIONS: { key: string; label: string; group: string }[] = [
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
  { key: "clients", label: "Principaux clients et fournisseurs", group: "Situation financière" },
  { key: "fin", label: "Page de fin", group: "Conclusion" },
];

export const DEFAULT_REPORTING_COMMENT = `Au {mois}, le chiffre d'affaires cumulé de l'exercice s'établit à {ca_cumul}, soit {ecart_n1} par rapport à la même période de l'exercice précédent. L'EBE cumulé atteint {ebe_cumul}.

La trésorerie de fin de mois s'élève à {tresorerie}.

[Faits marquants du mois, points d'attention et actions proposées.]`;

export function defaultReportingReport(): ReportSettings {
  return {
    ...defaultReport(),
    title: "Reporting",
    subtitle: "Tableau de bord mensuel",
    draft: false,
    attestation: DEFAULT_REPORTING_COMMENT,
    sections: Object.fromEntries(REPORTING_SECTIONS.map((s) => [s.key, s.key !== "cr_mensuel"])),
  };
}

export function emptyReporting(companyName = ""): ReportingInput {
  return {
    version: 1,
    companyName,
    fiscalStartMonth: 1,
    accounts: {},
    months: {},
    sources: [],
    overrides: [],
    budgetProjectId: null,
    refMonth: null,
    comments: {},
    report: defaultReportingReport(),
  };
}

export function normalizeReporting(raw: unknown, companyName = ""): ReportingInput {
  const b = emptyReporting(companyName);
  const s = (raw ?? {}) as Partial<ReportingInput>;
  const report = { ...defaultReportingReport(), ...(s.report ?? {}) };
  report.sections = { ...defaultReportingReport().sections, ...(s.report?.sections ?? {}) };
  return { ...b, ...s, accounts: s.accounts ?? {}, months: s.months ?? {}, sources: s.sources ?? [], overrides: s.overrides ?? [], comments: s.comments ?? {}, report };
}

/** Fusionne des mouvements importés : les mois importés remplacent les mois existants. */
export function mergeMonths(d: ReportingInput, accounts: Record<string, string>, months: ReportingInput["months"]) {
  Object.assign(d.accounts, accounts);
  for (const [ym, v] of Object.entries(months)) d.months[ym] = v;
}
