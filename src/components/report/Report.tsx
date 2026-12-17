import type { ForecastInput, ForecastResult, ReportSettings } from "@/lib/forecast/types";
import type { Branding } from "@/lib/branding";
import { REPORT_SECTIONS } from "@/lib/forecast/defaults";
import { periodColumns } from "@/lib/forecast/periods";
import { BALANCE, CASH, FINANCING, PNL, SIG, type StatementRow } from "@/lib/forecast/statements";
import { FinTable } from "@/components/forecast/FinTable";
import { CashChart, RevenueEbitdaChart, Waterfall, WcnChart, ebitdaBridge, resultWaterfall } from "@/components/forecast/charts";
import { fmtEur, fmtPct } from "@/lib/format";
import { loanSchedule } from "@/lib/forecast/engine";
import type { ScenarioKey } from "@/lib/forecast/types";
import { SCENARIO_LABELS } from "@/lib/forecast/scenarios";
import { ScenarioAssumptions, ScenarioCashChart, ScenarioTable } from "@/components/forecast/ScenarioViews";

const MODE_LABEL = { croissance: "Montant et croissance", manuel: "Montants par exercice", volume_prix: "Volume × prix", pct_ligne: "% d'une autre ligne" };
const KIND_LABEL = { services: "Services", production: "Production", marchandises: "Marchandises" };

interface PageDef {
  key: string;
  title: string;
  group: string;
  body: React.ReactNode;
}

function dateFr(d: Date) {
  return d.toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
}

function periodBounds(input: ForecastInput) {
  const [y, m] = input.startDate.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1));
  const end = new Date(Date.UTC(y + input.years, m - 1, 0));
  const fmt = (d: Date) => d.toLocaleDateString("fr-FR", { timeZone: "UTC" });
  return { debut: fmt(start), fin: fmt(end) };
}

function Paragraphs({ text }: { text: string }) {
  return (
    <div className="space-y-3 text-[12.5px] leading-relaxed text-slate-700">
      {text.split(/\n\s*\n/).map((p, i) => <p key={i} className="whitespace-pre-line">{p}</p>)}
    </div>
  );
}

function Comment({ text, color }: { text?: string; color: string }) {
  if (!text?.trim()) return null;
  return (
    <div className="mt-4 rounded-r border-l-4 bg-slate-50 px-4 py-3 text-[12px] leading-relaxed text-slate-700" style={{ borderColor: color }}>
      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider" style={{ color }}>Commentaire</div>
      <p className="whitespace-pre-line">{text}</p>
    </div>
  );
}

function SimpleTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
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

export function Report({ input, result, branding, report, all }: {
  input: ForecastInput;
  result: ForecastResult;
  branding: Branding;
  report: ReportSettings;
  all?: Record<ScenarioKey, ForecastResult>;
}) {
  const color = report.coverColor || branding.color;
  const on = (k: string) => !!report.sections[k];
  const ys = result.years;
  const yl = ys.map((y) => y.label.replace("Exercice ", ""));
  const last = ys[ys.length - 1];
  const unit = report.unit;
  const annual = periodColumns(input, result, "annee", true);
  const annualPrev = periodColumns(input, result, "annee");
  const realCols = input.history ? 1 : 0;
  const { debut, fin } = periodBounds(input);
  const today = dateFr(new Date());
  const company = input.companyName || "La société";
  const c = report.comments;

  const vars: Record<string, string> = {
    societe: company,
    debut,
    fin,
    ca1: fmtEur(ys[0].revenue),
    rn1: fmtEur(ys[0].netResult),
    cabinet: branding.firmName,
  };
  const attestation = report.attestation.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);

  const table = <T,>(rows: StatementRow<T>[], data: T[], cols: string[], rc = 0) => (
    <FinTable compact unit={unit} variations={cols.length - rc > 1 && cols.length + (cols.length - rc - 1) <= 8} realCols={rc} columns={cols} data={data} rows={rows} />
  );

  const pages: PageDef[] = [];
  const add = (key: string, title: string, body: React.ReactNode) => {
    const group = REPORT_SECTIONS.find((s) => s.key === key)?.group ?? "";
    pages.push({ key, title, group, body });
  };

  if (on("attestation")) {
    add("attestation", "Attestation de l'expert-comptable", (
      <>
        <Paragraphs text={attestation} />
        <div className="mt-10 flex justify-end">
          <div className="w-64 text-[12px] text-slate-700">
            <p>{branding.city ? `Fait à ${branding.city}, le ${today}` : `Fait le ${today}`}</p>
            <p className="mt-2 font-semibold">{branding.signatoryName || "[Signataire]"}</p>
            <p>{branding.signatoryTitle}</p>
            <p className="text-slate-500">{branding.firmName}</p>
            <div className="mt-3 h-20 rounded border border-dashed border-slate-300 text-center text-[10px] leading-[5rem] text-slate-400">Signature et cachet</div>
          </div>
        </div>
      </>
    ));
  }
  if (on("presentation") && report.presentation.trim()) add("presentation", "Présentation de la société", <Paragraphs text={report.presentation} />);
  if (on("synthese")) {
    const kpis: [string, (i: number) => string][] = [
      ["Chiffre d'affaires", (i) => fmtEur(ys[i].revenue)],
      ["Croissance du CA", (i) => (i === 0 ? (input.history?.revenue ? fmtPct(ys[0].revenue / input.history.revenue - 1) : "—") : fmtPct(ys[i].revenue / ys[i - 1].revenue - 1))],
      ["EBE", (i) => fmtEur(ys[i].ebitda)],
      ["Marge d'EBE", (i) => fmtPct(ys[i].ratios.ebitdaMargin)],
      ["Résultat net", (i) => fmtEur(ys[i].netResult)],
      ["Capacité d'autofinancement", (i) => fmtEur(ys[i].caf)],
      ["Trésorerie de clôture", (i) => fmtEur(ys[i].balance.cash)],
      ["Capitaux propres", (i) => fmtEur(ys[i].balance.equity)],
      ["Dette financière", (i) => fmtEur(ys[i].balance.loans + ys[i].balance.currentAccounts)],
      ["Effectif moyen (ETP)", (i) => ys[i].headcount.toLocaleString("fr-FR", { maximumFractionDigits: 1 })],
    ];
    add("synthese", "Résumé exécutif", (
      <>
        <div className="mb-5 grid grid-cols-3 gap-3">
          {[
            ["CA " + yl[yl.length - 1], fmtEur(last.revenue)],
            ["EBE cumulé", fmtEur(ys.reduce((a, y) => a + y.ebitda, 0))],
            ["Trésorerie minimale", `${fmtEur(result.checks.minCash)} (${result.checks.minCashMonth})`],
          ].map(([l, v]) => (
            <div key={l} className="rounded-md p-3 text-white" style={{ background: color }}>
              <div className="text-[10px] uppercase tracking-wider opacity-80">{l}</div>
              <div className="mt-1 text-[15px] font-semibold">{v}</div>
            </div>
          ))}
        </div>
        <SimpleTable head={["", ...yl]} rows={kpis.map(([l, f]) => [l, ...ys.map((_, i) => f(i))])} />
        <Comment text={c.synthese} color={color} />
      </>
    ));
  }
  if (on("visuels")) {
    add("visuels", "Visuels — activité et trésorerie", (
      <div className="space-y-5">
        <div><div className="mb-1 text-[12px] font-medium">Trésorerie mensuelle</div><CashChart months={result.months} /></div>
        <div><div className="mb-1 text-[12px] font-medium">Chiffre d'affaires et EBE</div><RevenueEbitdaChart years={ys} /></div>
        <Comment text={c.visuels} color={color} />
      </div>
    ));
    add("visuels", "Visuels — rentabilité et BFR", (
      <div className="space-y-5">
        <div><div className="mb-1 text-[12px] font-medium">Du chiffre d'affaires au résultat net — {last.label}</div><Waterfall steps={resultWaterfall(last)} /></div>
        {ys.length > 1 && <div><div className="mb-1 text-[12px] font-medium">Passage de l'EBE {yl[0]} à {yl[yl.length - 1]}</div><Waterfall width={900} steps={ebitdaBridge(ys[0], last)} /></div>}
        <div><div className="mb-1 text-[12px] font-medium">Besoin en fonds de roulement</div><WcnChart months={result.months} /></div>
      </div>
    ));
  }
  if (on("scenarios") && all) {
    add("scenarios", "Scénarios et sensibilité", (
      <div className="space-y-5">
        <ScenarioAssumptions input={input} compact />
        <ScenarioTable all={all} unit={unit} compact />
        <div><div className="mb-1 text-[12px] font-medium">Trésorerie mensuelle selon le scénario</div><ScenarioCashChart all={all} /></div>
        <p className="text-[11px] text-slate-500">Les états financiers présentés dans ce dossier correspondent au scénario {SCENARIO_LABELS[input.scenarios.active].toLowerCase()}.</p>
        <Comment text={c.scenarios} color={color} />
      </div>
    ));
  }
  if (on("cr")) add("cr", "Compte de résultat", <>{table(PNL, annual, annual.map((x) => x.label), realCols)}<Comment text={c.cr} color={color} /></>);
  if (on("sig")) add("sig", "Soldes intermédiaires de gestion", <>{table(SIG, annual, annual.map((x) => x.label), realCols)}<Comment text={c.sig} color={color} /></>);
  if (on("tresorerie")) add("tresorerie", "Plan de trésorerie", <>{table(CASH, annualPrev, yl)}<Comment text={c.tresorerie} color={color} /></>);
  if (on("bilan")) add("bilan", "Bilan prévisionnel", <>{table(BALANCE, annualPrev, yl)}<Comment text={c.bilan} color={color} /></>);
  if (on("financement")) add("financement", "Plan de financement", <>{table(FINANCING, ys, yl)}<Comment text={c.financement} color={color} /></>);

  if (on("h_ca")) {
    add("h_ca", "Hypothèses — chiffre d'affaires", (
      <>
        <SimpleTable
          head={["Activité", "Méthode", "Nature", "TVA", "Coût var.", ...yl]}
          rows={[
            ...input.revenues.map((r, li) => [
              r.name,
              MODE_LABEL[r.mode],
              KIND_LABEL[r.kind],
              `${r.vatRate} %`,
              `${r.costRate} %`,
              ...ys.map((_, y) => fmtEur(result.revenueByLine[li].slice(y * 12, y * 12 + 12).reduce((a, b) => a + b, 0))),
            ]),
            ["Total", "", "", "", "", ...ys.map((y) => fmtEur(y.revenue))],
          ]}
        />
        {input.revenues.some((r) => r.mode === "volume_prix") && (
          <div className="mt-5">
            <SimpleTable
              head={["Volumes et prix", ...yl]}
              rows={input.revenues.filter((r) => r.mode === "volume_prix").flatMap((r) => [
                [`${r.name} — ${r.unitLabel}`, ...r.volumes.map((v) => v.toLocaleString("fr-FR"))],
                [`${r.name} — prix unitaire HT`, ...r.prices.map((v) => fmtEur(v))],
              ])}
            />
          </div>
        )}
        <Comment text={c.h_ca} color={color} />
      </>
    ));
  }
  if (on("h_charges")) {
    add("h_charges", "Hypothèses — charges externes et taxes", (
      <>
        <SimpleTable
          head={["Charge", "Type", "Paramètre", "TVA", ...yl]}
          rows={[
            ...input.expenses.map((e) => [
              e.name,
              e.mode === "fixe" ? "Fixe" : "Variable",
              e.mode === "fixe" ? `${e.growth} % / an` : `${e.pctOfRevenue} % du CA`,
              `${e.vatRate} %`,
              ...ys.map((y, i) => fmtEur(e.mode === "fixe" ? e.annualAmount * Math.pow(1 + e.growth / 100, i) : (y.revenue * e.pctOfRevenue) / 100)),
            ]),
            ["Impôts et taxes", "Fixe", "", "—", ...ys.map((y) => fmtEur(y.taxes))],
          ]}
        />
        <Comment text={c.h_charges} color={color} />
      </>
    ));
  }
  if (on("h_personnel")) {
    add("h_personnel", "Hypothèses — personnel", (
      <>
        <SimpleTable
          head={["Poste", "Nb", "Brut annuel", "Charges", "Augm.", "Entrée", "Sortie"]}
          rows={input.staff.map((s) => [
            s.name, s.count, fmtEur(s.grossAnnual), `${s.employerRate} %`, `${s.raise} %`,
            result.months[s.startMonth]?.label ?? "", s.endMonth === null ? "—" : result.months[s.endMonth]?.label ?? "",
          ])}
        />
        <div className="mt-5">
          <SimpleTable head={["", ...yl]} rows={[
            ["Effectif moyen (ETP)", ...ys.map((y) => y.headcount.toLocaleString("fr-FR", { maximumFractionDigits: 1 }))],
            ["Salaires bruts", ...ys.map((y) => fmtEur(y.salaries))],
            ["Charges sociales", ...ys.map((y) => fmtEur(y.socialCharges))],
            ["Frais de personnel / CA", ...ys.map((y) => fmtPct(y.revenue ? (y.salaries + y.socialCharges) / y.revenue : 0))],
          ]} />
        </div>
        <Comment text={c.h_personnel} color={color} />
      </>
    ));
  }
  if (on("h_invest") && input.investments.length) {
    add("h_invest", "Hypothèses — investissements", (
      <>
        <SimpleTable head={["Investissement", "Date", "Montant HT", "Durée d'amortissement", "Dotation annuelle"]} rows={input.investments.map((v) => [
          v.name, result.months[v.month]?.label ?? "", fmtEur(v.amount), v.years ? `${v.years} ans` : "Non amorti", v.years ? fmtEur(v.amount / v.years) : "—",
        ])} />
        <Comment text={c.h_invest} color={color} />
      </>
    ));
  }
  if (on("h_financement") && (input.loans.length || input.fundings.length)) {
    add("h_financement", "Hypothèses — financements", (
      <>
        {input.loans.length > 0 && (
          <SimpleTable head={["Emprunt", "Date", "Capital", "Taux", "Durée", "Différé", "Échéance"]} rows={input.loans.map((l) => {
            const s = loanSchedule(l, result.months.length);
            const first = s.principal.findIndex((p) => p > 0);
            const ech = first >= 0 ? s.principal[first] + s.interest[first] : 0;
            return [l.existing ? `${l.name} (en cours)` : l.name, result.months[l.month]?.label ?? "", fmtEur(l.amount), `${l.rate} %`, `${l.durationMonths} mois`, l.deferMonths ? `${l.deferMonths} mois` : "—", ech ? `${fmtEur(ech)} / mois` : "—"];
          })} />
        )}
        {input.fundings.length > 0 && (
          <div className="mt-5">
            <SimpleTable head={["Apport", "Nature", "Date", "Montant"]} rows={input.fundings.map((f) => [f.name, f.kind === "capital" ? "Capital" : "Compte courant", result.months[f.month]?.label ?? "", fmtEur(f.amount)])} />
          </div>
        )}
        <Comment text={c.h_financement} color={color} />
      </>
    ));
  }
  if (on("a_cr_mensuel")) {
    const ms = periodColumns(input, result, "mois");
    ys.forEach((y, i) => add("a_cr_mensuel", `Compte de résultat mensuel — ${y.label}`, (
      <FinTable compact unit={unit} columns={ms.slice(i * 12, i * 12 + 12).map((m) => m.label.replace(/ \d{4}$/, ""))} data={ms.slice(i * 12, i * 12 + 12)} rows={PNL.filter((r) => r.kind !== "pct" && r.kind !== "section")} />
    )));
  }
  if (on("a_treso_mensuelle")) {
    const ms = periodColumns(input, result, "mois");
    ys.forEach((y, i) => add("a_treso_mensuelle", `Plan de trésorerie mensuel — ${y.label}`, (
      <FinTable compact unit={unit} columns={ms.slice(i * 12, i * 12 + 12).map((m) => m.label.replace(/ \d{4}$/, ""))} data={ms.slice(i * 12, i * 12 + 12)} rows={CASH} />
    )));
  }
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

  // Numérotation : couverture = 1, sommaire = 2 (si présent)
  const offset = on("sommaire") ? 3 : 2;
  const toc: { title: string; group: string; page: number }[] = [];
  pages.forEach((p, i) => {
    const prev = pages[i - 1];
    if (!prev || prev.key !== p.key) {
      const sec = REPORT_SECTIONS.find((s) => s.key === p.key);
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
          <div className="mt-2 text-[17px] opacity-90">{yl[0]}{yl.length > 1 ? ` – ${yl[yl.length - 1]}` : ""}</div>
          <div className="mt-6 h-px w-20 bg-white/60" />
          <div className="mt-6 text-[14px] opacity-90">{report.subtitle}{input.scenarios.active !== "central" ? ` — scénario ${SCENARIO_LABELS[input.scenarios.active].toLowerCase()}` : ""}</div>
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
