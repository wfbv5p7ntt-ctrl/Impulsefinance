"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getOrgContext, canEdit } from "@/lib/org";
import { companyForConstitution, formalityTitle, newFormality, normalizeFormality } from "@/lib/legal/formality";
import { companyAfter, opsOf } from "@/lib/legal/documents";
import { normalizeCompany } from "@/lib/legal/helpers";
import type { Company, Formality, FormalityStatus, LegalForm } from "@/lib/legal/types";

/** Nouvelle formalité à partir du dossier permanent (ou d'une société à constituer) */
export async function createFormality(formData: FormData) {
  const ctx = await getOrgContext();
  if (!canEdit(ctx.role)) throw new Error("Droits insuffisants");
  const supabase = createClient();
  const family = String(formData.get("family") ?? "courantes") as Formality["family"];
  const operations = formData.getAll("operations").map(String);
  const mode = (String(formData.get("mode") ?? "complete") === "saisie" ? "saisie" : "complete") as Formality["mode"];
  let dossierId = String(formData.get("dossierId") ?? "");

  let company: Company;
  if (family === "constitution") {
    const name = String(formData.get("newName") ?? "").trim().toUpperCase();
    const form = String(formData.get("newForm") ?? "SAS") as LegalForm;
    if (!name) throw new Error("Dénomination de la société à constituer manquante");
    if (!dossierId) {
      const { data, error } = await supabase.from("dossiers").insert({ org_id: ctx.orgId, name }).select("id").single();
      if (error) throw new Error(error.message);
      dossierId = data.id;
    }
    company = companyForConstitution(name, form);
    if (!operations.includes("constitution")) operations.unshift("constitution");
  } else {
    const { data: d } = await supabase.from("dossiers").select("id, name, siren, legal").eq("id", dossierId).maybeSingle();
    if (!d) throw new Error("Dossier introuvable");
    company = normalizeCompany(d.legal, d.name);
    if (!company.siren && d.siren) company.siren = d.siren;
    if (family === "transformation" && !operations.includes("transformation")) operations.unshift("transformation");
    if (family === "refonte" && !operations.includes("refonte")) operations.unshift("refonte");
  }
  if (!operations.length) throw new Error("Choisissez au moins une opération");

  const f = newFormality(family, operations, company, mode);
  const { data, error } = await supabase
    .from("formalities")
    .insert({ org_id: ctx.orgId, dossier_id: dossierId, title: formalityTitle(f), data: f, decision_date: f.decision.date, created_by: ctx.userId })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  redirect(`/juridique/${data.id}`);
}

export async function saveFormality(id: string, title: string, raw: unknown, status?: FormalityStatus) {
  const f = normalizeFormality(raw);
  const { error } = await createClient()
    .from("formalities")
    .update({ title: title || formalityTitle(f), data: f, decision_date: f.decision.date || null, ...(status ? { status } : {}) })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

export async function setFormalityStatus(id: string, status: FormalityStatus) {
  const { error } = await createClient().from("formalities").update({ status }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/juridique");
  return { ok: true };
}

export async function deleteFormality(formData: FormData) {
  const id = String(formData.get("id"));
  const { error } = await createClient().from("formalities").delete().eq("id", id);
  if (error) throw new Error(error.message);
  redirect("/juridique");
}

export async function duplicateFormality(formData: FormData) {
  const ctx = await getOrgContext();
  const supabase = createClient();
  const { data: src } = await supabase.from("formalities").select("*").eq("id", String(formData.get("id"))).single();
  if (!src) throw new Error("Formalité introuvable");
  const f = normalizeFormality(src.data);
  f.signature = { ...f.signature, requestId: null, status: "aucune", signers: [], signedFiles: [] };
  f.depot = { inpiId: null, status: "a_preparer", log: [] };
  f.applied = false;
  const { data, error } = await supabase.from("formalities")
    .insert({ org_id: ctx.orgId, dossier_id: src.dossier_id, title: `${src.title} (copie)`, data: f, decision_date: src.decision_date, created_by: ctx.userId })
    .select("id").single();
  if (error) throw new Error(error.message);
  redirect(`/juridique/${data.id}`);
}

/**
 * Clôture : reporte les effets de la formalité dans le dossier permanent (chaînage) et l'historique.
 */
export async function applyFormality(id: string) {
  const supabase = createClient();
  const { data: row } = await supabase.from("formalities").select("id, dossier_id, data").eq("id", id).single();
  if (!row) return { ok: false, error: "Formalité introuvable" };
  const f = normalizeFormality(row.data);
  if (f.applied) return { ok: false, error: "Le dossier permanent a déjà été mis à jour" };
  const after = companyAfter(f);
  after.history = [...after.history, { date: f.decision.date, label: opsOf(f).map((o) => o.label).join(", "), formalityId: id }];
  const { error } = await supabase.from("dossiers").update({ legal: after, name: after.name, siren: after.siren || null }).eq("id", row.dossier_id);
  if (error) return { ok: false, error: error.message };
  f.applied = true;
  await supabase.from("formalities").update({ data: f, status: "cloture" }).eq("id", id);
  revalidatePath(`/dossiers/${row.dossier_id}/juridique`);
  return { ok: true, formality: f };
}

export async function saveDossierLegal(dossierId: string, raw: unknown) {
  const c = normalizeCompany(raw);
  const { error } = await createClient().from("dossiers").update({ legal: c, siren: c.siren || null }).eq("id", dossierId);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}

/** Identifiants Yousign et INPI du cabinet (administrateurs uniquement). Un champ vide conserve la valeur enregistrée. */
export async function saveIntegrations(formData: FormData) {
  const ctx = await getOrgContext();
  if (ctx.role !== "admin") throw new Error("Réservé aux administrateurs du cabinet");
  const v = (k: string) => String(formData.get(k) ?? "").trim();
  const patch: Record<string, string> = { org_id: ctx.orgId, updated_at: new Date().toISOString() };
  if (v("yousign_api_key")) patch.yousign_api_key = v("yousign_api_key");
  if (v("yousign_webhook_secret")) patch.yousign_webhook_secret = v("yousign_webhook_secret");
  if (v("inpi_login")) patch.inpi_login = v("inpi_login");
  if (v("inpi_password")) patch.inpi_password = v("inpi_password");
  patch.yousign_env = v("yousign_env") === "prod" ? "prod" : "sandbox";
  patch.inpi_env = v("inpi_env") === "prod" ? "prod" : "demo";
  // Rôle vérifié ci-dessus ; écriture par la clé service car la table n'est jamais lisible depuis le navigateur
  const { error } = await createServiceClient().from("org_secrets").upsert(patch);
  if (error) throw new Error(error.message);
  revalidatePath("/parametres");
}
