import { describe, expect, it } from "vitest";
import { parseFec } from "./fec";
import { buildView, computeMonths, derive, emptyPL, indicators, topPartners } from "./engine";
import { emptyReporting, mergeMonths } from "./defaults";
import { BS_CATS } from "./mapping";

const H = "JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise";
const L = (date: string, acct: string, lib: string, d: number, c: number, aux = "", auxLib = "") =>
  ["VE", "Ventes", "1", date, acct, lib, aux, auxLib, "P", date, "x", d ? String(d).replace(".", ",") : "0,00", c ? String(c).replace(".", ",") : "0,00", "", "", date, "", ""].join("\t");

function fec(year: number, factor: number, opening: boolean) {
  const lines = [H];
  if (opening) {
    lines.push(L(`${year}0101`, "512000", "Banque", 20000, 0), L(`${year}0101`, "101000", "Capital", 0, 10000), L(`${year}0101`, "120000", "Résultat", 0, 10000));
  } else {
    lines.push(L(`${year}0101`, "512000", "Banque", 10000, 0), L(`${year}0101`, "101000", "Capital", 0, 10000));
  }
  for (let m = 1; m <= 12; m++) {
    const d = `${year}${String(m).padStart(2, "0")}15`;
    const ca = 10000 * factor;
    lines.push(
      L(d, "411000", "Clients", ca * 1.2, 0, m % 2 ? "CLI-A" : "CLI-B", m % 2 ? "Alpha SA" : "Beta SARL"),
      L(d, "706000", "Prestations", 0, ca),
      L(d, "445710", "TVA collectée", 0, ca * 0.2),
      L(d, "622600", "Honoraires", 2000, 0),
      L(d, "401000", "Fournisseurs", 0, 2000, "FRN-1", "Cabinet X"),
      L(d, "641000", "Salaires", 5000, 0),
      L(d, "421000", "Personnel", 0, 5000),
      // encaissement et paiements du mois
      L(d, "512000", "Banque", ca * 1.2, 0), L(d, "411000", "Clients", 0, ca * 1.2, m % 2 ? "CLI-A" : "CLI-B", m % 2 ? "Alpha SA" : "Beta SARL"),
      L(d, "421000", "Personnel", 5000, 0), L(d, "512000", "Banque", 0, 5000),
    );
  }
  return lines.join("\n");
}

function sample() {
  const r = emptyReporting("TEST");
  const a = parseFec(fec(2025, 1, false));
  const b = parseFec(fec(2026, 1.1, true));
  mergeMonths(r, a.accounts, a.months);
  mergeMonths(r, b.accounts, b.months);
  return r;
}

describe("FEC", () => {
  it("lit les colonnes, les dates et les montants à virgule", () => {
    const f = parseFec(fec(2025, 1, false));
    expect(f.firstDate).toBe("20250101");
    expect(f.months["2025-03"]["706000"]).toEqual([0, 10000]);
    expect(f.accounts["411000:CLI-A"]).toBe("Alpha SA");
  });
  it("refuse un fichier sans colonnes FEC", () => {
    expect(() => parseFec("a;b;c\n1;2;3")).toThrow();
  });
});

describe("reporting", () => {
  it("bilan équilibré chaque mois et résultat cohérent", () => {
    const months = computeMonths(sample());
    expect(months).toHaveLength(24);
    for (const m of months) {
      const actif = BS_CATS.filter((c) => c.side === "actif").reduce((s, c) => s + m.bs[c.key], 0);
      const passif = BS_CATS.filter((c) => c.side === "passif").reduce((s, c) => s + m.bs[c.key], 0);
      expect(actif).toBeCloseTo(passif, 6);
    }
    expect(derive(months[0].pl).ebitda).toBeCloseTo(10000 - 2000 - 5000, 6);
    // Fournisseurs non payés : dette cumulée sur l'exercice
    expect(months[11].bs.payables).toBeCloseTo(24000, 6);
  });

  it("cumul à date, N-1, budget et atterrissage", () => {
    const r = sample();
    r.refMonth = "2026-06";
    const budget: Record<string, { pl: ReturnType<typeof emptyPL>; cash: number }> = {};
    for (let m = 1; m <= 12; m++) budget[`2026-${String(m).padStart(2, "0")}`] = { pl: { ...emptyPL(), revenue: 12000 }, cash: 0 };
    const v = buildView(r, budget);
    expect(v.ytd.revenue).toBeCloseTo(66000, 6);
    expect(v.ytdPrev!.revenue).toBeCloseTo(60000, 6);
    expect(v.ytdBudget!.revenue).toBeCloseTo(72000, 6);
    expect(v.landing!.revenue).toBeCloseTo(66000 + 6 * 12000, 6);
    expect(v.fullPrev!.revenue).toBeCloseTo(120000, 6);
  });

  it("reclassement d'un compte par préfixe", () => {
    const r = sample();
    r.overrides.push({ id: "o", prefix: "6226", category: "consumption" });
    const m = computeMonths(r)[0];
    expect(m.pl.consumption).toBeCloseTo(2000, 6);
    expect(m.pl.externalCharges).toBe(0);
  });

  it("principaux clients et indicateurs", () => {
    const r = sample();
    const t = topPartners(r, 2025, "clients");
    expect(t.list.map((x) => x.name)).toEqual(["Alpha SA", "Beta SARL"]);
    expect(t.total).toBeCloseTo(120000 * 1.2, 6);
    const months = computeMonths(r);
    const ind = indicators(months, months[11]);
    expect(ind.revenueTTM).toBeCloseTo(120000, 6);
    expect(ind.dso).toBeCloseTo(0, 6);
    expect(ind.dpo).toBeCloseTo((24000 / (24000 * 1.2)) * 365, 4);
  });
});

describe("formats et secteurs", () => {
  it("tableau de financement : la variation de trésorerie est expliquée", async () => {
    const { yearlyData, financingTable } = await import("./engine");
    const ys = yearlyData(computeMonths(sample()));
    const t = financingTable(ys[0].bs, ys[1].bs, ys[1].pl);
    expect(t.cashChange).toBeCloseTo(t.cashCheck, 6);
  });

  it("indicateurs sectoriels avec données de gestion", async () => {
    const { sectorKpis, fyMonths } = await import("./sectors");
    const r = sample();
    r.sector = "chr";
    const yms = fyMonths(r, 2025);
    r.external = { couverts: Object.fromEntries(yms.map((ym) => [ym, 1000])), places: { [yms[11]]: 40 } };
    const months = computeMonths(r).filter((m) => m.fy === 2025);
    const pl = months.reduce((a, m) => { for (const k in a) (a as any)[k] += (m.pl as any)[k]; return a; }, emptyPL());
    const k = sectorKpis(r, yms, pl, months[11].bs, null);
    expect(k.find((x) => x.key === "ticket")!.value).toBeCloseTo(120000 / 12000, 6);
    expect(k.find((x) => x.key === "parplace")!.value).toBeCloseTo(120000 / 40, 6);
    expect(k.find((x) => x.key === "parjour")!.value).toBeNull();
  });
});
