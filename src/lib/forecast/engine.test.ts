import { describe, expect, it } from "vitest";
import { computeForecast, loanSchedule } from "./engine";
import { demoForecast, emptyForecast, newRevenueLine, normalizeForecast, uid } from "./defaults";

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
    f.revenues.push(newRevenueLine(5, { name: "Ventes", kind: "marchandises", year1Amount: 300000, growth: [-20, 30, 5, 5], vatRate: 5.5, costRate: 70 }));
    f.exceptionals.push({ id: uid(), name: "Cession", kind: "produit", amount: 15000, month: 14 }, { id: uid(), name: "Litige", kind: "charge", amount: 8000, month: 30 });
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
    f.revenues.push(newRevenueLine(2, { name: "CA", year1Amount: 120000, vatRate: 0 }));
    // Exercice 1 : 140 000 de charges → perte de 20 000 ; exercice 2 : bénéfice de 120 000
    f.staff.push({ id: "s", name: "x", count: 1, grossAnnual: 140000, employerRate: 0, raise: 0, startMonth: 0, endMonth: 11 });
    const r = computeForecast(f);
    expect(r.years[0].preTaxResult).toBeCloseTo(-20000, 6);
    expect(r.years[0].incomeTax).toBe(0);
    // Base imposable exercice 2 = 120 000 - 20 000 de déficit reporté
    expect(r.years[1].incomeTax).toBeCloseTo(42500 * 0.15 + 57500 * 0.25, 6);
    expect(r.checks.maxBalanceGap).toBeLessThan(1e-6);
  });

  it("modes de CA : manuel, volume × prix, % d'une autre ligne, délai propre", () => {
    const f = emptyForecast();
    f.years = 2;
    const a = newRevenueLine(2, { mode: "volume_prix", volumes: [100, 200], prices: [50, 60], vatRate: 0, clientDays: 0 });
    const b = newRevenueLine(2, { mode: "pct_ligne", refId: a.id, pct: -10, vatRate: 0, clientDays: 0 });
    const c = newRevenueLine(2, { mode: "manuel", amounts: [1200, 2400], vatRate: 0, clientDays: 60 });
    f.revenues.push(b, a, c);
    const r = computeForecast(f);
    expect(r.years[0].revenue).toBeCloseTo(5000 - 500 + 1200, 6);
    expect(r.years[1].revenue).toBeCloseTo(12000 - 1200 + 2400, 6);
    // délai 0 jour : encaissé le mois même ; 60 jours : encaissé M+2
    expect(r.months[0].cashIn.customers).toBeCloseTo((5000 - 500) / 12, 6);
    expect(r.months[2].cashIn.customers).toBeCloseTo((5000 - 500) / 12 + 100, 6);
    expect(r.checks.maxBalanceGap).toBeLessThan(1e-6);
  });

  it("une référence circulaire ne bloque pas le calcul", () => {
    const f = emptyForecast();
    const a = newRevenueLine(3, { mode: "pct_ligne", pct: 10 });
    const b = newRevenueLine(3, { mode: "pct_ligne", pct: 10, refId: a.id });
    a.refId = b.id;
    f.revenues.push(a, b);
    expect(computeForecast(f).years[0].revenue).toBe(0);
  });

  it("reprend des données enregistrées avec l'ancien format", () => {
    const old = { years: 3, revenues: [{ id: "x", name: "CA", kind: "services", year1Amount: 1000, growth: [0, 0], seasonality: [], vatRate: 20, costRate: 0 }] };
    const f = normalizeForecast(old);
    expect(f.revenues[0].mode).toBe("croissance");
    expect(f.exceptionals).toEqual([]);
    expect(computeForecast(f).years[0].revenue).toBeCloseTo(1000, 6);
  });
});
