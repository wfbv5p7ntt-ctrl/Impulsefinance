import type { Company, Formality, LegalForm } from "./types";
import { emptyCompany, normalizeCompany } from "./helpers";
import { OPERATIONS, opOf, type Field } from "./operations";

function defaults(fields: Field[]): Record<string, any> {
  const o: Record<string, any> = {};
  for (const f of fields) if (f.def !== undefined) o[f.key] = f.def; else if (f.type === "list") o[f.key] = [];
  return o;
}

export function newFormality(family: Formality["family"], operations: string[], company: Company, mode: Formality["mode"] = "complete"): Formality {
  const answers: Formality["answers"] = {};
  for (const k of operations) { const op = opOf(k); if (op) answers[k] = defaults(op.fields(company)); }
  const today = new Date().toISOString().slice(0, 10);
  const holders = [...new Set(company.holdings.map((h) => h.partyId))];
  return {
    version: 1, family, operations, mode, answers,
    decision: {
      date: today, time: "10:00", place: "", form: holders.length > 1 ? "acte_unanime" : "assemblee",
      chairId: company.officers[0]?.partyId ?? holders[0] ?? "", secretary: "",
      attendance: holders.map((id) => ({ partyId: id, status: "present", proxyName: "" })), votes: {}, convocationDate: today, auditorCalled: true,
    },
    company: JSON.parse(JSON.stringify(company)),
    overrides: {},
    signature: { plannedDate: today, requestId: null, status: "aucune", signers: [], signedFiles: [] },
    depot: { inpiId: null, status: "a_preparer", log: [] },
    applied: false,
  };
}

export function normalizeFormality(raw: unknown): Formality {
  const s = (raw ?? {}) as Partial<Formality>;
  const company = normalizeCompany(s.company);
  const base = newFormality(s.family ?? "courantes", s.operations ?? [], company, s.mode);
  return {
    ...base, ...s, company,
    answers: { ...base.answers, ...(s.answers ?? {}) },
    decision: { ...base.decision, ...(s.decision ?? {}) },
    overrides: s.overrides ?? {},
    signature: { ...base.signature, ...(s.signature ?? {}) },
    depot: { ...base.depot, ...(s.depot ?? {}) },
  };
}

/** Intitulé d'une formalité dans la liste */
export function formalityTitle(f: Pick<Formality, "family" | "operations" | "company">): string {
  if (f.family === "constitution") return `Constitution d'une ${f.company.form === "SC" ? "société civile" : f.company.form}`;
  if (f.family === "transformation") return `Transformation de la ${f.company.form}`;
  if (f.family === "refonte") return "Refonte et mise à jour des statuts";
  const groups = [...new Set(f.operations.map((k) => OPERATIONS.find((o) => o.key === k)?.group).filter(Boolean))];
  return groups.join(" · ") || "Formalité";
}

export function companyForConstitution(name: string, form: LegalForm): Company {
  return emptyCompany(name, form);
}
