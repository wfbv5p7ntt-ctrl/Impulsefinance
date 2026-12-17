import { describe, expect, it } from "vitest";
import { computeForecast, loanSchedule } from "./engine";
import { demoForecast, emptyForecast, uid } from "./defaults";

describe("échéancier d'emprunt", () => {
  it("rembourse exactement le capital, différé compris", () => {
    const s = loanSchedule({ id: "l", name: "", amount: 100000, month: 0, rate: 3, durationMonths: 84, deferMonths: 12, existing: false }, 120);
    const repaid = s.principal.reduce((a, b) => a + b, 0);
    expect(repaid).toBeCloseTo(100000, 6);
    expect(s.principal.slice(0, 13).every((p) => p === 0)).toBe(true);
    expect(s.interest[1]).toBeCloseTo(250, 6);
  });
  it("annuité constante sans différé", () => {
    const s = loanSchedule({ id: "l", name: "", amount: 12000, month: 0, rate: 0, durationMonths: 12, deferMonths: 0, existing: false }, 24);
    expect(s.principal[1]).toBeCloseTo(1000, 9);
    expect(s.outstanding[12]).toBeCloseTo(0, 9);
  });
});

describe("prévisionnel", () => {
  it("le bilan est équilibré chaque mois (jeu d'exemple)", () => {
    const r = computeForecast(demoForecast());
    expect(r.months).toHaveLength(36);
    expect(r.checks.maxBalanceGap).toBeLessThan(1e-6);
  });

  it("le plan de financement explique la variation de trésorerie", () => {
    const r = computeForecast(demoForecast());
    for (const y of r.years) {
      const fp = y.financingPlan;
      expect(fp.totalResources - fp.totalUses).toBeCloseTo(fp.cashChange, 4);
    }
  });

  it("équilibre avec bilan d'ouverture, emprunt existant, stock et pertes", () => {
    const f = emptyForecast("Reprise");
    f.years = 5;
    f.startDate = "2027-07";
    f.opening = { fixedAssetsNet: 80000, existingDepreciation: 20000, inventory: 40000, receivables: 55000, otherAssets: 5000, cash: 12000, payables: 38000, taxSocialDebts: 14000, otherDebts: 10000 };
    f.loans.push({ id: uid(), name: "Emprunt existant", amount: 45000, month: 0, rate: 3.5, durationMonths: 36, deferMonths: 0, existing: true });
    f.revenues.push({ id: uid(), name: "Ventes", kind: "marchandises", year1Amount: 300000, growth: [-20, 30, 5, 5], seasonality: [], vatRate: 5.5, costRate: 70 });
    f.expenses.push({ id: uid(), name: "Loyer", category: "Locaux", mode: "fixe", annualAmount: 60000, pctOfRevenue: 0, growth: 0, vatRate: 20 });
    f.staff.push({ id: uid(), name: "Vendeur", count: 2, grossAnnual: 25000, employerRate: 30, raise: 0, startMonth: 0, endMonth: 30 });
    f.wc = { clientDays: 75, supplierDays: 50, stockDays: 60 };
    f.payoutRatio = 50;
    const r = computeForecast(f);
    expect(r.checks.maxBalanceGap).toBeLessThan(1e-6);
    for (const y of r.years) {
      const fp = y.financingPlan;
      expect(fp.totalResources - fp.totalUses).toBeCloseTo(fp.cashChange, 4);
    }
  });

  it("IS : taux réduit puis normal, report des déficits", () => {
    const f = emptyForecast();
    f.years = 2;
    f.revenues.push({ id: "a", name: "CA", kind: "services", year1Amount: 120000, growth: [0], seasonality: [], vatRate: 0, costRate: 0 });
    // Exercice 1 : 140 000 de charges → perte de 20 000 ; exercice 2 : bénéfice de 120 000
    f.staff.push({ id: "s", name: "x", count: 1, grossAnnual: 140000, employerRate: 0, raise: 0, startMonth: 0, endMonth: 11 });
    const r = computeForecast(f);
    expect(r.years[0].preTaxResult).toBeCloseTo(-20000, 6);
    expect(r.years[0].incomeTax).toBe(0);
    // Base imposable exercice 2 = 120 000 - 20 000 de déficit reporté
    expect(r.years[1].incomeTax).toBeCloseTo(42500 * 0.15 + 57500 * 0.25, 6);
    expect(r.checks.maxBalanceGap).toBeLessThan(1e-6);
  });
});
