"use client";

import type { LegalDoc } from "@/lib/legal/documents";

const mark = (s: string) =>
  s.split(/(\[[^\]]*\])/g).map((part, i) =>
    /^\[.*\]$/.test(part) ? <mark key={i} className="rounded bg-amber-100 px-0.5 text-amber-800">{part}</mark> : <span key={i}>{part}</span>);

/** Aperçu d'un acte, au plus près du rendu Word / PDF */
export function DocPreview({ doc }: { doc: LegalDoc }) {
  return (
    <article className="mx-auto max-w-[800px] bg-white px-14 py-12 font-serif text-[13.5px] leading-relaxed text-slate-900 shadow-sm ring-1 ring-slate-200">
      {doc.blocks.map((b, i) => {
        switch (b.t) {
          case "header": return <div key={i} className="mb-6 text-center text-[12.5px]">{b.lines.map((l, j) => <div key={j} className={j === 0 ? "font-bold uppercase" : ""}>{mark(l)}</div>)}</div>;
          case "title": return <div key={i} className="my-6 text-center"><div className="text-[15px] font-bold uppercase">{mark(b.text)}</div>{b.sub && <div className="mt-1 italic">{mark(b.sub)}</div>}</div>;
          case "h": return <h3 key={i} className="mb-2 mt-5 font-bold underline">{mark(b.text)}</h3>;
          case "p": return <p key={i} className={`mb-2.5 text-justify ${b.bold ? "font-bold" : ""} ${b.italic ? "italic" : ""} ${b.align === "center" ? "text-center" : b.align === "right" ? "text-right" : ""}`}>{mark(b.text)}</p>;
          case "list": return <ul key={i} className="mb-3 list-disc pl-8">{b.items.map((it, j) => <li key={j}>{mark(it)}</li>)}</ul>;
          case "table": return (
            <table key={i} className="my-3 w-full border-collapse text-[12.5px]">
              <thead><tr>{b.head.map((h, j) => <th key={j} className="border border-slate-400 bg-slate-100 px-2 py-1 text-left">{h}</th>)}</tr></thead>
              <tbody>{b.rows.map((r, j) => <tr key={j}>{r.map((cell, k) => <td key={k} className="border border-slate-400 px-2 py-1">{mark(cell)}</td>)}</tr>)}</tbody>
            </table>
          );
          case "signatures": return (
            <div key={i} className="mt-6">
              {(b.place || b.date) && <p className="mb-3">Fait {b.place ? `à ${b.place}` : ""}{b.date ? `, le ${b.date}` : ""}</p>}
              <div className="grid grid-cols-2 gap-6">
                {b.signers.map((s, j) => (
                  <div key={j} className="min-h-[110px] rounded border border-dashed border-slate-300 p-2 text-[12.5px]">
                    <div className="font-bold">{mark(s.name)}</div><div>{s.quality}</div>
                    {s.mention && <div className="mt-1 italic text-slate-500">{s.mention}</div>}
                  </div>
                ))}
              </div>
            </div>
          );
          case "break": return <hr key={i} className="my-8 border-dashed" />;
        }
      })}
    </article>
  );
}
