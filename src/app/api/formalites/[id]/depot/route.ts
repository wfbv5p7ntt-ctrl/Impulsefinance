import { NextResponse } from "next/server";
import { formalityFor, orgSecrets, storeFormality } from "@/lib/legalAccess";
import { companyAfter, opsOf } from "@/lib/legal/documents";
import { guCreate, guLogin, guPayload, guichetUrl } from "@/lib/legal/inpi";

export const runtime = "nodejs";

/**
 * Crée la formalité en brouillon sur le guichet unique de l'INPI (API mandataire).
 * Le dépôt définitif (pièces, paiement, validation) se termine sur le guichet unique.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const access = await formalityFor(params.id, true);
  if ("error" in access) return access.error;
  const { f, orgId } = access;
  const secrets = await orgSecrets(orgId);
  if (!secrets.inpi) return NextResponse.json({ error: "Les identifiants INPI ne sont pas configurés (Paramètres › Intégrations)" }, { status: 400 });
  const { comment } = await req.json().catch(() => ({ comment: "" }));
  const kinds = [...new Set(opsOf(f).map((o) => o.registry).filter(Boolean))] as NonNullable<ReturnType<typeof opsOf>[number]["registry"]>[];
  if (!kinds.length) return NextResponse.json({ error: "Aucune formalité au registre pour ces opérations" }, { status: 400 });
  const kind = kinds.includes("creation") ? "creation" : kinds.includes("cessation") ? "cessation" : kinds.includes("modification") ? "modification" : kinds[0];
  const payload = guPayload(kind, companyAfter(f), { events: opsOf(f).map((o) => o.label), dateEffet: f.decision.date, comment: comment ?? "" });
  const log = (message: string) => f.depot.log.push({ at: new Date().toISOString(), message });
  try {
    const token = await guLogin(secrets.inpi.env, secrets.inpi.login, secrets.inpi.password);
    const { id } = await guCreate(secrets.inpi.env, token, payload);
    f.depot.inpiId = id || null;
    f.depot.status = "brouillon_inpi";
    log(`Brouillon créé sur le guichet unique (${secrets.inpi.env === "prod" ? "production" : "démonstration"})${id ? ` — n° ${id}` : ""}`);
    await storeFormality(params.id, f, { status: "depot" });
    return NextResponse.json({ ok: true, depot: f.depot, url: guichetUrl(secrets.inpi.env) });
  } catch (e: any) {
    log(`Échec : ${e.message}`);
    await storeFormality(params.id, f);
    return NextResponse.json({ error: e.message, depot: f.depot }, { status: 502 });
  }
}
