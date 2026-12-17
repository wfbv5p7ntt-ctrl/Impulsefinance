/**
 * Assemblage des documents d'une formalité : procès-verbal ou décisions, rapports, statuts,
 * annonce légale et pièces annexes. Rendu indépendant du format (aperçu, Word, PDF).
 */
import type { Company, DecisionOrgan, Formality, LegalForm, Party } from "./types";
import { FORMS, ROLE_LABEL, addressText, companyHeader, dateLong, eur, inWords, partyFull, partyName, partyOf, sharesOf, totalShares, type FormMeta } from "./helpers";
import { OPERATIONS, affectation, appliesTo, levelOf, opOf, type Ctx, type OperationDef, type Resolution } from "./operations";
import { buildStatuts } from "./statuts";

export type Block =
  | { t: "header"; lines: string[] }
  | { t: "title"; text: string; sub?: string }
  | { t: "h"; text: string }
  | { t: "p"; text: string; align?: "left" | "center" | "right"; bold?: boolean; italic?: boolean }
  | { t: "list"; items: string[] }
  | { t: "table"; head: string[]; rows: string[][]; widths?: number[] }
  | { t: "signatures"; signers: Signer[]; place?: string; date?: string }
  | { t: "break" };

export interface Signer { partyId?: string; name: string; quality: string; mention?: string }

export interface LegalDoc {
  key: string;
  title: string;
  blocks: Block[];
  /** Document à signer électroniquement */
  sign: boolean;
}

const ORDINALS = ["première", "deuxième", "troisième", "quatrième", "cinquième", "sixième", "septième", "huitième", "neuvième", "dixième", "onzième", "douzième", "treizième", "quatorzième", "quinzième", "seizième", "dix-septième", "dix-huitième", "dix-neuvième", "vingtième"];
const ordinal = (i: number) => (ORDINALS[i] ?? `${i + 1}e`).toUpperCase();
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

/** Opérations de la formalité, dans l'ordre du catalogue */
export function opsOf(f: Formality): OperationDef[] {
  return OPERATIONS.filter((o) => f.operations.includes(o.key));
}

/** Organe appelé à statuer, déduit de la nature des opérations et de la forme sociale */
export function organOf(f: Formality): DecisionOrgan {
  const c = f.company;
  const fm = FORMS[c.form];
  if (f.family === "constitution") return "fondateurs";
  const levels = opsOf(f).filter((o) => o.family !== "actes").map((o) => levelOf(o, f.answers[o.key] ?? {}, c));
  const collective = levels.filter((l) => l !== "dirigeant");
  if (!collective.length) return fm.manager === "president" ? "president" : "gerance";
  if (fm.sole) return "associe_unique";
  if (f.decision.form === "acte_unanime") return "associes_unanimes";
  const hasE = collective.includes("extraordinaire"), hasO = collective.includes("ordinaire");
  return hasE && hasO ? "agm" : hasE ? "age" : "ago";
}

export function ctxFor(f: Formality, op: OperationDef, c: Company = f.company): Ctx {
  const fm = FORMS[c.form];
  const sole = fm.sole;
  const who = sole ? "L'associé unique" : f.decision.form === "assemblee" ? "L'assemblée générale" : "La collectivité des associés";
  return { c, a: f.answers[op.key] ?? {}, f, fm, sole, who, decide: "décide", approve: "approuve", take: "prend" };
}

/** Dossier permanent après application des opérations de la formalité */
export function companyAfter(f: Formality): Company {
  const c = clone(f.company);
  for (const op of opsOf(f)) op.apply?.(c, f.answers[op.key] ?? {}, f);
  return c;
}

/** Résolutions de la formalité, séparées entre décision collective et décisions du dirigeant */
export function resolutionsOf(f: Formality): { collective: (Resolution & { key: string })[]; manager: (Resolution & { key: string })[] } {
  const all: (Resolution & { key: string })[] = [];
  for (const op of opsOf(f)) {
    const x = ctxFor(f, op);
    op.resolutions(x).forEach((r, i) => {
      const key = `${op.key}:${i}`;
      const over = f.overrides[key];
      all.push({ ...r, key, text: over ? over.split(/\n\s*\n/) : r.text });
    });
  }
  const needsPowers = opsOf(f).some((o) => o.registry || o.publication);
  const collective = all.filter((r) => r.kind !== "D");
  const manager = all.filter((r) => r.kind === "D");
  const powers = { key: "pouvoirs", kind: "O" as const, title: "Pouvoirs pour l'accomplissement des formalités", text: ["Tous pouvoirs sont conférés au porteur d'un original, d'une copie ou d'un extrait des présentes à l'effet d'accomplir toutes formalités de dépôt, de publicité et autres prévues par la loi."] };
  if (needsPowers && collective.length) collective.push(powers);
  else if (needsPowers && manager.length) manager.push({ ...powers, kind: "D" as any });
  return { collective, manager };
}

const managers = (c: Company) => c.officers.filter((o) => o.role === FORMS[c.form].manager);
const holderIds = (c: Company) => [...new Set(c.holdings.map((h) => h.partyId))];
const signerOf = (c: Company, id: string, quality: string): Signer => {
  const p = partyOf(c, id);
  return { partyId: id, name: p?.kind === "pm" ? `${p.name}, représentée par ${p.repFirstName} ${p.repLastName.toUpperCase()}` : partyName(p), quality };
};
const titleCase = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function voteLine(f: Formality, key: string, organ: DecisionOrgan): string {
  if (organ === "associe_unique" || organ === "president" || organ === "gerance") return "";
  if (organ === "associes_unanimes") return "Cette décision est adoptée à l'unanimité des associés.";
  const v = f.decision.votes[key];
  if (!v) return "Cette résolution, mise aux voix, est adoptée à l'unanimité.";
  const adopted = v.pour > v.contre;
  return `Cette résolution, mise aux voix, est ${adopted ? "adoptée" : "rejetée"} : ${v.pour} voix pour, ${v.contre} voix contre${v.abstention ? `, ${v.abstention} abstentions` : ""}.`;
}

export const ORGAN_TITLE: Record<DecisionOrgan, string> = {
  associe_unique: "Décisions de l'associé unique",
  ago: "Procès-verbal de l'assemblée générale ordinaire",
  age: "Procès-verbal de l'assemblée générale extraordinaire",
  agm: "Procès-verbal de l'assemblée générale mixte",
  president: "Décisions du Président",
  gerance: "Décisions de la gérance",
  associes_unanimes: "Décisions unanimes des associés",
  liquidateur: "Décisions du liquidateur",
  fondateurs: "Statuts constitutifs",
};

function mainTitle(f: Formality, organ: DecisionOrgan): string {
  if (organ === "ago" || organ === "age" || organ === "agm") {
    const kind = organ === "ago" ? "ordinaires" : organ === "age" ? "extraordinaires" : "ordinaires et extraordinaires";
    if (f.decision.form === "consultation_ecrite") return `Procès-verbal des décisions collectives ${kind} prises par consultation écrite`;
    return ORGAN_TITLE[organ];
  }
  return ORGAN_TITLE[organ];
}

function documentsMadeAvailable(f: Formality): string[] {
  const ops = f.operations;
  const fm = FORMS[f.company.form];
  const out = ["les statuts de la société", "le texte des projets de résolutions"];
  if (ops.includes("comptes")) {
    out.push("les comptes annuels de l'exercice (bilan, compte de résultat et annexe)");
    if (!(f.answers.comptes ?? {}).dispenseRapport) out.push(fm.civil ? "le rapport de la gérance" : "le rapport de gestion");
    if (f.company.auditors.length) out.push("le rapport du commissaire aux comptes sur les comptes annuels");
  }
  if (ops.includes("conventions")) out.push("le rapport sur les conventions réglementées");
  if (opsOf(f).some((o) => levelOf(o, f.answers[o.key] ?? {}, f.company) === "extraordinaire")) out.push(`le rapport ${fm.manager === "president" ? "du Président" : "de la gérance"}`);
  return out;
}

/** Procès-verbal ou décisions principales */
function mainDocument(f: Formality, resolutions: (Resolution & { key: string })[], organ: DecisionOrgan): LegalDoc {
  const c = f.company;
  const fm = FORMS[c.form];
  const d = f.decision;
  const blocks: Block[] = [{ t: "header", lines: companyHeader(c) }, { t: "title", text: mainTitle(f, organ).toUpperCase(), sub: `du ${dateLong(d.date)}` }];
  const total = totalShares(c);
  const word = organ === "associe_unique" || organ === "president" || organ === "gerance" ? "DÉCISION" : "RÉSOLUTION";

  if (organ === "associe_unique") {
    const id = holderIds(c)[0];
    blocks.push({ t: "p", text: `Le ${dateLong(d.date)}${d.place ? `, au ${d.place}` : ""},` }, { t: "p", text: `${titleCase(partyFull(partyOf(c, id)))},` },
      { t: "p", text: `agissant en qualité d'associé unique de la société, propriétaire de la totalité des ${total} ${fm.titles} composant le capital social,` });
    if (f.operations.includes("comptes")) blocks.push({ t: "p", text: `après avoir pris connaissance ${(f.answers.comptes ?? {}).dispenseRapport ? "" : "du rapport de gestion, "}des comptes annuels${c.auditors.length ? " et du rapport du commissaire aux comptes" : ""},` });
    blocks.push({ t: "p", text: "a pris les décisions suivantes relatives à l'ordre du jour ci-après :" });
  } else if (organ === "president" || organ === "gerance") {
    const m = managers(c)[0];
    blocks.push({ t: "p", text: `Le ${dateLong(d.date)}, ${m ? partyFull(partyOf(c, m.partyId)) : "[dirigeant]"}, agissant en qualité de ${fm.managerLabel} de la société, a pris les décisions suivantes :` });
  } else if (organ === "associes_unanimes") {
    blocks.push({ t: "p", text: "Les soussignés :" }, { t: "list", items: holderIds(c).map((id) => `${partyFull(partyOf(c, id))}, titulaire de ${sharesOf(c, id)} ${fm.titles}`) },
      { t: "p", text: `représentant la totalité des ${total} ${fm.titles} composant le capital social, seuls associés de la société, ont pris à l'unanimité, par acte sous seing privé conformément aux statuts, les décisions suivantes, après avoir disposé de l'ensemble des documents et informations nécessaires.` });
  } else {
    const present = d.attendance.filter((a) => a.status !== "absent");
    const pres = present.reduce((s, a) => s + sharesOf(c, a.partyId), 0);
    const chair = partyOf(c, d.chairId);
    if (d.form === "consultation_ecrite") {
      blocks.push({ t: "p", text: `Les associés de la société ont été consultés par écrit à l'initiative ${fm.manager === "president" ? "du Président" : "de la gérance"}, par courrier du ${dateLong(d.convocationDate)} leur adressant le texte des projets de résolutions et les documents nécessaires à leur information. Les associés ayant répondu dans le délai imparti représentent ${pres} ${fm.titles} sur ${total}.` });
    } else {
      blocks.push({ t: "p", text: `L'an ${inWords(Number(d.date.slice(0, 4)) || 0)}, le ${dateLong(d.date)}${d.time ? `, à ${d.time}` : ""}, les associés de la société se sont réunis en assemblée générale${d.place ? ` au ${d.place}` : ""}${d.form === "assemblee" ? "" : ""}, sur convocation ${fm.manager === "president" ? "du Président" : "de la gérance"} en date du ${dateLong(d.convocationDate)}.` },
        { t: "p", text: "Il a été établi une feuille de présence, signée par chaque associé présent en entrant en séance, tant en son nom qu'en qualité de mandataire." },
        { t: "table", head: ["Associé", fm.titles.charAt(0).toUpperCase() + fm.titles.slice(1), "Présence"], rows: d.attendance.map((a) => [partyName(partyOf(c, a.partyId)), String(sharesOf(c, a.partyId)), a.status === "present" ? "Présent" : a.status === "represente" ? `Représenté${a.proxyName ? ` par ${a.proxyName}` : ""}` : "Absent"]) },
        { t: "p", text: `Les associés présents ou représentés détiennent ${pres} ${fm.titles} sur les ${total} composant le capital social, soit ${total ? Math.round((pres / total) * 1000) / 10 : 0} %.` },
        { t: "p", text: `L'assemblée est présidée par ${chair ? partyName(chair) : "[président de séance]"}${d.secretary ? `. ${d.secretary} est désigné en qualité de secrétaire de séance` : ""}.${c.auditors.length ? ` Le commissaire aux comptes, régulièrement convoqué, est ${d.auditorCalled ? "présent" : "absent et excusé"}.` : ""}` },
        { t: "p", text: "Le président de séance constate que l'assemblée, régulièrement convoquée, peut valablement délibérer. Il dépose sur le bureau et met à la disposition des associés :" },
        { t: "list", items: documentsMadeAvailable(f) },
        { t: "p", text: "Il rappelle que ces documents ont été tenus à la disposition des associés dans les conditions et délais prévus par la loi et les statuts." });
    }
  }
  blocks.push({ t: "h", text: "Ordre du jour" }, { t: "list", items: resolutions.map((r) => r.title) });
  if (organ === "ago" || organ === "age" || organ === "agm") blocks.push({ t: "p", text: "Après lecture des rapports et échange de vues, le président de séance met successivement aux voix les résolutions suivantes :" });
  resolutions.forEach((r, i) => {
    blocks.push({ t: "h", text: `${ordinal(i)} ${word} — ${r.title}` });
    for (const p of r.text) blocks.push({ t: "p", text: p });
    const v = voteLine(f, r.key, organ);
    if (v) blocks.push({ t: "p", text: v, italic: true });
  });
  if (organ === "ago" || organ === "age" || organ === "agm") blocks.push({ t: "p", text: "L'ordre du jour étant épuisé, la séance est levée. De tout ce que dessus, il a été dressé le présent procès-verbal, qui a été signé après lecture par le président de séance." });
  else if (organ === "associe_unique") blocks.push({ t: "p", text: "De tout ce que dessus, il a été dressé le présent procès-verbal, qui a été signé par l'associé unique et retranscrit sur le registre des décisions." });
  else if (organ === "associes_unanimes") blocks.push({ t: "p", text: "Le présent acte, établi en autant d'exemplaires que de parties plus un pour le registre, sera retranscrit sur le registre des décisions de la société." });
  else blocks.push({ t: "p", text: "De tout ce que dessus, il a été dressé le présent procès-verbal, retranscrit sur le registre des décisions de la société." });

  const signers: Signer[] =
    organ === "associe_unique" ? [signerOf(c, holderIds(c)[0], "Associé unique")]
      : organ === "associes_unanimes" ? holderIds(c).map((id) => signerOf(c, id, "Associé"))
        : organ === "president" || organ === "gerance" ? managers(c).slice(0, 1).map((m) => signerOf(c, m.partyId, fm.managerLabel))
          : [d.chairId ? signerOf(c, d.chairId, "Président de séance") : { name: "[président de séance]", quality: "Président de séance" }, ...(d.secretary ? [{ name: d.secretary, quality: "Secrétaire" }] : [])];
  blocks.push({ t: "signatures", signers, date: d.date, place: d.place });
  return { key: organ === "president" || organ === "gerance" ? "decisions_dirigeant" : "pv", title: mainTitle(f, organ), blocks, sign: true };
}

// ------------------------------------------------------------------ Documents annexes

function convocation(f: Formality, organ: DecisionOrgan, resolutions: Resolution[]): LegalDoc {
  const c = f.company, fm = FORMS[c.form], d = f.decision;
  const m = managers(c)[0];
  const kind = organ === "ago" ? "ordinaire" : organ === "age" ? "extraordinaire" : "mixte";
  return {
    key: "convocation", title: "Convocation des associés", sign: false,
    blocks: [{ t: "header", lines: companyHeader(c) }, { t: "title", text: `CONVOCATION À L'ASSEMBLÉE GÉNÉRALE ${kind.toUpperCase()}` },
      { t: "p", text: `${d.convocationDate ? `Le ${dateLong(d.convocationDate)}` : ""}` , align: "right" },
      { t: "p", text: "Madame, Monsieur," },
      { t: "p", text: `Nous avons l'honneur de vous convoquer à l'assemblée générale ${kind} des associés qui se tiendra le ${dateLong(d.date)}${d.time ? ` à ${d.time}` : ""}${d.place ? `, au ${d.place}` : ""}, à l'effet de délibérer sur l'ordre du jour suivant :` },
      { t: "list", items: resolutions.map((r) => r.title) },
      { t: "p", text: `Conformément à la loi et aux statuts, ${documentsMadeAvailable(f).join(", ")} sont tenus à votre disposition au siège social. Vous pouvez vous faire représenter par un autre associé${["SAS", "SASU"].includes(c.form) ? " ou par toute personne de votre choix" : " ou par votre conjoint"}.` },
      { t: "p", text: "Nous vous prions d'agréer, Madame, Monsieur, l'expression de nos salutations distinguées." },
      { t: "p", text: `Destinataires : ${holderIds(c).map((id) => partyName(partyOf(c, id))).join(", ")}${c.auditors.length ? ` ; ${c.auditors.map((a) => a.name).join(", ")}, commissaire aux comptes` : ""}.`, italic: true },
      { t: "signatures", signers: m ? [signerOf(c, m.partyId, fm.managerLabel)] : [] }],
  };
}

function feuillePresence(f: Formality): LegalDoc {
  const c = f.company, fm = FORMS[c.form];
  const total = totalShares(c);
  return {
    key: "feuille_presence", title: "Feuille de présence", sign: false,
    blocks: [{ t: "header", lines: companyHeader(c) }, { t: "title", text: "FEUILLE DE PRÉSENCE", sub: `Assemblée générale du ${dateLong(f.decision.date)}` },
      { t: "table", head: ["Associé", "Domicile ou siège", fm.titles, "Voix", "Mandataire", "Signature"], rows: holderIds(c).map((id) => { const a = f.decision.attendance.find((x) => x.partyId === id); return [partyName(partyOf(c, id)), addressText(partyOf(c, id)?.address), String(sharesOf(c, id)), String(sharesOf(c, id)), a?.status === "represente" ? a.proxyName : "", ""]; }) },
      { t: "p", text: `Total des ${fm.titles} composant le capital : ${total}.` },
      { t: "p", text: "Certifiée exacte par le président de séance." },
      { t: "signatures", signers: f.decision.chairId ? [signerOf(c, f.decision.chairId, "Président de séance")] : [] }],
  };
}

function rapportGestion(f: Formality): LegalDoc {
  const c = f.company, fm = FORMS[c.form], a = f.answers.comptes ?? {};
  const af = affectation(c, a);
  const m = managers(c)[0];
  const g = f.answers._rapport ?? {};
  return {
    key: "rapport_gestion", title: fm.civil ? "Rapport de la gérance" : "Rapport de gestion", sign: true,
    blocks: [{ t: "header", lines: companyHeader(c) }, { t: "title", text: (fm.civil ? "Rapport de la gérance" : "Rapport de gestion").toUpperCase(), sub: `sur l'exercice clos le ${dateLong(a.exerciceFin)}` },
      { t: "p", text: fm.sole ? "Monsieur ou Madame l'associé unique," : "Mesdames, Messieurs les associés," },
      { t: "p", text: `Nous vous présentons notre rapport sur l'activité de la société au cours de l'exercice clos le ${dateLong(a.exerciceFin)} et soumettons à votre approbation les comptes annuels de cet exercice.` },
      { t: "h", text: "Situation et activité de la société au cours de l'exercice" }, { t: "p", text: g.activite || `Au cours de l'exercice, la société a réalisé un chiffre d'affaires de ${eur(a.chiffreAffaires || 0)}. [Commentaire sur l'activité, les faits marquants et l'évolution par rapport à l'exercice précédent.]` },
      { t: "h", text: "Résultats" }, { t: "p", text: `L'exercice se solde par ${af.result >= 0 ? `un bénéfice de ${eur(af.result)}` : `une perte de ${eur(-af.result)}`}.${a.capitauxPropres ? ` Les capitaux propres s'élèvent à ${eur(a.capitauxPropres)} à la clôture.` : ""}` },
      { t: "h", text: "Événements importants survenus depuis la clôture" }, { t: "p", text: g.evenements || "Aucun événement significatif n'est intervenu depuis la clôture de l'exercice." },
      { t: "h", text: "Évolution prévisible et perspectives" }, { t: "p", text: g.perspectives || "[Perspectives pour l'exercice en cours.]" },
      { t: "h", text: "Activités en matière de recherche et de développement" }, { t: "p", text: g.recherche || "La société n'a pas engagé d'activité de recherche et de développement au cours de l'exercice." },
      ...(fm.civil ? [] : [{ t: "h" as const, text: "Délais de paiement" }, { t: "p" as const, text: g.delais || "Les informations sur les délais de paiement des fournisseurs et des clients prévues par l'article D. 441-6 du code de commerce figurent en annexe au présent rapport." }]),
      { t: "h", text: "Proposition d'affectation du résultat" }, { t: "p", text: af.result >= 0 ? `Nous vous proposons d'affecter le bénéfice de ${eur(af.result)} comme suit : ${[af.reserve > 0 ? `réserve légale ${eur(af.reserve)}` : "", af.autres > 0 ? `autres réserves ${eur(af.autres)}` : "", af.dividends > 0 ? `dividendes ${eur(af.dividends)}` : "", `report à nouveau ${eur(af.toRan)}`].filter(Boolean).join(", ")}.` : `Nous vous proposons d'affecter la perte de ${eur(-af.result)} au compte « report à nouveau ».` },
      ...(Number(a.chargesNonDeductibles) > 0 ? [{ t: "p" as const, text: `Les dépenses non déductibles visées à l'article 39-4 du code général des impôts s'élèvent à ${eur(a.chargesNonDeductibles)}.` }] : []),
      { t: "p", text: "Nous vous invitons à approuver les résolutions qui vous sont soumises." },
      { t: "signatures", signers: m ? [signerOf(c, m.partyId, fm.managerLabel)] : [] }],
  };
}

function rapportConventions(f: Formality): LegalDoc {
  const c = f.company, fm = FORMS[c.form], list: any[] = f.answers.conventions?.liste ?? [];
  const m = managers(c)[0];
  return {
    key: "rapport_conventions", title: "Rapport sur les conventions réglementées", sign: true,
    blocks: [{ t: "header", lines: companyHeader(c) }, { t: "title", text: "RAPPORT SUR LES CONVENTIONS RÉGLEMENTÉES", sub: `Exercice clos le ${dateLong(f.answers.conventions?.exerciceFin || f.answers.comptes?.exerciceFin)}` },
      { t: "p", text: `En application ${c.form === "SAS" ? "de l'article L. 227-10" : "de l'article L. 223-19"} du code de commerce, nous vous rendons compte des conventions intervenues au cours de l'exercice, directement ou par personne interposée, entre la société et ${c.form === "SAS" ? "son Président, ses dirigeants ou un associé disposant de plus de 10 % des droits de vote" : "l'un de ses gérants ou associés"}.` },
      list.length ? { t: "table", head: ["Cocontractant", "Personne intéressée", "Nature et objet", "Conditions financières"], rows: list.map((l) => [l.cocontractant, l.interesse, l.objet, l.montant]) } : { t: "p", text: "Aucune convention de cette nature n'est intervenue au cours de l'exercice." },
      { t: "signatures", signers: m ? [signerOf(c, m.partyId, fm.managerLabel)] : [] }],
  };
}

function rapportDirigeant(f: Formality, resolutions: Resolution[]): LegalDoc {
  const c = f.company, fm = FORMS[c.form];
  const m = managers(c)[0];
  const ext = resolutions.filter((r) => r.kind === "E");
  return {
    key: "rapport_dirigeant", title: `Rapport ${fm.manager === "president" ? "du Président" : "de la gérance"} sur les projets de résolutions`, sign: true,
    blocks: [{ t: "header", lines: companyHeader(c) }, { t: "title", text: `RAPPORT ${fm.manager === "president" ? "DU PRÉSIDENT" : "DE LA GÉRANCE"}`, sub: "sur les projets de résolutions" },
      { t: "p", text: "Mesdames, Messieurs les associés," },
      { t: "p", text: `Nous vous avons réunis afin de soumettre à votre approbation les projets de résolutions portant sur : ${ext.map((r) => r.title.toLowerCase()).join(" ; ")}.` },
      { t: "p", text: f.answers._rapport?.motifs || "[Exposé des motifs de l'opération proposée et de ses incidences.]" },
      { t: "p", text: "Nous vous invitons à adopter les résolutions qui vous sont soumises." },
      { t: "signatures", signers: m ? [signerOf(c, m.partyId, fm.managerLabel)] : [] }],
  };
}

function statutsDoc(f: Formality, after: Company): LegalDoc {
  const a = f.answers.constitution ?? {};
  const isConst = f.family === "constitution";
  const arts = buildStatuts(after, { constitution: isConst, liberation: a.liberation, depositaire: a.depositaire, dateDepot: a.dateDepot, apportsNature: a.apportsNature, premierExercice: a.premierExercice, dureeMandat: a.dureeMandat, actesFormation: a.actesFormation });
  const blocks: Block[] = [{ t: "header", lines: companyHeader(after) }, { t: "title", text: "STATUTS", sub: isConst ? undefined : `mis à jour le ${dateLong(f.decision.date)}` }];
  if (isConst) {
    blocks.push({ t: "p", text: FORMS[after.form].sole ? "Le soussigné :" : "Les soussignés :" }, { t: "list", items: holderIds(after).map((id) => partyFull(partyOf(after, id))) },
      { t: "p", text: `${FORMS[after.form].sole ? "a établi" : "ont établi"} ainsi qu'il suit les statuts de la ${FORMS[after.form].long} qu'${FORMS[after.form].sole ? "il a décidé" : "ils ont décidé"} de constituer.` });
  }
  arts.forEach((ar, i) => { blocks.push({ t: "h", text: `Article ${i + 1} — ${ar.title}` }); ar.text.forEach((t) => blocks.push({ t: "p", text: t })); });
  if (isConst) {
    blocks.push({ t: "p", text: `Fait à ${a.lieuSignature || "[lieu]"}, le ${dateLong(f.decision.date)}, en autant d'originaux que nécessaire pour le dépôt d'un exemplaire au siège social et l'exécution des formalités.` });
    blocks.push({ t: "signatures", signers: holderIds(after).map((id) => ({ ...signerOf(after, id, FORMS[after.form].sole ? "Associé unique" : "Associé"), mention: "Lu et approuvé" })) });
  } else {
    const m = managers(after)[0];
    blocks.push({ t: "p", text: "Statuts certifiés conformes." }, { t: "signatures", signers: m ? [signerOf(after, m.partyId, FORMS[after.form].managerLabel)] : [] });
  }
  return { key: "statuts", title: isConst ? "Statuts" : "Statuts mis à jour", blocks, sign: true };
}

function annonce(f: Formality, after: Company): LegalDoc | null {
  const texts = opsOf(f).map((op) => op.publication?.(ctxFor(f, op), after) ?? "").filter(Boolean);
  if (!texts.length) return null;
  const c = f.family === "constitution" ? after : f.company;
  return {
    key: "annonce_legale", title: "Annonce légale", sign: false,
    blocks: [{ t: "title", text: "ANNONCE LÉGALE" }, { t: "p", text: companyHeader(after).join(" — "), bold: true }, ...texts.map((t) => ({ t: "p" as const, text: t })),
      { t: "p", text: f.family === "constitution" ? "Pour avis, le représentant légal." : `Mention sera faite au registre du commerce et des sociétés de ${c.rcsCity || "[ville]"}. Pour avis.`, italic: true }],
  };
}

function newManagers(f: Formality, after: Company): string[] {
  const ids = new Set<string>();
  if (f.family === "constitution") managers(after).forEach((m) => ids.add(m.partyId));
  if (f.operations.includes("nomination")) ids.add(f.answers.nomination?.dirigeant);
  if (f.operations.includes("transformation")) ids.add(f.answers.transformation?.nouveauDirigeant);
  if (f.operations.includes("acte_non_condamnation")) ids.add(f.answers.acte_non_condamnation?.dirigeant || managers(after)[0]?.partyId);
  return [...ids].filter((id) => id && partyOf(after, id)?.kind === "pp");
}

function nonCondamnation(after: Company, id: string): LegalDoc {
  const p = partyOf(after, id) as Extract<Party, { kind: "pp" }>;
  const fem = p?.civility === "Mme";
  return {
    key: `non_condamnation_${id}`, title: `Déclaration de non-condamnation — ${partyName(p)}`, sign: true,
    blocks: [{ t: "title", text: "DÉCLARATION SUR L'HONNEUR DE NON-CONDAMNATION ET DE FILIATION" },
      { t: "p", text: `Je soussigné${fem ? "e" : ""}, ${partyFull(p)},` },
      { t: "p", text: `${fem ? "fille" : "fils"} de ${p?.fatherName || "[nom et prénoms du père]"} et de ${p?.motherName || "[nom et prénoms de la mère]"},` },
      { t: "p", text: `désigné${fem ? "e" : ""} en qualité de dirigeant${fem ? "e" : ""} de la société ${after.name}, ${FORMS[after.form].long} dont le siège est situé ${addressText(after.address)},` },
      { t: "p", text: "déclare sur l'honneur, conformément aux dispositions de l'article A. 123-51 du code de commerce, n'avoir fait l'objet d'aucune condamnation pénale ni d'aucune sanction civile ou administrative de nature à m'interdire de gérer, administrer ou diriger une personne morale ou d'exercer une activité commerciale." },
      { t: "signatures", signers: [{ partyId: id, name: partyName(p), quality: "Le déclarant", mention: "Certifié sincère et véritable" }] }],
  };
}

function lettreDemission(f: Formality, a: Record<string, any>): LegalDoc {
  const c = f.company;
  return {
    key: "lettre_demission", title: "Lettre de démission", sign: true,
    blocks: [{ t: "p", text: partyName(partyOf(c, a.dirigeant)) }, { t: "p", text: addressText(partyOf(c, a.dirigeant)?.address) },
      { t: "p", text: `À l'attention des associés de la société ${c.name}, ${addressText(c.address)}`, align: "right" },
      { t: "p", text: `Le ${dateLong(a.dateLettre)}`, align: "right" },
      { t: "p", text: `Objet : démission de mes fonctions de ${ROLE_LABEL[a.role as keyof typeof ROLE_LABEL] ?? a.role}`, bold: true },
      { t: "p", text: "Mesdames, Messieurs," },
      { t: "p", text: `Par la présente, je vous informe de ma décision de démissionner de mes fonctions de ${ROLE_LABEL[a.role as keyof typeof ROLE_LABEL] ?? a.role} de la société ${c.name}, avec effet au ${dateLong(a.effet)}.` },
      { t: "p", text: "Je vous remercie de bien vouloir prendre acte de cette démission et procéder aux formalités correspondantes." },
      { t: "p", text: "Je vous prie d'agréer, Mesdames, Messieurs, l'expression de mes salutations distinguées." },
      { t: "signatures", signers: [signerOf(c, a.dirigeant, "")] }],
  };
}

function cessionDoc(f: Formality, a: Record<string, any>, kind: "ordre_mouvement" | "acte_cession"): LegalDoc {
  const c = f.company, fm = FORMS[c.form];
  if (kind === "ordre_mouvement") {
    return {
      key: "ordre_mouvement", title: "Ordre de mouvement de titres", sign: true,
      blocks: [{ t: "header", lines: companyHeader(c) }, { t: "title", text: "ORDRE DE MOUVEMENT DE TITRES" },
        { t: "p", text: `Le soussigné, ${partyFull(partyOf(c, a.cedant))},` },
        { t: "p", text: `donne l'ordre à la société ${c.name} de virer du compte qui lui est ouvert dans les registres de la société au compte de ${partyFull(partyOf(c, a.cessionnaire))}, ${inWords(Number(a.nombre) || 0)} (${a.nombre}) actions de la société, entièrement libérées.` },
        { t: "p", text: `Cette cession est consentie moyennant un prix de ${eur(a.prix || 0)}. Date du transfert : ${dateLong(a.dateCession)}.` },
        { t: "p", text: "Le cessionnaire déclare accepter ce transfert et adhérer aux statuts de la société. Les droits d'enregistrement afférents à la cession sont à la charge du cessionnaire." },
        { t: "signatures", signers: [{ ...signerOf(c, a.cedant, "Le cédant"), mention: "Bon pour transfert" }, { ...signerOf(c, a.cessionnaire, "Le cessionnaire"), mention: "Bon pour acceptation" }] }],
    };
  }
  return {
    key: "acte_cession", title: "Acte de cession de parts sociales", sign: true,
    blocks: [{ t: "title", text: "ACTE DE CESSION DE PARTS SOCIALES" }, { t: "p", text: "ENTRE LES SOUSSIGNÉS :", bold: true },
      { t: "p", text: `${titleCase(partyFull(partyOf(c, a.cedant)))}, ci-après « le Cédant »,` }, { t: "p", text: "D'UNE PART," },
      { t: "p", text: `${titleCase(partyFull(partyOf(c, a.cessionnaire)))}, ci-après « le Cessionnaire »,` }, { t: "p", text: "D'AUTRE PART," },
      { t: "h", text: "Exposé" }, { t: "p", text: `La société ${c.name}, ${fm.long} au capital de ${eur(c.capital)}, dont le siège est ${addressText(c.address)}${c.siren ? `, immatriculée sous le numéro ${c.siren} RCS ${c.rcsCity}` : ""}, a un capital divisé en ${totalShares(c)} parts sociales. Le Cédant est titulaire de ${sharesOf(c, a.cedant)} parts.` },
      { t: "h", text: "Article 1 — Cession" }, { t: "p", text: `Le Cédant cède au Cessionnaire, qui accepte, ${inWords(Number(a.nombre) || 0)} (${a.nombre}) parts sociales de la société, avec tous les droits qui y sont attachés, à compter du ${dateLong(a.dateCession)}.` },
      { t: "h", text: "Article 2 — Prix" }, { t: "p", text: `La cession est consentie moyennant le prix de ${eur(a.prix || 0)}, que le Cédant reconnaît avoir reçu du Cessionnaire, dont quittance.` },
      { t: "h", text: "Article 3 — Propriété et jouissance" }, { t: "p", text: "Le Cessionnaire est propriétaire des parts cédées à compter de ce jour. Il aura droit aux bénéfices mis en distribution à compter de cette date." },
      { t: "h", text: "Article 4 — Déclarations" }, { t: "p", text: "Le Cédant déclare que les parts cédées sont libres de tout nantissement et de toute restriction, et que la société n'est pas en état de cessation des paiements ni soumise à une procédure collective." },
      { t: "h", text: "Article 5 — Agrément" }, { t: "p", text: FORMS[c.form].sole ? "La cession étant consentie par l'associé unique, aucun agrément n'est requis." : "La présente cession a été agréée par les associés dans les conditions prévues par les statuts et l'article L. 223-14 du code de commerce." },
      { t: "h", text: "Article 6 — Opposabilité et formalités" }, { t: "p", text: "La présente cession sera rendue opposable à la société par dépôt d'un original au siège social contre remise d'une attestation de dépôt par le gérant, et aux tiers par dépôt au registre du commerce et des sociétés. L'acte sera présenté à l'enregistrement dans le mois de sa date ; les droits seront supportés par le Cessionnaire." },
      { t: "p", text: `Fait en autant d'originaux que nécessaire, le ${dateLong(a.dateCession)}.` },
      { t: "signatures", signers: [{ ...signerOf(c, a.cedant, "Le Cédant"), mention: "Bon pour cession de parts" }, { ...signerOf(c, a.cessionnaire, "Le Cessionnaire"), mention: "Bon pour acceptation de cession de parts" }] }],
  };
}

function listeSouscripteurs(f: Formality, after: Company): LegalDoc {
  const nominal = totalShares(after) ? after.capital / totalShares(after) : after.nominal;
  const lib = Number(f.answers.constitution?.liberation ?? 100) / 100;
  const m = managers(after)[0];
  return {
    key: "liste_souscripteurs", title: "Liste des souscripteurs", sign: true,
    blocks: [{ t: "header", lines: companyHeader(after) }, { t: "title", text: "LISTE DES SOUSCRIPTEURS ET ÉTAT DES VERSEMENTS" },
      { t: "table", head: ["Souscripteur", "Actions souscrites", "Montant souscrit", "Montant versé"], rows: holderIds(after).map((id) => [partyName(partyOf(after, id)), String(sharesOf(after, id)), eur(sharesOf(after, id) * nominal), eur(sharesOf(after, id) * nominal * lib)]) },
      { t: "p", text: `Total : ${totalShares(after)} actions, soit ${eur(after.capital)} souscrits et ${eur(after.capital * lib)} versés.` },
      { t: "p", text: "Certifiée exacte." }, { t: "signatures", signers: m ? [signerOf(after, m.partyId, FORMS[after.form].managerLabel)] : [] }],
  };
}

function etatActes(f: Formality, after: Company): LegalDoc {
  const l: any[] = f.answers.constitution?.actesFormation ?? [];
  return {
    key: "etat_actes", title: "État des actes accomplis pour le compte de la société en formation", sign: true,
    blocks: [{ t: "header", lines: companyHeader(after) }, { t: "title", text: "ÉTAT DES ACTES ACCOMPLIS POUR LE COMPTE DE LA SOCIÉTÉ EN FORMATION" },
      { t: "table", head: ["Date", "Nature de l'acte", "Engagement en résultant"], rows: l.map((x) => [dateLong(x.date), x.nature, x.montant ? eur(x.montant) : ""]) },
      { t: "p", text: "Le présent état, annexé aux statuts, a été porté à la connaissance des associés avant la signature des statuts ; cette signature emportera reprise des engagements par la société dès son immatriculation." },
      { t: "signatures", signers: holderIds(after).map((id) => signerOf(after, id, "Associé")) }],
  };
}

function domiciliation(f: Formality, after: Company, id?: string): LegalDoc {
  const mId = id || managers(after)[0]?.partyId;
  const p = partyOf(after, mId);
  return {
    key: "attestation_domiciliation", title: "Attestation de domiciliation", sign: true,
    blocks: [{ t: "title", text: "ATTESTATION DE DOMICILIATION AU DOMICILE DU REPRÉSENTANT LÉGAL" },
      { t: "p", text: `Je soussigné(e), ${partyFull(p)}, agissant en qualité de représentant légal de la société ${after.name}, en cours ${after.siren ? "de transfert" : "de constitution"},` },
      { t: "p", text: `atteste, en application de l'article L. 123-11-1 du code de commerce, installer le siège de la société à mon domicile, situé ${addressText(after.address)}. Je déclare qu'aucune disposition législative ni stipulation contractuelle (bail, règlement de copropriété) ne s'y oppose${""}, ou, à défaut, que cette domiciliation est limitée à une durée de cinq ans dans les conditions prévues par ce texte.` },
      { t: "signatures", signers: mId ? [signerOf(after, mId, "Le représentant légal")] : [] }],
  };
}

function dbe(f: Formality, after: Company): LegalDoc {
  const list = f.answers.beneficiaires_effectifs?.liste ?? after.beneficialOwners;
  const NAT: Record<string, string> = { detention_directe: "Détention directe de plus de 25 % du capital ou des droits de vote", detention_indirecte: "Détention indirecte de plus de 25 %", controle: "Contrôle par tout autre moyen", representant_legal: "Représentant légal (à défaut d'autre bénéficiaire)" };
  const m = managers(after)[0];
  return {
    key: "dbe", title: "Document relatif aux bénéficiaires effectifs", sign: true,
    blocks: [{ t: "header", lines: companyHeader(after) }, { t: "title", text: "DOCUMENT RELATIF AUX BÉNÉFICIAIRES EFFECTIFS", sub: "Articles L. 561-46 et R. 561-55 du code monétaire et financier" },
      { t: "table", head: ["Bénéficiaire effectif", "Naissance", "Domicile", "% capital", "% votes", "Modalités du contrôle"], rows: (list as any[]).map((b) => { const p = partyOf(after, b.partyId) as any; return [partyName(p), p ? `${dateLong(p.birthDate)} à ${p.birthPlace}` : "", addressText(p?.address), `${b.capitalPct ?? 0} %`, `${b.votesPct ?? 0} %`, NAT[b.nature] ?? b.nature]; }) },
      { t: "p", text: "Le représentant légal certifie l'exactitude des informations ci-dessus, qui sont déclarées au registre national des entreprises lors de la formalité correspondante sur le guichet unique.", italic: true },
      { t: "signatures", signers: m ? [signerOf(after, m.partyId, "Le représentant légal")] : [] }],
  };
}

function pouvoir(f: Formality, a: Record<string, any>): LegalDoc {
  const c = f.company, m = managers(c)[0];
  return {
    key: "pouvoir", title: "Pouvoir pour formalités", sign: true,
    blocks: [{ t: "header", lines: companyHeader(c) }, { t: "title", text: "POUVOIR" },
      { t: "p", text: `Je soussigné(e), ${m ? partyFull(partyOf(c, m.partyId)) : "[représentant légal]"}, agissant en qualité de ${FORMS[c.form].managerLabel} de la société ${c.name},` },
      { t: "p", text: `donne pouvoir à ${a.mandataire || "IMPULSE FINANCE"} à l'effet d'accomplir pour le compte de la société toutes les formalités de publicité, de dépôt et d'inscription au registre national des entreprises relatives à ${a.objet || "la formalité en cours"}, de signer tous documents et, généralement, de faire le nécessaire.` },
      { t: "signatures", signers: m ? [{ ...signerOf(c, m.partyId, FORMS[c.form].managerLabel), mention: "Bon pour pouvoir" }] : [] }],
  };
}

function extraitRegistre(f: Formality, a: Record<string, any>): LegalDoc {
  const c = f.company, m = managers(c)[0];
  return { key: "extrait_registre", title: "Extrait du registre des décisions", sign: true, blocks: [{ t: "header", lines: companyHeader(c) }, { t: "title", text: "EXTRAIT DU REGISTRE DES DÉCISIONS" }, { t: "p", text: a.texte || "[texte]" }, { t: "p", text: "Extrait certifié conforme." }, { t: "signatures", signers: m ? [signerOf(c, m.partyId, FORMS[c.form].managerLabel)] : [] }] };
}

export const MISSING = "[à compléter]";
const fix = (t: string) => t.replace(/\bundefined\b|\bNaN\b|\bnull\b/g, MISSING);

/** Remplace toute donnée manquante par un repère visible « [à compléter] » */
function sanitize(doc: LegalDoc): LegalDoc {
  return {
    ...doc,
    title: fix(doc.title),
    blocks: doc.blocks.map((b) => {
      if (b.t === "p" || b.t === "h") return { ...b, text: fix(b.text) };
      if (b.t === "title") return { ...b, text: fix(b.text), sub: b.sub && fix(b.sub) };
      if (b.t === "header") return { ...b, lines: b.lines.map(fix) };
      if (b.t === "list") return { ...b, items: b.items.map(fix) };
      if (b.t === "table") return { ...b, head: b.head.map(fix), rows: b.rows.map((r) => r.map((x) => fix(String(x ?? "")))) };
      if (b.t === "signatures") return { ...b, signers: b.signers.map((x) => ({ ...x, name: fix(x.name), quality: fix(x.quality) })) };
      return b;
    }),
  };
}

/** Nombre de données à compléter dans un document (repères « [à compléter] » et crochets) */
export function missingCount(doc: LegalDoc): number {
  return (JSON.stringify(doc.blocks).match(/\[[^\]"]{2,60}\]/g) ?? []).length;
}

/** Liste complète des documents de la formalité */
export function buildDocuments(f: Formality): LegalDoc[] {
  return buildDocumentsRaw(f).map(sanitize);
}

function buildDocumentsRaw(f: Formality): LegalDoc[] {
  const docs: LegalDoc[] = [];
  const after = companyAfter(f);
  const ops = opsOf(f);
  const organ = organOf(f);
  const extra = new Set<string>();
  for (const op of ops) for (const d of op.docs?.(ctxFor(f, op)) ?? []) extra.add(d);

  if (f.family === "constitution") {
    docs.push(statutsDoc(f, after));
  } else if (f.family !== "actes") {
    const { collective, manager } = resolutionsOf(f);
    if (collective.length) {
      const collOrgan = organ === "president" || organ === "gerance" ? (FORMS[f.company.form].sole ? "associe_unique" : "ago") : organ;
      if ((collOrgan === "ago" || collOrgan === "age" || collOrgan === "agm") && f.decision.form === "assemblee") docs.push(convocation(f, collOrgan, collective));
      docs.push(mainDocument(f, collective, collOrgan));
      if ((collOrgan === "ago" || collOrgan === "age" || collOrgan === "agm") && f.decision.form === "assemblee") docs.push(feuillePresence(f));
      if ((collOrgan === "age" || collOrgan === "agm") && f.decision.form !== "acte_unanime") docs.push(rapportDirigeant(f, collective));
    }
    if (manager.length) docs.push(mainDocument(f, manager, FORMS[f.company.form].manager === "president" ? "president" : "gerance"));
    if (extra.has("rapport_gestion")) docs.push(rapportGestion(f));
    if (extra.has("rapport_conventions")) docs.push(rapportConventions(f));
    if (ops.some((o) => o.statuts) || extra.has("statuts")) docs.push(statutsDoc(f, after));
  }
  if (extra.has("liste_souscripteurs")) docs.push(listeSouscripteurs(f, after));
  if (extra.has("etat_actes")) docs.push(etatActes(f, after));
  if (extra.has("attestation_domiciliation")) docs.push(domiciliation(f, after, f.answers.acte_domiciliation?.dirigeant));
  if (extra.has("non_condamnation")) for (const id of newManagers(f, after)) docs.push(nonCondamnation(after, id));
  if (extra.has("lettre_demission")) docs.push(lettreDemission(f, f.answers.depart ?? f.answers.acte_demission ?? {}));
  if (extra.has("ordre_mouvement")) docs.push(cessionDoc(f, f.answers.cession_titres ?? f.answers.acte_ordre_mouvement ?? {}, "ordre_mouvement"));
  if (extra.has("acte_cession")) docs.push(cessionDoc(f, f.answers.cession_titres ?? f.answers.acte_cession_parts ?? {}, "acte_cession"));
  if (extra.has("dbe")) docs.push(dbe(f, after));
  if (extra.has("pouvoir")) docs.push(pouvoir(f, f.answers.acte_pouvoir ?? {}));
  if (extra.has("extrait_registre")) docs.push(extraitRegistre(f, f.answers.acte_registre ?? {}));
  const ann = annonce(f, after);
  if (ann) docs.push(ann);
  return docs;
}

/** Opérations disponibles pour une famille et une forme */
export function catalogFor(family: Formality["family"], form: LegalForm) {
  return OPERATIONS.filter((o) => o.family === family && appliesTo(o, form));
}

export { opOf };
