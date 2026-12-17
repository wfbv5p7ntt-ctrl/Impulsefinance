import type { TrialBalanceRow } from "../pennylane";

/** Données d'approbation des comptes tirées de la balance Pennylane de l'exercice */
export function equityFromTrialBalance(rows: TrialBalanceRow[]) {
  let capital = 0, reserveLegale = 0, autresReserves = 0, ran = 0, produits = 0, charges = 0, ca = 0, equity = 0;
  for (const r of rows) {
    const n = r.number.replace(/\s/g, "");
    const credit = r.credits - r.debits;
    if (n.startsWith("101") || n.startsWith("108")) capital += credit;
    else if (n.startsWith("1061")) reserveLegale += credit;
    else if (n.startsWith("106")) autresReserves += credit;
    else if (n.startsWith("11")) ran += credit;
    if (n.startsWith("7")) produits += credit;
    if (n.startsWith("6")) charges += -credit;
    if (n.startsWith("70")) ca += credit;
    if (/^1[0134]/.test(n)) equity += credit;
  }
  const resultat = produits - charges;
  const r2 = (x: number) => Math.round(x * 100) / 100;
  // Résultat calculé sur les classes 6 et 7 ; capitaux propres = comptes 10, 11, 13, 14 + résultat de l'exercice
  return { capital: r2(capital), reserveLegale: r2(reserveLegale), autresReserves: r2(autresReserves), reportANouveau: r2(ran), resultat: r2(resultat), chiffreAffaires: r2(ca), capitauxPropres: r2(equity + resultat) };
}
