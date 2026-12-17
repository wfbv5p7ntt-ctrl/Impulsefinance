import type { BS, PL, ReportingInput, SectorKey } from "./types";
import { baseAccount } from "./mapping";
import { derive, fiscalOf } from "./engine";

/** Données de gestion à saisir chaque mois */
export interface SectorInput {
  key: string;
  label: string;
  unit: string;
  /** Agrégation sur une période : somme des mois, moyenne, ou dernière valeur connue */
  agg: "sum" | "avg" | "last";
}

/** Part du CA ou des charges identifiée par racines de comptes */
export interface AccountGroup { key: string; label: string; prefixes: string[] }

export interface KpiCtx {
  pl: PL;
  bs: BS;
  /** Nombre de mois de la période */
  months: number;
  /** Total d'un groupe de racines de comptes sur la période (produits au crédit en positif, charges au débit en positif) */
  acc: (prefixes: string[]) => number;
  /** Valeur agrégée d'une donnée de gestion (null si non renseignée) */
  ext: (key: string) => number | null;
  /** Trésorerie au début de la période */
  cashStart: number | null;
}

export interface SectorKpi {
  key: string;
  label: string;
  unit: "€" | "%" | "j" | "mois" | "" | "€/h" | "€/m²";
  formula: string;
  compute: (c: KpiCtx) => number | null;
}

export interface SectorDef {
  key: SectorKey;
  label: string;
  description: string;
  revenueGroups: AccountGroup[];
  inputs: SectorInput[];
  kpis: SectorKpi[];
}

const div = (a: number | null, b: number | null) => (a === null || b === null || !b ? null : a / b);
const personnelRate: SectorKpi = { key: "personnel", label: "Masse salariale / CA", unit: "%", formula: "Frais de personnel ÷ CA", compute: (c) => div(c.pl.personnel, c.pl.revenue) };
const ebitdaRate: SectorKpi = { key: "ebe", label: "Marge d'EBE", unit: "%", formula: "EBE ÷ CA", compute: (c) => div(derive(c.pl).ebitda, c.pl.revenue) };

export const SECTORS: SectorDef[] = [
  {
    key: "general", label: "Général", description: "Compte de résultat et indicateurs standards, sans donnée de gestion.",
    revenueGroups: [], inputs: [], kpis: [],
  },
  {
    key: "chr", label: "Cafés, hôtels, restaurants", description: "Restauration : ventes nourriture et boissons, ratio matières, coût prime, ticket moyen.",
    revenueGroups: [
      { key: "food", label: "Ventes nourriture", prefixes: ["706"] },
      { key: "drinks", label: "Ventes boissons", prefixes: ["707"] },
      { key: "other", label: "Autres ventes", prefixes: ["700", "701", "702", "703", "704", "705", "708", "709"] },
    ],
    inputs: [
      { key: "couverts", label: "Couverts servis", unit: "couverts", agg: "sum" },
      { key: "jours", label: "Jours d'ouverture", unit: "jours", agg: "sum" },
      { key: "places", label: "Places assises", unit: "places", agg: "last" },
    ],
    kpis: [
      { key: "matieres", label: "Ratio matières", unit: "%", formula: "Achats consommés ÷ CA", compute: (c) => div(c.pl.consumption, c.pl.revenue) },
      personnelRate,
      { key: "prime", label: "Coût prime", unit: "%", formula: "(Achats consommés + frais de personnel) ÷ CA", compute: (c) => div(c.pl.consumption + c.pl.personnel, c.pl.revenue) },
      { key: "ticket", label: "Ticket moyen", unit: "€", formula: "CA ÷ couverts", compute: (c) => div(c.pl.revenue, c.ext("couverts")) },
      { key: "parplace", label: "CA par place", unit: "€", formula: "CA ÷ places assises", compute: (c) => div(c.pl.revenue, c.ext("places")) },
      { key: "parjour", label: "CA par jour d'ouverture", unit: "€", formula: "CA ÷ jours d'ouverture", compute: (c) => div(c.pl.revenue, c.ext("jours")) },
      { key: "boissons", label: "Part des boissons", unit: "%", formula: "Ventes boissons ÷ CA", compute: (c) => div(c.acc(["707"]), c.pl.revenue) },
    ],
  },
  {
    key: "hotellerie", label: "Hôtellerie", description: "Hébergement : taux d'occupation, prix moyen par chambre, RevPAR.",
    revenueGroups: [
      { key: "rooms", label: "Hébergement", prefixes: ["706"] },
      { key: "fb", label: "Restauration et bar", prefixes: ["707"] },
      { key: "other", label: "Autres ventes", prefixes: ["700", "701", "702", "703", "704", "705", "708", "709"] },
    ],
    inputs: [
      { key: "dispo", label: "Chambres disponibles (nuitées)", unit: "nuitées", agg: "sum" },
      { key: "vendues", label: "Chambres vendues (nuitées)", unit: "nuitées", agg: "sum" },
    ],
    kpis: [
      { key: "to", label: "Taux d'occupation", unit: "%", formula: "Chambres vendues ÷ chambres disponibles", compute: (c) => div(c.ext("vendues"), c.ext("dispo")) },
      { key: "pm", label: "Prix moyen par chambre", unit: "€", formula: "CA hébergement ÷ chambres vendues", compute: (c) => div(c.acc(["706"]), c.ext("vendues")) },
      { key: "revpar", label: "RevPAR", unit: "€", formula: "CA hébergement ÷ chambres disponibles", compute: (c) => div(c.acc(["706"]), c.ext("dispo")) },
      personnelRate,
      ebitdaRate,
    ],
  },
  {
    key: "btp", label: "Bâtiment et travaux publics", description: "Chantiers : sous-traitance, matériaux, productivité horaire, carnet de commandes.",
    revenueGroups: [
      { key: "travaux", label: "Travaux", prefixes: ["704"] },
      { key: "other", label: "Autres ventes", prefixes: ["700", "701", "702", "703", "705", "706", "707", "708", "709"] },
    ],
    inputs: [
      { key: "heures", label: "Heures productives", unit: "heures", agg: "sum" },
      { key: "carnet", label: "Carnet de commandes (reste à facturer)", unit: "€", agg: "last" },
    ],
    kpis: [
      { key: "st", label: "Taux de sous-traitance", unit: "%", formula: "Sous-traitance (604, 611) ÷ CA", compute: (c) => div(c.acc(["604", "611"]), c.pl.revenue) },
      { key: "mat", label: "Matériaux et fournitures / CA", unit: "%", formula: "Achats (601, 602, 605, 606) ÷ CA", compute: (c) => div(c.acc(["601", "602", "605", "606"]), c.pl.revenue) },
      { key: "horaire", label: "CA par heure productive", unit: "€/h", formula: "CA ÷ heures productives", compute: (c) => div(c.pl.revenue, c.ext("heures")) },
      { key: "carnet", label: "Carnet en mois de CA", unit: "mois", formula: "Carnet ÷ CA mensuel moyen de la période", compute: (c) => div(c.ext("carnet"), c.months ? c.pl.revenue / c.months : null) },
      personnelRate,
      ebitdaRate,
    ],
  },
  {
    key: "commerce", label: "Commerce", description: "Négoce et distribution : taux de marque, panier moyen, CA au m², rotation des stocks.",
    revenueGroups: [
      { key: "goods", label: "Ventes de marchandises", prefixes: ["707"] },
      { key: "services", label: "Prestations et autres ventes", prefixes: ["700", "701", "702", "703", "704", "705", "706", "708", "709"] },
    ],
    inputs: [
      { key: "tickets", label: "Nombre de tickets (passages en caisse)", unit: "tickets", agg: "sum" },
      { key: "surface", label: "Surface de vente", unit: "m²", agg: "last" },
    ],
    kpis: [
      { key: "marque", label: "Taux de marque", unit: "%", formula: "(Ventes de marchandises − coût d'achat) ÷ ventes de marchandises", compute: (c) => { const v = c.acc(["707"]); return div(v - c.acc(["607", "6037"]), v); } },
      { key: "coef", label: "Coefficient multiplicateur", unit: "", formula: "Ventes de marchandises ÷ coût d'achat des marchandises vendues", compute: (c) => div(c.acc(["707"]), c.acc(["607", "6037"])) },
      { key: "panier", label: "Panier moyen", unit: "€", formula: "CA ÷ tickets", compute: (c) => div(c.pl.revenue, c.ext("tickets")) },
      { key: "m2", label: "CA annualisé au m²", unit: "€/m²", formula: "CA annualisé ÷ surface de vente", compute: (c) => div(c.months ? (c.pl.revenue * 12) / c.months : null, c.ext("surface")) },
      { key: "stock", label: "Rotation des stocks", unit: "j", formula: "Stock ÷ coût d'achat annualisé × 365", compute: (c) => div(c.bs.inventory * 365, c.months ? (c.pl.consumption * 12) / c.months : null) },
      personnelRate,
    ],
  },
  {
    key: "services", label: "Services et conseil", description: "Prestations intellectuelles : TJM, taux d'activité, CA par collaborateur.",
    revenueGroups: [
      { key: "presta", label: "Prestations de services", prefixes: ["706"] },
      { key: "other", label: "Autres ventes", prefixes: ["700", "701", "702", "703", "704", "705", "707", "708", "709"] },
    ],
    inputs: [
      { key: "etp", label: "Consultants facturables (ETP)", unit: "ETP", agg: "avg" },
      { key: "jours", label: "Jours facturés", unit: "jours", agg: "sum" },
    ],
    kpis: [
      { key: "tjm", label: "Taux journalier moyen", unit: "€", formula: "CA prestations ÷ jours facturés", compute: (c) => div(c.acc(["706"]), c.ext("jours")) },
      { key: "activite", label: "Taux d'activité", unit: "%", formula: "Jours facturés ÷ (ETP × 18 jours ouvrés × mois)", compute: (c) => { const e = c.ext("etp"); return div(c.ext("jours"), e === null ? null : e * 18 * c.months); } },
      { key: "caetp", label: "CA annualisé par ETP", unit: "€", formula: "CA annualisé ÷ ETP facturables", compute: (c) => div(c.months ? (c.pl.revenue * 12) / c.months : null, c.ext("etp")) },
      { key: "st", label: "Taux de sous-traitance", unit: "%", formula: "Sous-traitance (604, 611, 621) ÷ CA", compute: (c) => div(c.acc(["604", "611", "621"]), c.pl.revenue) },
      personnelRate,
      ebitdaRate,
    ],
  },
  {
    key: "saas", label: "Logiciel en abonnement (SaaS)", description: "Revenu récurrent, attrition, revenu par client, coût d'acquisition, autonomie de trésorerie.",
    revenueGroups: [
      { key: "abos", label: "Abonnements", prefixes: ["706"] },
      { key: "other", label: "Autres ventes", prefixes: ["700", "701", "702", "703", "704", "705", "707", "708", "709"] },
    ],
    inputs: [
      { key: "mrr", label: "Revenu récurrent mensuel (MRR) en fin de mois", unit: "€", agg: "last" },
      { key: "clients", label: "Clients actifs en fin de mois", unit: "clients", agg: "last" },
      { key: "nouveaux", label: "Nouveaux clients", unit: "clients", agg: "sum" },
      { key: "perdus", label: "Clients perdus", unit: "clients", agg: "sum" },
    ],
    kpis: [
      { key: "arr", label: "Revenu récurrent annuel (ARR)", unit: "€", formula: "MRR × 12", compute: (c) => { const m = c.ext("mrr"); return m === null ? null : m * 12; } },
      { key: "arpa", label: "Revenu mensuel par client", unit: "€", formula: "MRR ÷ clients actifs", compute: (c) => div(c.ext("mrr"), c.ext("clients")) },
      { key: "churn", label: "Attrition mensuelle moyenne", unit: "%", formula: "Clients perdus ÷ clients en début de période ÷ mois", compute: (c) => { const cl = c.ext("clients"), p = c.ext("perdus"), n = c.ext("nouveaux"); if (cl === null || p === null) return null; const start = cl + p - (n ?? 0); return start > 0 ? p / start / c.months : null; } },
      { key: "cac", label: "Coût d'acquisition client", unit: "€", formula: "Publicité et marketing (623) ÷ nouveaux clients", compute: (c) => div(c.acc(["623"]), c.ext("nouveaux")) },
      { key: "burn", label: "Consommation de trésorerie mensuelle", unit: "€", formula: "Baisse de trésorerie de la période ÷ mois", compute: (c) => (c.cashStart === null || !c.months ? null : Math.max(0, (c.cashStart - c.bs.cash) / c.months)) },
      { key: "runway", label: "Autonomie de trésorerie", unit: "mois", formula: "Trésorerie ÷ consommation mensuelle", compute: (c) => { if (c.cashStart === null || !c.months) return null; const burn = (c.cashStart - c.bs.cash) / c.months; return burn > 0 ? c.bs.cash / burn : null; } },
      ebitdaRate,
    ],
  },
];

export const sectorOf = (k: SectorKey) => SECTORS.find((s) => s.key === k) ?? SECTORS[0];

/** Totaux par racines de comptes sur un ensemble de mois (produits : crédit − débit ; charges : débit − crédit) */
export function accountTotal(input: ReportingInput, yms: string[], prefixes: string[]): number {
  let t = 0;
  for (const ym of yms) {
    const m = input.months[ym];
    if (!m) continue;
    for (const [a, [d, c]] of Object.entries(m)) {
      const n = baseAccount(a);
      if (!prefixes.some((p) => n.startsWith(p))) continue;
      t += n[0] === "7" ? c - d : d - c;
    }
  }
  return t;
}

export function externalValue(input: ReportingInput, key: string, yms: string[], agg: SectorInput["agg"]): number | null {
  const series = input.external[key] ?? {};
  const vals = yms.map((ym) => series[ym]).filter((v): v is number => typeof v === "number");
  if (!vals.length) return null;
  if (agg === "sum") return vals.reduce((a, b) => a + b, 0);
  if (agg === "avg") return vals.reduce((a, b) => a + b, 0) / vals.length;
  // Dernière valeur renseignée de la période
  for (let i = yms.length - 1; i >= 0; i--) if (typeof series[yms[i]] === "number") return series[yms[i]];
  return null;
}

/** Indicateurs sectoriels d'une période (liste de mois consécutifs) */
export function sectorKpis(input: ReportingInput, yms: string[], pl: PL, bs: BS, cashStart: number | null) {
  const def = sectorOf(input.sector);
  const ctx: KpiCtx = {
    pl, bs, months: yms.length, cashStart,
    acc: (p) => accountTotal(input, yms, p),
    ext: (k) => { const i = def.inputs.find((x) => x.key === k); return i ? externalValue(input, k, yms, i.agg) : null; },
  };
  return def.kpis.map((k) => ({ ...k, value: k.compute(ctx) }));
}

/** Détail des produits ou charges par compte à 3 chiffres sur une période */
export function accountBreakdown(input: ReportingInput, yms: string[], classPrefixes: string[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const ym of yms) {
    const m = input.months[ym];
    if (!m) continue;
    for (const [a, [d, c]] of Object.entries(m)) {
      const n = baseAccount(a);
      if (!classPrefixes.some((p) => n.startsWith(p))) continue;
      const k = n.slice(0, 3);
      out[k] = (out[k] ?? 0) + (n[0] === "7" ? c - d : d - c);
    }
  }
  return out;
}

export function fyMonths(input: ReportingInput, fy: number, upToIdx = 11): string[] {
  return Object.keys(input.months).filter((ym) => { const f = fiscalOf(ym, input.fiscalStartMonth); return f.fy === fy && f.idx <= upToIdx; }).sort();
}

/** Libellés usuels des comptes à 3 chiffres (charges et produits) */
export const PCG3: Record<string, string> = {
  "601": "Achats de matières premières", "602": "Autres approvisionnements", "603": "Variation des stocks", "604": "Études et prestations",
  "605": "Matériel et travaux", "606": "Achats non stockés (fournitures, énergie)", "607": "Achats de marchandises", "608": "Frais accessoires d'achat", "609": "Rabais obtenus",
  "611": "Sous-traitance générale", "612": "Crédit-bail", "613": "Locations", "614": "Charges locatives", "615": "Entretien et réparations",
  "616": "Assurances", "617": "Études et recherches", "618": "Documentation et séminaires", "621": "Personnel extérieur", "622": "Honoraires",
  "623": "Publicité et communication", "624": "Transports", "625": "Déplacements et réceptions", "626": "Frais postaux et télécoms", "627": "Services bancaires", "628": "Charges externes diverses",
  "641": "Rémunérations du personnel", "644": "Rémunération de l'exploitant", "645": "Charges de sécurité sociale", "646": "Cotisations personnelles de l'exploitant", "647": "Autres charges sociales", "648": "Autres charges de personnel",
  "700": "Ventes", "701": "Ventes de produits finis", "704": "Travaux", "705": "Études", "706": "Prestations de services", "707": "Ventes de marchandises", "708": "Produits des activités annexes", "709": "Rabais accordés",
};
