"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { getOrgContext, ORG_COOKIE, canEdit, type Role } from "@/lib/org";
import { emptyForecast } from "@/lib/forecast/defaults";
import { emptyValuation } from "@/lib/valuation/defaults";
import { emptyReporting } from "@/lib/reporting/defaults";

const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export async function switchOrg(formData: FormData) {
  const id = String(formData.get("orgId") ?? "");
  cookies().set(ORG_COOKIE, id, { path: "/", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  redirect("/");
}

export async function signOut() {
  await createClient().auth.signOut();
  redirect("/connexion");
}

// ---------------------------------------------------------------- Dossiers

export async function createDossier(formData: FormData) {
  const ctx = await getOrgContext();
  if (!canEdit(ctx.role)) throw new Error("Droits insuffisants");
  const name = String(formData.get("name") ?? "").trim();
  if (!name) return;
  const siren = String(formData.get("siren") ?? "").replace(/\s/g, "") || null;
  const { data, error } = await createClient()
    .from("dossiers")
    .insert({ org_id: ctx.orgId, name: name.toUpperCase(), siren })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  redirect(`/dossiers/${data.id}`);
}

export async function deleteDossier(formData: FormData) {
  const id = String(formData.get("id"));
  const { error } = await createClient().from("dossiers").delete().eq("id", id);
  if (error) throw new Error(error.message);
  redirect("/");
}

export async function savePennylaneToken(formData: FormData) {
  const dossierId = String(formData.get("dossierId"));
  const token = String(formData.get("token") ?? "").trim();
  const supabase = createClient();
  if (!token) return;
  const { error } = await supabase
    .from("dossier_secrets")
    .upsert({ dossier_id: dossierId, pennylane_token: token, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
  await supabase.from("dossiers").update({ pennylane_enabled: true }).eq("id", dossierId);
  revalidatePath(`/dossiers/${dossierId}`);
}

// ---------------------------------------------------------------- Projets

export async function createProject(formData: FormData) {
  const ctx = await getOrgContext();
  const dossierId = String(formData.get("dossierId"));
  const type = String(formData.get("type") ?? "previsionnel");
  const supabase = createClient();
  const { data: dossier } = await supabase.from("dossiers").select("name").eq("id", dossierId).single();
  const name = String(formData.get("name") ?? "").trim() || "Prévisionnel";
  const data =
    type === "previsionnel" ? emptyForecast(dossier?.name ?? "")
    : type === "valorisation" ? emptyValuation(dossier?.name ?? "")
    : emptyReporting(dossier?.name ?? "", (String(formData.get("format") ?? "reporting") as any), (String(formData.get("sector") ?? "general") as any));
  const { data: created, error } = await supabase
    .from("projects")
    .insert({ org_id: ctx.orgId, dossier_id: dossierId, type, name, data, created_by: ctx.userId })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  redirect(`/projets/${created.id}`);
}

export async function duplicateProject(formData: FormData) {
  const id = String(formData.get("id"));
  const supabase = createClient();
  const { data: p } = await supabase.from("projects").select("*").eq("id", id).single();
  if (!p) return;
  const { data: auth } = await supabase.auth.getUser();
  const { data: created, error } = await supabase
    .from("projects")
    .insert({ org_id: p.org_id, dossier_id: p.dossier_id, type: p.type, name: `${p.name} (copie)`, data: p.data, created_by: auth.user?.id })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  redirect(`/projets/${created.id}`);
}

export async function deleteProject(formData: FormData) {
  const id = String(formData.get("id"));
  const dossierId = String(formData.get("dossierId"));
  const { error } = await createClient().from("projects").delete().eq("id", id);
  if (error) throw new Error(error.message);
  redirect(`/dossiers/${dossierId}`);
}

/** Sauvegarde automatique depuis l'éditeur (appel client). */
export async function saveProject(id: string, name: string, data: unknown) {
  const { error } = await createClient().from("projects").update({ name, data }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  return { ok: true, savedAt: new Date().toISOString() };
}

// ---------------------------------------------------------------- Membres & cabinets

async function findOrInviteUser(email: string, redirectPath: string) {
  const admin = createServiceClient();
  const { data: existing } = await admin.from("profiles").select("id").ilike("email", email).maybeSingle();
  if (existing) return existing.id as string;
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: `${siteUrl()}${redirectPath}`,
  });
  if (error) throw new Error(error.message);
  return data.user.id;
}

export async function inviteMember(formData: FormData) {
  const ctx = await getOrgContext();
  if (ctx.role !== "admin") throw new Error("Seuls les administrateurs du cabinet peuvent inviter.");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const role = String(formData.get("role") ?? "collaborateur") as Role;
  if (!email.includes("@")) return;
  const userId = await findOrInviteUser(email, "/compte");
  const { error } = await createServiceClient()
    .from("memberships")
    .upsert({ org_id: ctx.orgId, user_id: userId, role });
  if (error) throw new Error(error.message);
  revalidatePath("/parametres");
}

export async function updateMemberRole(formData: FormData) {
  const ctx = await getOrgContext();
  const userId = String(formData.get("userId"));
  const role = String(formData.get("role")) as Role;
  if (userId === ctx.userId) return; // évite de se retirer ses propres droits
  const { error } = await createClient().from("memberships").update({ role }).eq("org_id", ctx.orgId).eq("user_id", userId);
  if (error) throw new Error(error.message);
  revalidatePath("/parametres");
}

export async function removeMember(formData: FormData) {
  const ctx = await getOrgContext();
  const userId = String(formData.get("userId"));
  if (userId === ctx.userId) return;
  const { error } = await createClient().from("memberships").delete().eq("org_id", ctx.orgId).eq("user_id", userId);
  if (error) throw new Error(error.message);
  revalidatePath("/parametres");
}

/** Ouvre un espace privé et étanche à un cabinet confrère, avec son administrateur. */
export async function createPartnerFirm(formData: FormData) {
  const ctx = await getOrgContext();
  if (!ctx.isPlatformAdmin) throw new Error("Réservé aux administrateurs Impulse Finance.");
  const name = String(formData.get("name") ?? "").trim().toUpperCase();
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  if (!name || !email.includes("@")) return;
  const admin = createServiceClient();
  const { data: org, error } = await admin.from("organizations").insert({ name }).select("id").single();
  if (error) throw new Error(error.message);
  const userId = await findOrInviteUser(email, "/compte");
  const { error: e2 } = await admin.from("memberships").insert({ org_id: org.id, user_id: userId, role: "admin" });
  if (e2) throw new Error(e2.message);
  revalidatePath("/parametres");
}

export async function updateProfile(formData: FormData) {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/connexion");
  const fullName = String(formData.get("fullName") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (fullName) await supabase.from("profiles").update({ full_name: fullName }).eq("id", auth.user.id);
  if (password) {
    if (password.length < 10) redirect("/compte?erreur=Mot+de+passe+trop+court+(10+caract%C3%A8res+minimum)");
    const { error } = await supabase.auth.updateUser({ password });
    if (error) redirect(`/compte?erreur=${encodeURIComponent(error.message)}`);
  }
  redirect("/compte?ok=1");
}

// ---------------------------------------------------------------- Charte du cabinet

export async function saveBranding(branding: Record<string, unknown>) {
  const ctx = await getOrgContext();
  if (ctx.role !== "admin") return { ok: false, error: "Réservé aux administrateurs du cabinet" };
  const logo = branding.logo;
  if (typeof logo === "string" && logo.length > 600_000) return { ok: false, error: "Logo trop lourd (600 Ko maximum)" };
  const { error } = await createClient().from("organizations").update({ branding }).eq("id", ctx.orgId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/parametres");
  return { ok: true };
}
