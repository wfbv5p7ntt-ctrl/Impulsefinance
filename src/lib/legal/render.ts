/**
 * Rendu des documents juridiques : Word (.docx) et PDF.
 * Le PDF renvoie la position des zones de signature, utilisées pour placer les champs Yousign.
 */
import { AlignmentType, BorderStyle, Document, HeadingLevel, Packer, Paragraph, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import PDFDocument from "pdfkit";
import type { Block, LegalDoc } from "./documents";

const FONT = "Times New Roman";

function para(text: string, opts: { bold?: boolean; italic?: boolean; align?: "left" | "center" | "right"; size?: number; spacing?: number } = {}) {
  return new Paragraph({
    alignment: opts.align === "center" ? AlignmentType.CENTER : opts.align === "right" ? AlignmentType.RIGHT : AlignmentType.JUSTIFIED,
    spacing: { after: opts.spacing ?? 160, line: 276 },
    children: [new TextRun({ text, bold: opts.bold, italics: opts.italic, font: FONT, size: opts.size ?? 22 })],
  });
}

function docxBlocks(blocks: Block[]) {
  const out: (Paragraph | Table)[] = [];
  for (const b of blocks) {
    if (b.t === "header") b.lines.forEach((l, i) => out.push(para(l, { align: "center", bold: i === 0, size: i === 0 ? 26 : 20, spacing: i === b.lines.length - 1 ? 360 : 40 })));
    else if (b.t === "title") { out.push(para(b.text, { align: "center", bold: true, size: 26, spacing: b.sub ? 60 : 300 })); if (b.sub) out.push(para(b.sub, { align: "center", italic: true, spacing: 300 })); }
    else if (b.t === "h") out.push(new Paragraph({ heading: HeadingLevel.HEADING_3, spacing: { before: 240, after: 120 }, children: [new TextRun({ text: b.text, bold: true, font: FONT, size: 22, underline: {} })] }));
    else if (b.t === "p") out.push(para(b.text, { bold: b.bold, italic: b.italic, align: b.align }));
    else if (b.t === "list") b.items.forEach((it) => out.push(new Paragraph({ bullet: { level: 0 }, spacing: { after: 80 }, children: [new TextRun({ text: it, font: FONT, size: 22 })] })));
    else if (b.t === "table") {
      const cell = (t: string, bold = false) => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: t, bold, font: FONT, size: 18 })] })] });
      out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [new TableRow({ tableHeader: true, children: b.head.map((h) => cell(h, true)) }), ...b.rows.map((r) => new TableRow({ children: r.map((x) => cell(x ?? "")) }))] }));
      out.push(para("", { spacing: 120 }));
    } else if (b.t === "signatures") {
      out.push(para("", { spacing: 240 }));
      const cells = b.signers.map((s) => new TableCell({ borders: { top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" }, right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" } }, children: [
        para(s.quality, { bold: true, spacing: 40 }), para(s.name, { spacing: 40 }), ...(s.mention ? [para(`« ${s.mention} »`, { italic: true, spacing: 40 })] : []), para("", { spacing: 900 }),
      ] }));
      for (let i = 0; i < cells.length; i += 2) out.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [new TableRow({ children: cells.slice(i, i + 2) })] }));
    } else if (b.t === "break") out.push(new Paragraph({ pageBreakBefore: true, children: [] }));
  }
  return out;
}

export async function toDocx(doc: LegalDoc): Promise<Buffer> {
  const d = new Document({ creator: "Impulse Finance — Outils juridiques", title: doc.title, sections: [{ properties: { page: { margin: { top: 1134, bottom: 1134, left: 1247, right: 1247 } } }, children: docxBlocks(doc.blocks) }] });
  return Packer.toBuffer(d);
}

export interface SignatureBox { partyId?: string; page: number; x: number; y: number; width: number; height: number }

/** PDF A4 (polices standard, accents gérés) et positions des zones de signature (en points, origine en haut à gauche) */
export function toPdf(doc: LegalDoc): Promise<{ pdf: Buffer; boxes: SignatureBox[] }> {
  return new Promise((resolve, reject) => {
    const pdf = new PDFDocument({ size: "A4", margins: { top: 56, bottom: 56, left: 62, right: 62 }, info: { Title: doc.title, Creator: "Impulse Finance" }, bufferPages: true });
    const chunks: Buffer[] = [];
    pdf.on("data", (c) => chunks.push(c));
    pdf.on("error", reject);
    const boxes: SignatureBox[] = [];
    const W = pdf.page.width - 124;
    let page = 1;
    pdf.on("pageAdded", () => { page++; });
    const ensure = (h: number) => { if (pdf.y + h > pdf.page.height - 70) pdf.addPage(); };
    for (const b of doc.blocks) {
      if (b.t === "header") { b.lines.forEach((l, i) => pdf.font(i === 0 ? "Times-Bold" : "Times-Roman").fontSize(i === 0 ? 13 : 10).text(l, { align: "center" })); pdf.moveDown(1.2); }
      else if (b.t === "title") { pdf.font("Times-Bold").fontSize(13).text(b.text, { align: "center" }); if (b.sub) pdf.font("Times-Italic").fontSize(11).text(b.sub, { align: "center" }); pdf.moveDown(1); }
      else if (b.t === "h") { ensure(40); pdf.moveDown(0.4); pdf.font("Times-Bold").fontSize(11).text(b.text, { underline: true }); pdf.moveDown(0.3); }
      else if (b.t === "p") { pdf.font(b.bold ? "Times-Bold" : b.italic ? "Times-Italic" : "Times-Roman").fontSize(11).text(b.text, { align: b.align === "center" ? "center" : b.align === "right" ? "right" : "justify", lineGap: 2 }); pdf.moveDown(0.5); }
      else if (b.t === "list") { pdf.font("Times-Roman").fontSize(11); b.items.forEach((it) => pdf.text(`–  ${it}`, { indent: 12, lineGap: 2 })); pdf.moveDown(0.5); }
      else if (b.t === "table") {
        const n = b.head.length, cw = W / n;
        const row = (cells: string[], bold: boolean) => {
          pdf.font(bold ? "Times-Bold" : "Times-Roman").fontSize(9);
          const h = Math.max(16, ...cells.map((t) => pdf.heightOfString(t ?? "", { width: cw - 8 }) + 8));
          ensure(h);
          const y = pdf.y;
          cells.forEach((t, i) => { pdf.rect(62 + i * cw, y, cw, h).stroke("#999999"); pdf.fillColor("black").text(t ?? "", 66 + i * cw, y + 4, { width: cw - 8 }); });
          pdf.x = 62; pdf.y = y + h;
        };
        row(b.head, true); b.rows.forEach((r) => row(r, false)); pdf.moveDown(0.8);
      } else if (b.t === "signatures") {
        pdf.moveDown(0.8);
        const colW = W / 2;
        for (let i = 0; i < b.signers.length; i += 2) {
          ensure(130);
          const y = pdf.y;
          b.signers.slice(i, i + 2).forEach((s, j) => {
            const x = 62 + j * colW;
            pdf.font("Times-Bold").fontSize(10).text(s.quality || " ", x, y, { width: colW - 10 });
            pdf.font("Times-Roman").fontSize(10).text(s.name, x, pdf.y, { width: colW - 10 });
            if (s.mention) pdf.font("Times-Italic").fontSize(9).text(`« ${s.mention} »`, x, pdf.y, { width: colW - 10 });
            const boxY = pdf.y + 4;
            if (s.partyId) boxes.push({ partyId: s.partyId, page, x: Math.round(x), y: Math.round(boxY), width: 180, height: 60 });
          });
          pdf.x = 62; pdf.y = y + 125;
        }
      } else if (b.t === "break") pdf.addPage();
    }
    // Pagination
    const range = pdf.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      pdf.switchToPage(i);
      pdf.font("Times-Roman").fontSize(8).fillColor("#666666").text(`${doc.title} — page ${i + 1} / ${range.count}`, 62, pdf.page.height - 40, { width: W, align: "center", lineBreak: false });
    }
    pdf.end();
    pdf.on("end", () => resolve({ pdf: Buffer.concat(chunks), boxes }));
  });
}
