/**
 * Catalogue des opérations juridiques et rédaction des résolutions (textes propres au cabinet).
 * Chaque opération décrit : ses champs, sa nature (ordinaire, extraordinaire, décision du dirigeant),
 * ses résolutions, son effet sur le dossier permanent et la publicité légale associée.
 *
 * Avertissement : modèles à faire valider par le cabinet avant usage ; ils ne dispensent pas
 * d'une vérification des statuts de chaque société.
 */
import type { Company, Formality, LegalForm, OfficerRole } from "./types";
import { FORMS, ROLE_LABEL, addressText, amountText, dateLong, eur, inWords, partyFull, partyName, partyOf, sharesOf, totalShares, uidL, type FormMeta } from "./helpers";

export type FieldType = "text" | "textarea" | "number" | "money" | "date" | "select" | "party" | "bool" | "list" | "address" | "form";

export interface Field {
  key: string;
  label: string;
  type: FieldType;
  options?: { v: string; l: string }[];
  help?: string;
  /** Champs d'une ligne de liste */
  item?: Field[];
  show?: (a: Record<string, any>, c: Company) => boolean;
  def?: any;
}

export interface Resolution { title: string; text: string[]; kind: "O" | "E" | "D" }

export interface Ctx {
  c: Company;
  a: Record<string, any>;
  f: Formality;
  fm: FormMeta;
  sole: boolean;
  /** « L'associé unique », « L'assemblée générale », « Les associés » */
  who: string;
  /** Verbe au bon nombre : « décide » / « décident » */
  decide: string;
  approve: string;
  take: string;
}

export type Level = "ordinaire" | "extraordinaire" | "dirigeant";

export interface OperationDef {
  key: string;
  label: string;
  family: Formality["family"];
  group: string;
  forms: LegalForm[] | "all";
  level: Level | ((a: Record<string, any>, c: Company) => Level);
  fields: (c: Company) => Field[];
  resolutions: (x: Ctx) => Resolution[];
  apply?: (c: Company, a: Record<string, any>, f: Formality) => void;
  /** Texte de l'annonce légale (vide = pas de publication) */
  publication?: (x: Ctx, after: Company) => string;
  /** Formalité au registre */
  registry?: "creation" | "modification" | "cessation" | "depot_comptes" | "depot_actes";
  /** Documents complémentaires */
  docs?: (x: Ctx) => string[];
  /** Les statuts doivent être mis à jour */
  statuts?: boolean;
}

const R = (title: string, kind: Resolution["kind"], ...text: string[]): Resolution => ({ title, kind, text: text.filter(Boolean) });
const COMMERCIAL: LegalForm[] = ["SAS", "SASU", "SARL", "EURL"];
const ALL: LegalForm[] = ["SAS", "SASU", "SARL", "EURL", "SCI", "SC"];
const partyField = (key: string, label: string, extra: Partial<Field> = {}): Field => ({ key, label, type: "party", ...extra });
const dateField = (key: string, label: string, extra: Partial<Field> = {}): Field => ({ key, label, type: "date", ...extra });
const pn = (c: Company, id: string) => partyName(partyOf(c, id));
const pf = (c: Company, id: string) => partyFull(partyOf(c, id));
const roleOptions = (form: LegalForm): { v: string; l: string }[] =>
  ["SAS", "SASU"].includes(form)
    ? [{ v: "president", l: "Président" }, { v: "dg", l: "Directeur général" }, { v: "dgd", l: "Directeur général délégué" }]
    : [{ v: "gerant", l: "Gérant" }];
const history = (c: Company, f: Formality, label: string) => c.history.push({ date: f.decision.date, label });

// ------------------------------------------------------------------ Approbation des comptes

function legalReserveSuggestion(c: Company, a: Record<string, any>) {
  if (!FORMS[c.form].legalReserve) return 0;
  const result = Number(a.resultat) || 0;
  const ran = Number(a.reportANouveau) || 0;
  const base = result + Math.min(0, ran); // le bénéfice s'impute d'abord sur les pertes antérieures
  if (base <= 0) return 0;
  const cap = c.capital * 0.1 - (Number(a.reserveLegale) || 0);
  return Math.max(0, Math.min(base * 0.05, cap));
}

export function affectation(c: Company, a: Record<string, any>) {
  const result = Number(a.resultat) || 0;
  const ran = Number(a.reportANouveau) || 0;
  const reserve = a.dotationReserveLegale === undefined || a.dotationReserveLegale === "" ? legalReserveSuggestion(c, a) : Number(a.dotationReserveLegale);
  const dividends = result > 0 ? Number(a.dividendes) || 0 : 0;
  const autres = result > 0 ? Number(a.autresReserves) || 0 : 0;
  const distributable = result + ran - reserve;
  const toRan = result - reserve - dividends - autres;
  return { result, ran, reserve, dividends, autres, distributable, toRan, newRan: ran + toRan, ok: dividends + autres <= distributable + 0.005 };
}

const comptes: OperationDef = {
  key: "comptes", label: "Approbation des comptes et affectation du résultat", family: "courantes", group: "AGOA et dépôt des comptes", forms: "all", level: "ordinaire",
  registry: "depot_comptes",
  fields: (c) => [
    dateField("exerciceDebut", "Exercice ouvert le"),
    dateField("exerciceFin", "Exercice clos le"),
    { key: "resultat", label: "Résultat de l'exercice (perte en négatif)", type: "money", help: "Repris de Pennylane si le dossier est connecté" },
    { key: "chiffreAffaires", label: "Chiffre d'affaires de l'exercice", type: "money" },
    { key: "capitauxPropres", label: "Capitaux propres à la clôture", type: "money" },
    { key: "reportANouveau", label: "Report à nouveau avant affectation (débiteur en négatif)", type: "money" },
    ...(FORMS[c.form].legalReserve ? [{ key: "reserveLegale", label: "Réserve légale avant affectation", type: "money" } as Field, { key: "dotationReserveLegale", label: "Dotation à la réserve légale (vide = calcul automatique)", type: "money" } as Field] : []),
    { key: "dividendes", label: "Dividendes distribués", type: "money" },
    dateField("dateMiseEnPaiement", "Date de mise en paiement des dividendes", { show: (a) => Number(a.dividendes) > 0 }),
    { key: "autresReserves", label: "Dotation aux autres réserves", type: "money" },
    { key: "dividendesAnterieurs", label: "Dividendes des trois exercices précédents (art. 243 bis du CGI)", type: "list", item: [{ key: "exercice", label: "Exercice", type: "text" }, { key: "montant", label: "Montant distribué", type: "money" }, { key: "eligible", label: "Éligible à l'abattement de 40 %", type: "bool" }] },
    { key: "chargesNonDeductibles", label: "Dépenses non déductibles (art. 39-4 du CGI)", type: "money" },
    { key: "impotCorrespondant", label: "Impôt correspondant", type: "money", show: (a) => Number(a.chargesNonDeductibles) > 0 },
    { key: "quitus", label: "Donner quitus au dirigeant", type: "bool", def: true },
    ...(FORMS[c.form].civil ? [] : [{ key: "dispenseRapport", label: "Dispense de rapport de gestion (petite entreprise, art. L. 232-1 IV du code de commerce)", type: "bool", def: false } as Field]),
    { key: "confidentialite", label: "Confidentialité des comptes déposés", type: "select", options: [{ v: "aucune", l: "Aucune" }, { v: "micro", l: "Micro-entreprise : comptes annuels confidentiels" }, { v: "petite", l: "Petite entreprise : compte de résultat confidentiel" }], def: "aucune", show: () => !FORMS[c.form].civil },
  ],
  resolutions: (x) => {
    const { c, a, fm } = x;
    const af = affectation(c, a);
    const out: Resolution[] = [];
    const docs = x.sole
      ? `après avoir pris connaissance ${a.dispenseRapport ? "" : "du rapport de gestion, "}des comptes annuels de l'exercice clos le ${dateLong(a.exerciceFin)}${c.auditors.length ? " et du rapport du commissaire aux comptes sur ces comptes" : ""}`
      : `${x.f.decision.form === "assemblee" ? "après avoir entendu la lecture" : "après avoir pris connaissance"} ${a.dispenseRapport || fm.civil ? "du rapport de la gérance" : `du rapport de gestion établi par ${fm.manager === "president" ? "le Président" : "la gérance"}`}${c.auditors.length ? " et du rapport du commissaire aux comptes" : ""}`;
    out.push(R("Approbation des comptes de l'exercice", "O",
      `${x.who}, ${docs}, ${x.approve} les comptes annuels de l'exercice ouvert le ${dateLong(a.exerciceDebut)} et clos le ${dateLong(a.exerciceFin)}, comprenant le bilan, le compte de résultat et l'annexe, tels qu'ils ${x.sole ? "lui" : "leur"} ont été présentés, ainsi que les opérations traduites dans ces comptes ou résumées dans ${a.dispenseRapport ? "l'annexe" : "le rapport de gestion"}.`,
      `Ces comptes font apparaître ${af.result >= 0 ? `un bénéfice de ${eur(af.result)}` : `une perte de ${eur(-af.result)}`}${a.chiffreAffaires ? ` pour un chiffre d'affaires de ${eur(a.chiffreAffaires)}` : ""}.`,
      Number(a.chargesNonDeductibles) > 0
        ? `En application de l'article 223 quater du code général des impôts, ${x.who.toLowerCase()} ${x.approve} le montant des dépenses et charges visées à l'article 39-4 du même code, qui s'élève à ${eur(a.chargesNonDeductibles)}, ainsi que l'impôt correspondant, soit ${eur(a.impotCorrespondant || 0)}.`
        : `Conformément à l'article 223 quater du code général des impôts, ${x.who.toLowerCase()} prend acte de l'absence de dépenses et charges non déductibles visées à l'article 39-4 du même code.`,
    ));
    const lines: string[] = [];
    if (af.result >= 0) {
      if (af.ran < 0) lines.push(`Le bénéfice s'impute en premier lieu sur le report à nouveau débiteur de ${eur(-af.ran)}.`);
      lines.push(`${x.who} ${x.decide} d'affecter le bénéfice de l'exercice, soit ${eur(af.result)}, de la manière suivante :`);
      const parts = [
        af.reserve > 0 ? `à la réserve légale : ${eur(af.reserve)}` : "",
        af.autres > 0 ? `aux autres réserves : ${eur(af.autres)}` : "",
        af.dividends > 0 ? `à titre de dividendes : ${eur(af.dividends)}` : "",
        Math.abs(af.toRan) > 0.004 ? `au compte « report à nouveau » : ${eur(af.toRan)}, qui est ainsi porté à ${eur(af.newRan)}` : "",
      ].filter(Boolean);
      lines.push(...parts.map((p) => `– ${p} ;`));
      if (af.dividends > 0) {
        const per = totalShares(c) ? af.dividends / totalShares(c) : 0;
        lines.push(`Le dividende revenant à chaque ${fm.title1}${per ? ` s'élève à ${eur(per)}` : ""}. Il sera mis en paiement le ${dateLong(a.dateMiseEnPaiement)} au plus tard, et en tout état de cause dans le délai de neuf mois suivant la clôture de l'exercice prévu par l'article L. 232-13 du code de commerce.`);
        lines.push(`Les dividendes perçus par les associés personnes physiques domiciliés en France sont soumis au prélèvement forfaitaire unique, sauf option globale pour le barème progressif de l'impôt sur le revenu ; en cas d'option, ils sont éligibles à l'abattement de 40 % prévu à l'article 158, 3-2° du code général des impôts.`);
      }
    } else {
      lines.push(`${x.who} ${x.decide} d'affecter la perte de l'exercice, soit ${eur(-af.result)}, en totalité au compte « report à nouveau », qui est ainsi porté de ${eur(af.ran)} à ${eur(af.ran + af.result)}.`);
    }
    if (!fm.civil) {
      const prev: { exercice: string; montant: number; eligible: boolean }[] = a.dividendesAnterieurs ?? [];
      lines.push(prev.filter((p) => Number(p.montant) > 0).length
        ? `Conformément à l'article 243 bis du code général des impôts, il est rappelé que les dividendes distribués au titre des trois exercices précédents ont été les suivants : ${prev.map((p) => `exercice ${p.exercice} : ${eur(p.montant)}${p.eligible ? " (éligibles à l'abattement de 40 %)" : ""}`).join(" ; ")}.`
        : `Conformément à l'article 243 bis du code général des impôts, il est rappelé qu'aucun dividende n'a été distribué au titre des trois exercices précédents.`);
    }
    out.push(R("Affectation du résultat", "O", ...lines));
    if (a.quitus !== false) {
      const mgr = c.officers.filter((o) => o.role === fm.manager);
      out.push(R("Quitus", "O", `${x.who} ${x.decide === "décide" ? "donne" : "donnent"} quitus entier et sans réserve ${mgr.length ? mgr.map((o) => `à ${pn(c, o.partyId)}`).join(" et ") : `au ${fm.managerLabel}`} pour l'exécution de ${mgr.length > 1 ? "leur mandat" : "son mandat"} au titre de l'exercice écoulé.`));
    }
    if (Number(a.capitauxPropres) && Number(a.capitauxPropres) < c.capital / 2 && !fm.civil) {
      out.push(R("Capitaux propres inférieurs à la moitié du capital", "O", `${x.who} prend acte que, du fait des pertes constatées dans les documents comptables, les capitaux propres de la société, soit ${eur(a.capitauxPropres)}, sont devenus inférieurs à la moitié du capital social. Une décision devra être prise sur la dissolution anticipée de la société dans les quatre mois suivant l'approbation des comptes, conformément aux articles L. 223-42 et L. 225-248 du code de commerce.`));
    }
    return out;
  },
  apply: (c, a, f) => { history(c, f, `Approbation des comptes de l'exercice clos le ${dateLong(a.exerciceFin)}`); },
  docs: (x) => [...(x.a.dispenseRapport ? [] : ["rapport_gestion"])],
};

const conventions: OperationDef = {
  key: "conventions", label: "Conventions réglementées", family: "courantes", group: "AGOA et dépôt des comptes", forms: ["SAS", "SARL", "SASU", "EURL"], level: "ordinaire",
  fields: () => [
    { key: "liste", label: "Conventions de l'exercice", type: "list", item: [
      { key: "cocontractant", label: "Cocontractant", type: "text" }, { key: "interesse", label: "Personne intéressée", type: "text" },
      { key: "objet", label: "Nature et objet", type: "textarea" }, { key: "montant", label: "Montant ou conditions financières", type: "text" },
    ] },
    dateField("exerciceFin", "Exercice clos le"),
  ],
  resolutions: (x) => {
    const list: any[] = x.a.liste ?? [];
    const report = x.fm.manager === "president" ? "du rapport du Président" : "du rapport de la gérance";
    if (x.sole) {
      return [R("Conventions intervenues avec l'associé unique ou les dirigeants", "O",
        list.length ? `L'associé unique prend acte des conventions suivantes, intervenues directement ou par personne interposée entre la société et ${x.c.form === "SASU" ? "son dirigeant" : "son gérant"} au cours de l'exercice clos le ${dateLong(x.a.exerciceFin)}, qui sont mentionnées au registre des décisions conformément à la loi : ${list.map((l) => `${l.objet} conclue avec ${l.cocontractant}${l.montant ? ` (${l.montant})` : ""}`).join(" ; ")}.`
          : `L'associé unique constate qu'aucune convention visée ${x.c.form === "SASU" ? "à l'article L. 227-10" : "à l'article L. 223-19"} du code de commerce n'est intervenue au cours de l'exercice clos le ${dateLong(x.a.exerciceFin)}.`)];
    }
    return [R("Conventions réglementées", "O",
      list.length
        ? `${x.who}, après avoir pris connaissance ${report}${x.c.auditors.length ? " et du rapport spécial du commissaire aux comptes" : ""} sur les conventions visées ${x.c.form === "SAS" ? "à l'article L. 227-10" : "à l'article L. 223-19"} du code de commerce, ${x.approve} les conventions qui y sont mentionnées, les personnes intéressées ne prenant pas part au vote${x.c.form === "SARL" ? " et leurs parts n'étant pas prises en compte pour le calcul de la majorité" : ""}.`
        : `${x.who}, après avoir pris connaissance ${report} sur les conventions visées ${x.c.form === "SAS" ? "à l'article L. 227-10" : "à l'article L. 223-19"} du code de commerce, prend acte qu'aucune convention de cette nature n'est intervenue au cours de l'exercice clos le ${dateLong(x.a.exerciceFin)}.`)];
  },
  docs: (x) => (x.sole ? [] : ["rapport_conventions"]),
};

const pretsInterentreprises: OperationDef = {
  key: "prets_interentreprises", label: "Prêts interentreprises", family: "courantes", group: "AGOA et dépôt des comptes", forms: COMMERCIAL, level: "ordinaire",
  fields: () => [{ key: "liste", label: "Prêts consentis (art. L. 511-6, 3 bis du code monétaire et financier)", type: "list", item: [
    { key: "beneficiaire", label: "Entreprise bénéficiaire", type: "text" }, { key: "montant", label: "Montant", type: "money" },
    { key: "duree", label: "Durée", type: "text" }, { key: "taux", label: "Taux", type: "text" },
  ] }],
  resolutions: (x) => {
    const l: any[] = x.a.liste ?? [];
    return [R("Prêts interentreprises", "O", l.length
      ? `${x.who} prend acte, conformément à l'article R. 511-2-1-3 du code monétaire et financier, des prêts de moins de trois ans consentis par la société au titre de l'exercice à des entreprises avec lesquelles elle entretient des liens économiques : ${l.map((p) => `${p.beneficiaire}, ${eur(p.montant)} pour ${p.duree}${p.taux ? ` au taux de ${p.taux}` : ""}`).join(" ; ")}.`
      : `${x.who} prend acte qu'aucun prêt interentreprises visé à l'article L. 511-6, 3 bis du code monétaire et financier n'a été consenti au cours de l'exercice.`)];
  },
};

// ------------------------------------------------------------------ Dirigeants

const remunerationFields = (c: Company): Field[] => [
  partyField("dirigeant", "Dirigeant concerné"),
  { key: "role", label: "Fonction", type: "select", options: roleOptions(c.form), def: FORMS[c.form].manager },
  { key: "fixe", label: "Rémunération fixe annuelle brute", type: "money" },
  { key: "variable", label: "Rémunération variable (modalités)", type: "textarea" },
  { key: "avantages", label: "Avantages en nature et remboursements de frais", type: "textarea" },
  dateField("effet", "Date d'effet"),
];

const remunerationFixation: OperationDef = {
  key: "remuneration_fixation", label: "Fixation de la rémunération", family: "courantes", group: "Rémunération de dirigeants", forms: "all", level: "ordinaire",
  fields: remunerationFields,
  resolutions: (x) => [R(`Rémunération du ${ROLE_LABEL[x.a.role as OfficerRole] ?? x.fm.managerLabel}`, "O",
    `${x.who} ${x.decide} de fixer, à compter du ${dateLong(x.a.effet)}, la rémunération de ${pn(x.c, x.a.dirigeant)} au titre de ses fonctions de ${ROLE_LABEL[x.a.role as OfficerRole] ?? x.fm.managerLabel} ${Number(x.a.fixe) > 0 ? `à une somme annuelle brute de ${amountText(Number(x.a.fixe))}, payable mensuellement par douzièmes` : "à zéro, le mandat étant exercé à titre gratuit"}.`,
    x.a.variable ? `S'y ajoute une rémunération variable déterminée comme suit : ${x.a.variable}.` : "",
    x.a.avantages ? `${pn(x.c, x.a.dirigeant)} bénéficie en outre des avantages suivants : ${x.a.avantages}.` : `${pn(x.c, x.a.dirigeant)} a droit au remboursement, sur justificatifs, des frais engagés dans l'intérêt de la société.`,
    `Cette rémunération demeurera en vigueur jusqu'à décision contraire.`)],
  apply: (c, a, f) => { const o = c.officers.find((x) => x.partyId === a.dirigeant); if (o) o.remuneration = Number(a.fixe) > 0 ? `${eur(Number(a.fixe))} brut annuel` : "Gratuit"; history(c, f, `Rémunération de ${pn(c, a.dirigeant)}`); },
};

const remunerationRatification: OperationDef = {
  key: "remuneration_ratification", label: "Ratification de la rémunération", family: "courantes", group: "Rémunération de dirigeants", forms: "all", level: "ordinaire",
  fields: (c) => [...remunerationFields(c).slice(0, 3), dateField("exerciceFin", "Exercice clos le"), { key: "montantVerse", label: "Montant versé sur l'exercice", type: "money" }],
  resolutions: (x) => [R("Ratification de la rémunération", "O",
    `${x.who} ${x.decide} de ratifier, en tant que de besoin, la rémunération perçue par ${pn(x.c, x.a.dirigeant)} au titre de ses fonctions de ${ROLE_LABEL[x.a.role as OfficerRole] ?? x.fm.managerLabel} pour l'exercice clos le ${dateLong(x.a.exerciceFin)}, d'un montant brut de ${eur(x.a.montantVerse || x.a.fixe || 0)}.`)],
};

const nomination: OperationDef = {
  key: "nomination", label: "Nomination d'un nouveau dirigeant", family: "courantes", group: "Mandat de dirigeants", forms: "all",
  level: "ordinaire",
  fields: (c) => [
    { key: "role", label: "Fonction", type: "select", options: roleOptions(c.form), def: FORMS[c.form].manager },
    partyField("dirigeant", "Nouveau dirigeant"),
    dateField("effet", "Date d'effet"),
    { key: "duree", label: "Durée du mandat (vide = indéterminée)", type: "text" },
    { key: "remplace", label: "En remplacement de", type: "party", help: "Facultatif" },
    { key: "remuneration", label: "Rémunération", type: "textarea" },
    { key: "pouvoirs", label: "Limitations de pouvoirs (DG / DGD)", type: "textarea", show: (a) => a.role === "dg" || a.role === "dgd" },
  ],
  resolutions: (x) => {
    const role = ROLE_LABEL[x.a.role as OfficerRole] ?? x.fm.managerLabel;
    return [R(`Nomination d'un ${role}`, "O",
      `${x.who} ${x.decide} de nommer en qualité de ${role}, à compter du ${dateLong(x.a.effet)}${x.a.remplace ? `, en remplacement de ${pn(x.c, x.a.remplace)}` : ""}, pour une durée ${x.a.duree ? `de ${x.a.duree}` : "indéterminée"} :`,
      `${pf(x.c, x.a.dirigeant)}.`,
      x.a.pouvoirs ? `Ses pouvoirs sont limités comme suit : ${x.a.pouvoirs}.` : `${role === "Président" || role === "Gérant" ? `Le ${role}` : `Le ${role}`} dispose des pouvoirs qui lui sont conférés par la loi et les statuts.`,
      x.a.remuneration ? `Sa rémunération est fixée comme suit : ${x.a.remuneration}.` : `Les conditions de sa rémunération seront fixées par décision ultérieure.`,
      `${pn(x.c, x.a.dirigeant)} a fait savoir par avance qu'${partyOf(x.c, x.a.dirigeant)?.kind === "pp" && (partyOf(x.c, x.a.dirigeant) as any).civility === "Mme" ? "elle" : "il"} acceptait ces fonctions et qu'aucune incompatibilité ni interdiction ne s'opposait à sa nomination.`)];
  },
  apply: (c, a, f) => {
    if (a.remplace) c.officers = c.officers.filter((o) => !(o.partyId === a.remplace && o.role === a.role));
    c.officers.push({ id: uidL(), partyId: a.dirigeant, role: a.role, since: a.effet, duration: a.duree ?? "", remuneration: a.remuneration ?? "" });
    history(c, f, `Nomination de ${pn(c, a.dirigeant)} (${ROLE_LABEL[a.role as OfficerRole]})`);
  },
  publication: (x) => `Aux termes ${x.sole ? "des décisions de l'associé unique" : "d'une décision collective des associés"} du ${dateLong(x.f.decision.date)}, ${partyName(partyOf(x.c, x.a.dirigeant))}, demeurant ${partyOf(x.c, x.a.dirigeant)?.kind === "pp" ? addressText((partyOf(x.c, x.a.dirigeant) as any).address) : addressText(partyOf(x.c, x.a.dirigeant)?.address)}, a été nommé${(partyOf(x.c, x.a.dirigeant) as any)?.civility === "Mme" ? "e" : ""} ${ROLE_LABEL[x.a.role as OfficerRole]} à compter du ${dateLong(x.a.effet)}${x.a.remplace ? `, en remplacement de ${pn(x.c, x.a.remplace)}` : ""}.`,
  registry: "modification",
  docs: () => ["non_condamnation"],
};

const renouvellement: OperationDef = {
  key: "renouvellement", label: "Renouvellement de mandat", family: "courantes", group: "Mandat de dirigeants", forms: "all", level: "ordinaire",
  fields: (c) => [partyField("dirigeant", "Dirigeant"), { key: "role", label: "Fonction", type: "select", options: roleOptions(c.form), def: FORMS[c.form].manager }, dateField("effet", "À compter du"), { key: "duree", label: "Durée du nouveau mandat", type: "text" }],
  resolutions: (x) => [R("Renouvellement de mandat", "O", `${x.who}, constatant que le mandat de ${ROLE_LABEL[x.a.role as OfficerRole]} de ${pn(x.c, x.a.dirigeant)} arrive à expiration, ${x.decide} de le renouveler à compter du ${dateLong(x.a.effet)} pour une durée ${x.a.duree ? `de ${x.a.duree}` : "indéterminée"}. ${pn(x.c, x.a.dirigeant)} a déclaré accepter le renouvellement de son mandat.`)],
  apply: (c, a, f) => { const o = c.officers.find((z) => z.partyId === a.dirigeant && z.role === a.role); if (o) { o.duration = a.duree ?? ""; } history(c, f, `Renouvellement du mandat de ${pn(c, a.dirigeant)}`); },
};

const fonctionSalariee: OperationDef = {
  key: "fonction_salariee", label: "Exercice d'une fonction salariée", family: "courantes", group: "Mandat de dirigeants", forms: "all", level: "ordinaire",
  fields: () => [partyField("dirigeant", "Dirigeant"), { key: "poste", label: "Emploi salarié", type: "text" }, { key: "salaire", label: "Salaire annuel brut", type: "money" }, dateField("effet", "Date d'effet"), { key: "subordination", label: "Description des fonctions techniques distinctes", type: "textarea" }],
  resolutions: (x) => [R("Cumul du mandat social et d'un contrat de travail", "O",
    `${x.who} ${x.approve === "approuve" ? "autorise" : "autorisent"}, à compter du ${dateLong(x.a.effet)}, la conclusion d'un contrat de travail entre la société et ${pn(x.c, x.a.dirigeant)} pour l'emploi de ${x.a.poste || "[emploi]"}, moyennant un salaire annuel brut de ${eur(x.a.salaire || 0)}.`,
    `Cet emploi correspond à des fonctions techniques distinctes de celles exercées au titre du mandat social, exercées dans un lien de subordination : ${x.a.subordination || "[description des fonctions]"}.`,
    `La conclusion de ce contrat constitue une convention réglementée, soumise aux dispositions légales applicables.`)],
};

const depart: OperationDef = {
  key: "depart", label: "Départ d'un dirigeant (démission, fin de mandat, révocation)", family: "courantes", group: "Mandat de dirigeants", forms: "all", level: "ordinaire",
  fields: (c) => [
    partyField("dirigeant", "Dirigeant sortant"), { key: "role", label: "Fonction", type: "select", options: roleOptions(c.form), def: FORMS[c.form].manager },
    { key: "motif", label: "Motif", type: "select", options: [{ v: "demission", l: "Démission" }, { v: "fin", l: "Arrivée du terme du mandat" }, { v: "revocation", l: "Révocation" }], def: "demission" },
    dateField("effet", "Date d'effet"), dateField("dateLettre", "Date de la lettre de démission", { show: (a) => a.motif === "demission" }),
    { key: "motifRevocation", label: "Motifs de la révocation", type: "textarea", show: (a) => a.motif === "revocation" },
  ],
  resolutions: (x) => {
    const role = ROLE_LABEL[x.a.role as OfficerRole];
    const t = x.a.motif === "demission"
      ? `${x.who} prend acte de la démission de ${pn(x.c, x.a.dirigeant)} de ses fonctions de ${role}, présentée par lettre du ${dateLong(x.a.dateLettre)}, avec effet au ${dateLong(x.a.effet)}.`
      : x.a.motif === "fin"
        ? `${x.who} constate que le mandat de ${role} de ${pn(x.c, x.a.dirigeant)} prend fin le ${dateLong(x.a.effet)} et ${x.decide} de ne pas le renouveler.`
        : `${x.who}, après avoir mis ${pn(x.c, x.a.dirigeant)} en mesure de présenter ses observations, ${x.decide} de le révoquer de ses fonctions de ${role} avec effet au ${dateLong(x.a.effet)}, pour les motifs suivants : ${x.a.motifRevocation || "[motifs]"}.`;
    return [R(`Cessation des fonctions de ${role}`, "O", t, `${x.who} ${x.decide === "décide" ? "remercie" : "remercient"} ${pn(x.c, x.a.dirigeant)} pour l'action menée au service de la société.`)];
  },
  apply: (c, a, f) => { c.officers = c.officers.filter((o) => !(o.partyId === a.dirigeant && o.role === a.role)); history(c, f, `Départ de ${pn(c, a.dirigeant)} (${ROLE_LABEL[a.role as OfficerRole]})`); },
  publication: (x) => `Aux termes ${x.sole ? "des décisions de l'associé unique" : "d'une décision collective des associés"} du ${dateLong(x.f.decision.date)}, il a été pris acte de la cessation des fonctions de ${ROLE_LABEL[x.a.role as OfficerRole]} de ${pn(x.c, x.a.dirigeant)} à compter du ${dateLong(x.a.effet)}.`,
  registry: "modification",
  docs: (x) => (x.a.motif === "demission" ? ["lettre_demission"] : []),
};

// ------------------------------------------------------------------ Commissaires aux comptes

const cacClassique: OperationDef = {
  key: "cac", label: "Commissaire aux comptes (nomination ou renouvellement)", family: "courantes", group: "Mandats de commissaires aux comptes", forms: COMMERCIAL, level: "ordinaire",
  fields: () => [
    { key: "nature", label: "Décision", type: "select", options: [{ v: "nomination", l: "Nomination" }, { v: "renouvellement", l: "Renouvellement" }, { v: "non_renouvellement", l: "Non-renouvellement" }], def: "nomination" },
    { key: "titulaire", label: "Commissaire aux comptes titulaire (cabinet)", type: "text" }, { key: "adresseTitulaire", label: "Adresse", type: "text" },
    { key: "suppleant", label: "Commissaire aux comptes suppléant (le cas échéant)", type: "text" },
    { key: "duree", label: "Durée", type: "select", options: [{ v: "6", l: "Six exercices" }, { v: "3", l: "Trois exercices (mandat ALPE)" }], def: "6" },
    { key: "dernierExercice", label: "Mandat expirant à l'issue de l'AG statuant sur l'exercice clos en", type: "text" },
  ],
  resolutions: (x) => [R("Commissaire aux comptes", "O", x.a.nature === "non_renouvellement"
    ? `${x.who}, constatant que le mandat de ${x.a.titulaire} arrive à expiration et que la société n'est plus tenue d'en désigner un, ${x.decide} de ne pas le renouveler.`
    : `${x.who} ${x.decide} de ${x.a.nature === "renouvellement" ? "renouveler le mandat de" : "nommer"} ${x.a.titulaire}, ${x.a.adresseTitulaire ? `dont le siège est ${x.a.adresseTitulaire}, ` : ""}en qualité de commissaire aux comptes titulaire${x.a.suppleant ? `, et ${x.a.suppleant} en qualité de commissaire aux comptes suppléant` : ""}, pour une durée de ${x.a.duree === "3" ? "trois" : "six"} exercices, soit jusqu'à l'issue de la décision des associés appelée à statuer sur les comptes de l'exercice clos en ${x.a.dernierExercice || "[année]"}. ${x.a.titulaire} a fait savoir qu'il acceptait ce mandat.`)],
  apply: (c, a, f) => {
    if (a.nature === "non_renouvellement") c.auditors = [];
    else c.auditors = [{ id: uidL(), kind: "titulaire", name: a.titulaire, address: { line: a.adresseTitulaire ?? "", zip: "", city: "", country: "France" }, since: f.decision.date, untilExercise: a.dernierExercice }, ...(a.suppleant ? [{ id: uidL(), kind: "suppleant" as const, name: a.suppleant, address: { line: "", zip: "", city: "", country: "France" }, since: f.decision.date, untilExercise: a.dernierExercice }] : [])];
    history(c, f, "Commissaire aux comptes");
  },
  publication: (x) => x.a.nature === "nomination" ? `Aux termes ${x.sole ? "des décisions de l'associé unique" : "d'une décision collective des associés"} du ${dateLong(x.f.decision.date)}, ${x.a.titulaire} a été nommé commissaire aux comptes titulaire.` : "",
  registry: "modification",
};

const cacAutre = (key: string, label: string, mission: string): OperationDef => ({
  key, label, family: "courantes", group: "Mandats de commissaires aux comptes", forms: COMMERCIAL, level: "ordinaire",
  fields: () => [{ key: "commissaire", label: "Commissaire désigné", type: "text" }, { key: "adresse", label: "Adresse", type: "text" }, { key: "objet", label: "Opération concernée", type: "textarea" }],
  resolutions: (x) => [R(label, "O", `${x.who} ${x.decide} de désigner ${x.a.commissaire || "[nom]"}${x.a.adresse ? `, ${x.a.adresse},` : ""} en qualité de ${mission}, avec pour mission d'établir le rapport prévu par la loi${x.a.objet ? ` dans le cadre de l'opération suivante : ${x.a.objet}` : ""}. ${x.a.commissaire || "Le commissaire"} a fait savoir qu'il acceptait cette mission.`)],
});

// ------------------------------------------------------------------ Autres formalités courantes

const distributionExceptionnelle: OperationDef = {
  key: "distribution_exceptionnelle", label: "Distribution exceptionnelle (réserves / report à nouveau)", family: "courantes", group: "Autres formalités courantes", forms: "all", level: "ordinaire",
  fields: () => [{ key: "montant", label: "Montant distribué", type: "money" }, { key: "poste", label: "Prélevé sur", type: "select", options: [{ v: "autres réserves", l: "Autres réserves" }, { v: "report à nouveau", l: "Report à nouveau" }, { v: "réserves facultatives", l: "Réserves facultatives" }], def: "autres réserves" }, { key: "soldeAvant", label: "Solde du poste avant distribution", type: "money" }, dateField("paiement", "Date de mise en paiement")],
  resolutions: (x) => [R("Distribution exceptionnelle", "O", `${x.who} ${x.decide} de procéder à une distribution de ${amountText(Number(x.a.montant) || 0)} prélevée sur le poste « ${x.a.poste} », dont le solde, de ${eur(x.a.soldeAvant || 0)}, est ainsi ramené à ${eur((Number(x.a.soldeAvant) || 0) - (Number(x.a.montant) || 0))}.`, `Cette somme sera répartie entre les ${x.fm.holders} au prorata de leurs droits et mise en paiement le ${dateLong(x.a.paiement)}.`, `Conformément à l'article 243 bis du code général des impôts, il est précisé que cette distribution est éligible, en cas d'option pour le barème progressif, à l'abattement de 40 % pour les associés personnes physiques.`)],
};

const acompteDividendes: OperationDef = {
  key: "acompte_dividendes", label: "Acompte sur dividendes", family: "courantes", group: "Autres formalités courantes", forms: COMMERCIAL, level: "dirigeant",
  fields: () => [dateField("dateBilan", "Date du bilan intermédiaire"), { key: "beneficeDistribuable", label: "Bénéfice distribuable constaté", type: "money" }, { key: "montant", label: "Montant de l'acompte", type: "money" }, dateField("paiement", "Date de mise en paiement"), { key: "certificateur", label: "Commissaire aux comptes ayant certifié le bilan (si désigné)", type: "text" }],
  resolutions: (x) => [R("Distribution d'un acompte sur dividendes", "D",
    `Au vu d'un bilan établi au ${dateLong(x.a.dateBilan)}${x.a.certificateur ? ` et certifié par ${x.a.certificateur}` : ""}, faisant apparaître, après constitution des amortissements et provisions nécessaires et déduction faite des pertes antérieures et des sommes à porter en réserve, un bénéfice distribuable de ${eur(x.a.beneficeDistribuable || 0)}, il est décidé, en application de l'article L. 232-12 du code de commerce, de distribuer un acompte sur dividendes de ${amountText(Number(x.a.montant) || 0)}.`,
    `Cet acompte, qui n'excède pas le bénéfice distribuable ainsi déterminé, sera mis en paiement le ${dateLong(x.a.paiement)} et réparti entre les ${x.fm.holders} au prorata de leurs droits.`)],
};

const etablissements: OperationDef = {
  key: "etablissements", label: "Administration des établissements", family: "courantes", group: "Autres formalités courantes", forms: "all", level: "dirigeant",
  fields: () => [{ key: "nature", label: "Opération", type: "select", options: [{ v: "ouverture", l: "Ouverture d'un établissement secondaire" }, { v: "fermeture", l: "Fermeture d'un établissement" }, { v: "transfert", l: "Transfert d'un établissement" }], def: "ouverture" }, { key: "adresse", label: "Adresse de l'établissement", type: "text" }, { key: "activite", label: "Activité exercée", type: "text" }, dateField("effet", "Date d'effet")],
  resolutions: (x) => [R("Établissement", "D", `Il est décidé ${x.a.nature === "ouverture" ? "l'ouverture d'un établissement secondaire" : x.a.nature === "fermeture" ? "la fermeture de l'établissement" : "le transfert de l'établissement"} situé ${x.a.adresse || "[adresse]"}${x.a.activite ? `, dans lequel est exercée l'activité suivante : ${x.a.activite}` : ""}, à compter du ${dateLong(x.a.effet)}. Tous pouvoirs sont donnés pour accomplir les formalités correspondantes.`)],
  registry: "modification",
};

const repriseActes: OperationDef = {
  key: "reprise_actes", label: "Reprise des actes de la société en formation", family: "courantes", group: "Autres formalités courantes", forms: "all", level: "ordinaire",
  fields: () => [{ key: "actes", label: "Actes accomplis pour le compte de la société en formation", type: "list", item: [{ key: "date", label: "Date", type: "date" }, { key: "nature", label: "Nature de l'acte", type: "text" }, { key: "montant", label: "Montant", type: "money" }] }],
  resolutions: (x) => [R("Reprise des engagements de la société en formation", "O", `${x.who}, en application de l'article L. 210-6 du code de commerce et de l'article 6 du décret n° 78-704 du 3 juillet 1978, ${x.decide} de reprendre les engagements suivants souscrits pour le compte de la société en formation, qui seront réputés avoir été souscrits dès l'origine par la société : ${(x.a.actes ?? []).map((a: any) => `${dateLong(a.date)} : ${a.nature}${a.montant ? ` (${eur(a.montant)})` : ""}`).join(" ; ") || "[actes]"}.`)],
};

// ------------------------------------------------------------------ Capitaux propres

const nonDissolution: OperationDef = {
  key: "non_dissolution", label: "Non-dissolution et poursuite d'activité", family: "courantes", group: "Mesures relatives aux capitaux propres", forms: COMMERCIAL, level: "extraordinaire",
  fields: () => [dateField("exerciceFin", "Exercice ayant fait apparaître les pertes"), { key: "capitauxPropres", label: "Capitaux propres", type: "money" }],
  resolutions: (x) => [R("Poursuite de l'activité malgré la perte de la moitié du capital", "E", `${x.who}, après avoir pris connaissance des comptes de l'exercice clos le ${dateLong(x.a.exerciceFin)} faisant apparaître des capitaux propres de ${eur(x.a.capitauxPropres || 0)}, inférieurs à la moitié du capital social, et statuant en application ${["SAS", "SASU"].includes(x.c.form) ? "de l'article L. 225-248" : "de l'article L. 223-42"} du code de commerce, ${x.decide} qu'il n'y a pas lieu à dissolution anticipée de la société.`, `Il est rappelé que la société devra, au plus tard à la clôture du deuxième exercice suivant celui au cours duquel la constatation des pertes est intervenue, avoir reconstitué ses capitaux propres à concurrence d'une valeur au moins égale à la moitié du capital social, ou à défaut réduire son capital dans les conditions prévues par la loi.`)],
  publication: (x) => `Aux termes ${x.sole ? "des décisions de l'associé unique" : "d'une décision collective extraordinaire des associés"} du ${dateLong(x.f.decision.date)}, statuant en application de l'article ${["SAS", "SASU"].includes(x.c.form) ? "L. 225-248" : "L. 223-42"} du code de commerce, il a été décidé de ne pas dissoudre la société.`,
  registry: "modification",
};

const prolongation: OperationDef = {
  key: "prolongation_poursuite", label: "Prolongation du délai de régularisation", family: "courantes", group: "Mesures relatives aux capitaux propres", forms: COMMERCIAL, level: "extraordinaire",
  fields: () => [dateField("decisionInitiale", "Date de la décision de non-dissolution"), { key: "explication", label: "Circonstances", type: "textarea" }],
  resolutions: (x) => [R("Situation des capitaux propres", "E", `${x.who}, rappelant la décision de poursuite de l'activité prise le ${dateLong(x.a.decisionInitiale)}, prend acte de la situation des capitaux propres et des mesures envisagées pour leur reconstitution : ${x.a.explication || "[mesures]"}.`)],
};

const reconstitution: OperationDef = {
  key: "reconstitution", label: "Reconstitution des capitaux propres", family: "courantes", group: "Mesures relatives aux capitaux propres", forms: COMMERCIAL, level: "ordinaire",
  fields: () => [dateField("exerciceFin", "Exercice clos le"), { key: "capitauxPropres", label: "Capitaux propres reconstitués", type: "money" }],
  resolutions: (x) => [R("Constatation de la reconstitution des capitaux propres", "O", `${x.who} constate qu'au vu des comptes de l'exercice clos le ${dateLong(x.a.exerciceFin)}, les capitaux propres de la société s'élèvent à ${eur(x.a.capitauxPropres || 0)} et sont ainsi redevenus au moins égaux à la moitié du capital social.`)],
  publication: (x) => `Aux termes ${x.sole ? "des décisions de l'associé unique" : "d'une décision collective des associés"} du ${dateLong(x.f.decision.date)}, il a été constaté que les capitaux propres de la société étaient redevenus au moins égaux à la moitié du capital social.`,
  registry: "modification",
};

// ------------------------------------------------------------------ Modification de la personne morale

const STAT = { statuts: true as const, registry: "modification" as const };

const denomination: OperationDef = {
  key: "denomination", label: "Changement de dénomination", family: "courantes", group: "Modification de la personne morale", forms: "all", level: "extraordinaire", ...STAT,
  fields: () => [{ key: "nouvelle", label: "Nouvelle dénomination", type: "text" }, { key: "sigle", label: "Sigle (facultatif)", type: "text" }, dateField("effet", "Date d'effet")],
  resolutions: (x) => [R("Changement de dénomination sociale", "E", `${x.who} ${x.decide} de remplacer, à compter du ${dateLong(x.a.effet)}, la dénomination sociale « ${x.c.name} » par « ${x.a.nouvelle || "[dénomination]"} »${x.a.sigle ? ` (sigle : ${x.a.sigle})` : ""}, et de modifier corrélativement l'article des statuts relatif à la dénomination.`)],
  apply: (c, a, f) => { history(c, f, `Changement de dénomination : ${c.name} → ${a.nouvelle}`); c.name = a.nouvelle || c.name; if (a.sigle) c.acronym = a.sigle; },
  publication: (x) => `Aux termes ${x.sole ? "des décisions de l'associé unique" : "d'une décision collective extraordinaire des associés"} du ${dateLong(x.f.decision.date)}, la dénomination sociale a été modifiée à compter du ${dateLong(x.a.effet)}. Ancienne mention : ${x.c.name}. Nouvelle mention : ${x.a.nouvelle}. Les statuts ont été modifiés en conséquence.`,
};

const objet: OperationDef = {
  key: "objet", label: "Modification de l'objet social", family: "courantes", group: "Modification de la personne morale", forms: "all", level: "extraordinaire", ...STAT,
  fields: () => [{ key: "nouvelObjet", label: "Nouvel objet social", type: "textarea" }, { key: "mode", label: "Nature", type: "select", options: [{ v: "remplacement", l: "Remplacement de l'objet" }, { v: "extension", l: "Extension de l'objet" }], def: "remplacement" }, dateField("effet", "Date d'effet")],
  resolutions: (x) => [R("Modification de l'objet social", "E", `${x.who} ${x.decide}, à compter du ${dateLong(x.a.effet)}, ${x.a.mode === "extension" ? "d'étendre l'objet social aux activités suivantes" : "de modifier l'objet social, qui sera désormais rédigé ainsi"} : « ${x.a.nouvelObjet || "[objet]"} ». L'article des statuts relatif à l'objet est modifié en conséquence.`)],
  apply: (c, a, f) => { c.purpose = a.mode === "extension" ? `${c.purpose}\n${a.nouvelObjet}` : a.nouvelObjet || c.purpose; history(c, f, "Modification de l'objet social"); },
  publication: (x) => `Aux termes ${x.sole ? "des décisions de l'associé unique" : "d'une décision collective extraordinaire des associés"} du ${dateLong(x.f.decision.date)}, l'objet social a été ${x.a.mode === "extension" ? "étendu" : "modifié"} à compter du ${dateLong(x.a.effet)}. Nouvelle mention : ${x.a.nouvelObjet}. Les statuts ont été modifiés en conséquence.`,
};

const transfertSiege: OperationDef = {
  key: "transfert_siege", label: "Transfert de siège social", family: "courantes", group: "Modification de la personne morale", forms: "all",
  level: (a, c) => (a.parDirigeant && ["SAS", "SASU", "SARL", "EURL"].includes(c.form) ? "dirigeant" : "extraordinaire"), ...STAT,
  fields: (c) => [
    { key: "nouvelle", label: "Nouvelle adresse du siège", type: "address" }, dateField("effet", "Date d'effet"),
    { key: "parDirigeant", label: ["SAS", "SASU"].includes(c.form) ? "Décision du Président (si les statuts le permettent), sous réserve de ratification" : "Décision de la gérance (transfert sur le territoire français), sous réserve de ratification", type: "bool", def: false },
    { key: "greffe", label: "Changement de ressort de greffe", type: "bool", def: false },
    { key: "nouveauGreffe", label: "Nouveau greffe", type: "text", show: (a) => !!a.greffe },
  ],
  resolutions: (x) => [R("Transfert du siège social", x.a.parDirigeant ? "D" : "E",
    `${x.a.parDirigeant ? `${x.fm.manager === "president" ? "Le Président" : "La gérance"}, faisant usage des pouvoirs qui lui sont conférés par ${x.fm.manager === "president" ? "les statuts" : "l'article L. 223-18 du code de commerce"}, décide` : `${x.who} ${x.decide}`} de transférer le siège social du ${addressText(x.c.address)} au ${addressText(x.a.nouvelle)}, à compter du ${dateLong(x.a.effet)}, et de modifier en conséquence l'article des statuts relatif au siège.`,
    x.a.parDirigeant ? `Cette décision sera soumise à la ratification de la prochaine décision collective des ${x.fm.holders}.` : "")],
  apply: (c, a, f) => { history(c, f, `Transfert du siège au ${addressText(a.nouvelle)}`); if (a.nouvelle) c.address = a.nouvelle; if (a.greffe && a.nouveauGreffe) c.rcsCity = a.nouveauGreffe; },
  publication: (x) => `Aux termes ${x.a.parDirigeant ? `d'une décision ${x.fm.manager === "president" ? "du Président" : "de la gérance"}` : x.sole ? "des décisions de l'associé unique" : "d'une décision collective extraordinaire des associés"} du ${dateLong(x.f.decision.date)}, le siège social a été transféré du ${addressText(x.c.address)} au ${addressText(x.a.nouvelle)} à compter du ${dateLong(x.a.effet)}. Les statuts ont été modifiés en conséquence.${x.a.greffe ? ` La société sera immatriculée au registre du commerce et des sociétés de ${x.a.nouveauGreffe}.` : ""}`,
};

const exerciceSocial: OperationDef = {
  key: "exercice_social", label: "Modification de la date de clôture de l'exercice", family: "courantes", group: "Modification de la personne morale", forms: "all", level: "extraordinaire", ...STAT,
  fields: () => [{ key: "nouvelleCloture", label: "Nouvelle date de clôture (JJ/MM)", type: "text" }, dateField("exerciceEnCours", "L'exercice en cours sera clos le"), { key: "duree", label: "Durée de l'exercice en cours (mois)", type: "number" }],
  resolutions: (x) => [R("Modification de l'exercice social", "E", `${x.who} ${x.decide} de fixer la date de clôture de l'exercice social au ${x.a.nouvelleCloture || "[JJ/MM]"} de chaque année. L'exercice en cours, ouvert pour une durée initiale se terminant le ${x.c.fiscalYearEnd} de l'année, sera exceptionnellement clos le ${dateLong(x.a.exerciceEnCours)}${x.a.duree ? ` et aura ainsi une durée de ${x.a.duree} mois` : ""}. L'article des statuts relatif à l'exercice social est modifié en conséquence.`)],
  apply: (c, a, f) => { c.fiscalYearEnd = a.nouvelleCloture || c.fiscalYearEnd; history(c, f, `Clôture de l'exercice fixée au ${a.nouvelleCloture}`); },
};

const prorogation: OperationDef = {
  key: "prorogation", label: "Prorogation de la durée de la société", family: "courantes", group: "Modification de la personne morale", forms: "all", level: "extraordinaire", ...STAT,
  fields: () => [{ key: "duree", label: "Nouvelle durée totale (années)", type: "number", def: 99 }],
  resolutions: (x) => [R("Prorogation de la durée de la société", "E", `${x.who}, statuant en application de l'article 1844-6 du code civil, ${x.decide} de proroger la durée de la société, qui est portée à ${inWords(Number(x.a.duree) || 99)} (${x.a.duree || 99}) années à compter de son immatriculation au registre du commerce et des sociétés, sauf dissolution anticipée ou nouvelle prorogation. L'article des statuts relatif à la durée est modifié en conséquence.`)],
  apply: (c, a, f) => { c.duration = Number(a.duree) || c.duration; history(c, f, "Prorogation de la durée de la société"); },
  publication: (x) => `Aux termes ${x.sole ? "des décisions de l'associé unique" : "d'une décision collective extraordinaire des associés"} du ${dateLong(x.f.decision.date)}, la durée de la société a été prorogée et portée à ${x.a.duree} ans à compter de son immatriculation. Les statuts ont été modifiés en conséquence.`,
};

// ------------------------------------------------------------------ Modifications statutaires

const refonteResolution: OperationDef = {
  key: "refonte_resolution", label: "Résolution de refonte statutaire", family: "courantes", group: "Modifications statutaires", forms: "all", level: "extraordinaire", ...STAT,
  fields: () => [{ key: "motif", label: "Objet de la refonte", type: "textarea", def: "mise en harmonie des statuts avec les dispositions légales et réglementaires en vigueur" }],
  resolutions: (x) => [R("Adoption de nouveaux statuts", "E", `${x.who}, après avoir pris connaissance du projet de statuts entièrement refondus, établi en vue de la ${x.a.motif || "mise à jour des statuts"}, ${x.decide} d'adopter article par article, puis dans son ensemble, le texte des nouveaux statuts qui régiront désormais la société, et dont un exemplaire demeurera annexé au présent procès-verbal.`)],
  apply: (c, a, f) => { c.statutsDate = f.decision.date; history(c, f, "Refonte des statuts"); },
};

const modificationClause: OperationDef = {
  key: "modification_clause", label: "Modification de clauses statutaires", family: "courantes", group: "Modifications statutaires", forms: "all", level: "extraordinaire", ...STAT,
  fields: () => [{ key: "clauses", label: "Clauses modifiées", type: "list", item: [{ key: "article", label: "Article", type: "text" }, { key: "texte", label: "Nouvelle rédaction", type: "textarea" }] }],
  resolutions: (x) => (x.a.clauses ?? []).map((cl: any) => R(`Modification de l'article ${cl.article}`, "E", `${x.who} ${x.decide} de modifier l'article ${cl.article} des statuts, qui sera désormais rédigé comme suit :`, `« ${cl.texte} »`)),
  apply: (c, a, f) => { history(c, f, "Modification de clauses statutaires"); },
};

const libresStatutaires: OperationDef = {
  key: "modifications_libres", label: "Modifications statutaires libres", family: "courantes", group: "Modifications statutaires", forms: "all", level: "extraordinaire", ...STAT,
  fields: () => [{ key: "titre", label: "Intitulé de la résolution", type: "text" }, { key: "texte", label: "Texte de la résolution", type: "textarea" }],
  resolutions: (x) => [R(x.a.titre || "Modification des statuts", "E", x.a.texte || "[texte de la résolution]")],
};

// ------------------------------------------------------------------ Cessation d'activité

const dissolution: OperationDef = {
  key: "dissolution", label: "Dissolution anticipée et mise en liquidation amiable", family: "courantes", group: "Cessation d'activité", forms: "all", level: "extraordinaire", registry: "modification",
  fields: () => [dateField("effet", "Date d'effet de la dissolution"), partyField("liquidateur", "Liquidateur"), { key: "siegeLiquidation", label: "Siège de la liquidation", type: "text" }, { key: "adresseCorrespondance", label: "Adresse de correspondance", type: "text" }, { key: "remunerationLiquidateur", label: "Rémunération du liquidateur", type: "text", def: "fonctions exercées à titre gratuit" }],
  resolutions: (x) => [
    R("Dissolution anticipée de la société", "E", `${x.who} ${x.decide} la dissolution anticipée de la société à compter du ${dateLong(x.a.effet)} et sa mise en liquidation amiable sous le régime conventionnel. La personnalité morale de la société subsiste pour les besoins de la liquidation et jusqu'à la clôture de celle-ci ; la dénomination sociale sera désormais suivie de la mention « société en liquidation ».`),
    R("Nomination du liquidateur", "E", `${x.who} ${x.decide} de nommer en qualité de liquidateur, pour la durée de la liquidation, ${pf(x.c, x.a.liquidateur)}, qui a déclaré accepter ces fonctions. Le liquidateur dispose des pouvoirs les plus étendus pour réaliser l'actif, même à l'amiable, acquitter le passif et répartir le solde disponible. Ses fonctions sont ${x.a.remunerationLiquidateur || "exercées à titre gratuit"}.`, `Le siège de la liquidation est fixé ${x.a.siegeLiquidation || "au siège social"} ; c'est à cette adresse que la correspondance doit être adressée et que les actes et documents relatifs à la liquidation doivent être notifiés${x.a.adresseCorrespondance ? ` (adresse de correspondance : ${x.a.adresseCorrespondance})` : ""}.`, `Les fonctions des dirigeants prennent fin à compter de la même date.`),
  ],
  apply: (c, a, f) => { c.officers = [{ id: uidL(), partyId: a.liquidateur, role: "liquidateur", since: a.effet, duration: "durée de la liquidation", remuneration: a.remunerationLiquidateur ?? "" }]; c.name = c.name.replace(/ \(en liquidation\)$/, "") + " (en liquidation)"; history(c, f, "Dissolution anticipée et mise en liquidation"); },
  publication: (x) => `Aux termes ${x.sole ? "des décisions de l'associé unique" : "d'une décision collective extraordinaire des associés"} du ${dateLong(x.f.decision.date)}, il a été décidé la dissolution anticipée de la société à compter du ${dateLong(x.a.effet)} et sa mise en liquidation amiable. ${partyName(partyOf(x.c, x.a.liquidateur))} a été nommé liquidateur. Le siège de la liquidation est fixé ${x.a.siegeLiquidation || "au siège social"}. Les actes et pièces relatifs à la liquidation seront déposés au greffe du tribunal de commerce de ${x.c.rcsCity || "[ville]"}.`,
};

const clotureLiquidation: OperationDef = {
  key: "cloture_liquidation", label: "Clôture de la liquidation amiable", family: "courantes", group: "Cessation d'activité", forms: "all", level: "ordinaire", registry: "cessation",
  fields: () => [dateField("dateComptes", "Comptes de liquidation arrêtés au"), { key: "resultatLiquidation", label: "Résultat de la liquidation (boni ou mali, perte en négatif)", type: "money" }, { key: "repartition", label: "Répartition du solde", type: "textarea" }, partyField("liquidateur", "Liquidateur")],
  resolutions: (x) => [
    R("Approbation des comptes de liquidation", "O", `${x.who}, après avoir pris connaissance du rapport du liquidateur et des comptes de liquidation arrêtés au ${dateLong(x.a.dateComptes)}, ${x.approve} ces comptes, qui font apparaître ${Number(x.a.resultatLiquidation) >= 0 ? `un boni de liquidation de ${eur(x.a.resultatLiquidation || 0)}` : `un mali de liquidation de ${eur(-Number(x.a.resultatLiquidation))}`}. ${x.a.repartition ? `Le solde est réparti comme suit : ${x.a.repartition}.` : ""}`),
    R("Quitus au liquidateur et clôture de la liquidation", "O", `${x.who} ${x.decide === "décide" ? "donne" : "donnent"} quitus au liquidateur, ${pn(x.c, x.a.liquidateur)}, de sa gestion, le ${x.decide === "décide" ? "décharge" : "déchargent"} de son mandat et ${x.decide === "décide" ? "prononce" : "prononcent"} la clôture de la liquidation à compter de ce jour. Tous pouvoirs sont donnés au liquidateur pour procéder à la radiation de la société.`),
  ],
  apply: (c, a, f) => { history(c, f, "Clôture de la liquidation"); c.notes = `${c.notes}\nSociété radiée (clôture de liquidation du ${dateLong(f.decision.date)})`.trim(); },
  publication: (x) => `Aux termes ${x.sole ? "des décisions de l'associé unique" : "d'une décision collective des associés"} du ${dateLong(x.f.decision.date)}, les comptes de liquidation ont été approuvés, quitus a été donné au liquidateur, ${pn(x.c, x.a.liquidateur)}, qui a été déchargé de son mandat, et la clôture de la liquidation a été prononcée. La société sera radiée du registre du commerce et des sociétés de ${x.c.rcsCity || "[ville]"}.`,
};

const sommeil: OperationDef = {
  key: "mise_en_sommeil", label: "Mise en sommeil (cessation temporaire d'activité)", family: "courantes", group: "Cessation d'activité", forms: "all", level: "ordinaire", registry: "modification",
  fields: () => [dateField("effet", "Date de cessation temporaire")],
  resolutions: (x) => [R("Cessation temporaire d'activité", "O", `${x.who} ${x.decide} la cessation temporaire et totale de l'activité de la société à compter du ${dateLong(x.a.effet)}, sans dissolution. La société continuera de tenir sa comptabilité, d'approuver ses comptes et de satisfaire à ses obligations déclaratives. Elle pourra reprendre son activité à tout moment ; à défaut de reprise dans un délai de deux ans, elle s'expose à une radiation d'office.`)],
  apply: (c, a, f) => history(c, f, "Mise en sommeil"),
};

const tup: OperationDef = {
  key: "tup", label: "Transmission universelle du patrimoine (art. 1844-5 C. civ.)", family: "courantes", group: "Cessation d'activité", forms: ["SASU", "EURL"], level: "extraordinaire", registry: "cessation",
  fields: () => [dateField("effet", "Date de la dissolution"), { key: "associeUnique", label: "Associé unique personne morale (dénomination)", type: "text" }],
  resolutions: (x) => [R("Dissolution sans liquidation par transmission universelle du patrimoine", "E", `L'associé unique, ${x.a.associeUnique || "[société]"}, ${x.decide} la dissolution anticipée de la société à compter du ${dateLong(x.a.effet)}, en application de l'article 1844-5, alinéa 3 du code civil.`, `Cette dissolution entraînera la transmission universelle du patrimoine de la société à l'associé unique, sans qu'il y ait lieu à liquidation, à l'issue du délai d'opposition de trente jours ouvert aux créanciers à compter de la publication de la présente décision ou, en cas d'opposition, après le rejet de celle-ci en première instance, le remboursement des créances ou la constitution de garanties.`)],
  apply: (c, a, f) => history(c, f, "Dissolution par transmission universelle du patrimoine"),
  publication: (x) => `Aux termes d'une décision du ${dateLong(x.f.decision.date)}, ${x.a.associeUnique}, associé unique, a décidé la dissolution anticipée sans liquidation de la société, entraînant la transmission universelle de son patrimoine à son profit, conformément à l'article 1844-5 alinéa 3 du code civil. Les créanciers peuvent former opposition dans le délai de trente jours à compter de la présente publication devant le tribunal de commerce de ${x.c.rcsCity || "[ville]"}.`,
};

// ------------------------------------------------------------------ Cession de titres

const cession: OperationDef = {
  key: "cession_titres", label: "Cession et transmission de titres", family: "courantes", group: "Cession et transmission de titres", forms: "all",
  level: (_a, c) => (c.form === "SARL" || c.form === "SCI" || c.form === "SC" ? "extraordinaire" : "ordinaire"),
  fields: () => [partyField("cedant", "Cédant"), partyField("cessionnaire", "Cessionnaire"), { key: "nombre", label: "Nombre de titres cédés", type: "number" }, { key: "prix", label: "Prix total de cession", type: "money" }, dateField("dateCession", "Date de la cession"), { key: "agrement", label: "Agrément du cessionnaire requis", type: "bool", def: true }],
  resolutions: (x) => {
    const c = x.c;
    const out: Resolution[] = [];
    if (x.a.agrement && !x.sole) out.push(R("Agrément d'un cessionnaire", x.c.form === "SARL" || x.fm.civil ? "E" : "O", `${x.who}, après avoir pris connaissance du projet de cession de ${x.a.nombre || "[nombre]"} ${x.fm.titles} par ${pn(c, x.a.cedant)} au profit de ${pf(c, x.a.cessionnaire)}, moyennant un prix de ${eur(x.a.prix || 0)}, ${x.approve === "approuve" ? "agrée" : "agréent"} ${pn(c, x.a.cessionnaire)} en qualité de nouvel associé${x.c.form === "SARL" ? ", conformément à l'article L. 223-14 du code de commerce" : ""}.`));
    out.push(R("Constatation de la cession et nouvelle répartition", x.c.form === "SARL" || x.fm.civil ? "E" : "O", `${x.who} prend acte de la cession intervenue le ${dateLong(x.a.dateCession)} de ${x.a.nombre || "[nombre]"} ${x.fm.titles} de la société par ${pn(c, x.a.cedant)} à ${pn(c, x.a.cessionnaire)}${x.fm.titles === "actions" ? ", transfert inscrit au registre des mouvements de titres" : ""}.`, ...(x.c.form === "SARL" || x.fm.civil ? [`En conséquence, ${x.who.toLowerCase()} ${x.decide} de modifier l'article des statuts relatif au capital social pour tenir compte de la nouvelle répartition des parts.`] : [])));
    return out;
  },
  apply: (c, a, f) => {
    const n = Number(a.nombre) || 0;
    const from = c.holdings.find((h) => h.partyId === a.cedant && h.right === "pleine_propriete");
    if (from) from.shares -= n;
    const to = c.holdings.find((h) => h.partyId === a.cessionnaire && h.right === "pleine_propriete");
    if (to) to.shares += n; else c.holdings.push({ partyId: a.cessionnaire, shares: n, right: "pleine_propriete" });
    c.holdings = c.holdings.filter((h) => h.shares > 0);
    history(c, f, `Cession de ${n} titres de ${pn(c, a.cedant)} à ${pn(c, a.cessionnaire)}`);
  },
  statuts: false,
  docs: (x) => [x.fm.titles === "actions" ? "ordre_mouvement" : "acte_cession"],
};

// ------------------------------------------------------------------ Capital

const capital: OperationDef = {
  key: "capital", label: "Augmentation ou réduction de capital", family: "courantes", group: "Modification de capital", forms: "all", level: "extraordinaire", ...STAT,
  fields: () => [
    { key: "sens", label: "Opération", type: "select", options: [
      { v: "aug_numeraire", l: "Augmentation en numéraire" }, { v: "aug_incorporation", l: "Augmentation par incorporation de réserves" },
      { v: "aug_nature", l: "Augmentation par apport en nature" }, { v: "red_pertes", l: "Réduction motivée par des pertes" }, { v: "red_non_motivee", l: "Réduction non motivée par des pertes (rachat de titres)" },
    ], def: "aug_numeraire" },
    { key: "montant", label: "Montant de l'augmentation ou de la réduction", type: "money" },
    { key: "modalite", label: "Modalité", type: "select", options: [{ v: "titres", l: "Création ou annulation de titres" }, { v: "nominal", l: "Modification de la valeur nominale" }], def: "titres" },
    { key: "prime", label: "Prime d'émission par titre", type: "money", show: (a) => a.sens === "aug_numeraire" || a.sens === "aug_nature" },
    { key: "poste", label: "Poste de réserves incorporé", type: "text", show: (a) => a.sens === "aug_incorporation" },
    { key: "souscriptions", label: "Souscriptions / apports", type: "list", show: (a) => a.sens === "aug_numeraire" || a.sens === "aug_nature", item: [{ key: "partyId", label: "Souscripteur", type: "party" }, { key: "titres", label: "Titres", type: "number" }] },
    { key: "suppressionDPS", label: "Suppression du droit préférentiel de souscription", type: "bool", show: (a) => a.sens === "aug_numeraire" },
    { key: "commissaireApports", label: "Commissaire aux apports (apport en nature)", type: "text", show: (a) => a.sens === "aug_nature" },
    { key: "descriptionApport", label: "Description et évaluation de l'apport en nature", type: "textarea", show: (a) => a.sens === "aug_nature" },
    { key: "rachats", label: "Titres rachetés et annulés", type: "list", show: (a) => a.sens === "red_non_motivee", item: [{ key: "partyId", label: "Associé", type: "party" }, { key: "titres", label: "Titres", type: "number" }, { key: "prix", label: "Prix", type: "money" }] },
    { key: "differee", label: "Réalisation constatée ultérieurement (souscriptions, délai d'opposition)", type: "bool", def: false },
  ],
  resolutions: (x) => {
    const a = x.a, c = x.c, m = Number(a.montant) || 0;
    const nom = c.nominal || (totalShares(c) ? c.capital / totalShares(c) : 1);
    const newTitles = a.modalite === "titres" ? Math.round(m / nom) : 0;
    const after = a.sens?.startsWith("aug") ? c.capital + m : c.capital - m;
    const res: Resolution[] = [];
    if (a.sens === "aug_numeraire") {
      res.push(R("Augmentation de capital en numéraire", "E", `${x.who}, après avoir pris connaissance du rapport ${x.fm.manager === "president" ? "du Président" : "de la gérance"}, ${x.decide} d'augmenter le capital social d'une somme de ${amountText(m)}, pour le porter de ${eur(c.capital)} à ${eur(after)}, ${a.modalite === "titres" ? `par l'émission de ${newTitles} ${x.fm.titles} nouvelles de ${eur(nom)} de valeur nominale chacune${Number(a.prime) > 0 ? `, assorties d'une prime d'émission de ${eur(a.prime)} par titre` : ""}, à libérer intégralement en numéraire lors de la souscription` : "par élévation de la valeur nominale des titres existants"}.`, `Les titres nouveaux seront assimilés aux titres anciens et soumis à toutes les dispositions statutaires dès la réalisation définitive de l'augmentation de capital.`));
      if (a.suppressionDPS) res.push(R("Suppression du droit préférentiel de souscription", "E", `${x.who} ${x.decide} de supprimer le droit préférentiel de souscription des ${x.fm.holders} au profit de : ${(a.souscriptions ?? []).map((s: any) => `${pn(c, s.partyId)} à concurrence de ${s.titres} titres`).join(", ") || "[bénéficiaires]"}.`));
      if (!a.differee) res.push(R("Constatation de la réalisation de l'augmentation de capital", "E", `${x.who} constate, au vu du certificat du dépositaire des fonds, que les titres nouveaux ont été intégralement souscrits et libérés, que l'augmentation de capital est définitivement réalisée et ${x.decide} de modifier en conséquence les articles des statuts relatifs aux apports et au capital social.`));
    } else if (a.sens === "aug_incorporation") {
      res.push(R("Augmentation de capital par incorporation de réserves", "E", `${x.who} ${x.decide} d'augmenter le capital social de ${amountText(m)}, pour le porter de ${eur(c.capital)} à ${eur(after)}, par incorporation de pareille somme prélevée sur le poste « ${a.poste || "autres réserves"} », ${a.modalite === "titres" ? `au moyen de la création de ${newTitles} ${x.fm.titles} nouvelles attribuées gratuitement aux ${x.fm.holders} au prorata de leurs droits` : "par élévation de la valeur nominale des titres existants"}. L'augmentation de capital est définitivement réalisée et les statuts sont modifiés en conséquence.`));
    } else if (a.sens === "aug_nature") {
      res.push(R("Augmentation de capital par apport en nature", "E", `${x.who}, après avoir pris connaissance du rapport de ${a.commissaireApports || "[commissaire aux apports]"}, commissaire aux apports, ${x.approve} l'apport suivant : ${a.descriptionApport || "[description de l'apport]"}, et son évaluation, et ${x.decide} en rémunération d'augmenter le capital de ${amountText(m)} pour le porter à ${eur(after)}, par la création de ${newTitles} ${x.fm.titles} nouvelles attribuées à l'apporteur. Les statuts sont modifiés en conséquence.`));
    } else if (a.sens === "red_pertes") {
      res.push(R("Réduction de capital motivée par des pertes", "E", `${x.who} ${x.decide} de réduire le capital social d'une somme de ${amountText(m)}, pour le ramener de ${eur(c.capital)} à ${eur(after)}, par imputation de pareille somme sur le compte « report à nouveau » débiteur, ${a.modalite === "titres" ? `au moyen de l'annulation de ${newTitles} ${x.fm.titles}` : "par réduction de la valeur nominale des titres"}. La réduction de capital est définitivement réalisée et les statuts sont modifiés en conséquence.`));
    } else {
      res.push(R("Réduction de capital non motivée par des pertes", "E", `${x.who} ${x.decide} de réduire le capital social d'une somme de ${amountText(m)}, pour le ramener de ${eur(c.capital)} à ${eur(after)}, par voie de rachat et d'annulation de titres : ${(a.rachats ?? []).map((r: any) => `${r.titres} titres de ${pn(c, r.partyId)} pour un prix de ${eur(r.prix || 0)}`).join(" ; ") || "[rachats]"}.`, `Cette réduction ne pourra être réalisée qu'à l'expiration du délai d'opposition des créanciers de vingt jours prévu par la loi, à compter du dépôt au greffe du procès-verbal de la présente décision. Tous pouvoirs sont conférés ${x.fm.manager === "president" ? "au Président" : "à la gérance"} pour constater sa réalisation définitive et modifier corrélativement les statuts.`));
    }
    return res;
  },
  apply: (c, a, f) => {
    if (a.differee || a.sens === "red_non_motivee") { history(c, f, "Décision de modification du capital (réalisation à constater)"); return; }
    const m = Number(a.montant) || 0;
    const nom = c.nominal || (totalShares(c) ? c.capital / totalShares(c) : 1);
    if (a.sens?.startsWith("aug")) {
      c.capital += m;
      if (a.modalite === "titres") {
        if (a.sens === "aug_incorporation") {
          const tot = totalShares(c); const k = Math.round(m / nom);
          c.holdings.forEach((h) => { if (h.right !== "usufruit") h.shares += Math.round((h.shares / tot) * k); });
        } else for (const s of a.souscriptions ?? []) {
          const h = c.holdings.find((z) => z.partyId === s.partyId && z.right === "pleine_propriete");
          if (h) h.shares += Number(s.titres) || 0; else c.holdings.push({ partyId: s.partyId, shares: Number(s.titres) || 0, right: "pleine_propriete" });
        }
      } else c.nominal = c.capital / Math.max(1, totalShares(c));
    } else {
      c.capital -= m;
      if (a.modalite === "titres") { const k = Math.round(m / nom); const tot = totalShares(c); c.holdings.forEach((h) => { h.shares -= Math.round((h.shares / tot) * k); }); }
      else c.nominal = c.capital / Math.max(1, totalShares(c));
    }
    history(c, f, `Capital porté à ${eur(c.capital)}`);
  },
  publication: (x, after) => x.a.differee || x.a.sens === "red_non_motivee" ? "" : `Aux termes ${x.sole ? "des décisions de l'associé unique" : "d'une décision collective extraordinaire des associés"} du ${dateLong(x.f.decision.date)}, le capital social a été ${x.a.sens?.startsWith("aug") ? "augmenté" : "réduit"} d'une somme de ${eur(x.a.montant || 0)}. Ancienne mention : capital de ${eur(x.c.capital)}. Nouvelle mention : capital de ${eur(after.capital)}. Les statuts ont été modifiés en conséquence.`,
};

const constatationDifferee: OperationDef = {
  key: "constatation_capital", label: "Constatation d'une opération de capital différée", family: "courantes", group: "Modification de capital", forms: "all", level: "dirigeant", ...STAT,
  fields: () => [dateField("decisionInitiale", "Date de la décision initiale"), { key: "sens", label: "Opération", type: "select", options: [{ v: "aug", l: "Augmentation" }, { v: "red", l: "Réduction" }], def: "aug" }, { key: "montant", label: "Montant", type: "money" }, { key: "nouveauCapital", label: "Nouveau capital", type: "money" }, { key: "justification", label: "Pièces justificatives (certificat du dépositaire, absence d'opposition…)", type: "textarea" }],
  resolutions: (x) => [R("Constatation de la réalisation définitive", "D", `${x.fm.manager === "president" ? "Le Président" : "La gérance"}, agissant en vertu de la délégation qui lui a été consentie par la décision collective du ${dateLong(x.a.decisionInitiale)}, constate ${x.a.justification ? `au vu des pièces suivantes : ${x.a.justification}, ` : ""}la réalisation définitive de ${x.a.sens === "aug" ? "l'augmentation" : "la réduction"} de capital de ${eur(x.a.montant || 0)}, le capital étant désormais fixé à ${eur(x.a.nouveauCapital || 0)}, et modifie corrélativement les statuts.`)],
  apply: (c, a, f) => { if (Number(a.nouveauCapital)) c.capital = Number(a.nouveauCapital); history(c, f, `Capital porté à ${eur(c.capital)}`); },
  publication: (x) => `Aux termes d'une décision ${x.fm.manager === "president" ? "du Président" : "de la gérance"} du ${dateLong(x.f.decision.date)}, la réalisation définitive de ${x.a.sens === "aug" ? "l'augmentation" : "la réduction"} de capital décidée le ${dateLong(x.a.decisionInitiale)} a été constatée. Nouvelle mention : capital de ${eur(x.a.nouveauCapital || 0)}.`,
};

// ------------------------------------------------------------------ Décisions personnalisées

const libreOrdinaire: OperationDef = {
  key: "libre_ordinaire", label: "Décisions ordinaires libres", family: "courantes", group: "Décisions personnalisées", forms: "all", level: "ordinaire",
  fields: () => [{ key: "resolutions", label: "Résolutions", type: "list", def: [{ titre: "", texte: "" }], item: [{ key: "titre", label: "Intitulé", type: "text" }, { key: "texte", label: "Texte", type: "textarea" }] }],
  resolutions: (x) => (x.a.resolutions ?? []).map((r: any) => R(r.titre || "Résolution", "O", r.texte || "[texte de la résolution]")),
};
const libreExtraordinaire: OperationDef = { ...libreOrdinaire, key: "libre_extraordinaire", label: "Décisions extraordinaires libres", level: "extraordinaire", resolutions: (x) => (x.a.resolutions ?? []).map((r: any) => R(r.titre || "Résolution", "E", r.texte || "[texte de la résolution]")) };

// ------------------------------------------------------------------ Formalités déclaratives

const beneficiaires: OperationDef = {
  key: "beneficiaires_effectifs", label: "Déclaration des bénéficiaires effectifs", family: "courantes", group: "Formalités administratives et déclaratives", forms: "all", level: "dirigeant", registry: "modification",
  fields: () => [{ key: "liste", label: "Bénéficiaires effectifs", type: "list", item: [
    { key: "partyId", label: "Personne physique", type: "party" }, { key: "capitalPct", label: "% du capital", type: "number" }, { key: "votesPct", label: "% des droits de vote", type: "number" },
    { key: "nature", label: "Modalités du contrôle", type: "select", options: [{ v: "detention_directe", l: "Détention directe" }, { v: "detention_indirecte", l: "Détention indirecte" }, { v: "controle", l: "Contrôle par d'autres moyens" }, { v: "representant_legal", l: "Représentant légal (à défaut)" }] },
  ] }, dateField("date", "Date de la déclaration")],
  resolutions: () => [],
  apply: (c, a, f) => { c.beneficialOwners = (a.liste ?? []).map((l: any) => ({ partyId: l.partyId, capitalPct: Number(l.capitalPct) || 0, votesPct: Number(l.votesPct) || 0, nature: l.nature })); history(c, f, "Déclaration des bénéficiaires effectifs"); },
  docs: () => ["dbe"],
};

// ------------------------------------------------------------------ Constitution, transformation, refonte

export const constitution: OperationDef = {
  key: "constitution", label: "Constitution de société", family: "constitution", group: "Constitution de sociétés", forms: "all", level: "ordinaire", registry: "creation", statuts: true,
  fields: (c) => [
    { key: "depositaire", label: "Dépositaire des fonds (banque ou notaire)", type: "text" },
    dateField("dateDepot", "Date du certificat de dépôt des fonds"),
    { key: "liberation", label: "Fraction libérée des apports en numéraire", type: "select", options: ["SAS", "SASU"].includes(c.form) ? [{ v: "100", l: "Totalité" }, { v: "50", l: "Moitié" }] : c.form === "SARL" || c.form === "EURL" ? [{ v: "100", l: "Totalité" }, { v: "20", l: "Un cinquième" }] : [{ v: "100", l: "Totalité" }], def: "100" },
    { key: "apportsNature", label: "Apports en nature", type: "list", item: [{ key: "partyId", label: "Apporteur", type: "party" }, { key: "description", label: "Description", type: "textarea" }, { key: "valeur", label: "Valeur", type: "money" }] },
    { key: "premierExercice", label: "Date de clôture du premier exercice", type: "date" },
    { key: "dureeMandat", label: "Durée du mandat du premier dirigeant", type: "text", def: "indéterminée" },
    { key: "domiciliation", label: "Siège fixé au domicile du représentant légal (art. L. 123-11-1 C. com.)", type: "bool", def: false },
    { key: "actesFormation", label: "Actes accomplis pour le compte de la société en formation", type: "list", item: [{ key: "date", label: "Date", type: "date" }, { key: "nature", label: "Nature", type: "text" }, { key: "montant", label: "Montant", type: "money" }] },
    { key: "lieuSignature", label: "Lieu de signature des statuts", type: "text" },
  ],
  resolutions: () => [],
  apply: (c, a, f) => { c.statutsDate = f.decision.date; history(c, f, `Constitution de la société (${FORMS[c.form].label})`); },
  publication: (x, after) => {
    const mgr = after.officers.filter((o) => o.role === FORMS[after.form].manager);
    return `Avis est donné de la constitution, par acte sous seing privé du ${dateLong(x.f.decision.date)}${x.a.lieuSignature ? ` à ${x.a.lieuSignature}` : ""}, d'une société présentant les caractéristiques suivantes. Forme : ${FORMS[after.form].long}. Dénomination : ${after.name}${after.acronym ? ` (${after.acronym})` : ""}. Siège : ${addressText(after.address)}. Objet : ${after.purpose || "[objet]"}. Durée : ${after.duration} ans à compter de l'immatriculation au registre du commerce et des sociétés. Capital : ${eur(after.capital)}. ${mgr.length ? `${FORMS[after.form].managerLabel} : ${mgr.map((o) => `${pn(after, o.partyId)}, demeurant ${addressText(partyOf(after, o.partyId)?.address)}`).join(" ; ")}.` : ""}${["SAS", "SASU"].includes(after.form) ? ` Admission aux décisions collectives et droit de vote : tout associé peut participer aux décisions collectives sur justification de son identité et de l'inscription en compte de ses actions ; chaque action donne droit à une voix. ${after.clauses.agrement ? "Agrément : les cessions d'actions à des tiers sont soumises à l'agrément de la collectivité des associés." : "Les cessions d'actions sont libres."}` : ""} Immatriculation au registre du commerce et des sociétés de ${after.rcsCity || "[ville]"}.`;
  },
  docs: (x) => ["statuts", ...(["SAS", "SASU"].includes(x.c.form) ? ["liste_souscripteurs"] : []), "non_condamnation", ...((x.a.actesFormation ?? []).length ? ["etat_actes"] : []), ...(x.a.domiciliation ? ["attestation_domiciliation"] : []), "dbe"],
};

export const transformation: OperationDef = {
  key: "transformation", label: "Changement de forme juridique", family: "transformation", group: "Changement de forme juridique", forms: COMMERCIAL, level: "extraordinaire", registry: "modification", statuts: true,
  fields: (c) => [
    { key: "nouvelleForme", label: "Nouvelle forme", type: "form" },
    dateField("effet", "Date d'effet"),
    { key: "commissaire", label: "Commissaire à la transformation (le cas échéant)", type: "text", help: "Rapport requis selon la forme d'origine et les capitaux propres : à vérifier au cas par cas" },
    partyField("nouveauDirigeant", "Dirigeant de la société sous sa nouvelle forme"),
    { key: "capitauxPropres", label: "Capitaux propres (au moins égaux au capital)", type: "money" },
  ],
  resolutions: (x) => {
    const to = (x.a.nouvelleForme as LegalForm) || "SAS";
    const tm = FORMS[to];
    return [
      R(`Transformation de la société en ${tm.long}`, "E", `${x.who}, ${x.a.commissaire ? `après avoir pris connaissance du rapport de ${x.a.commissaire}, commissaire à la transformation, ` : ""}constatant que les capitaux propres${x.a.capitauxPropres ? `, d'un montant de ${eur(x.a.capitauxPropres)},` : ""} sont au moins égaux au capital social, ${x.decide} de transformer la société en ${tm.long} à compter du ${dateLong(x.a.effet)}.`, `Cette transformation, régulièrement effectuée, n'entraîne pas la création d'une personne morale nouvelle. La durée de la société, son objet, son siège et son capital demeurent inchangés ; les ${x.fm.titles} existantes sont échangées contre des ${tm.titles} à raison d'un titre nouveau pour un titre ancien.`),
      R("Adoption des statuts sous la nouvelle forme", "E", `${x.who} ${x.decide} d'adopter, article par article puis dans leur ensemble, les statuts de la société sous sa nouvelle forme, dont un exemplaire demeurera annexé au présent procès-verbal.`),
      R(`Nomination du ${tm.managerLabel}`, "E", `${x.who} ${x.decide} de nommer en qualité de ${tm.managerLabel} de la société sous sa nouvelle forme, pour une durée indéterminée, ${pf(x.c, x.a.nouveauDirigeant)}, qui a déclaré accepter ces fonctions. Les fonctions des dirigeants de la société sous son ancienne forme prennent fin à la date d'effet de la transformation.`),
    ];
  },
  apply: (c, a, f) => {
    const to = (a.nouvelleForme as LegalForm) || "SAS";
    history(c, f, `Transformation de ${FORMS[c.form].label} en ${FORMS[to].label}`);
    c.form = to;
    c.officers = [{ id: uidL(), partyId: a.nouveauDirigeant, role: FORMS[to].manager, since: a.effet, duration: "", remuneration: "" }];
  },
  publication: (x, after) => `Aux termes ${x.sole ? "des décisions de l'associé unique" : "d'une décision collective extraordinaire des associés"} du ${dateLong(x.f.decision.date)}, la société a été transformée en ${FORMS[after.form].long} à compter du ${dateLong(x.a.effet)}, sans création d'un être moral nouveau. Cette transformation a entraîné la modification des mentions suivantes. Forme : ancienne mention : ${FORMS[x.c.form].long} ; nouvelle mention : ${FORMS[after.form].long}. Administration : ancienne mention : ${x.c.officers.map((o) => `${ROLE_LABEL[o.role]} : ${pn(x.c, o.partyId)}`).join(", ") || "—"} ; nouvelle mention : ${FORMS[after.form].managerLabel} : ${pn(after, x.a.nouveauDirigeant)}.${["SAS", "SASU"].includes(after.form) ? " Admission aux décisions collectives et droit de vote : chaque action donne droit à une voix." : ""}`,
  docs: () => ["statuts", "non_condamnation"],
};

export const refonte: OperationDef = {
  ...refonteResolution, key: "refonte", label: "Refonte et mise à jour des statuts", family: "refonte", group: "Refonte et mise à jour des statuts",
  docs: () => ["statuts"],
};

// ------------------------------------------------------------------ Actes juridiques et administratifs (documents isolés)

const acte = (key: string, label: string, doc: string, fields: Field[]): OperationDef => ({
  key, label, family: "actes", group: "Actes juridiques et administratifs", forms: "all", level: "dirigeant", fields: () => fields, resolutions: () => [], docs: () => [doc],
});

export const ACTES: OperationDef[] = [
  acte("acte_dbe", "Formulaire des bénéficiaires effectifs", "dbe", []),
  acte("acte_non_condamnation", "Déclaration de non-condamnation et de filiation", "non_condamnation", [partyField("dirigeant", "Dirigeant déclarant")]),
  acte("acte_domiciliation", "Attestation de domiciliation au domicile du dirigeant", "attestation_domiciliation", [partyField("dirigeant", "Représentant légal")]),
  acte("acte_ordre_mouvement", "Ordre de mouvement de titres", "ordre_mouvement", [partyField("cedant", "Cédant"), partyField("cessionnaire", "Cessionnaire"), { key: "nombre", label: "Nombre d'actions", type: "number" }, { key: "prix", label: "Prix", type: "money" }, dateField("dateCession", "Date")]),
  acte("acte_cession_parts", "Acte de cession de parts sociales", "acte_cession", [partyField("cedant", "Cédant"), partyField("cessionnaire", "Cessionnaire"), { key: "nombre", label: "Nombre de parts", type: "number" }, { key: "prix", label: "Prix", type: "money" }, dateField("dateCession", "Date")]),
  acte("acte_demission", "Lettre de démission d'un dirigeant", "lettre_demission", [partyField("dirigeant", "Dirigeant"), { key: "role", label: "Fonction", type: "text", def: "Président" }, dateField("effet", "Date d'effet"), dateField("dateLettre", "Date de la lettre")]),
  acte("acte_pouvoir", "Pouvoir pour l'accomplissement des formalités", "pouvoir", [{ key: "mandataire", label: "Mandataire", type: "text", def: "IMPULSE FINANCE" }, { key: "objet", label: "Objet", type: "textarea" }]),
  acte("acte_registre", "Extrait du registre des décisions", "extrait_registre", [{ key: "texte", label: "Texte à certifier", type: "textarea" }]),
];

// ------------------------------------------------------------------ Catalogue

export const OPERATIONS: OperationDef[] = [
  comptes, conventions, pretsInterentreprises,
  remunerationFixation, remunerationRatification,
  nomination, renouvellement, fonctionSalariee, depart,
  cacClassique, cacAutre("cac_transformation", "Commissaire à la transformation", "commissaire à la transformation"), cacAutre("cac_adhoc", "Commissaire aux comptes ad hoc", "commissaire aux apports ou aux avantages particuliers"),
  distributionExceptionnelle, acompteDividendes, etablissements, repriseActes,
  nonDissolution, prolongation, reconstitution,
  denomination, objet, transfertSiege, exerciceSocial, prorogation,
  refonteResolution, modificationClause, libresStatutaires,
  dissolution, clotureLiquidation, sommeil, tup,
  cession, capital, constatationDifferee,
  libreOrdinaire, libreExtraordinaire, beneficiaires,
  constitution, transformation, refonte, ...ACTES,
];

export const opOf = (k: string) => OPERATIONS.find((o) => o.key === k);
export const levelOf = (op: OperationDef, a: Record<string, any>, c: Company): Level => (typeof op.level === "function" ? op.level(a, c) : op.level);
export const appliesTo = (op: OperationDef, form: LegalForm) => op.forms === "all" || op.forms.includes(form);

export const FAMILIES: { key: Formality["family"]; label: string; description: string }[] = [
  { key: "courantes", label: "Opérations courantes et exceptionnelles", description: "Approbation des comptes, dirigeants, capital, siège, cessions, dissolution…" },
  { key: "constitution", label: "Constitution de sociétés", description: "SAS, SASU, SARL, EURL, SCI, société civile : statuts et pièces d'immatriculation" },
  { key: "transformation", label: "Changement de forme juridique", description: "Transformation entre SAS, SASU, SARL et EURL" },
  { key: "actes", label: "Actes juridiques et administratifs", description: "Bénéficiaires effectifs, attestations, ordres de mouvement, cessions, pouvoirs" },
  { key: "refonte", label: "Refonte et mise à jour des statuts", description: "Nouveaux statuts générés à partir du dossier permanent" },
];

export { sharesOf, ALL };
