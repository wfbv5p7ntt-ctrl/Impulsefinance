/**
 * Contenus des formats « Diagnostic financier » et « Présentation bilan », et indicateurs sectoriels.
 * Chaque bloc est rendu à l'écran (cartes ou diapositives) et dans le rapport PDF (pages A4).
 */
import type { ReportingInput, BS } from "@/lib/reporting/types";
import { BS_CATS } from "@/lib/reporting/mapping";
import { derive, financingTable, fyLabel, indicators, topPartners, wcnOf, yearlyData, ymLabel, type ReportingView, type YearData } from "@/lib/reporting/engine";
import { PCG3, accountBreakdown, fyMonths, sectorKpis, sectorOf } from "@/lib/reporting/sectors";
import { fmtEur, fmtPct } from "@/lib/format";
import { fmtUnit, type Unit } from "@/components/forecast/FinTable";
import { Waterfall } from "@/components/forecast/charts";
import { SimpleTable } from "@/components/report/ReportDocument";
import { PL_ROWS, PLTable, SIG_ROWS, type Col } from "./tables";
import { BalanceLines, CumulativeChart, MonthlyBars, TopBars } from "./charts";

export interface Block { key: string; title: string; body: React.ReactNode; notesKey?: string }

const pct = (a: number, b: number) => (b ? `${a - b >= 0 ? "+" : ""}${fmtPct((a - b) / Math.abs(b))}` : "—");
const yLabel = (y: YearData, s: number) => `${fyLabel(y.fy, s)}${y.months < 12 ? ` (${y.months} m)` : ""}`;

function Caption({ children }: { children: React.ReactNode }) {
  return <div className="mb-1 text-[12px] font-medium text-slate-700">{children}</div>;
}

function YearBars({ years, s, color }: { years: YearData[]; s: number; color: string }) {
  const W = 900, H = 230, L = 64, T = 24, B = H - 26;
  const vals = years.flatMap((y) => [y.pl.revenue, derive(y.pl).ebitda, derive(y.pl).netResult]);
  const hi = Math.max(1, ...vals), lo = Math.min(0, ...vals);
  const yy = (v: number) => T + ((hi - v) * (B - T)) / (hi - lo || 1);
  const g = (W - L - 12) / Math.max(1, years.length);
  const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
  const series: [string, string, (y: YearData) => number][] = [["CA", color, (y) => y.pl.revenue], ["EBE", "#0f9d76", (y) => derive(y.pl).ebitda], ["Résultat net", "#d97706", (y) => derive(y.pl).netResult]];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Évolution par exercice">
      <line x1={L} x2={W - 12} y1={yy(0)} y2={yy(0)} stroke="#94a3b8" />
      <text x={L - 6} y={yy(hi) + 4} textAnchor="end" fontSize="11" fill="#64748b">{nf.format(hi / 1000)} k€</text>
      {years.map((y, i) => {
        const cx = L + g * i + g / 2, bw = Math.min(40, g / 4);
        return (
          <g key={y.fy}>
            {series.map(([, c, f], j) => { const v = f(y); return <rect key={j} x={cx + (j - 1.5) * (bw + 2)} width={bw} y={Math.min(yy(v), yy(0))} height={Math.abs(yy(v) - yy(0))} fill={c} rx="2" />; })}
            <text x={cx} y={H - 8} textAnchor="middle" fontSize="11" fill="#64748b">{yLabel(y, s)}</text>
          </g>
        );
      })}
      <g fontSize="11" fill="#64748b">{series.map(([n, c], j) => <g key={n}><rect x={L + j * 110} y={2} width="10" height="10" fill={c} /><text x={L + j * 110 + 14} y={11}>{n}</text></g>)}</g>
    </svg>
  );
}

/** Indicateurs sectoriels par exercice */
export function sectorBlock(r: ReportingInput, v: ReportingView, unit: Unit): Block | null {
  const def = sectorOf(r.sector);
  if (!def.kpis.length || !v.ref) return null;
  const years = yearlyData(v.months).filter((y) => y.fy <= v.ref!.fy).slice(-3);
  const fmtK = (u: string, x: number | null) => x === null ? "—" : u === "%" ? fmtPct(x) : u === "€" ? fmtEur(x) : `${x.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}${u ? ` ${u}` : ""}`;
  const rows = def.kpis.map((k) => [k.label, ...years.map((y, i) => {
    const prev = years[i - 1] ?? yearlyData(v.months).find((z) => z.fy === y.fy - 1);
    const val = sectorKpis(r, fyMonths(r, y.fy), y.pl, y.bs, prev ? prev.bs.cash : null).find((x) => x.key === k.key)!.value;
    return fmtK(k.unit, val);
  }), k.formula]);
  const groups = def.revenueGroups.length ? [["Répartition du chiffre d'affaires", ...years.map(() => ""), ""], ...def.revenueGroups.map((g) => {
    return [g.label, ...years.map((y) => { const yms = fyMonths(r, y.fy); const t = accountBreakdown(r, yms, g.prefixes); const val = Object.values(t).reduce((a, b) => a + b, 0); return `${fmtUnit(val, unit)}${y.pl.revenue ? ` (${Math.round((val / y.pl.revenue) * 100)} %)` : ""}`; }), g.prefixes.join(", ")];
  })] : [];
  return {
    key: "secteur", title: `Indicateurs de gestion — ${def.label}`, notesKey: "secteur",
    body: (
      <>
        <SimpleTable head={["Indicateur", ...years.map((y) => yLabel(y, r.fiscalStartMonth)), "Calcul"]} rows={[...rows, ...groups]} />
        {def.inputs.length > 0 && <p className="mt-2 text-[11px] text-slate-500">Données de gestion saisies : {def.inputs.map((i) => i.label.toLowerCase()).join(", ")}. « — » : donnée non renseignée.</p>}
      </>
    ),
  };
}

// ------------------------------------------------------------------ Diagnostic financier

export function diagnosticBlocks(r: ReportingInput, v: ReportingView, unit: Unit, color: string): Block[] {
  if (!v.ref) return [];
  const s = r.fiscalStartMonth;
  const all = yearlyData(v.months).filter((y) => y.fy <= v.ref!.fy);
  const years = all.slice(-4);
  const yl = years.map((y) => yLabel(y, s));
  const blocks: Block[] = [];
  const ind = (y: YearData) => indicators(v.months, v.months.find((m) => m.ym === y.lastYm)!);

  blocks.push({
    key: "d_synthese", title: "Indicateurs clés par exercice", notesKey: "d_synthese",
    body: (
      <SimpleTable head={["", ...yl]} rows={[
        ["Chiffre d'affaires", ...years.map((y) => fmtEur(y.pl.revenue))],
        ["Croissance du CA", ...years.map((y) => { const p = all.find((z) => z.fy === y.fy - 1); return p && p.months === 12 && y.months === 12 ? pct(y.pl.revenue, p.pl.revenue) : "—"; })],
        ["Marge brute (% du CA)", ...years.map((y) => fmtPct(y.pl.revenue ? derive(y.pl).grossMargin / y.pl.revenue : 0))],
        ["Excédent brut d'exploitation", ...years.map((y) => fmtEur(derive(y.pl).ebitda))],
        ["EBE (% du CA)", ...years.map((y) => fmtPct(y.pl.revenue ? derive(y.pl).ebitda / y.pl.revenue : 0))],
        ["Résultat net", ...years.map((y) => fmtEur(derive(y.pl).netResult))],
        ["Capacité d'autofinancement", ...years.map((y) => fmtEur(derive(y.pl).caf))],
        ["Trésorerie de clôture", ...years.map((y) => fmtEur(y.bs.cash))],
        ["BFR (jours de CA)", ...years.map((y) => `${Math.round(ind(y).wcnDays)} j`)],
        ["Capitaux propres", ...years.map((y) => fmtEur(y.bs.equity))],
        ["Endettement financier net", ...years.map((y) => fmtEur(y.bs.financialDebt + y.bs.currentAccounts - y.bs.cash))],
      ]} />
    ),
  });
  blocks.push({
    key: "d_visuels", title: "Évolution de l'activité", notesKey: "d_visuels",
    body: (
      <div className="space-y-4">
        <div><Caption>Chiffre d'affaires, EBE et résultat net par exercice</Caption><YearBars years={years} s={s} color={color} /></div>
        <div><Caption>Chiffre d'affaires cumulé par mois d'exercice</Caption><CumulativeChart months={v.months} startMonth={s} /></div>
        <div><Caption>Saisonnalité : chiffre d'affaires mensuel</Caption><MonthlyBars months={v.months} current={v.ref} startMonth={s} get={(p) => p.revenue} /></div>
      </div>
    ),
  });
  const cols: Col[] = years.map((y, i) => ({ kind: "value" as const, label: yl[i], pl: y.pl }));
  const last2 = years.length >= 2 ? [years[years.length - 2], years[years.length - 1]] : null;
  const varCols: Col[] = last2 ? [{ kind: "pct", label: "Var. N/N-1", a: last2[1].pl, b: last2[0].pl }] : [];
  blocks.push({ key: "d_cr", title: "Compte de résultat par exercice", notesKey: "d_cr", body: <PLTable compact unit={unit} rows={PL_ROWS} cols={[...cols, ...varCols]} /> });
  blocks.push({ key: "d_sig", title: "Soldes intermédiaires de gestion", notesKey: "d_sig", body: <PLTable compact unit={unit} rows={SIG_ROWS} cols={[...cols, ...varCols]} /> });
  const sec = sectorBlock(r, v, unit);
  if (sec) blocks.push(sec);
  blocks.push({
    key: "d_bilan", title: "Bilan par exercice", notesKey: "d_bilan",
    body: <BalanceTable years={years} s={s} unit={unit} />,
  });
  const fin = years.map((y) => { const p = all.find((z) => z.fy === y.fy - 1); return p ? { y, t: financingTable(p.bs, y.bs, y.pl) } : null; }).filter(Boolean) as { y: YearData; t: ReturnType<typeof financingTable> }[];
  if (fin.length) blocks.push({ key: "d_financement", title: "Tableau de financement", notesKey: "d_financement", body: <FinancingTable rows={fin} s={s} unit={unit} /> });
  blocks.push({
    key: "d_structure", title: "Trésorerie et structure financière", notesKey: "d_structure",
    body: (
      <div className="space-y-4">
        <div><Caption>Trésorerie et dette financière de fin de mois</Caption><BalanceLines months={v.months.filter((m) => m.fy >= years[0].fy && m.fy <= v.ref!.fy)} series={[{ name: "Trésorerie", color, get: (m) => m.bs.cash, width: 2.4 }, { name: "Dette financière", color: "#d64545", get: (m) => m.bs.financialDebt + m.bs.currentAccounts }, { name: "BFR", color: "#7c3aed", get: (m) => wcnOf(m.bs), dash: true }]} /></div>
        <SimpleTable head={["Structure financière", ...yl]} rows={[
          ["Immobilisations nettes", ...years.map((y) => fmtEur(y.bs.fixedAssets))],
          ["Besoin en fonds de roulement", ...years.map((y) => fmtEur(wcnOf(y.bs)))],
          ["Trésorerie", ...years.map((y) => fmtEur(y.bs.cash))],
          ["Capitaux propres", ...years.map((y) => fmtEur(y.bs.equity))],
          ["Dettes financières et comptes courants", ...years.map((y) => fmtEur(y.bs.financialDebt + y.bs.currentAccounts))],
          ["Fonds de roulement (ressources stables − immobilisations)", ...years.map((y) => fmtEur(y.bs.equity + y.bs.provisions + y.bs.financialDebt + y.bs.currentAccounts - y.bs.fixedAssets))],
        ]} />
      </div>
    ),
  });
  blocks.push({
    key: "indicateurs", title: "Ratios", notesKey: "d_ratios",
    body: (
      <SimpleTable head={["", ...yl]} rows={([
        ["Délai clients (jours)", (x) => `${Math.round(x.dso)}`], ["Délai fournisseurs (jours)", (x) => `${Math.round(x.dpo)}`],
        ["Rotation des stocks (jours)", (x) => `${Math.round(x.stockDays)}`], ["BFR (jours de CA)", (x) => `${Math.round(x.wcnDays)}`],
        ["Endettement net / capitaux propres", (x) => fmtPct(x.gearing)], ["Liquidité générale", (x) => x.liquidity.toLocaleString("fr-FR", { maximumFractionDigits: 2 })],
      ] as [string, (x: ReturnType<typeof indicators>) => string][]).map(([l, f]) => [l, ...years.map((y) => f(ind(y)))])} />
    ),
  });
  const cl = topPartners(r, v.ref.fy, "clients");
  if (cl.list.length) blocks.push({ key: "clients", title: `Principaux clients — ${fyLabel(v.ref.fy, s)}`, notesKey: "clients", body: <TopBars list={cl.list} total={cl.total} color={color} /> });
  return blocks;
}

function BalanceTable({ years, s, unit }: { years: YearData[]; s: number; unit: Unit }) {
  const total = (b: BS, side: "actif" | "passif") => BS_CATS.filter((c) => c.side === side).reduce((a, c) => a + b[c.key], 0);
  const rows: (string | number)[][] = [];
  for (const side of ["actif", "passif"] as const) {
    rows.push([side === "actif" ? "ACTIF" : "PASSIF", ...years.map(() => "")]);
    for (const c of BS_CATS.filter((x) => x.side === side)) rows.push([c.label, ...years.map((y) => fmtUnit(y.bs[c.key], unit))]);
    rows.push([`Total ${side}`, ...years.map((y) => fmtUnit(total(y.bs, side), unit))]);
  }
  return <SimpleTable head={[unit === "keur" ? "en k€" : "en €", ...years.map((y) => `${yLabel(y, s)} · ${ymLabel(y.lastYm)}`)]} rows={rows} />;
}

function FinancingTable({ rows, s, unit }: { rows: { y: YearData; t: ReturnType<typeof financingTable> }[]; s: number; unit: Unit }) {
  const f = (x: number) => fmtUnit(x, unit);
  return (
    <SimpleTable head={[unit === "keur" ? "en k€" : "en €", ...rows.map((x) => yLabel(x.y, s))]} rows={[
      ["Capacité d'autofinancement", ...rows.map((x) => f(x.t.caf))],
      ["− Investissements nets de cessions", ...rows.map((x) => f(x.t.investments))],
      ["− Variation du BFR", ...rows.map((x) => f(x.t.wcnChange))],
      ["+ Variation de l'endettement financier", ...rows.map((x) => f(x.t.debtChange))],
      ["+ Variation des provisions", ...rows.map((x) => f(x.t.provisionsChange))],
      ["+ Apports et distributions (autres variations des capitaux propres)", ...rows.map((x) => f(x.t.equityOther))],
      ["= Variation de la trésorerie", ...rows.map((x) => f(x.t.cashChange))],
    ]} />
  );
}

// ------------------------------------------------------------------ Présentation bilan

export function bilanSlides(r: ReportingInput, v: ReportingView, unit: Unit, color: string): Block[] {
  if (!v.ref) return [];
  const s = r.fiscalStartMonth;
  const all = yearlyData(v.months).filter((y) => y.fy <= v.ref!.fy);
  const years = all.slice(-3);
  const N = years[years.length - 1];
  const P = years.length > 1 ? years[years.length - 2] : null;
  const yl = years.map((y) => yLabel(y, s));
  const ymsN = fyMonths(r, N.fy);
  const ymsP = P ? fyMonths(r, P.fy) : [];
  const slides: Block[] = [];
  const cmpCols: Col[] = [...years.map((y, i) => ({ kind: "value" as const, label: yl[i], pl: y.pl, muted: y !== N })), ...(P ? [{ kind: "diff" as const, label: "Variation", a: N.pl, b: P.pl }, { kind: "pct" as const, label: "%", a: N.pl, b: P.pl }] : [])];

  slides.push({ key: "p_cr", title: `Compte de résultat ${fyLabel(N.fy, s)}`, notesKey: "slide:p_cr", body: <PLTable compact unit={unit} rows={PL_ROWS} cols={cmpCols} /> });

  if (P) {
    const a = P.pl, b = N.pl, da = derive(a), db = derive(b);
    slides.push({
      key: "p_bridge", title: `Du résultat ${fyLabel(P.fy, s)} au résultat ${fyLabel(N.fy, s)}`, notesKey: "slide:p_bridge",
      body: (
        <Waterfall steps={[
          { label: `Résultat ${fyLabel(P.fy, s)}`, value: da.netResult, total: true },
          { label: "Chiffre d'affaires", value: b.revenue - a.revenue },
          { label: "Achats consommés", value: -(b.consumption - a.consumption) },
          { label: "Charges externes", value: -(b.externalCharges - a.externalCharges) },
          { label: "Autres produits", value: b.otherOperating - a.otherOperating },
          { label: "Impôts et taxes", value: -(b.taxes - a.taxes) },
          { label: "Personnel", value: -(b.personnel - a.personnel) },
          { label: "Dotations", value: -(b.depreciation - a.depreciation) },
          { label: "Financier", value: b.financial - a.financial },
          { label: "Exceptionnel", value: b.exceptional - a.exceptional },
          { label: "Impôt", value: -(b.incomeTax - a.incomeTax) },
          { label: `Résultat ${fyLabel(N.fy, s)}`, value: db.netResult, total: true },
        ]} />
      ),
    });
  }

  const breakdown = (prefixes: string[], title: string) => {
    const bn = accountBreakdown(r, ymsN, prefixes), bp = accountBreakdown(r, ymsP, prefixes);
    const keys = [...new Set([...Object.keys(bn), ...Object.keys(bp)])].filter((k) => Math.abs(bn[k] ?? 0) + Math.abs(bp[k] ?? 0) > 0.5).sort((x, y) => (bn[y] ?? 0) - (bn[x] ?? 0));
    const tn = keys.reduce((t, k) => t + (bn[k] ?? 0), 0), tp = keys.reduce((t, k) => t + (bp[k] ?? 0), 0);
    return (
      <SimpleTable head={[title, ...(P ? [yl[yl.length - 2]] : []), yl[yl.length - 1], ...(P ? ["Variation", "%"] : []), "Part"]} rows={[
        ...keys.map((k) => [`${k} · ${PCG3[k] ?? r.accounts[k] ?? ""}`, ...(P ? [fmtUnit(bp[k] ?? 0, unit)] : []), fmtUnit(bn[k] ?? 0, unit), ...(P ? [fmtUnit((bn[k] ?? 0) - (bp[k] ?? 0), unit), pct(bn[k] ?? 0, bp[k] ?? 0)] : []), tn ? fmtPct((bn[k] ?? 0) / tn) : ""]),
        ["Total", ...(P ? [fmtUnit(tp, unit)] : []), fmtUnit(tn, unit), ...(P ? [fmtUnit(tn - tp, unit), pct(tn, tp)] : []), ""],
      ]} />
    );
  };

  slides.push({
    key: "p_ca", title: "Chiffre d'affaires et marge", notesKey: "slide:p_ca",
    body: (
      <div className="space-y-4">
        {breakdown(["70"], "Chiffre d'affaires par nature")}
        <SimpleTable head={["", ...yl]} rows={[
          ["Marge brute", ...years.map((y) => fmtUnit(derive(y.pl).grossMargin, unit))],
          ["Taux de marge brute", ...years.map((y) => fmtPct(y.pl.revenue ? derive(y.pl).grossMargin / y.pl.revenue : 0))],
        ]} />
        <div><Caption>Chiffre d'affaires mensuel</Caption><MonthlyBars months={v.months} current={v.months.find((m) => m.ym === N.lastYm)!} startMonth={s} get={(p) => p.revenue} /></div>
      </div>
    ),
  });
  slides.push({
    key: "p_personnel", title: "Charges de personnel", notesKey: "slide:p_personnel",
    body: (
      <div className="space-y-4">
        {breakdown(["64"], "Frais de personnel par nature")}
        <SimpleTable head={["", ...yl]} rows={[
          ["Frais de personnel / CA", ...years.map((y) => fmtPct(y.pl.revenue ? y.pl.personnel / y.pl.revenue : 0))],
          ["Frais de personnel / valeur ajoutée", ...years.map((y) => { const va = derive(y.pl).valueAdded; return va ? fmtPct(y.pl.personnel / va) : "—"; })],
        ]} />
      </div>
    ),
  });
  slides.push({ key: "p_externes", title: "Charges externes", notesKey: "slide:p_externes", body: breakdown(["604", "605", "606", "61", "62"], "Charges externes par nature") });
  slides.push({
    key: "p_autres", title: "Autres éléments du résultat", notesKey: "slide:p_autres",
    body: (
      <SimpleTable head={["", ...yl]} rows={[
        ["Autres produits et charges d'exploitation", ...years.map((y) => fmtUnit(y.pl.otherOperating, unit))],
        ["Impôts et taxes", ...years.map((y) => fmtUnit(-y.pl.taxes, unit))],
        ["Dotations nettes aux amortissements et provisions", ...years.map((y) => fmtUnit(-y.pl.depreciation, unit))],
        ["Résultat financier", ...years.map((y) => fmtUnit(y.pl.financial, unit))],
        ["Résultat exceptionnel", ...years.map((y) => fmtUnit(y.pl.exceptional, unit))],
        ["Impôt sur les sociétés et participation", ...years.map((y) => fmtUnit(-y.pl.incomeTax, unit))],
        ["Capacité d'autofinancement", ...years.map((y) => fmtUnit(derive(y.pl).caf, unit))],
      ]} />
    ),
  });
  const sec = sectorBlock(r, v, unit);
  if (sec) slides.push({ ...sec, notesKey: "slide:secteur" });
  slides.push({ key: "p_bilan", title: `Bilan au ${ymLabel(N.lastYm)}`, notesKey: "slide:p_bilan", body: <BalanceTable years={years} s={s} unit={unit} /> });
  const fin = years.map((y) => { const p = all.find((z) => z.fy === y.fy - 1); return p ? { y, t: financingTable(p.bs, y.bs, y.pl) } : null; }).filter(Boolean) as { y: YearData; t: ReturnType<typeof financingTable> }[];
  if (fin.length) slides.push({ key: "p_financement", title: "Tableau de financement", notesKey: "slide:p_financement", body: <FinancingTable rows={fin} s={s} unit={unit} /> });
  slides.push({
    key: "p_tresorerie", title: "Trésorerie", notesKey: "slide:p_tresorerie",
    body: (
      <div className="space-y-4">
        <BalanceLines months={v.months.filter((m) => m.fy >= (P ?? N).fy && m.fy <= N.fy)} series={[{ name: "Trésorerie", color, get: (m) => m.bs.cash, width: 2.4 }, { name: "Dette financière", color: "#d64545", get: (m) => m.bs.financialDebt + m.bs.currentAccounts }]} />
        <SimpleTable head={["", ...yl]} rows={[
          ["Trésorerie de clôture", ...years.map((y) => fmtUnit(y.bs.cash, unit))],
          ["Dettes financières et comptes courants", ...years.map((y) => fmtUnit(y.bs.financialDebt + y.bs.currentAccounts, unit))],
          ["Endettement financier net", ...years.map((y) => fmtUnit(y.bs.financialDebt + y.bs.currentAccounts - y.bs.cash, unit))],
          ["Trésorerie minimale de l'exercice", ...years.map((y) => fmtUnit(Math.min(...v.months.filter((m) => m.fy === y.fy).map((m) => m.bs.cash)), unit))],
        ]} />
      </div>
    ),
  });
  return slides;
}

