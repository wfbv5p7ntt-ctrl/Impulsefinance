import type { Branding } from "@/lib/branding";
import type { ReportSettings } from "@/lib/forecast/types";
import type { MonthData, ReportingInput } from "@/lib/reporting/types";
import { sectionsFor } from "@/lib/reporting/defaults";
import { bilanSlides, diagnosticBlocks, sectorBlock } from "@/components/reporting/sections";
import { BS_CATS } from "@/lib/reporting/mapping";
import { derive, fyLabel, indicators, topPartners, yearlyData, ymLabel, type ReportingView } from "@/lib/reporting/engine";
import { fmtEur, fmtPct } from "@/lib/format";
import { PL_ROWS, PLTable, type Col } from "@/components/reporting/tables";
import { BalanceLines, CumulativeChart, MonthlyBars, TopBars } from "@/components/reporting/charts";
import { Comment, Paragraphs, ReportDocument, SimpleTable, type PageDef } from "./ReportDocument";

const wcn = (m: MonthData) => m.bs.inventory + m.bs.receivables + m.bs.otherAssets - m.bs.payables - m.bs.taxSocialDebts - m.bs.otherDebts;

export function ReportingReport({ r, v, branding, report }: { r: ReportingInput; v: ReportingView; branding: Branding; report: ReportSettings }) {
  const color = report.coverColor || branding.color;
  const on = (k: string) => !!report.sections[k];
  const company = r.companyName || "La société";
  const ref = v.ref;
  const c = report.comments;
  const unit = report.unit;
  const pages: PageDef[] = [];
  const sections = sectionsFor(r.format);
  const add = (key: string, title: string, body: React.ReactNode) =>
    pages.push({ key, title, group: sections.find((x) => x.key === key)?.group ?? "", body });

  if (!ref) {
    return <ReportDocument pages={[]} branding={branding} report={report} company={company} period="Aucune donnée" sections={sections} />;
  }

  // Formats annuels : diagnostic financier et présentation bilan
  if (r.format !== "reporting") {
    const ys = yearlyData(v.months).filter((y) => y.fy <= ref.fy);
    const N = ys[ys.length - 1];
    const P = ys.find((y) => y.fy === N.fy - 1);
    const dN = derive(N.pl);
    const varsY: Record<string, string> = {
      exercice: fyLabel(N.fy, r.fiscalStartMonth), societe: company, ca: fmtEur(N.pl.revenue),
      ecart_n1: P ? `${N.pl.revenue - P.pl.revenue >= 0 ? "+" : ""}${fmtPct((N.pl.revenue - P.pl.revenue) / Math.abs(P.pl.revenue || 1))}` : "n.d.",
      ebe: fmtEur(dN.ebitda), resultat: fmtEur(dN.netResult), tresorerie: fmtEur(N.bs.cash),
    };
    const intro = report.attestation.replace(/\{(\w+)\}/g, (m, k) => varsY[k] ?? m);
    const blocks = r.format === "diagnostic" ? diagnosticBlocks(r, v, unit, color) : bilanSlides(r, v, unit, color);
    blocks.forEach((b, i) => {
      if (!on(b.key)) return;
      const note = b.notesKey ? r.comments[b.notesKey] : undefined;
      add(b.key, b.title, (
        <>
          {i === 0 && intro.trim() && <div className="mb-5"><Paragraphs text={intro} /></div>}
          {b.body}
          <Comment text={note} color={color} />
        </>
      ));
    });
    if (on("fin")) {
      add("fin", "Conclusion", (
        <div className="space-y-8">
          {report.conclusion.trim() && <Paragraphs text={report.conclusion} />}
          <div className="rounded-lg p-6 text-white" style={{ background: color }}>
            {branding.logo && <img src={branding.logo} alt="" className="mb-4 max-h-14 rounded bg-white p-1" />}
            <div className="text-[15px] font-semibold">{branding.firmName}</div>
            {branding.closingText && <p className="mt-2 whitespace-pre-line text-[12px] opacity-90">{branding.closingText}</p>}
            {branding.address && <p className="mt-3 whitespace-pre-line text-[11px] opacity-80">{branding.address}</p>}
          </div>
        </div>
      ));
    }
    const label = ys.length > 1 ? `Exercices ${fyLabel(ys[Math.max(0, ys.length - 3)].fy, r.fiscalStartMonth)} à ${fyLabel(N.fy, r.fiscalStartMonth)}` : `Exercice ${fyLabel(N.fy, r.fiscalStartMonth)}`;
    return <ReportDocument pages={pages} branding={branding} report={report} company={company} period={label} sections={sections} />;
  }
  const refL = ymLabel(ref.ym);
  const s = r.fiscalStartMonth;
  const d = derive(v.ytd);
  const dPrev = v.ytdPrev ? derive(v.ytdPrev) : null;
  const dBud = v.ytdBudget ? derive(v.ytdBudget) : null;
  const ind = indicators(v.months, ref);
  const pct = (a: number, b: number | undefined | null) => (b ? `${a - b >= 0 ? "+" : ""}${fmtPct((a - b) / Math.abs(b))}` : "n.d.");
  const vars: Record<string, string> = {
    mois: refL, societe: company, ca_mois: fmtEur(v.month.revenue), ca_cumul: fmtEur(d.revenue),
    ecart_n1: dPrev ? pct(d.revenue, dPrev.revenue) : "n.d.", ecart_budget: dBud ? pct(d.revenue, dBud.revenue) : "n.d.",
    ebe_cumul: fmtEur(d.ebitda), resultat_cumul: fmtEur(d.netResult), tresorerie: fmtEur(ref.bs.cash),
  };
  const comment = (r.comments[ref.ym]?.trim() || report.attestation).replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);

  if (on("synthese")) {
    const kpi: [string, string, string?][] = [
      [`CA de ${refL}`, fmtEur(v.month.revenue), v.monthPrev ? `${pct(v.month.revenue, v.monthPrev.revenue)} vs N-1` : undefined],
      ["CA cumulé", fmtEur(d.revenue), [dPrev ? `${pct(d.revenue, dPrev.revenue)} vs N-1` : "", dBud ? `${pct(d.revenue, dBud.revenue)} vs budget` : ""].filter(Boolean).join(" · ")],
      ["EBE cumulé", fmtEur(d.ebitda), `${fmtPct(d.revenue ? d.ebitda / d.revenue : 0)} du CA`],
      ["Résultat net cumulé", fmtEur(d.netResult)],
      ["Trésorerie", fmtEur(ref.bs.cash)],
      ["BFR", fmtEur(ind.wcn), `${Math.round(ind.wcnDays)} jours de CA`],
    ];
    add("synthese", `Faits marquants — ${refL}`, (
      <>
        <div className="mb-5 grid grid-cols-3 gap-3">
          {kpi.map(([l, x, sub], i) => (
            <div key={l} className={`rounded-md p-3 ${i < 3 ? "text-white" : "bg-slate-50"}`} style={i < 3 ? { background: color } : undefined}>
              <div className="text-[10px] uppercase tracking-wider opacity-80">{l}</div>
              <div className="mt-1 text-[15px] font-semibold">{x}</div>
              {sub && <div className="text-[10px] opacity-80">{sub}</div>}
            </div>
          ))}
        </div>
        <Paragraphs text={comment} />
        {v.landing && v.fullBudget && (
          <p className="mt-4 text-[12px] text-slate-600">Atterrissage de l'exercice {fyLabel(ref.fy, s)} : chiffre d'affaires de {fmtEur(v.landing.revenue)} ({pct(v.landing.revenue, v.fullBudget.revenue)} par rapport au budget) et EBE de {fmtEur(derive(v.landing).ebitda)}.</p>
        )}
      </>
    ));
  }
  if (on("visuels")) {
    add("visuels", "Visuels — activité", (
      <div className="space-y-5">
        <div><div className="mb-1 text-[12px] font-medium">Chiffre d'affaires cumulé</div><CumulativeChart months={v.months} startMonth={s} budget={v.budget} budgetFy={ref.fy} /></div>
        <div><div className="mb-1 text-[12px] font-medium">Chiffre d'affaires mensuel</div><MonthlyBars months={v.months} current={ref} startMonth={s} get={(p) => p.revenue} budget={v.budget} /></div>
        <div><div className="mb-1 text-[12px] font-medium">EBE mensuel</div><MonthlyBars months={v.months} current={ref} startMonth={s} get={(p) => derive(p).ebitda} budget={v.budget} /></div>
        <Comment text={c.visuels} color={color} />
      </div>
    ));
  }
  const cmp = (key: string, title: string, a: [string, any], b: [string, any], ya: any, yb: any, label: string) => add(key, title, (
    <>
      <PLTable compact unit={unit} rows={PL_ROWS} groups={[{ label: refL, span: 4 }, { label: "Cumul de l'exercice", span: 4 }]} cols={[
        { kind: "value", label: a[0], pl: a[1] }, { kind: "value", label: b[0], pl: b[1], muted: true }, { kind: "diff", label: label, a: a[1], b: b[1] }, { kind: "pct", label: "%", a: a[1], b: b[1] },
        { kind: "value", label: a[0], pl: ya }, { kind: "value", label: b[0], pl: yb, muted: true }, { kind: "diff", label: label, a: ya, b: yb }, { kind: "pct", label: "%", a: ya, b: yb },
      ] as Col[]} />
      <Comment text={c[key]} color={color} />
    </>
  ));
  if (on("cr_budget") && v.budget) cmp("cr_budget", "Compte de résultat : réel et budget", ["Réel", v.month], ["Budget", v.monthBudget], v.ytd, v.ytdBudget, "Écart");
  if (on("cr_n1") && (v.monthPrev || v.ytdPrev)) cmp("cr_n1", "Compte de résultat : comparatif N-1", ["N", v.month], ["N-1", v.monthPrev], v.ytd, v.ytdPrev, "Var.");
  if (on("atterrissage") && v.landing) {
    add("atterrissage", `Atterrissage de l'exercice ${fyLabel(ref.fy, s)}`, (
      <>
        <PLTable compact unit={unit} rows={PL_ROWS} cols={[
          { kind: "value", label: `Réel à fin ${refL}`, pl: v.ytd },
          { kind: "value", label: "Atterrissage", pl: v.landing },
          { kind: "value", label: "Budget annuel", pl: v.fullBudget, muted: true },
          { kind: "diff", label: "Écart / budget", a: v.landing, b: v.fullBudget },
          { kind: "value", label: `Réel ${fyLabel(ref.fy - 1, s)}`, pl: v.fullPrev, muted: true },
          { kind: "diff", label: "Écart / N-1", a: v.landing, b: v.fullPrev },
        ]} />
        <p className="mt-2 text-[11px] text-slate-500">Atterrissage = réel cumulé à fin {refL} + budget des mois restants de l'exercice.</p>
        <Comment text={c.atterrissage} color={color} />
      </>
    ));
  }
  if (on("cr_mensuel")) {
    const ms = v.months.filter((m) => m.fy === ref.fy && m.idx <= ref.idx);
    add("cr_mensuel", `Compte de résultat mensuel — ${fyLabel(ref.fy, s)}`, (
      <PLTable compact unit={unit} rows={PL_ROWS.filter((x) => !x.pct)} cols={ms.map((m) => ({ kind: "value" as const, label: ymLabel(m.ym).replace(/ \d{4}$/, ""), pl: m.pl }))} />
    ));
  }
  if (on("bilan")) {
    const prevEnd = v.months.filter((m) => m.fy === ref.fy - 1).slice(-1)[0];
    const cols = [...(prevEnd ? [prevEnd] : []), ref];
    add("bilan", `Bilan à fin ${refL}`, (
      <>
        <SimpleTable head={["", ...cols.map((m) => ymLabel(m.ym))]} rows={[
          ...BS_CATS.map((b) => [b.label, ...cols.map((m) => fmtEur(m.bs[b.key]))]),
          ["Besoin en fonds de roulement", ...cols.map((m) => fmtEur(wcn(m)))],
          ["Endettement financier net", ...cols.map((m) => fmtEur(m.bs.financialDebt + m.bs.currentAccounts - m.bs.cash))],
        ]} />
        <Comment text={c.bilan} color={color} />
      </>
    ));
  }
  if (on("tresorerie")) {
    const ms = v.months.slice(-24);
    add("tresorerie", "Trésorerie et BFR", (
      <div className="space-y-5">
        <div><div className="mb-1 text-[12px] font-medium">Trésorerie de fin de mois</div><BalanceLines months={ms} series={[{ name: "Trésorerie", color, get: (m) => m.bs.cash, width: 2.4 }, ...(v.budget ? [{ name: "Budget", color: "#d97706", get: (m: MonthData) => v.budget?.[m.ym]?.cash ?? NaN, dash: true }] : []), { name: "Dette financière", color: "#d64545", get: (m: MonthData) => m.bs.financialDebt }]} /></div>
        <div><div className="mb-1 text-[12px] font-medium">Besoin en fonds de roulement</div><BalanceLines months={ms} series={[{ name: "BFR", color, get: wcn, width: 2.4 }, { name: "Créances clients", color: "#0f9d76", get: (m) => m.bs.receivables }, { name: "Dettes d'exploitation", color: "#d64545", get: (m) => -(m.bs.payables + m.bs.taxSocialDebts) }]} /></div>
        <Comment text={c.tresorerie} color={color} />
      </div>
    ));
  }
  if (on("indicateurs")) {
    const i = v.months.indexOf(ref);
    const hist = [v.months[i - 12], v.months[i - 6], v.months[i - 3], ref].filter(Boolean) as MonthData[];
    const rows: [string, (x: ReturnType<typeof indicators>) => string][] = [
      ["CA sur 12 mois glissants", (x) => fmtEur(x.revenueTTM)], ["Marge brute", (x) => fmtPct(x.grossMarginRate)], ["Marge d'EBE", (x) => fmtPct(x.ebitdaRate)],
      ["Marge nette", (x) => fmtPct(x.netRate)], ["Délai clients (jours)", (x) => `${Math.round(x.dso)}`], ["Délai fournisseurs (jours)", (x) => `${Math.round(x.dpo)}`],
      ["Rotation des stocks (jours)", (x) => `${Math.round(x.stockDays)}`], ["BFR (jours de CA)", (x) => `${Math.round(x.wcnDays)}`],
      ["Endettement net / capitaux propres", (x) => fmtPct(x.gearing)], ["Liquidité générale", (x) => x.liquidity.toLocaleString("fr-FR", { maximumFractionDigits: 2 })],
    ];
    add("indicateurs", "Indicateurs", (
      <>
        <SimpleTable head={["", ...hist.map((m) => ymLabel(m.ym))]} rows={rows.map(([l, f]) => [l, ...hist.map((m) => f(indicators(v.months, m)))])} />
        <p className="mt-2 text-[11px] text-slate-500">Flux sur 12 mois glissants ; délais calculés sur des montants TTC (TVA 20 %).</p>
        <Comment text={c.indicateurs} color={color} />
      </>
    ));
  }
  if (on("secteur")) {
    const sb = sectorBlock(r, v, unit);
    if (sb) add("secteur", sb.title, <>{sb.body}<Comment text={c.secteur} color={color} /></>);
  }
  if (on("clients")) {
    const cl = topPartners(r, ref.fy, "clients");
    const fr = topPartners(r, ref.fy, "fournisseurs");
    if (cl.list.length || fr.list.length) {
      add("clients", `Principaux clients et fournisseurs — ${fyLabel(ref.fy, s)}`, (
        <div className="space-y-5">
          {cl.list.length > 0 && <div><div className="mb-1 text-[12px] font-medium">Clients (facturé TTC à date)</div><TopBars list={cl.list} total={cl.total} color={color} /></div>}
          {fr.list.length > 0 && <div><div className="mb-1 text-[12px] font-medium">Fournisseurs (facturé TTC à date)</div><TopBars list={fr.list} total={fr.total} color="#7c3aed" /></div>}
          <Comment text={c.clients} color={color} />
        </div>
      ));
    }
  }
  if (on("fin")) {
    add("fin", "Contact", (
      <div className="space-y-8">
        {report.conclusion.trim() && <Paragraphs text={report.conclusion} />}
        <div className="rounded-lg p-6 text-white" style={{ background: color }}>
          {branding.logo && <img src={branding.logo} alt="" className="mb-4 max-h-14 rounded bg-white p-1" />}
          <div className="text-[15px] font-semibold">{branding.firmName}</div>
          {branding.closingText && <p className="mt-2 whitespace-pre-line text-[12px] opacity-90">{branding.closingText}</p>}
          {branding.address && <p className="mt-3 whitespace-pre-line text-[11px] opacity-80">{branding.address}</p>}
        </div>
      </div>
    ));
  }

  return <ReportDocument pages={pages} branding={branding} report={report} company={company} period={`Situation à fin ${refL}`} sections={sections} />;
}

