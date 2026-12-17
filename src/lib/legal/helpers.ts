import type { Address, Company, LegalForm, Officer, OfficerRole, Party } from "./types";

export const uidL = () => Math.random().toString(36).slice(2, 10);

export interface FormMeta {
  label: string;
  long: string;
  sole: boolean;
  civil: boolean;
  /** actions ou parts sociales */
  titles: string;
  title1: string;
  holder: string;
  holders: string;
  manager: OfficerRole;
  managerLabel: string;
  /** Réserve légale obligatoire */
  legalReserve: boolean;
  /** Code de forme juridique INSEE */
  insee: string;
}

export const FORMS: Record<LegalForm, FormMeta> = {
  SAS: { label: "SAS", long: "société par actions simplifiée", sole: false, civil: false, titles: "actions", title1: "action", holder: "associé", holders: "associés", manager: "president", managerLabel: "Président", legalReserve: true, insee: "5710" },
  SASU: { label: "SASU", long: "société par actions simplifiée unipersonnelle", sole: true, civil: false, titles: "actions", title1: "action", holder: "associé unique", holders: "associé unique", manager: "president", managerLabel: "Président", legalReserve: true, insee: "5720" },
  SARL: { label: "SARL", long: "société à responsabilité limitée", sole: false, civil: false, titles: "parts sociales", title1: "part sociale", holder: "associé", holders: "associés", manager: "gerant", managerLabel: "Gérant", legalReserve: true, insee: "5499" },
  EURL: { label: "EURL", long: "entreprise unipersonnelle à responsabilité limitée", sole: true, civil: false, titles: "parts sociales", title1: "part sociale", holder: "associé unique", holders: "associé unique", manager: "gerant", managerLabel: "Gérant", legalReserve: true, insee: "5498" },
  SCI: { label: "SCI", long: "société civile immobilière", sole: false, civil: true, titles: "parts sociales", title1: "part sociale", holder: "associé", holders: "associés", manager: "gerant", managerLabel: "Gérant", legalReserve: false, insee: "6540" },
  SC: { label: "Société civile", long: "société civile", sole: false, civil: true, titles: "parts sociales", title1: "part sociale", holder: "associé", holders: "associés", manager: "gerant", managerLabel: "Gérant", legalReserve: false, insee: "6599" },
};

export const ROLE_LABEL: Record<OfficerRole, string> = {
  president: "Président", dg: "Directeur général", dgd: "Directeur général délégué", gerant: "Gérant", liquidateur: "Liquidateur",
};

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** 2026-12-17 → 17 décembre 2026 */
export function dateLong(iso: string | undefined | null): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}/.test(iso)) return "[date]";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d === 1 ? "1er" : d} ${MONTHS[m - 1]} ${y}`;
}

export const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });
export const eur = (n: number) => `${nf.format(Math.round((n || 0) * 100) / 100)} €`;

const UNITS = ["zéro", "un", "deux", "trois", "quatre", "cinq", "six", "sept", "huit", "neuf", "dix", "onze", "douze", "treize", "quatorze", "quinze", "seize", "dix-sept", "dix-huit", "dix-neuf"];
const TENS = ["", "", "vingt", "trente", "quarante", "cinquante", "soixante", "soixante", "quatre-vingt", "quatre-vingt"];

function below100(n: number): string {
  if (n < 20) return UNITS[n];
  const t = Math.floor(n / 10), u = n % 10;
  if (t === 7 || t === 9) return `${TENS[t]}-${u === 1 && t === 7 ? "et-" : ""}${UNITS[10 + u]}`;
  if (u === 0) return t === 8 ? "quatre-vingts" : TENS[t];
  if (u === 1 && t !== 8) return `${TENS[t]}-et-un`;
  return `${TENS[t]}-${UNITS[u]}`;
}

function below1000(n: number): string {
  const h = Math.floor(n / 100), r = n % 100;
  const head = h === 0 ? "" : h === 1 ? "cent" : `${UNITS[h]}-cent${r === 0 ? "s" : ""}`;
  if (!r) return head || "zéro";
  return head ? `${head}-${below100(r)}` : below100(r);
}

/** Écriture d'un entier en toutes lettres (orthographe rectifiée, avec traits d'union) */
export function inWords(value: number): string {
  let n = Math.floor(Math.abs(value));
  if (n === 0) return "zéro";
  const parts: string[] = [];
  const scales: [number, string, string][] = [[1e9, "milliard", "milliards"], [1e6, "million", "millions"]];
  for (const [v, s, p] of scales) {
    if (n >= v) { const q = Math.floor(n / v); parts.push(`${inWords(q)}-${q > 1 ? p : s}`); n %= v; }
  }
  if (n >= 1000) { const q = Math.floor(n / 1000); parts.push(q === 1 ? "mille" : `${below1000(q).replace(/cents$/, "cent")}-mille`); n %= 1000; }
  if (n > 0) parts.push(below1000(n));
  return parts.join("-");
}

/** « mille euros (1 000 €) » */
export const amountText = (n: number) => `${inWords(n)} euros (${eur(n)})`;

export const addressText = (a: Address | undefined) => (a ? [a.line, [a.zip, a.city].filter(Boolean).join(" "), a.country && a.country !== "France" ? a.country : ""].filter(Boolean).join(", ") : "[adresse]");

export function partyName(p: Party | undefined): string {
  if (!p) return "[personne]";
  return p.kind === "pp" ? `${p.civility} ${p.firstName} ${p.lastName.toUpperCase()}` : p.name;
}

/** Désignation complète d'une personne, telle qu'elle figure dans un acte */
export function partyFull(p: Party | undefined): string {
  if (!p) return "[personne]";
  if (p.kind === "pp") {
    const born = p.civility === "Mme" ? "née" : "né";
    return `${partyName(p)}, ${born} le ${dateLong(p.birthDate)} à ${p.birthPlace || "[lieu de naissance]"}, de nationalité ${p.nationality || "française"}, demeurant ${addressText(p.address)}`;
  }
  return `la société ${p.name}, ${p.form || "[forme]"}${p.capital ? ` au capital de ${eur(p.capital)}` : ""}, dont le siège social est situé ${addressText(p.address)}, immatriculée au registre du commerce et des sociétés de ${p.rcsCity || "[ville]"} sous le numéro ${p.siren || "[SIREN]"}, représentée par ${p.repCivility} ${p.repFirstName} ${p.repLastName.toUpperCase()}, en qualité de ${p.repQuality || "représentant légal"}`;
}

export const partyOf = (c: Company, id: string) => c.parties.find((p) => p.id === id);
export const sharesOf = (c: Company, id: string) => c.holdings.filter((h) => h.partyId === id && h.right !== "usufruit").reduce((a, h) => a + h.shares, 0);
export const totalShares = (c: Company) => c.holdings.filter((h) => h.right !== "usufruit").reduce((a, h) => a + h.shares, 0);
export const shareholders = (c: Company) => [...new Set(c.holdings.map((h) => h.partyId))].map((id) => partyOf(c, id)).filter(Boolean) as Party[];
export const activeOfficers = (c: Company, role?: OfficerRole) => c.officers.filter((o) => !role || o.role === role);
export const managerOf = (c: Company): Officer | undefined => c.officers.find((o) => o.role === FORMS[c.form].manager) ?? c.officers[0];

/** En-tête d'identification de la société (en tête de chaque acte) */
export function companyHeader(c: Company): string[] {
  const f = FORMS[c.form];
  return [
    c.name.toUpperCase(),
    `${f.long.charAt(0).toUpperCase()}${f.long.slice(1)}${c.variableCapital ? " à capital variable" : ""} au capital de ${eur(c.capital)}`,
    `Siège social : ${addressText(c.address)}`,
    c.siren ? `${c.siren.replace(/(\d{3})(\d{3})(\d{3})/, "$1 $2 $3")} RCS ${c.rcsCity || "[ville]"}` : "En cours d'immatriculation",
  ];
}

export function emptyAddress(): Address { return { line: "", zip: "", city: "", country: "France" }; }

export function emptyCompany(name = "", form: LegalForm = "SAS"): Company {
  return {
    name, acronym: "", form, capital: 1000, variableCapital: false, nominal: 1, address: emptyAddress(), purpose: "", duration: 99,
    fiscalYearEnd: "31/12", siren: "", rcsCity: "", immatDate: "", statutsDate: "", ape: "", notes: "",
    parties: [], holdings: [], officers: [], auditors: [], beneficialOwners: [], history: [],
    clauses: { agrement: form === "SAS", preemption: false, inalienabiliteMois: 0, transfertSiegePresident: true, majoriteOrdinaire: "majorité des voix des associés présents ou représentés", majoriteExtraordinaire: "majorité des deux tiers des voix des associés présents ou représentés" },
  };
}

export function newNaturalPerson(): Party {
  return { kind: "pp", id: uidL(), civility: "M.", firstName: "", lastName: "", birthDate: "", birthPlace: "", nationality: "française", address: emptyAddress(), email: "", phone: "", fatherName: "", motherName: "" };
}

export function newLegalPerson(): Party {
  return { kind: "pm", id: uidL(), name: "", form: "", capital: 0, address: emptyAddress(), rcsCity: "", siren: "", repCivility: "M.", repFirstName: "", repLastName: "", repQuality: "Président", email: "", phone: "" };
}

export function normalizeCompany(raw: unknown, name = ""): Company {
  const b = emptyCompany(name);
  const s = (raw ?? {}) as Partial<Company>;
  return { ...b, ...s, address: { ...b.address, ...(s.address ?? {}) }, clauses: { ...b.clauses, ...(s.clauses ?? {}) }, parties: s.parties ?? [], holdings: s.holdings ?? [], officers: s.officers ?? [], auditors: s.auditors ?? [], beneficialOwners: s.beneficialOwners ?? [], history: s.history ?? [] };
}

/** Date de clôture d'exercice (JJ/MM) en toutes lettres */
export function fiscalEndText(ddmm: string) {
  const [d, m] = (ddmm || "31/12").split("/").map(Number);
  return `${d === 1 ? "1er" : d} ${MONTHS[(m || 12) - 1]}`;
}
