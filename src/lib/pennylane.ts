import type { OpeningBalance } from "./forecast/types";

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
}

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
    else if (c1 === "1") equity += -bal; // capital, réserves, report, résultat, provisions
    else if (c2 === "40") {
      if (bal < 0) o.payables += -bal;
      else o.otherAssets += bal;
    } else if (c2 === "41" || n.startsWith("491")) {
      if (bal > 0 || n.startsWith("491")) o.receivables += bal;
      else o.otherDebts += -bal;
    } else if (c2 === "42" || c2 === "43" || c2 === "44") {
      if (bal < 0) o.taxSocialDebts += -bal;
      else o.otherAssets += bal;
    } else if (c1 === "4") {
      if (bal < 0) o.otherDebts += -bal;
      else o.otherAssets += bal;
    } else if (c1 === "6" || c1 === "7") {
      equity += -bal; // résultat de l'exercice non encore affecté
      if (n.startsWith("6811")) o.existingDepreciation += bal;
    }
  }
  const round = (x: number) => Math.round(x * 100) / 100;
  return {
    opening: Object.fromEntries(Object.entries(o).map(([k, v]) => [k, round(v)])) as Partial<OpeningBalance>,
    existingLoans: round(loans),
    equityInBooks: round(equity),
    accountsCount: rows.length,
  };
}
