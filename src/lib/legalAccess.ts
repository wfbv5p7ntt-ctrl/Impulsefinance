import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { normalizeFormality } from "@/lib/legal/formality";
import type { Formality } from "@/lib/legal/types";
import type { InpiEnv } from "@/lib/legal/inpi";
import type { YousignEnv } from "@/lib/legal/yousign";

type Err = { error: NextResponse };
const err = (status: number, error: string): Err => ({ error: NextResponse.json({ error }, { status }) });

/** Rôle de l'utilisateur connecté dans un cabinet (null si non membre) */
async function roleIn(orgId: string): Promise<{ role: string | null; userId: string | null }> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { role: null, userId: null };
  const { data } = await supabase.from("memberships").select("role").eq("org_id", orgId).eq("user_id", auth.user.id).maybeSingle();
  return { role: data?.role ?? null, userId: auth.user.id };
}

/** Formalité lue au nom de l'utilisateur (RLS), avec contrôle des droits d'écriture si demandé */
export async function formalityFor(id: string, write = false): Promise<Err | { row: any; f: Formality; orgId: string; userId: string }> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return err(401, "Non connecté");
  const { data: row } = await supabase.from("formalities").select("*").eq("id", id).maybeSingle();
  if (!row) return err(404, "Formalité introuvable");
  if (write) {
    const { role } = await roleIn(row.org_id);
    if (!role || role === "lecture") return err(403, "Droits insuffisants");
  }
  return { row, f: normalizeFormality(row.data), orgId: row.org_id, userId: auth.user.id };
}

/** Dossier accessible en écriture */
export async function dossierFor(id: unknown): Promise<Err | { dossier: any }> {
  if (typeof id !== "string") return err(400, "Dossier manquant");
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return err(401, "Non connecté");
  const { data: dossier } = await supabase.from("dossiers").select("id, org_id, name, siren").eq("id", id).maybeSingle();
  if (!dossier) return err(404, "Dossier introuvable");
  const { role } = await roleIn(dossier.org_id);
  if (!role || role === "lecture") return err(403, "Droits insuffisants");
  return { dossier };
}

export interface OrgSecrets {
  yousign?: { key: string; env: YousignEnv; webhookSecret: string | null };
  inpi?: { login: string; password: string; env: InpiEnv };
}

/** Identifiants des services externes — lus uniquement côté serveur avec la clé service */
export async function orgSecrets(orgId: string): Promise<OrgSecrets> {
  const { data } = await createServiceClient().from("org_secrets").select("*").eq("org_id", orgId).maybeSingle();
  if (!data) return {};
  return {
    yousign: data.yousign_api_key ? { key: data.yousign_api_key, env: data.yousign_env === "prod" ? "prod" : "sandbox", webhookSecret: data.yousign_webhook_secret } : undefined,
    inpi: data.inpi_login && data.inpi_password ? { login: data.inpi_login, password: data.inpi_password, env: data.inpi_env === "prod" ? "prod" : "demo" } : undefined,
  };
}

/** Enregistre la formalité (clé service, après contrôle des droits par l'appelant) */
export async function storeFormality(id: string, f: Formality, extra: Record<string, unknown> = {}) {
  const { error } = await createServiceClient().from("formalities").update({ data: f, ...extra }).eq("id", id);
  if (error) throw new Error(error.message);
}
