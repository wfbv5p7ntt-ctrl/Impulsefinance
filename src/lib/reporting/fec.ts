/** Lecture d'un Fichier des Écritures Comptables (article A47 A-1 du LPF). */
export interface FecResult {
  accounts: Record<string, string>;
  months: Record<string, Record<string, [number, number]>>;
  lines: number;
  firstDate: string;
  lastDate: string;
}

const num = (s: string | undefined) => {
  if (!s) return 0;
  const t = s.trim().replace(/\s/g, "").replace(",", ".");
  const n = Number(t);
  return Number.isFinite(n) ? n : 0;
};

export function parseFec(text: string): FecResult {
  const rows = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (rows.length < 2) throw new Error("Fichier vide");
  const header = rows[0];
  const sep = header.includes("\t") ? "\t" : header.includes("|") ? "|" : header.includes(";") ? ";" : "\t";
  const cols = header.split(sep).map((c) => c.trim().toLowerCase());
  const col = (name: string) => cols.indexOf(name.toLowerCase());
  const iNum = col("CompteNum"), iLib = col("CompteLib"), iAux = col("CompAuxNum"), iAuxLib = col("CompAuxLib");
  const iDate = col("EcritureDate"), iD = col("Debit"), iC = col("Credit"), iM = col("Montant"), iS = col("Sens");
  if (iNum < 0 || iDate < 0 || ((iD < 0 || iC < 0) && (iM < 0 || iS < 0))) {
    throw new Error("Colonnes FEC introuvables (CompteNum, EcritureDate, Debit/Credit attendues)");
  }
  const accounts: Record<string, string> = {};
  const months: Record<string, Record<string, [number, number]>> = {};
  let first = "99999999", last = "00000000", lines = 0;
  for (let i = 1; i < rows.length; i++) {
    const f = rows[i].split(sep);
    const d = (f[iDate] ?? "").trim();
    if (!/^\d{8}$/.test(d)) continue;
    const base = (f[iNum] ?? "").trim();
    if (!base) continue;
    const aux = iAux >= 0 ? (f[iAux] ?? "").trim() : "";
    const acct = aux ? `${base}:${aux}` : base;
    accounts[acct] = (aux && iAuxLib >= 0 ? f[iAuxLib] : f[iLib])?.trim() || accounts[acct] || base;
    let debit = 0, credit = 0;
    if (iD >= 0 && iC >= 0) { debit = num(f[iD]); credit = num(f[iC]); }
    else { const m = num(f[iM]); if ((f[iS] ?? "").trim().toUpperCase().startsWith("D")) debit = m; else credit = m; }
    const ym = `${d.slice(0, 4)}-${d.slice(4, 6)}`;
    const mm = (months[ym] ??= {});
    const cur = (mm[acct] ??= [0, 0]);
    cur[0] += debit;
    cur[1] += credit;
    if (d < first) first = d;
    if (d > last) last = d;
    lines++;
  }
  for (const m of Object.values(months)) for (const k in m) m[k] = [Math.round(m[k][0] * 100) / 100, Math.round(m[k][1] * 100) / 100];
  return { accounts, months, lines, firstDate: first, lastDate: last };
}
