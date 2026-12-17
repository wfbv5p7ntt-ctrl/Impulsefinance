import ExcelJS from "exceljs";
import type { ForecastInput, ForecastResult, YearSummary, MonthRow, ScenarioKey } from "./types";
import { SCENARIO_LABELS, SCENARIO_ROWS } from "./scenarios";

type Line = [string, (x: any) => number, boolean?];

const NUM = '#,##0;[Red]-#,##0;"-"';

function sheet(wb: ExcelJS.Workbook, title: string, cols: string[], data: any[], lines: Line[]) {
  const ws = wb.addWorksheet(title, { views: [{ state: "frozen", xSplit: 1, ySplit: 1 }] });
  ws.columns = [{ width: 40 }, ...cols.map(() => ({ width: 15 }))];
  const head = ws.addRow(["", ...cols]);
  head.font = { bold: true, color: { argb: "FFFFFFFF" } };
  head.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1D3A8A" } }; });
  for (const [label, get, total] of lines) {
    const row = ws.addRow([label, ...data.map((d) => Math.round(get(d)))]);
    row.eachCell((c, i) => { if (i > 1) c.numFmt = NUM; });
    if (total) {
      row.font = { bold: true };
      row.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } }; });
    }
  }
  return ws;
}

export async function forecastWorkbook(name: string, input: ForecastInput, r: ForecastResult, all?: Record<ScenarioKey, ForecastResult>) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Impulse Finance";
  const ys = r.years;
  const yc = ys.map((y) => y.label);

  sheet(wb, "Compte de résultat", yc, ys, [
    ["Chiffre d'affaires", (y: YearSummary) => y.revenue, true],
    ["Achats consommés", (y: YearSummary) => -y.consumption],
    ["Marge brute", (y: YearSummary) => y.grossMargin, true],
    ["Charges externes", (y: YearSummary) => -y.externalCharges],
    ["Valeur ajoutée", (y: YearSummary) => y.valueAdded, true],
    ["Impôts et taxes", (y: YearSummary) => -y.taxes],
    ["Salaires", (y: YearSummary) => -y.salaries],
    ["Charges sociales", (y: YearSummary) => -y.socialCharges],
    ["EBE", (y: YearSummary) => y.ebitda, true],
    ["Dotations aux amortissements", (y: YearSummary) => -y.depreciation],
    ["Résultat d'exploitation", (y: YearSummary) => y.operatingResult, true],
    ["Charges financières", (y: YearSummary) => -y.interest],
    ["Résultat courant avant impôt", (y: YearSummary) => y.preTaxResult, true],
    ["Impôt sur les sociétés", (y: YearSummary) => -y.incomeTax],
    ["dont contribution sociale (3,3 %)", (y: YearSummary) => -y.socialContribution],
    ["Résultat net", (y: YearSummary) => y.netResult, true],
    ["CAF", (y: YearSummary) => y.caf],
  ]);

  sheet(wb, "Trésorerie", r.months.map((m) => m.label), r.months, [
    ["Encaissements clients", (m: MonthRow) => m.cashIn.customers],
    ["Emprunts", (m: MonthRow) => m.cashIn.loans],
    ["Apports", (m: MonthRow) => m.cashIn.capital + m.cashIn.currentAccounts],
    ["Total encaissements", (m: MonthRow) => m.cashIn.total, true],
    ["Fournisseurs et charges", (m: MonthRow) => m.cashOut.suppliers],
    ["Salaires", (m: MonthRow) => m.cashOut.salaries],
    ["Charges sociales", (m: MonthRow) => m.cashOut.socialCharges],
    ["TVA", (m: MonthRow) => m.cashOut.vat],
    ["Impôts et taxes", (m: MonthRow) => m.cashOut.taxes],
    ["IS", (m: MonthRow) => m.cashOut.incomeTax],
    ["Investissements", (m: MonthRow) => m.cashOut.investments],
    ["Emprunts (capital + intérêts)", (m: MonthRow) => m.cashOut.loanPrincipal + m.cashOut.interest],
    ["Dividendes", (m: MonthRow) => m.cashOut.dividends],
    ["Dettes d'ouverture", (m: MonthRow) => m.cashOut.openingDebts],
    ["Total décaissements", (m: MonthRow) => m.cashOut.total, true],
    ["Solde du mois", (m: MonthRow) => m.netCashFlow, true],
    ["Trésorerie fin de mois", (m: MonthRow) => m.cashEnd, true],
  ]);

  sheet(wb, "Bilan", yc, ys, [
    ["Immobilisations nettes", (y: YearSummary) => y.balance.fixedAssetsNet],
    ["Stocks", (y: YearSummary) => y.balance.inventory],
    ["Créances clients", (y: YearSummary) => y.balance.receivables],
    ["Crédit de TVA et autres créances", (y: YearSummary) => y.balance.vatCredit + y.balance.incomeTaxReceivable + y.balance.otherAssets],
    ["Trésorerie", (y: YearSummary) => y.balance.cash],
    ["Total actif", (y: YearSummary) => y.balance.totalAssets, true],
    ["Capitaux propres", (y: YearSummary) => y.balance.equity],
    ["Emprunts", (y: YearSummary) => y.balance.loans],
    ["Comptes courants d'associés", (y: YearSummary) => y.balance.currentAccounts],
    ["Dettes fournisseurs", (y: YearSummary) => y.balance.payables],
    ["Dettes fiscales et sociales", (y: YearSummary) => y.balance.socialDebts + y.balance.vatDue + y.balance.incomeTaxDue],
    ["Autres dettes", (y: YearSummary) => y.balance.otherDebts],
    ["Total passif", (y: YearSummary) => y.balance.totalLiabilities, true],
  ]);

  sheet(wb, "Plan de financement", yc, ys, [
    ["CAF", (y: YearSummary) => y.financingPlan.caf],
    ["Apports en capital", (y: YearSummary) => y.financingPlan.capital],
    ["Comptes courants", (y: YearSummary) => y.financingPlan.currentAccounts],
    ["Emprunts", (y: YearSummary) => y.financingPlan.newLoans],
    ["Total ressources", (y: YearSummary) => y.financingPlan.totalResources, true],
    ["Investissements", (y: YearSummary) => y.financingPlan.investments],
    ["Remboursements d'emprunts", (y: YearSummary) => y.financingPlan.loanRepayments],
    ["Dividendes", (y: YearSummary) => y.financingPlan.dividends],
    ["Variation du BFR", (y: YearSummary) => y.financingPlan.wcnChange],
    ["Total emplois", (y: YearSummary) => y.financingPlan.totalUses, true],
    ["Variation de trésorerie", (y: YearSummary) => y.financingPlan.cashChange, true],
  ]);

  if (all) {
    const keys: ScenarioKey[] = ["pessimiste", "central", "optimiste"];
    const cols = ys.flatMap((y) => keys.map((k) => `${y.label.replace("Exercice ", "")} ${SCENARIO_LABELS[k]}`));
    const data = ys.flatMap((y) => keys.map((k) => ({ r: all[k], y: y.index })));
    sheet(wb, "Scénarios", cols, data, SCENARIO_ROWS.filter((row) => row.kind !== "pct").map((row) => [row.label, (d: { r: ForecastResult; y: number }) => row.get(d.r, d.y) as number]));
  }

  const info = wb.addWorksheet("Informations");
  info.addRow(["Projet", name]);
  info.addRow(["Société", input.companyName]);
  info.addRow(["Premier mois", input.startDate]);
  info.addRow(["Durée (ans)", input.years]);
  info.addRow(["Scénario", SCENARIO_LABELS[input.scenarios.active]]);
  info.addRow(["Établi avec", "Outils Impulse Finance"]);
  info.getColumn(1).width = 20;
  info.getColumn(2).width = 40;

  return wb.xlsx.writeBuffer();
}
