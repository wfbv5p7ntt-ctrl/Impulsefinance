import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { fetchTrialBalance } from "@/lib/pennylane";
import { isDate } from "@/lib/pennylaneAccess";
import { dossierFor } from "@/lib/legalAccess";
import { equityFromTrialBalance } from "@/lib/legal/pennylaneEquity";

/** Données de l'approbation des comptes (résultat, CA, capitaux propres, réserves, report à nouveau) */
export async function POST(req: Request) {
  const { dossierId, periodStart, periodEnd } = await req.json();
  if (!isDate(periodStart) || !isDate(periodEnd)) return NextResponse.json({ error: "Dates d'exercice invalides" }, { status: 400 });
  const access = await dossierFor(dossierId);
  if ("error" in access) return access.error;
  const { data: secret } = await createServiceClient().from("dossier_secrets").select("pennylane_token").eq("dossier_id", access.dossier.id).maybeSingle();
  if (!secret) return NextResponse.json({ error: "Aucun jeton Pennylane pour ce dossier" }, { status: 400 });
  try {
    const rows = await fetchTrialBalance(secret.pennylane_token, periodStart, periodEnd);
    return NextResponse.json({ values: equityFromTrialBalance(rows) });
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Erreur Pennylane" }, { status: 502 });
  }
}
