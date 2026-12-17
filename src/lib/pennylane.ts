import type { ExpenseLine, HistoryPL, OpeningBalance, RevenueLine, StaffLine } from "./forecast/types";
import { newRevenueLine, uid } from "./forecast/defaults";
import type { HistBS } from "./valuation/types";

const BASE = "https://app.pennylane.com/api/external/v2";

export interface TrialBalanceRow {
  number: string;
  label: string;
  debits: number;
  credits: number;
}

/** Balance générale Pennylane (API v2, scope trial_balance:readonly), toutes pages. */
export async function fetchTrialBalance(token: string, periodStart: string, periodEnd: string): Promise<TrialBalanceRow[]> {
  const rows: TrialBalanceRow[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < 100; page++) {
    const qs = new URLSearchParams({ period_start: periodStart, period_end: periodEnd });
    if (cursor) qs.set("cursor", cursor);
    const res = await fetch(`${BASE}/trial_balance?${qs}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Pennylane ${res.status} : ${body.slice(0, 200)}`);
    }
    const json: any = await res.json();
    const items: any[] = json.items ?? json.trial_balance ?? json.data ?? [];
    for (const it of items) {
      rows.push({
        number: String(it.number ?? it.formatted_number ?? ""),
        label: String(it.label ?? ""),
        debits: Number(it.debits ?? 0),
        credits: Number(it.credits ?? 0),
      });
    }
    cursor = json.has_more ? json.next_cursor ?? null : null;
    if (!cursor) break;
  }
  return rows;
}

export interface MappedBalance {
  opening: Partial<OpeningBalance>;
  existingLoans: number;
  equityInBooks: number;
  accountsCount: number;
  history: HistoryPL;
  /** Bilan détaillé pour la valorisation */
  valuationBS: HistBS;
  suggested: {
    revenues: RevenueLine[];
    expenses: ExpenseLine[];
    staff: StaffLine[];
    taxesAnnual: number;
  };
}

/** Libellés des comptes de charges et produits du plan comptable général (niveau 3 chiffres). */
const PCG: Record<string, string> = {
  "701": "Ventes de produits finis", "702": "Ventes de produits intermédiaires", "703": "Ventes de produits résiduels",
  "704": "Travaux", "705": "Études", "706": "Prestations de services", "707": "Ventes de marchandises",
  "708": "Produits des activités annexes", "709": "Rabais, remises et ristournes accordés",
  "604": "Sous-traitance et prestations", "605": "Achats de matériel et travaux", "606": "Achats non stockés (fournitures, énergie)",
  "611": "Sous-traitance générale", "612": "Crédit-bail", "613": "Locations", "614": "Charges locatives",
  "615": "Entretien et réparations", "616": "Assurances", "617": "Études et recherches", "618": "Documentation et séminaires",
  "619": "Rabais obtenus sur services", "621": "Personnel extérieur", "622": "Honoraires", "623": "Publicité et communication",
  "624": "Transports", "625": "Déplacements, missions et réceptions", "626": "Frais postaux et télécommunications",
  "627": "Services bancaires", "628": "Charges externes diverses", "651": "Redevances et licences", "658": "Charges de gestion diverses",
};
const NO_VAT = new Set(["616", "627", "612", "651", "658"]);

const r2 = (x: number) => Math.round(x * 100) / 100;

/** Regroupe la balance (plan comptable général) dans les rubriques du bilan d'ouverture. */
export function mapTrialBalance(rows: TrialBalanceRow[]): MappedBalance {
  const o = {
    fixedAssetsNet: 0,
    existingDepreciation: 0,
    inventory: 0,
    receivables: 0,
    otherAssets: 0,
    cash: 0,
    payables: 0,
    taxSocialDebts: 0,
    otherDebts: 0,
  };
  let loans = 0;
  let equity = 0;
  let provisions = 0;
  let currentAccounts = 0;
  const h: HistoryPL = { label: "Réel N-1", revenue: 0, consumption: 0, externalCharges: 0, taxes: 0, salaries: 0, socialCharges: 0, depreciation: 0, financialResult: 0, exceptionalResult: 0, incomeTax: 0 };
  const revenueBy = new Map<string, number>();
  const expenseBy = new Map<string, number>();
  let goodsConsumption = 0;

  for (const r of rows) {
    const n = r.number.replace(/\s/g, "");
    if (!/^\d/.test(n)) continue;
    const bal = r.debits - r.credits; // solde débiteur positif
    const c1 = n[0];
    const c2 = n.slice(0, 2);

    if (c1 === "2") o.fixedAssetsNet += bal;
    else if (c1 === "3") o.inventory += bal;
    else if (c1 === "5") o.cash += bal;
    else if (c2 === "16" || c2 === "17") loans += -bal;
    else if (c2 === "15") provisions += -bal;
    else if (c1 === "1") equity += -bal; // capital, réserves, report à nouveau, résultat, subventions
    else if (c2 === "40") {
      if (bal < 0) o.payables += -bal;
      else o.otherAssets += bal;
    } else if (c2 === "41" || n.startsWith("491")) {
      if (bal > 0 || n.startsWith("491")) o.receivables += bal;
      else o.otherDebts += -bal;
    } else if (c2 === "42" || c2 === "43" || c2 === "44") {
      if (bal < 0) o.taxSocialDebts += -bal;
      else o.otherAssets += bal;
    } else if (n.startsWith("455")) {
      currentAccounts += -bal;
      o.otherDebts += -bal;
    } else if (c1 === "4") {
      if (bal < 0) o.otherDebts += -bal;
      else o.otherAssets += bal;
    } else if (c1 === "6" || c1 === "7") {
      equity += -bal; // résultat de l'exercice non encore affecté
      if (n.startsWith("6811")) o.existingDepreciation += bal;
      const c3 = n.slice(0, 3);
      if (c2 === "70") {
        h.revenue += -bal;
        revenueBy.set(c3, (revenueBy.get(c3) ?? 0) - bal);
      } else if (c2 === "71" || c2 === "72" || c2 === "74" || c2 === "75" || c2 === "79") {
        h.externalCharges += bal; // autres produits d'exploitation : en diminution des charges
      } else if (["601", "602", "603", "607", "608", "609"].includes(c3)) {
        h.consumption += bal;
        if (c3 === "607" || n.startsWith("6037")) goodsConsumption += bal;
      } else if (c2 === "60" || c2 === "61" || c2 === "62" || c2 === "65") {
        h.externalCharges += bal;
        expenseBy.set(c3, (expenseBy.get(c3) ?? 0) + bal);
      } else if (c2 === "63") h.taxes += bal;
      else if (["641", "642", "643", "644", "648"].includes(c3)) h.salaries += bal;
      else if (c2 === "64") h.socialCharges += bal;
      else if (c2 === "68" || c2 === "78") {
        if (n.startsWith("687") || n.startsWith("787")) h.exceptionalResult -= bal;
        else if (n.startsWith("686") || n.startsWith("786")) h.financialResult -= bal;
        else h.depreciation += bal;
      } else if (c2 === "66" || c2 === "76") h.financialResult -= bal;
      else if (c2 === "67" || c2 === "77") h.exceptionalResult -= bal;
      else if (c2 === "69") h.incomeTax += bal;
    }
  }
  const history = Object.fromEntries(Object.entries(h).map(([k, v]) => [k, typeof v === "number" ? r2(v) : v])) as unknown as HistoryPL;

  // Hypothèses suggérées : exercice 1 = réel N-1, sans croissance (à ajuster)
  const revenues = [...revenueBy.entries()]
    .filter(([, v]) => Math.abs(v) >= 1)
    .sort((a, b) => b[1] - a[1])
    .map(([acc, v]) =>
      newRevenueLine(3, {
        name: PCG[acc] ?? `Produits ${acc}`,
        kind: acc === "707" ? "marchandises" : acc === "706" || acc === "705" || acc === "708" ? "services" : "production",
        year1Amount: r2(v),
        costRate: acc === "707" && v > 0 ? r2((goodsConsumption / v) * 100) : 0,
      }),
    );
  // Consommation de matières non rattachée aux marchandises : rapportée au CA de production
  const otherConsumption = h.consumption - goodsConsumption;
  const prodTotal = revenues.filter((r) => r.kind !== "marchandises").reduce((a, r) => a + r.year1Amount, 0);
  if (otherConsumption > 0 && prodTotal > 0) {
    revenues.filter((r) => r.kind !== "marchandises").forEach((r) => { r.costRate = r2((otherConsumption / prodTotal) * 100); });
  }
  const expenses: ExpenseLine[] = [...expenseBy.entries()]
    .filter(([, v]) => Math.abs(v) >= 1)
    .sort((a, b) => b[1] - a[1])
    .map(([acc, v]) => ({
      id: uid(),
      name: PCG[acc] ?? `Charges ${acc}`,
      category: acc,
      mode: "fixe" as const,
      annualAmount: r2(v),
      pctOfRevenue: 0,
      growth: 2,
      vatRate: NO_VAT.has(acc) ? 0 : 20,
    }));
  const staff: StaffLine[] = h.salaries > 0 ? [{
    id: uid(),
    name: "Effectif existant (masse salariale N-1)",
    count: 1,
    grossAnnual: r2(h.salaries),
    employerRate: r2((h.socialCharges / h.salaries) * 100),
    raise: 2,
    startMonth: 0,
    endMonth: null,
  }] : [];

  return {
    opening: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, r2(v)])) as Partial<OpeningBalance>,
    existingLoans: r2(loans),
    equityInBooks: r2(equity),
    accountsCount: rows.length,
    history,
    valuationBS: {
      fixedAssetsNet: r2(o.fixedAssetsNet),
      inventory: r2(o.inventory),
      receivables: r2(o.receivables),
      otherAssets: r2(o.otherAssets),
      cash: r2(Math.max(0, o.cash)),
      equity: r2(equity),
      provisions: r2(provisions),
      // Découvert bancaire (trésorerie négative) reclassé en dette financière
      financialDebt: r2(loans + Math.max(0, -o.cash)),
      currentAccounts: r2(currentAccounts),
      operatingDebts: r2(o.payables + o.taxSocialDebts),
      otherDebts: r2(o.otherDebts - currentAccounts),
    },
    suggested: { revenues, expenses, staff, taxesAnnual: r2(h.taxes) },
  };
}
