import type { ReportSettings } from "@/lib/forecast/types";
import type { Branding } from "@/lib/branding";

export interface PageDef {
  key: string;
  title: string;
  group: string;
  body: React.ReactNode;
}

export function dateFr(d: Date) {
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

export function Paragraphs({ text }: { text: string }) {
  return (
    <div className="space-y-3 text-[12.5px] leading-relaxed text-slate-700">
      {text.split(/\n\s*\n/).map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
    </div>
  );
}

export function Comment({ text, color }: { text?: string; color: string }) {
  if (!text?.trim()) return null;
  return (
    <div className="mt-4 rounded-r border-l-4 bg-slate-50 px-4 py-3 text-[12px] leading-relaxed text-slate-700" style={{ borderColor: color }}>
      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color }}>Commentaire</div>
      <p className="whitespace-pre-line">{text}</p>
    </div>
  );
}

export function SimpleTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <table className="w-full border-collapse text-[11px] tabular-nums">
      <thead>
        <tr>{head.map((h, i) => <th key={i} className={`border-b border-slate-300 bg-slate-50 px-2 py-1.5 font-medium text-slate-600 ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>{r.map((c, j) => <td key={j} className={`border-b border-slate-100 px-2 py-1.5 ${j ? "text-right" : "text-left"}`}>{c}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}


/** Mise en page commune des rapports : couverture, sommaire paginé, pages A4 avec en-tête et pied de page. */
export function ReportDocument({ pages, branding, report, company, period, coverNote, sections }: {
  pages: PageDef[];
  branding: Branding;
  report: ReportSettings;
  company: string;
  /** Sous le nom de la société sur la couverture (période, date d'évaluation…) */
  period: string;
  /** Complément du sous-titre */
  coverNote?: string;
  sections: { key: string; label: string; group: string }[];
}) {
  const color = report.coverColor || branding.color;
  const on = (k: string) => !!report.sections[k];
  const today = dateFr(new Date());
  // Numérotation : couverture = 1, sommaire = 2 (si présent)
  const offset = on("sommaire") ? 3 : 2;
  const toc: { title: string; group: string; page: number }[] = [];
  pages.forEach((p, i) => {
    const prev = pages[i - 1];
    if (!prev || prev.key !== p.key) {
      const sec = sections.find((s) => s.key === p.key);
      toc.push({ title: sec?.label ?? p.title, group: p.group, page: i + offset });
    }
  });
  const totalPages = pages.length + offset - 1;

  const Frame = ({ n, title, group, children }: { n: number; title: string; group: string; children: React.ReactNode }) => (
    <section className="a4 relative flex flex-col bg-white px-[16mm] pb-[14mm] pt-[12mm]">
      {report.draft && <div className="watermark">PROJET</div>}
      <header className="mb-6 flex items-center justify-between border-b pb-2 text-[10px] uppercase tracking-wider text-slate-500" style={{ borderColor: color }}>
        <span className="font-semibold" style={{ color }}>{company}</span>
        <span>{group}</span>
      </header>
      <h2 className="mb-5 text-[19px] font-semibold text-slate-900">{title}</h2>
      <div className="flex-1">{children}</div>
      <footer className="mt-6 flex items-end justify-between border-t border-slate-200 pt-2 text-[9px] text-slate-400">
        <span>{branding.footer || branding.firmName}{report.confidential ? " · Document confidentiel" : ""}</span>
        <span>{n} / {totalPages}</span>
      </footer>
    </section>
  );

  return (
    <div className="report space-y-6">
      {/* Couverture */}
      <section className="a4 relative flex flex-col overflow-hidden text-white" style={{ background: color }}>
        {report.coverImage && <img src={report.coverImage} alt="" className="absolute inset-0 h-full w-full object-cover opacity-30" />}
        {report.draft && <div className="watermark text-white/10">PROJET</div>}
        <div className="relative flex items-start justify-between px-[18mm] pt-[18mm]">
          {branding.logo ? <img src={branding.logo} alt="" className="max-h-16 max-w-[60mm] rounded bg-white p-1.5" /> : <span className="text-sm font-semibold tracking-wider">{branding.firmName}</span>}
          {report.clientLogo && <img src={report.clientLogo} alt="" className="max-h-16 max-w-[50mm] rounded bg-white p-1.5" />}
        </div>
        <div className="relative mt-auto px-[18mm] pb-[30mm]">
          <div className="text-[12px] uppercase tracking-[0.3em] opacity-80">{report.title}</div>
          <h1 className="mt-3 text-[40px] font-bold leading-tight">{company}</h1>
          <div className="mt-2 text-[17px] opacity-90">{period}</div>
          <div className="mt-6 h-px w-20 bg-white/60" />
          <div className="mt-6 text-[14px] opacity-90">{report.subtitle}{coverNote ? ` — ${coverNote}` : ""}</div>
        </div>
        <div className="relative flex justify-between px-[18mm] pb-[12mm] text-[10px] uppercase tracking-wider opacity-80">
          <span>{report.confidential ? "Document confidentiel" : branding.firmName}</span>
          <span>{today}</span>
        </div>
      </section>

      {on("sommaire") && (
        <Frame n={2} title="Sommaire" group="">
          <ol className="space-y-1 text-[13px]">
            {toc.map((t, i) => (
              <li key={i}>
                {(i === 0 || toc[i - 1].group !== t.group) && <div className="mb-1 mt-4 text-[10px] font-semibold uppercase tracking-wider" style={{ color }}>{t.group}</div>}
                <div className="flex items-baseline gap-2">
                  <span>{t.title}</span>
                  <span className="flex-1 border-b border-dotted border-slate-300" />
                  <span className="tabular-nums text-slate-500">{t.page}</span>
                </div>
              </li>
            ))}
          </ol>
        </Frame>
      )}

      {pages.map((p, i) => (
        <Frame key={i} n={i + offset} title={p.title} group={p.group}>{p.body}</Frame>
      ))}
    </div>
  );
}
