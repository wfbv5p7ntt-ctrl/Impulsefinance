import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { orgSecrets } from "@/lib/legalAccess";
import { normalizeFormality } from "@/lib/legal/formality";
import { Yousign, verifyWebhook } from "@/lib/legal/yousign";

export const runtime = "nodejs";

/**
 * Webhook Yousign (à déclarer dans Yousign : https://<site>/api/yousign/webhook).
 * La signature HMAC est vérifiée avec le secret du cabinet à qui appartient la demande.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  let event: any;
  try { event = JSON.parse(raw); } catch { return NextResponse.json({ error: "JSON invalide" }, { status: 400 }); }
  const requestId: string | undefined = event?.data?.signature_request?.id;
  if (!requestId) return NextResponse.json({ ok: true });

  const admin = createServiceClient();
  const { data: row } = await admin.from("formalities").select("id, org_id, data").eq("yousign_request_id", requestId).maybeSingle();
  if (!row) return NextResponse.json({ ok: true });
  const secrets = await orgSecrets(row.org_id);
  if (!secrets.yousign?.webhookSecret || !verifyWebhook(raw, req.headers.get("x-yousign-signature-256"), secrets.yousign.webhookSecret)) {
    return NextResponse.json({ error: "Signature invalide" }, { status: 401 });
  }

  const f = normalizeFormality(row.data);
  const name: string = event.event_name ?? "";
  const signerEmail: string | undefined = event?.data?.signer?.info?.email;
  if (name === "signer.done" && signerEmail) f.signature.signers = f.signature.signers.map((s) => (s.email === signerEmail ? { ...s, status: "signe" } : s));
  if (name === "signature_request.declined") f.signature.status = "refusee";
  if (name === "signature_request.expired") f.signature.status = "expiree";
  const extra: Record<string, unknown> = {};
  if (name === "signature_request.done") {
    const ys = new Yousign(secrets.yousign.key, secrets.yousign.env);
    const { data, contentType } = await ys.downloadSigned(requestId);
    const ext = contentType.includes("zip") ? "zip" : "pdf";
    const path = `${row.org_id}/${row.id}/actes_signes_${requestId}.${ext}`;
    const up = await admin.storage.from("actes").upload(path, data, { contentType, upsert: true });
    if (up.error) return NextResponse.json({ error: up.error.message }, { status: 500 });
    f.signature.status = "signee";
    f.signature.signers = f.signature.signers.map((s) => ({ ...s, status: "signe" }));
    f.signature.signedFiles = [{ name: `Actes signés.${ext}`, path }];
    extra.status = "signe";
    extra.signature_date = new Date().toISOString().slice(0, 10);
  }
  await admin.from("formalities").update({ data: f, ...extra }).eq("id", row.id);
  return NextResponse.json({ ok: true });
}
