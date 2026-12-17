/**
 * INPI — Registre national des entreprises (lecture) et guichet unique (dépôt de formalités, API mandataire).
 * Authentification par identifiant / mot de passe du compte e-procédures de l'INPI.
 */
import type { Address, Company, LegalForm, Party } from "./types";
import { emptyAddress, uidL } from "./helpers";

export type InpiEnv = "demo" | "prod";

const RNE = { prod: "https://registre-national-entreprises.inpi.fr", demo: "https://registre-national-entreprises-pprod.inpi.fr" };
const GU = { prod: "https://guichet-unique.inpi.fr", demo: "https://guichet-unique-demo.inpi.fr" };

async function post(url: string, body: unknown, token?: string) {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body), cache: "no-store" });
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* réponse non JSON */ }
  if (!res.ok) throw new Error(`INPI ${res.status} : ${(json?.message ?? json?.detail ?? text).toString().slice(0, 300)}`);
  return json;
}

export async function rneLogin(env: InpiEnv, username: string, password: string): Promise<string> {
  const j = await post(`${RNE[env]}/api/sso/login`, { username, password });
  if (!j?.token) throw new Error("INPI : jeton absent de la réponse");
  return j.token;
}

export async function rneCompany(env: InpiEnv, token: string, siren: string): Promise<any> {
  const res = await fetch(`${RNE[env]}/api/companies/${siren.replace(/\s/g, "")}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, cache: "no-store" });
  if (!res.ok) throw new Error(`INPI ${res.status} : entreprise introuvable ou accès refusé`);
  return res.json();
}

const FORM_CODES: Record<string, LegalForm> = { "5710": "SAS", "5720": "SASU", "5499": "SARL", "5498": "EURL", "6540": "SCI", "6599": "SC" };

function addr(a: any): Address {
  if (!a) return emptyAddress();
  const line = [a.numVoie, a.indiceRepetition, a.typeVoie, a.voie].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  return { line: [line, a.complementLocalisation].filter(Boolean).join(", "), zip: a.codePostal ?? "", city: a.commune ?? "", country: a.pays && a.pays !== "FRANCE" ? a.pays : "France" };
}

const iso = (d: any) => (typeof d === "string" ? d.slice(0, 10) : "");

/**
 * Convertit la fiche RNE (format JSON « formality ») en données du dossier permanent.
 * Lecture défensive : les rubriques absentes sont ignorées.
 */
export function mapRne(raw: any): Partial<Company> {
  const content = raw?.formality?.content ?? raw?.content ?? {};
  const pm = content.personneMorale ?? {};
  const ident = pm.identite ?? {};
  const ent = ident.entreprise ?? {};
  const desc = ident.description ?? {};
  const out: Partial<Company> = {};
  const siren = raw?.formality?.siren ?? raw?.siren ?? ent.siren;
  if (siren) out.siren = String(siren);
  if (ent.denomination) out.name = ent.denomination;
  if (desc.sigle) out.acronym = desc.sigle;
  const fj = String(ent.formeJuridique ?? content.natureCreation?.formeJuridique ?? "");
  if (FORM_CODES[fj]) out.form = FORM_CODES[fj];
  if (ent.dateImmat) out.immatDate = iso(ent.dateImmat);
  if (desc.objet) out.purpose = desc.objet;
  if (desc.duree) out.duration = Number(desc.duree) || 99;
  if (desc.montantCapital !== undefined) out.capital = Number(desc.montantCapital) || 0;
  if (desc.capitalVariable !== undefined) out.variableCapital = !!desc.capitalVariable;
  if (desc.dateClotureExerciceSocial) out.fiscalYearEnd = String(desc.dateClotureExerciceSocial).replace(/^(\d{2})(\d{2})$/, "$1/$2");
  const adr = pm.adresseEntreprise?.adresse;
  if (adr) out.address = addr(adr);
  const ape = pm.etablissementPrincipal?.descriptionEtablissement?.codeApe ?? ent.codeApe;
  if (ape) out.ape = ape;

  // Dirigeants (pouvoirs)
  const parties: Party[] = [];
  const officers: Company["officers"] = [];
  for (const p of pm.composition?.pouvoirs ?? []) {
    const role = String(p.roleEntreprise ?? "");
    const ind = p.individu?.descriptionPersonne;
    const ent2 = p.entreprise;
    const id = uidL();
    if (ind) {
      parties.push({
        kind: "pp", id, civility: ind.genre === "2" ? "Mme" : "M.", firstName: (ind.prenoms ?? []).join(" "), lastName: ind.nom ?? ind.nomUsage ?? "",
        birthDate: iso(ind.dateDeNaissance), birthPlace: ind.lieuDeNaissance ?? "", nationality: ind.nationalite ?? "française",
        address: addr(p.individu?.adresseDomicile), email: "", phone: "", fatherName: "", motherName: "",
      });
    } else if (ent2) {
      parties.push({ kind: "pm", id, name: ent2.denomination ?? "", form: ent2.formeJuridique ?? "", capital: 0, address: addr(p.adresseEntreprise), rcsCity: "", siren: ent2.siren ?? "", repCivility: "M.", repFirstName: "", repLastName: "", repQuality: "", email: "", phone: "" });
    } else continue;
    // Codes de rôle usuels du RNE : 73 Président, 30 Gérant, 51 Directeur général, 53 DG délégué, 71 Commissaire aux comptes
    const r = role === "73" ? "president" : role === "30" ? "gerant" : role === "51" ? "dg" : role === "53" ? "dgd" : null;
    if (r) officers.push({ id: uidL(), partyId: id, role: r, since: iso(p.dateEffetRoleDeclarant ?? p.dateDebut), duration: "", remuneration: "" });
  }
  if (parties.length) { out.parties = parties; out.officers = officers; }
  return out;
}

// ------------------------------------------------------------------ Guichet unique (API mandataire)

export async function guLogin(env: InpiEnv, username: string, password: string): Promise<string> {
  const j = await post(`${GU[env]}/api/user/login/sso`, { username, password });
  const token = j?.token ?? j?.access_token;
  if (!token) throw new Error("Guichet unique : jeton absent de la réponse");
  return token;
}

/**
 * Prépare la formalité au format du guichet unique.
 * La structure suit le contrat d'interface « API mandataire » de l'INPI ; elle doit être validée
 * sur l'environnement de démonstration avant toute utilisation en production.
 */
export function guPayload(kind: "creation" | "modification" | "cessation" | "depot_comptes" | "depot_actes", c: Company, opts: { events: string[]; dateEffet: string; comment: string }) {
  const typeFormalite = { creation: "C", modification: "M", cessation: "R", depot_comptes: "D", depot_actes: "A" }[kind];
  return {
    companyType: "M",
    companyName: c.name,
    siren: c.siren || undefined,
    typeFormalite,
    diffusionINSEE: "O",
    content: {
      natureCreation: kind === "creation" ? { formeJuridique: { SAS: "5710", SASU: "5720", SARL: "5499", EURL: "5498", SCI: "6540", SC: "6599" }[c.form], societeEtrangere: false } : undefined,
      personneMorale: {
        identite: {
          entreprise: { siren: c.siren || undefined, denomination: c.name, formeJuridique: { SAS: "5710", SASU: "5720", SARL: "5499", EURL: "5498", SCI: "6540", SC: "6599" }[c.form] },
          description: { objet: c.purpose, duree: c.duration, montantCapital: c.capital, deviseCapital: "EUR", dateClotureExerciceSocial: c.fiscalYearEnd.replace("/", "") },
        },
        adresseEntreprise: { adresse: { voie: c.address.line, codePostal: c.address.zip, commune: c.address.city, pays: "FRANCE" } },
      },
      evenements: opts.events,
      dateEffet: opts.dateEffet,
      observations: opts.comment,
    },
  };
}

export async function guCreate(env: InpiEnv, token: string, payload: unknown): Promise<{ id: string; raw: any }> {
  const j = await post(`${GU[env]}/api/formalities`, payload, token);
  return { id: String(j?.id ?? j?.formalityId ?? ""), raw: j };
}

export const guichetUrl = (env: InpiEnv) => (env === "prod" ? "https://procedures.inpi.fr" : GU.demo);
