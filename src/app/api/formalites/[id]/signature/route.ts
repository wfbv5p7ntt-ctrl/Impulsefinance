import { NextResponse } from "next/server";
import { formalityFor, orgSecrets, storeFormality } from "@/lib/legalAccess";
import { buildDocuments } from "@/lib/legal/documents";
import { toPdf } from "@/lib/legal/render";
import { Yousign } from "@/lib/legal/yousign";
import { partyOf } from "@/lib/legal/helpers";

export const runtime = "nodejs";

interface SignerInput { partyId: string; firstName: string; lastName: string; email: string; phone: string }

/**
 * Envoi en signature électronique Yousign des actes qui portent des signatures.
 * Chaque signataire signe dans les cadres qui lui sont réservés ; les autres pièces restent à signer à la main.
 */
export async function POST(req: Request, { params }: { params: { id: string } }) {
  const access = await formalityFor(params.id, true);
  if ("error" in access) return access.error;
  const { f, orgId } = access;
  const secrets = await orgSecrets(orgId);
  if (!secrets.yousign) return NextResponse.json({ error: "Yousign n'est pas configuré (Paramètres › Intégrations)" }, { status: 400 });
  if (f.signature.requestId && f.signature.status === "en_cours") return NextResponse.json({ error: "Une demande de signature est déjà en cours" }, { status: 409 });

  const body = await req.json();
  const signers: SignerInput[] = (body.signers ?? []).filter((s: SignerInput) => s.email && s.partyId);
  const only: string[] | undefined = body.documents;
  if (!signers.length) return NextResponse.json({ error: "Aucun signataire avec une adresse e-mail" }, { status: 400 });

  const docs = buildDocuments(f).filter((d) => d.sign && (!only || only.includes(d.key)));
  if (!docs.length) return NextResponse.json({ error: "Aucun document à signer" }, { status: 400 });

  const ys = new Yousign(secrets.yousign.key, secrets.yousign.env);
  try {
    const request = await ys.createRequest(`${f.company.name} — ${new Date(f.decision.date).toLocaleDateString("fr-FR")}`, params.id);
    const fieldsBySigner = new Map<string, { document_id: string; page: number; x: number; y: number }[]>();
    for (const d of docs) {
      const { pdf, boxes } = await toPdf(d);
      const uploaded = await ys.addDocument(request.id, `${d.title}.pdf`, pdf);
      for (const b of boxes) {
        if (!b.partyId) continue;
        const list = fieldsBySigner.get(b.partyId) ?? [];
        list.push({ document_id: uploaded.id, page: b.page, x: Math.round(b.x), y: Math.round(b.y) });
        fieldsBySigner.set(b.partyId, list);
      }
    }
    const recorded: typeof f.signature.signers = [];
    for (const s of signers) {
      const fields = fieldsBySigner.get(s.partyId);
      if (!fields?.length) continue;
      const p = partyOf(f.company, s.partyId);
      const phone = s.phone?.replace(/\s/g, "");
      await ys.addSigner(request.id, {
        first_name: s.firstName || (p?.kind === "pp" ? p.firstName : p?.kind === "pm" ? p.repFirstName : "") || "—",
        last_name: s.lastName || (p?.kind === "pp" ? p.lastName : p?.kind === "pm" ? p.repLastName : "") || "—",
        email: s.email,
        phone_number: phone && /^\+\d{8,15}$/.test(phone) ? phone : undefined,
      }, fields);
      recorded.push({ partyId: s.partyId, email: s.email, phone: s.phone ?? "", status: "en_attente" });
    }
    if (!recorded.length) return NextResponse.json({ error: "Aucun signataire n'a de cadre de signature dans ces documents" }, { status: 400 });
    await ys.activate(request.id);
    f.signature = { ...f.signature, requestId: request.id, status: "en_cours", signers: recorded };
    await storeFormality(params.id, f, { status: "signature", yousign_request_id: request.id });
    return NextResponse.json({ ok: true, requestId: request.id, signature: f.signature });
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Erreur Yousign" }, { status: 502 });
  }
}

/** Actualise l'état de la demande auprès de Yousign */
export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const access = await formalityFor(params.id);
  if ("error" in access) return access.error;
  const { f, orgId } = access;
  if (!f.signature.requestId) return NextResponse.json({ signature: f.signature });
  const secrets = await orgSecrets(orgId);
  if (!secrets.yousign) return NextResponse.json({ signature: f.signature });
  try {
    const r = await new Yousign(secrets.yousign.key, secrets.yousign.env).get(f.signature.requestId);
    const map: Record<string, typeof f.signature.status> = { ongoing: "en_cours", done: "signee", declined: "refusee", expired: "expiree", draft: "brouillon", approval: "en_cours" };
    return NextResponse.json({ signature: { ...f.signature, status: map[r.status] ?? f.signature.status }, remote: r.status });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 502 });
  }
}
