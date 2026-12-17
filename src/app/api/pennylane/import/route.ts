import { NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { fetchTrialBalance, mapTrialBalance } from "@/lib/pennylane";

const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

export async function POST(req: Request) {
  const { projectId, periodStart, periodEnd } = await req.json();
  if (!isDate(periodStart) || !isDate(periodEnd)) {
    return NextResponse.json({ error: "Dates invalides" }, { status: 400 });
  }

  // Lecture au nom de l'utilisateur : la RLS garantit qu'il appartient au cabinet du projet.
  const supabase = createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return NextResponse.json({ error: "Non connecté" }, { status: 401 });
  const { data: project } = await supabase.from("projects").select("org_id, dossier_id").eq("id", projectId).maybeSingle();
  if (!project) return NextResponse.json({ error: "Projet introuvable" }, { status: 404 });
  const { data: member } = await supabase
    .from("memberships")
    .select("role")
    .eq("org_id", project.org_id)
    .eq("user_id", auth.user.id)
    .maybeSingle();
  if (!member || member.role === "lecture") return NextResponse.json({ error: "Droits insuffisants" }, { status: 403 });

  const { data: secret } = await createServiceClient()
    .from("dossier_secrets")
    .select("pennylane_token")
    .eq("dossier_id", project.dossier_id)
    .maybeSingle();
  if (!secret) return NextResponse.json({ error: "Aucun jeton Pennylane pour ce dossier" }, { status: 400 });

  try {
    const rows = await fetchTrialBalance(secret.pennylane_token, periodStart, periodEnd);
    return NextResponse.json(mapTrialBalance(rows));
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Erreur Pennylane" }, { status: 502 });
  }
}
