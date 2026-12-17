import { NextResponse } from "next/server";
import { dossierFor, orgSecrets } from "@/lib/legalAccess";
import { mapRne, rneCompany, rneLogin } from "@/lib/legal/inpi";

export const runtime = "nodejs";

/** Données de la société au registre national des entreprises (RNE) */
export async function POST(req: Request) {
  const { dossierId, siren } = await req.json();
  const access = await dossierFor(dossierId);
  if ("error" in access) return access.error;
  const s = String(siren ?? access.dossier.siren ?? "").replace(/\s/g, "");
  if (!/^\d{9}$/.test(s)) return NextResponse.json({ error: "SIREN invalide (9 chiffres)" }, { status: 400 });
  const secrets = await orgSecrets(access.dossier.org_id);
  if (!secrets.inpi) return NextResponse.json({ error: "Les identifiants INPI ne sont pas configurés (Paramètres › Intégrations)" }, { status: 400 });
  try {
    const token = await rneLogin(secrets.inpi.env, secrets.inpi.login, secrets.inpi.password);
    const raw = await rneCompany(secrets.inpi.env, token, s);
    return NextResponse.json({ company: mapRne(raw) });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 502 });
  }
}
