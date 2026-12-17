/**
 * Yousign API v3 : demande de signature (brouillon → documents → signataires avec champs → activation),
 * vérification des webhooks et téléchargement des documents signés.
 */
import crypto from "node:crypto";

export type YousignEnv = "sandbox" | "prod";
const BASE = { sandbox: "https://api-sandbox.yousign.app/v3", prod: "https://api.yousign.app/v3" };

export class Yousign {
  constructor(private key: string, private env: YousignEnv) {}

  private async req(path: string, init: RequestInit = {}) {
    const res = await fetch(`${BASE[this.env]}${path}`, { ...init, headers: { Authorization: `Bearer ${this.key}`, ...(init.headers ?? {}) }, cache: "no-store" });
    if (!res.ok) throw new Error(`Yousign ${res.status} : ${(await res.text()).slice(0, 300)}`);
    return res;
  }

  async createRequest(name: string, externalId: string) {
    const r = await this.req("/signature_requests", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, delivery_mode: "email", timezone: "Europe/Paris", external_id: externalId, ordered_signers: false }) });
    return (await r.json()) as { id: string; status: string };
  }

  async addDocument(requestId: string, fileName: string, pdf: Buffer) {
    const form = new FormData();
    form.append("file", new Blob([new Uint8Array(pdf)], { type: "application/pdf" }), fileName);
    form.append("nature", "signable_document");
    const r = await this.req(`/signature_requests/${requestId}/documents`, { method: "POST", body: form });
    return (await r.json()) as { id: string };
  }

  async addSigner(requestId: string, info: { first_name: string; last_name: string; email: string; phone_number?: string }, fields: { document_id: string; page: number; x: number; y: number }[]) {
    const body = {
      info: { ...info, locale: "fr" },
      signature_level: "electronic_signature",
      signature_authentication_mode: info.phone_number ? "otp_sms" : "otp_email",
      fields: fields.map((f) => ({ ...f, type: "signature", width: 180, height: 60 })),
    };
    const r = await this.req(`/signature_requests/${requestId}/signers`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return (await r.json()) as { id: string };
  }

  async activate(requestId: string) {
    const r = await this.req(`/signature_requests/${requestId}/activate`, { method: "POST" });
    return r.json();
  }

  async get(requestId: string) {
    return (await this.req(`/signature_requests/${requestId}`)).json();
  }

  /** Documents signés (PDF unique ou archive ZIP s'il y en a plusieurs) */
  async downloadSigned(requestId: string): Promise<{ data: Buffer; contentType: string }> {
    const r = await this.req(`/signature_requests/${requestId}/documents/download`);
    return { data: Buffer.from(await r.arrayBuffer()), contentType: r.headers.get("content-type") ?? "application/octet-stream" };
  }
}

/** Vérifie l'en-tête X-Yousign-Signature-256 (HMAC SHA-256 du corps brut) */
export function verifyWebhook(rawBody: string, header: string | null, secret: string): boolean {
  if (!header) return false;
  const expected = "sha256=" + crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected), b = Buffer.from(header);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
