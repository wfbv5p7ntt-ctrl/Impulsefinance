import type { BSCat, Override, PLCat } from "./types";

export const PL_CATS: { key: PLCat; label: string; sign: 1 | -1 }[] = [
  { key: "revenue", label: "Chiffre d'affaires", sign: 1 },
  { key: "consumption", label: "Achats consommés", sign: -1 },
  { key: "externalCharges", label: "Charges externes", sign: -1 },
  { key: "otherOperating", label: "Autres produits et charges d'exploitation", sign: 1 },
  { key: "taxes", label: "Impôts et taxes", sign: -1 },
  { key: "personnel", label: "Frais de personnel", sign: -1 },
  { key: "depreciation", label: "Dotations nettes aux amortissements et provisions", sign: -1 },
  { key: "financial", label: "Résultat financier", sign: 1 },
  { key: "exceptional", label: "Résultat exceptionnel", sign: 1 },
  { key: "incomeTax", label: "Impôt sur les sociétés et participation", sign: -1 },
];

export const BS_CATS: { key: BSCat; label: string; side: "actif" | "passif" }[] = [
  { key: "fixedAssets", label: "Immobilisations nettes", side: "actif" },
  { key: "inventory", label: "Stocks et en-cours", side: "actif" },
  { key: "receivables", label: "Créances clients", side: "actif" },
  { key: "otherAssets", label: "Autres créances", side: "actif" },
  { key: "cash", label: "Trésorerie", side: "actif" },
  { key: "equity", label: "Capitaux propres (dont résultat)", side: "passif" },
  { key: "provisions", label: "Provisions pour risques et charges", side: "passif" },
  { key: "financialDebt", label: "Emprunts et dettes financières", side: "passif" },
  { key: "currentAccounts", label: "Comptes courants d'associés", side: "passif" },
  { key: "payables", label: "Dettes fournisseurs", side: "passif" },
  { key: "taxSocialDebts", label: "Dettes fiscales et sociales", side: "passif" },
  { key: "otherDebts", label: "Autres dettes", side: "passif" },
];

export const ALL_CATS = [...PL_CATS.map((c) => ({ key: c.key as PLCat | BSCat, label: c.label, group: "Compte de résultat" })), ...BS_CATS.map((c) => ({ key: c.key as PLCat | BSCat, label: c.label, group: "Bilan" }))];

/** Numéro de compte sans le suffixe auxiliaire (FEC : 411000:CLI01) */
export const baseAccount = (acct: string) => acct.split(":")[0].replace(/\s/g, "");

/** Catégorie du compte de résultat selon le plan comptable général (null = compte de bilan) */
export function defaultPLCategory(acct: string): PLCat | null {
  const n = baseAccount(acct);
  const c1 = n[0], c2 = n.slice(0, 2), c3 = n.slice(0, 3);
  if (c1 !== "6" && c1 !== "7") return null;
  if (c2 === "70") return "revenue";
  if (["601", "602", "603", "607", "608", "609"].includes(c3)) return "consumption";
  if (c2 === "60" || c2 === "61" || c2 === "62") return "externalCharges";
  if (c2 === "63") return "taxes";
  if (c2 === "64") return "personnel";
  if (c2 === "65" || c2 === "71" || c2 === "72" || c2 === "74" || c2 === "75" || c2 === "79") return "otherOperating";
  if (c3 === "686" || c3 === "786" || c2 === "66" || c2 === "76") return "financial";
  if (c3 === "687" || c3 === "787" || c2 === "67" || c2 === "77") return "exceptional";
  if (c2 === "68" || c2 === "78") return "depreciation";
  if (c2 === "69") return "incomeTax";
  return "otherOperating";
}

/**
 * Catégorie de bilan d'un compte, selon le signe de son solde cumulé (solde débiteur positif).
 * Les comptes 6 et 7 de l'exercice en cours alimentent les capitaux propres (résultat).
 */
export function defaultBSCategory(acct: string, balance: number): BSCat {
  const n = baseAccount(acct);
  const c1 = n[0], c2 = n.slice(0, 2);
  if (c1 === "6" || c1 === "7") return "equity";
  if (c1 === "2") return "fixedAssets";
  if (c1 === "3") return "inventory";
  if (c1 === "5") return balance >= 0 ? "cash" : "financialDebt";
  if (c2 === "15") return "provisions";
  if (c2 === "16" || c2 === "17") return "financialDebt";
  if (c1 === "1") return "equity";
  if (n.startsWith("455")) return "currentAccounts";
  if (c2 === "40") return balance < 0 ? "payables" : "otherAssets";
  if (c2 === "41" || n.startsWith("491")) return balance > 0 || n.startsWith("491") ? "receivables" : "otherDebts";
  if (c2 === "42" || c2 === "43" || c2 === "44") return balance < 0 ? "taxSocialDebts" : "otherAssets";
  if (c1 === "4") return balance < 0 ? "otherDebts" : "otherAssets";
  return balance >= 0 ? "otherAssets" : "otherDebts";
}

export function overrideFor(acct: string, overrides: Override[]): Override | null {
  const n = baseAccount(acct);
  let best: Override | null = null;
  for (const o of overrides) {
    const p = o.prefix.replace(/\s/g, "");
    if (p && n.startsWith(p) && (!best || p.length > best.prefix.replace(/\s/g, "").length)) best = o;
  }
  return best;
}

export const isPLCat = (c: string): c is PLCat => PL_CATS.some((x) => x.key === c);
