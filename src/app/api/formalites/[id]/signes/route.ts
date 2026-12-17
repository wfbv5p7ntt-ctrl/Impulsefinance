import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { formalityFor } from "@/lib/legalAccess";

/** Téléchargement des actes signés (stockage privé) */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const access = await formalityFor(params.id);
  if ("error" in access) return access.error;
  const file = access.f.signature.signedFiles[0];
  if (!file || !file.path.startsWith(`${access.orgId}/`)) return NextResponse.json({ error: "Aucun acte signé" }, { status: 404 });
  const { data, error } = await createServiceClient().storage.from("actes").createSignedUrl(file.path, 60);
  if (error || !data) return NextResponse.json({ error: error?.message ?? "Erreur" }, { status: 500 });
  return NextResponse.redirect(data.signedUrl);
}
