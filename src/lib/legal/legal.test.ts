import { describe, expect, it } from "vitest";
import { amountText, emptyCompany, inWords, totalShares } from "./helpers";
import { OPERATIONS, affectation, appliesTo } from "./operations";
import { buildDocuments, companyAfter, organOf } from "./documents";
import { newFormality } from "./formality";
import { toDocx, toPdf } from "./render";
import type { Company, LegalForm, Party } from "./types";

const pp = (id: string, first: string, last: string, civility: "M." | "Mme" = "M."): Party => ({
  kind: "pp", id, civility, firstName: first, lastName: last, birthDate: "1980-05-12", birthPlace: "Lyon", nationality: "française",
  address: { line: "10 rue des Lilas", zip: "75011", city: "Paris", country: "France" }, email: `${id}@exemple.fr`, phone: "", fatherName: "Jean " + last, motherName: "Marie Durand",
});

function company(form: LegalForm): Company {
  const c = emptyCompany("ALPHA CONSEIL", form);
  c.capital = 10000; c.nominal = 10; c.siren = "123456789"; c.rcsCity = "Paris"; c.purpose = "Le conseil aux entreprises.";
  c.address = { line: "5 avenue de l'Opéra", zip: "75001", city: "Paris", country: "France" };
  c.parties = [pp("a", "Paul", "Martin"), pp("b", "Julie", "Bernard", "Mme"), pp("n", "Luc", "Petit")];
  const sole = form === "SASU" || form === "EURL";
  c.holdings = sole ? [{ partyId: "a", shares: 1000, right: "pleine_propriete" }] : [{ partyId: "a", shares: 600, right: "pleine_propriete" }, { partyId: "b", shares: 400, right: "pleine_propriete" }];
  c.officers = [{ id: "o1", partyId: "a", role: form === "SAS" || form === "SASU" ? "president" : "gerant", since: "2020-01-01", duration: "", remuneration: "" }];
  return c;
}

const sample: Record<string, Record<string, any>> = {
  comptes: { exerciceDebut: "2025-01-01", exerciceFin: "2025-12-31", resultat: 50000, chiffreAffaires: 400000, reportANouveau: -10000, reserveLegale: 0, dividendes: 20000, dateMiseEnPaiement: "2026-09-30", capitauxPropres: 60000, dividendesAnterieurs: [{ exercice: "2024", montant: 0, eligible: true }] },
  conventions: { liste: [{ cocontractant: "SCI Martin", interesse: "M. Paul MARTIN", objet: "Bail commercial", montant: "12 000 € HT par an" }], exerciceFin: "2025-12-31" },
  nomination: { role: "dg", dirigeant: "n", effet: "2026-07-01" },
  depart: { dirigeant: "a", role: "president", motif: "demission", effet: "2026-07-01", dateLettre: "2026-06-01" },
  denomination: { nouvelle: "BETA CONSEIL", effet: "2026-07-01" },
  transfert_siege: { nouvelle: { line: "1 place Bellecour", zip: "69002", city: "Lyon", country: "France" }, effet: "2026-07-01", greffe: true, nouveauGreffe: "Lyon" },
  cession_titres: { cedant: "a", cessionnaire: "n", nombre: 100, prix: 5000, dateCession: "2026-07-01", agrement: true },
  capital: { sens: "aug_numeraire", montant: 5000, modalite: "titres", souscriptions: [{ partyId: "a", titres: 300 }, { partyId: "b", titres: 200 }] },
  dissolution: { effet: "2026-07-01", liquidateur: "a", siegeLiquidation: "au siège social" },
  cloture_liquidation: { dateComptes: "2026-12-31", resultatLiquidation: 2000, liquidateur: "a" },
  beneficiaires_effectifs: { liste: [{ partyId: "a", capitalPct: 60, votesPct: 60, nature: "detention_directe" }], date: "2026-07-01" },
  transformation: { nouvelleForme: "SARL", effet: "2026-07-01", nouveauDirigeant: "a", capitauxPropres: 20000 },
  constitution: { depositaire: "Banque Exemple", dateDepot: "2026-06-01", liberation: "100", premierExercice: "2027-12-31", actesFormation: [{ date: "2026-05-01", nature: "Ouverture d'un compte bancaire", montant: 0 }], lieuSignature: "Paris" },
};

describe("helpers", () => {
  it("écrit les montants en lettres", () => {
    expect(inWords(1000)).toBe("mille");
    expect(inWords(80)).toBe("quatre-vingts");
    expect(inWords(71)).toBe("soixante-et-onze");
    expect(inWords(200)).toBe("deux-cents");
    expect(inWords(1250)).toBe("mille-deux-cent-cinquante");
    expect(inWords(2000000)).toBe("deux-millions");
    expect(amountText(10000)).toMatch(/^dix-mille euros \(10\s000 €\)$/);
  });
});

describe("approbation des comptes", () => {
  it("réserve légale après imputation des pertes antérieures, plafonnée au dixième du capital", () => {
    const c = company("SAS");
    const af = affectation(c, sample.comptes);
    expect(af.reserve).toBeCloseTo(Math.min((50000 - 10000) * 0.05, 1000), 6);
    expect(af.toRan).toBeCloseTo(50000 - af.reserve - 20000, 6);
    expect(af.ok).toBe(true);
  });
  it("pas de réserve légale pour une société civile", () => {
    expect(affectation(company("SCI"), sample.comptes).reserve).toBe(0);
  });
});

describe("génération des actes", () => {
  const forms: LegalForm[] = ["SAS", "SASU", "SARL", "EURL", "SCI", "SC"];
  for (const form of forms) {
    it(`toutes les opérations applicables à une ${form} produisent des documents complets`, () => {
      for (const op of OPERATIONS.filter((o) => appliesTo(o, form))) {
        const c = company(form);
        const f = newFormality(op.family, [op.key], c);
        f.answers[op.key] = { ...f.answers[op.key], ...(sample[op.key] ?? {}) };
        f.decision.chairId = "a";
        const docs = buildDocuments(f);
        expect(docs.length, `${form} ${op.key}`).toBeGreaterThan(0);
        const text = JSON.stringify(docs);
        expect(/\bundefined\b|\bNaN\b/.test(text), `${form} ${op.key} contient une donnée non gérée`).toBe(false);
      }
    });
  }

  it("aucun repère à compléter quand les données sont renseignées", async () => {
    const { missingCount } = await import("./documents");
    const f = newFormality("courantes", ["comptes", "conventions"], company("SAS"));
    f.decision.form = "acte_unanime";
    Object.assign(f.answers.comptes, sample.comptes); Object.assign(f.answers.conventions, sample.conventions);
    f.answers._rapport = { activite: "Activité en croissance.", perspectives: "Poursuite du développement." };
    for (const d of buildDocuments(f)) expect(missingCount(d), d.key).toBe(0);
  });

  it("organe compétent selon la nature des opérations", () => {
    const sas = company("SAS");
    expect(organOf(newFormality("courantes", ["comptes"], sas))).toBe("associes_unanimes");
    const f = newFormality("courantes", ["comptes", "denomination"], sas); f.decision.form = "assemblee";
    expect(organOf(f)).toBe("agm");
    expect(organOf(newFormality("courantes", ["comptes"], company("SASU")))).toBe("associe_unique");
    expect(organOf(newFormality("courantes", ["etablissements"], sas))).toBe("president");
  });

  it("met à jour le dossier permanent", () => {
    const c = company("SAS");
    const f = newFormality("courantes", ["capital", "cession_titres", "nomination", "denomination"], c);
    Object.assign(f.answers.capital, sample.capital); Object.assign(f.answers.cession_titres, sample.cession_titres);
    Object.assign(f.answers.nomination, sample.nomination); Object.assign(f.answers.denomination, sample.denomination);
    const after = companyAfter(f);
    expect(after.capital).toBe(15000);
    expect(totalShares(after)).toBe(1500);
    expect(after.holdings.find((h) => h.partyId === "n")?.shares).toBe(100);
    expect(after.officers.some((o) => o.partyId === "n" && o.role === "dg")).toBe(true);
    expect(after.name).toBe("BETA CONSEIL");
    expect(after.history).toHaveLength(4);
  });

  it("assemblée générale : convocation, feuille de présence, rapport et statuts mis à jour", () => {
    const f = newFormality("courantes", ["comptes", "denomination"], company("SARL"));
    f.decision.form = "assemblee"; f.decision.chairId = "a";
    Object.assign(f.answers.comptes, sample.comptes); Object.assign(f.answers.denomination, sample.denomination);
    const keys = buildDocuments(f).map((d) => d.key);
    expect(keys).toEqual(expect.arrayContaining(["convocation", "pv", "feuille_presence", "rapport_dirigeant", "rapport_gestion", "statuts", "annonce_legale"]));
  });

  it("constitution : statuts, liste des souscripteurs, déclaration de non-condamnation, annonce", () => {
    const f = newFormality("constitution", ["constitution"], company("SAS"));
    Object.assign(f.answers.constitution, sample.constitution);
    const docs = buildDocuments(f);
    const keys = docs.map((d) => d.key);
    expect(keys).toEqual(expect.arrayContaining(["statuts", "liste_souscripteurs", "etat_actes", "dbe", "annonce_legale"]));
    expect(keys.some((k) => k.startsWith("non_condamnation_"))).toBe(true);
    const statuts = JSON.stringify(docs.find((d) => d.key === "statuts"));
    expect(statuts).toContain("Nomination du premier Président");
  });

  it("rend les actes en Word et en PDF avec les zones de signature", async () => {
    const f = newFormality("courantes", ["comptes"], company("SAS"));
    f.decision.form = "acte_unanime";
    Object.assign(f.answers.comptes, sample.comptes);
    const pv = buildDocuments(f).find((d) => d.key === "pv")!;
    const docx = await toDocx(pv);
    expect(docx.subarray(0, 2).toString()).toBe("PK");
    const { pdf, boxes } = await toPdf(pv);
    expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
    expect(boxes.map((b) => b.partyId).sort()).toEqual(["a", "b"]);
  });
});

import { equityFromTrialBalance } from "./pennylaneEquity";
import { mapRne, guPayload } from "./inpi";
import { verifyWebhook } from "./yousign";
import crypto from "node:crypto";

describe("intégrations juridiques", () => {
  it("balance Pennylane → données d'approbation des comptes", () => {
    const v = equityFromTrialBalance([
      { number: "101300", label: "Capital", debits: 0, credits: 10000 },
      { number: "106100", label: "Réserve légale", debits: 0, credits: 400 },
      { number: "110000", label: "RAN", debits: 0, credits: 2500 },
      { number: "706000", label: "Prestations", debits: 0, credits: 120000 },
      { number: "641000", label: "Salaires", debits: 90000, credits: 0 },
    ]);
    expect(v).toMatchObject({ capital: 10000, reserveLegale: 400, reportANouveau: 2500, resultat: 30000, chiffreAffaires: 120000, capitauxPropres: 42900 });
  });
  it("fiche RNE → dossier permanent", () => {
    const c = mapRne({ formality: { siren: "123456789", content: { personneMorale: {
      identite: { entreprise: { denomination: "ALPHA", formeJuridique: "5710" }, description: { objet: "Conseil", montantCapital: 5000, duree: 99, dateClotureExerciceSocial: "3112" } },
      adresseEntreprise: { adresse: { numVoie: "12", typeVoie: "RUE", voie: "DE LA PAIX", codePostal: "75002", commune: "PARIS" } },
      composition: { pouvoirs: [{ roleEntreprise: "73", individu: { descriptionPersonne: { nom: "MARTIN", prenoms: ["Paul"], genre: "1" } } }] },
    } } } });
    expect(c).toMatchObject({ siren: "123456789", name: "ALPHA", form: "SAS", capital: 5000, fiscalYearEnd: "31/12" });
    expect(c.address?.city).toBe("PARIS");
    expect(c.officers?.[0].role).toBe("president");
  });
  it("charge utile du guichet unique", () => {
    const p = guPayload("modification", { ...emptyCompany("ALPHA", "SAS"), siren: "123456789" }, { events: ["Transfert du siège"], dateEffet: "2026-12-01", comment: "" });
    expect(p.typeFormalite).toBe("M");
    expect(p.content.personneMorale.identite.entreprise.formeJuridique).toBe("5710");
  });
  it("webhook Yousign : vérification HMAC", () => {
    const body = '{"event_name":"signature_request.done"}';
    const sig = "sha256=" + crypto.createHmac("sha256", "s3cret").update(body).digest("hex");
    expect(verifyWebhook(body, sig, "s3cret")).toBe(true);
    expect(verifyWebhook(body, sig, "autre")).toBe(false);
    expect(verifyWebhook(body, null, "s3cret")).toBe(false);
  });
});
