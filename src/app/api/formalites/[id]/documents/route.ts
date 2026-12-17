import { NextResponse } from "next/server";
import JSZip from "jszip";
import { formalityFor } from "@/lib/legalAccess";
import { buildDocuments } from "@/lib/legal/documents";
import { toDocx, toPdf } from "@/lib/legal/render";

export const runtime = "nodejs";

const slug = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 80);

/** Téléchargement des actes : ?key=<document>&format=docx|pdf, ou ?format=zip pour l'ensemble */
export async function GET(req: Request, { params }: { params: { id: string } }) {
  const access = await formalityFor(params.id);
  if ("error" in access) return access.error;
  const url = new URL(req.url);
  const format = url.searchParams.get("format") ?? "pdf";
  const key = url.searchParams.get("key");
  const docs = buildDocuments(access.f);
  const company = slug(access.f.company.name || "societe");

  if (format === "zip") {
    const zip = new JSZip();
    for (const d of docs) {
      zip.file(`${slug(d.title)}.docx`, await toDocx(d));
      zip.file(`${slug(d.title)}.pdf`, (await toPdf(d)).pdf);
    }
    const buf = await zip.generateAsync({ type: "nodebuffer" });
    return new NextResponse(new Uint8Array(buf), { headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${company}_actes.zip"` } });
  }
  const doc = docs.find((d) => d.key === key);
  if (!doc) return NextResponse.json({ error: "Document introuvable" }, { status: 404 });
  const name = `${company}_${slug(doc.title)}`;
  if (format === "docx") {
    return new NextResponse(new Uint8Array(await toDocx(doc)), { headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Content-Disposition": `attachment; filename="${name}.docx"` } });
  }
  const { pdf } = await toPdf(doc);
  return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `${url.searchParams.get("inline") ? "inline" : "attachment"}; filename="${name}.pdf"` } });
}
