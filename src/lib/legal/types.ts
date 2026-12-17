// Brique « Outils juridiques » : dossier permanent des sociétés et formalités.

export type LegalForm = "SAS" | "SASU" | "SARL" | "EURL" | "SCI" | "SC";

export interface Address {
  line: string;
  zip: string;
  city: string;
  country: string;
}

export interface NaturalPerson {
  kind: "pp";
  id: string;
  civility: "M." | "Mme";
  firstName: string;
  lastName: string;
  birthDate: string;
  birthPlace: string;
  nationality: string;
  address: Address;
  email: string;
  phone: string;
  /** Filiation (déclaration de non-condamnation) */
  fatherName: string;
  motherName: string;
}

export interface LegalPerson {
  kind: "pm";
  id: string;
  name: string;
  form: string;
  capital: number;
  address: Address;
  rcsCity: string;
  siren: string;
  repCivility: "M." | "Mme";
  repFirstName: string;
  repLastName: string;
  repQuality: string;
  email: string;
  phone: string;
}

export type Party = NaturalPerson | LegalPerson;

/** Titres détenus (actions ou parts sociales) */
export interface Holding {
  partyId: string;
  shares: number;
  /** Démembrement éventuel */
  right: "pleine_propriete" | "nue_propriete" | "usufruit";
}

export type OfficerRole = "president" | "dg" | "dgd" | "gerant" | "liquidateur";

export interface Officer {
  id: string;
  partyId: string;
  role: OfficerRole;
  since: string;
  /** Durée du mandat : vide = indéterminée */
  duration: string;
  remuneration: string;
}

export interface Auditor {
  id: string;
  kind: "titulaire" | "suppleant";
  name: string;
  address: Address;
  since: string;
  /** Mandat jusqu'à l'AG statuant sur l'exercice clos en … */
  untilExercise: string;
}

export interface BeneficialOwner {
  partyId: string;
  capitalPct: number;
  votesPct: number;
  /** Modalités du contrôle */
  nature: "detention_directe" | "detention_indirecte" | "controle" | "representant_legal";
}

export interface HistoryEntry {
  date: string;
  label: string;
  formalityId?: string;
}

/** Dossier permanent juridique d'une société */
export interface Company {
  name: string;
  acronym: string;
  form: LegalForm;
  capital: number;
  variableCapital: boolean;
  nominal: number;
  address: Address;
  purpose: string;
  /** Durée en années */
  duration: number;
  /** Date de clôture de l'exercice, format JJ/MM */
  fiscalYearEnd: string;
  siren: string;
  rcsCity: string;
  immatDate: string;
  statutsDate: string;
  ape: string;
  /** Activité réglementée, régime de TVA, etc. */
  notes: string;
  parties: Party[];
  holdings: Holding[];
  officers: Officer[];
  auditors: Auditor[];
  beneficialOwners: BeneficialOwner[];
  history: HistoryEntry[];
  /** Clauses particulières des statuts (agrément, préemption, inaliénabilité…) */
  clauses: {
    agrement: boolean;
    preemption: boolean;
    inalienabiliteMois: number;
    /** SAS : décisions relevant du Président (transfert de siège en France) */
    transfertSiegePresident: boolean;
    /** Majorité des décisions ordinaires / extraordinaires (SAS) */
    majoriteOrdinaire: string;
    majoriteExtraordinaire: string;
  };
}

export type FormalityStatus =
  | "brouillon" | "formulaire" | "documents" | "signature" | "signe" | "depot" | "cloture";

export type DecisionOrgan =
  | "associe_unique" | "ago" | "age" | "agm" | "president" | "gerance" | "associes_unanimes" | "liquidateur" | "fondateurs";

export type DecisionForm = "assemblee" | "consultation_ecrite" | "acte_unanime" | "acte_sous_seing";

export interface Attendance {
  partyId: string;
  status: "present" | "represente" | "absent";
  proxyName: string;
}

export interface Decision {
  date: string;
  time: string;
  place: string;
  form: DecisionForm;
  /** Président de séance */
  chairId: string;
  secretary: string;
  attendance: Attendance[];
  /** Vote des résolutions : unanimité par défaut */
  votes: Record<string, { pour: number; contre: number; abstention: number } | undefined>;
  convocationDate: string;
  auditorCalled: boolean;
}

export interface Formality {
  version: 1;
  /** Famille du catalogue */
  family: "courantes" | "constitution" | "transformation" | "actes" | "refonte";
  operations: string[];
  /** Formalité complète (actes générés) ou simple saisie d'opérations déjà réalisées */
  mode: "complete" | "saisie";
  /** Réponses par opération */
  answers: Record<string, Record<string, any>>;
  decision: Decision;
  /** Données de la société au moment de la formalité (ou société à constituer) */
  company: Company;
  /** Textes modifiés à la main, par document puis bloc */
  overrides: Record<string, string>;
  signature: {
    plannedDate: string;
    requestId: string | null;
    status: "aucune" | "brouillon" | "en_cours" | "signee" | "refusee" | "expiree";
    signers: { partyId: string; email: string; phone: string; status: string }[];
    signedFiles: { name: string; path: string }[];
  };
  depot: {
    inpiId: string | null;
    status: "a_preparer" | "brouillon_inpi" | "depose" | "valide" | "rejete";
    log: { at: string; message: string }[];
  };
  /** Mise à jour du dossier permanent effectuée */
  applied: boolean;
}
