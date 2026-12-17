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
});
