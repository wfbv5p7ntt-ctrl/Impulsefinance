import { describe, expect, it } from "vitest";
import { annuityFactor, computeValuation } from "./engine";
import { emptyValuation } from "./defaults";
import { computeForecast } from "../forecast/engine";
import { demoForecast, uid } from "../forecast/defaults";

function sample() {
  const v = emptyValuation("CIBLE");
  v.valuationDate = "2026-12-31";
  const [a, b] = v.years;
  a.pl = { ...a.pl, revenue: 1_000_000, consumption: 300_000, externalCharges: 150_000, taxes: 10_000, salaries: 250_000, socialCharges: 100_000, depreciation: 40_000, financialResult: -5_000, exceptionalResult: 20_000, incomeTax: 40_000 };
  b.pl = { ...b.pl, revenue: 1_200_000, consumption: 360_000, externalCharges: 170_000, taxes: 12_000, salaries: 280_000, socialCharges: 110_000, depreciation: 45_000, financialResult: -4_000, exceptionalResult: 0, incomeTax: 50_000 };
  b.bs = { ...b.bs, equity: 400_000, cash: 150_000, financialDebt: 80_000, currentAccounts: 20_000 };
  v.weights = [1, 1];
  return v;
}

describe("valorisation", () => {
  it("normatif : moyenne pondérée, exceptionnel exclu, IS recalculé", () => {
    const r = computeValuation(sample());
    // EBE : an 1 = 190 000, an 2 = 268 000 → moyenne 229 000
    expect(r.normative.ebitda).toBeCloseTo(229_000, 6);
    expect(r.normative.exceptionalResult).toBe(0);
    const preTax = 229_000 - 42_500 - 4_500;
    expect(r.normative.preTax).toBeCloseTo(preTax, 6);
    expect(r.normative.incomeTax).toBeCloseTo(42_500 * 0.15 + (preTax - 42_500) * 0.25, 6);
  });

  it("retraitement de la rémunération du dirigeant avec effet d'impôt", () => {
    const v = sample();
    v.restatements.push({ id: uid(), label: "Rémunération normative du dirigeant", line: "personnel", amounts: [-60_000, -60_000], taxEffect: true });
    const r = computeValuation(v);
    expect(r.restatedYears[1].personnel).toBeCloseTo(390_000 + 60_000, 6);
    expect(r.restatedYears[1].incomeTax).toBeCloseTo(50_000 - 15_000, 6);
    expect(r.normative.ebitda).toBeCloseTo(229_000 - 60_000, 6);
  });

  it("dette nette, multiples et capitalisation", () => {
    const v = sample();
    v.methods.multiples = [{ id: "m", base: "ebitda", multiple: 5 }, { id: "p", base: "netResult", multiple: 8 }];
    v.methods.capitalisation = [{ id: "c", base: "ebit", rate: 20 }];
    const r = computeValuation(v);
    expect(r.netDebt).toBeCloseTo(80_000 + 20_000 - 150_000, 6); // trésorerie nette de 50 000
    expect(r.multiples[0].value).toBeCloseTo(229_000 * 5 + 50_000, 6);
    expect(r.multiples[1].value).toBeCloseTo(r.normative.netResult * 8, 6); // PER : directement les titres
    expect(r.capitalisation[0].value).toBeCloseTo((229_000 - 42_500) / 0.2 + 50_000, 6);
  });

  it("reprenabilité : capacité de remboursement d'un repreneur", () => {
    const v = sample();
    v.methods.buyout = { maintenanceCapex: 2_000, existingLoanRepayments: 0, debtShare: 70, loanYears: 5, loanRate: 4, equityShare: 30 };
    const r = computeValuation(v);
    const flow = r.normative.caf - 2_000;
    const debt = flow * 0.7 * annuityFactor(4, 5);
    expect(r.buyout.debt).toBeCloseTo(debt, 6);
    expect(r.buyout.value).toBeCloseTo(debt / 0.7, 6);
  });

  it("DCF : flux constants, valeur terminale de Gordon-Shapiro", () => {
    const v = sample();
    v.methods.dcf = { ...v.methods.dcf, years: 5, discountRate: 20, perpetualGrowth: 0, overrides: [46_000, 46_000, 46_000, 46_000, 46_000] };
    const r = computeValuation(v);
    expect(r.dcf.flows[0].discounted).toBeCloseTo(46_000 / 1.2, 6);
    expect(r.dcf.terminalDiscounted).toBeCloseTo(230_000 / Math.pow(1.2, 5), 6);
    expect(r.dcf.ev).toBeCloseTo(230_000, 4);
    expect(r.dcf.value).toBeCloseTo(230_000 + 50_000, 4);
  });

  it("DCF sur le prévisionnel du dossier et synthèse pondérée", () => {
    const v = sample();
    v.methods.dcf = { ...v.methods.dcf, source: "previsionnel", years: 3 };
    const fc = computeForecast(demoForecast());
    const y = fc.years[0];
    v.synthesis.selected = { patrimoniale: { on: true, weight: 1 }, dcf: { on: true, weight: 3 } };
    const r = computeValuation(v, fc);
    expect(r.dcf.flows).toHaveLength(3);
    expect(r.dcf.flows[0].fcf).toBeCloseTo(y.caf + y.interest * 0.75 - y.financingPlan.investments - y.financingPlan.wcnChange, 6);
    expect(r.synthesis.weighted).toBeCloseTo((r.patrimonial.value + 3 * r.dcf.value) / 4, 6);
    expect(r.synthesis.low).toBe(Math.min(r.patrimonial.value, r.dcf.value));
    // Sans prévisionnel : méthode signalée et exclue
    const r2 = computeValuation(v, null);
    expect(r2.dcf.error).not.toBeNull();
    expect(r2.synthesis.count).toBe(1);
  });

  it("goodwill par la rente abrégée", () => {
    const v = sample();
    v.methods.patrimonial = { revaluations: [{ id: "r", label: "Fonds", amount: 100_000 }], goodwill: true, assetReturnRate: 5, discountRate: 12, years: 5 };
    const r = computeValuation(v);
    expect(r.patrimonial.ancc).toBe(500_000);
    expect(r.patrimonial.goodwill).toBeCloseTo((r.normative.netResult - 25_000) * annuityFactor(12, 5), 6);
  });
});
