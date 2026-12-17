import { describe, expect, it } from "vitest";
import { mapTrialBalance } from "./pennylane";
import { computeForecast } from "./forecast/engine";
import { emptyForecast } from "./forecast/defaults";

const row = (number: string, debits: number, credits: number) => ({ number, label: "", debits, credits });

describe("mapping de la balance Pennylane", () => {
  it("classe les comptes dans le bilan d'ouverture", () => {
    const m = mapTrialBalance([
      row("101000", 0, 10000), row("164000", 0, 30000),
      row("218300", 40000, 0), row("281830", 0, 15000),
      row("370000", 8000, 0),
      row("411000", 22000, 0), row("419100", 0, 2000), row("491000", 0, 1000),
      row("401000", 0, 12000), row("421000", 0, 3000), row("445510", 0, 4000), row("445660", 1500, 0),
      row("455000", 0, 5000),
      row("512000", 9500, 0),
      row("706000", 0, 100000), row("641000", 60000, 0), row("681120", 5000, 0),
    ]);
    expect(m.opening.fixedAssetsNet).toBe(25000);
    expect(m.opening.inventory).toBe(8000);
    expect(m.opening.receivables).toBe(21000);
    expect(m.opening.payables).toBe(12000);
    expect(m.opening.taxSocialDebts).toBe(7000);
    expect(m.opening.otherAssets).toBe(1500);
    expect(m.opening.otherDebts).toBe(7000);
    expect(m.opening.cash).toBe(9500);
    expect(m.opening.existingDepreciation).toBe(5000);
    expect(m.existingLoans).toBe(30000);
    // Capitaux propres comptables = capital + résultat (100 000 - 60 000 - 5 000)
    expect(m.equityInBooks).toBe(45000);
  });

  it("le bilan d'ouverture importé reste équilibré dans le prévisionnel", () => {
    const m = mapTrialBalance([row("101000", 0, 10000), row("512000", 25000, 0), row("401000", 0, 15000)]);
    const f = emptyForecast();
    f.opening = { ...f.opening, ...m.opening };
    const r = computeForecast(f);
    expect(r.checks.maxBalanceGap).toBeLessThan(1e-6);
    expect(r.years[0].balance.equity).toBeCloseTo(10000, 6);
  });

  it("reconstitue le compte de résultat N-1 et suggère les hypothèses", () => {
    const m = mapTrialBalance([
      row("706000", 0, 300000), row("707000", 0, 100000), row("607000", 60000, 0), row("603700", 0, 5000),
      row("613200", 24000, 0), row("616000", 3000, 0), row("622600", 8000, 0),
      row("635110", 2000, 0), row("641100", 120000, 0), row("645100", 50000, 0),
      row("681120", 7000, 0), row("661100", 1500, 0), row("771000", 0, 2500), row("695000", 20000, 0),
    ]);
    expect(m.history.revenue).toBe(400000);
    expect(m.history.consumption).toBe(55000);
    expect(m.history.externalCharges).toBe(35000);
    expect(m.history.salaries).toBe(120000);
    expect(m.history.socialCharges).toBe(50000);
    expect(m.history.financialResult).toBe(-1500);
    expect(m.history.exceptionalResult).toBe(2500);
    expect(m.suggested.revenues.map((r) => r.year1Amount)).toEqual([300000, 100000]);
    expect(m.suggested.revenues[1].costRate).toBe(55);
    expect(m.suggested.expenses.find((e) => e.category === "616")?.vatRate).toBe(0);
    expect(m.suggested.staff[0].employerRate).toBeCloseTo(41.67, 2);
    expect(m.suggested.taxesAnnual).toBe(2000);
  });

  it("prépare le bilan détaillé de la valorisation", () => {
    const m = mapTrialBalance([
      row("101000", 0, 50000), row("151000", 0, 8000), row("164000", 0, 30000), row("455000", 0, 12000),
      row("218300", 60000, 0), row("411000", 25000, 0), row("401000", 0, 9000), row("421000", 0, 4000),
      row("512000", 28000, 0), row("706000", 0, 100000), row("641000", 100000, 0),
    ]);
    expect(m.valuationBS.equity).toBe(50000);
    expect(m.valuationBS.provisions).toBe(8000);
    expect(m.valuationBS.financialDebt).toBe(30000);
    expect(m.valuationBS.currentAccounts).toBe(12000);
    expect(m.valuationBS.operatingDebts).toBe(13000);
    expect(m.valuationBS.otherDebts).toBe(0);
    const b = m.valuationBS;
    const actif = b.fixedAssetsNet + b.inventory + b.receivables + b.otherAssets + b.cash;
    const passif = b.equity + b.provisions + b.financialDebt + b.currentAccounts + b.operatingDebts + b.otherDebts;
    expect(actif).toBe(passif);
  });
});
