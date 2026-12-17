import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

export const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

/** Jeton Pennylane du dossier du projet, si l'utilisateur peut modifier ce projet. */
export async function pennylaneTokenFor(projectId: unknown): Promise<{ token: string } | { error: NextResponse }> {
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: NextResponse.json({ error: "Non connecté" }, { status: 401 }) };
  if (typeof projectId !== "string") return { error: NextResponse.json({ error: "Projet manquant" }, { status: 400 }) };
  // Lecture au nom de l'utilisateur : la RLS garantit qu'il appartient au cabinet du projet.
  const { data: project } = await supabase.from("projects").select("org_id, dossier_id").eq("id", projectId).maybeSingle();
  if (!project) return { error: NextResponse.json({ error: "Projet introuvable" }, { status: 404 }) };
  const { data: member } = await supabase
    .from("memberships").select("role").eq("org_id", project.org_id).eq("user_id", auth.user.id).maybeSingle();
  if (!member || member.role === "lecture") return { error: NextResponse.json({ error: "Droits insuffisants" }, { status: 403 }) };
  const { data: secret } = await createServiceClient()
    .from("dossier_secrets").select("pennylane_token").eq("dossier_id", project.dossier_id).maybeSingle();
  if (!secret) return { error: NextResponse.json({ error: "Aucun jeton Pennylane pour ce dossier" }, { status: 400 }) };
  return { token: secret.pennylane_token };
}
