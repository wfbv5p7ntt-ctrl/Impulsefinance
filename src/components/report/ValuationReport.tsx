import type { Branding } from "@/lib/branding";
import type { ReportSettings } from "@/lib/forecast/types";
import type { NormativePL, ValuationInput, ValuationResult } from "@/lib/valuation/types";
import { BS_LINES, DIAGNOSTIC, PL_LINES, VALUATION_SECTIONS } from "@/lib/valuation/defaults";
import { CAP_LABELS, MULTIPLE_LABELS } from "@/lib/valuation/engine";
import { fmtEur, fmtPct } from "@/lib/format";
import { ValuationChart } from "@/components/valuation/ValuationChart";
import { Comment, Paragraphs, ReportDocument, SimpleTable, type PageDef } from "./ReportDocument";

function CalcBlock({ rows }: { rows: [string, number | string, boolean?][] }) {
  return (
    <div className="space-y-1 rounded-md bg-slate-50 p-3 text-[12px]">
      {rows.map(([l, v, total], i) => (
        <div key={i} className={`flex justify-between gap-4 ${total ? "border-t border-slate-300 pt-1 font-semibold text-slate-900" : "text-slate-600"}`}>
          <span>{l}</span>
          <span className="tabular-nums">{typeof v === "number" ? fmtEur(v) : v}</span>
        </div>
      ))}
    </div>
  );
}

const AGG: [keyof NormativePL, string, boolean?][] = [
  ["revenue", "Chiffre d'affaires", true], ["consumption", "Achats consommés"], ["externalCharges", "Charges externes"],
  ["taxes", "Impôts et taxes"], ["personnel", "Frais de personnel"], ["ebitda", "EBE", true], ["depreciation", "Dotations"],
  ["ebit", "Résultat d'exploitation", true], ["financialResult", "Résultat financier"], ["exceptionalResult", "Résultat exceptionnel"],
  ["incomeTax", "Impôt sur les sociétés"], ["netResult", "Résultat net", true], ["caf", "Capacité d'autofinancement"],
];
const CHARGES = new Set(["consumption", "externalCharges", "taxes", "personnel", "depreciation", "incomeTax"]);
const sg = (k: string, v: number) => (CHARGES.has(k) ? -v : v);

export function ValuationReport({ v, r, branding, report }: { v: ValuationInput; r: ValuationResult; branding: Branding; report: ReportSettings }) {
  const color = report.coverColor || branding.color;
  const on = (k: string) => !!report.sections[k];
  const company = v.companyName || v.diagnostic.denomination || "La société";
  const date = new Date(v.valuationDate + "T00:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
  const c = v.comments;
  const rc = report.comments;
  const s = r.synthesis;
  const sel = v.synthesis.selected;
  const included = new Set(r.methods.filter((m) => sel[m.key]?.on && !(m.key === "dcf" && r.dcf.error)).map((m) => m.key));
  const wTot = r.methods.filter((m) => included.has(m.key)).reduce((a, m) => a + sel[m.key].weight, 0);
  const vars: Record<string, string> = {
    societe: company, date, valeur: fmtEur(s.retained), bas: fmtEur(s.low), haut: fmtEur(s.high),
    mandant: `la direction de ${company}`, cabinet: branding.firmName,
  };
  const attestation = report.attestation.replace(/\{(\w+)\}/g, (m, k) => vars[k] ?? m);
  const toEquity = (ev: number): [string, number, boolean?][] => [
    ["Valeur d'entreprise", ev],
    [r.netDebt >= 0 ? "− Endettement financier net" : "+ Trésorerie nette", Math.abs(r.netDebt)],
    ...(r.adjustmentsTotal ? [["± Ajustements", r.adjustmentsTotal] as [string, number]] : []),
    ["= Valeur des titres", ev - r.netDebt + r.adjustmentsTotal, true],
  ];

  const pages: PageDef[] = [];
  const add = (key: string, title: string, body: React.ReactNode) =>
    pages.push({ key, title, group: VALUATION_SECTIONS.find((x) => x.key === key)?.group ?? "", body });

  if (on("attestation")) {
    add("attestation", "Lettre de l'évaluateur", (
      <>
        <Paragraphs text={attestation} />
        <div className="mt-10 flex justify-end">
          <div className="w-64 text-[12px] text-slate-700">
            <p>{branding.city ? `Fait à ${branding.city}, le ${date}` : `Fait le ${date}`}</p>
            <p className="mt-2 font-semibold">{branding.signatoryName || "[Signataire]"}</p>
            <p>{branding.signatoryTitle}</p>
            <p className="text-slate-500">{branding.firmName}</p>
            <div className="mt-3 h-20 rounded border border-dashed border-slate-300 text-center text-[10px] leading-[5rem] text-slate-400">Signature et cachet</div>
          </div>
        </div>
      </>
    ));
  }
  if (on("synthese")) {
    add("synthese", "Synthèse de la valorisation", (
      <>
        <div className="mb-5 grid grid-cols-3 gap-3">
          {[["Valeur retenue des titres", fmtEur(s.retained)], ["Fourchette basse", fmtEur(s.low)], ["Fourchette haute", fmtEur(s.high)]].map(([l, x], i) => (
            <div key={l} className={`rounded-md p-3 ${i === 0 ? "text-white" : "bg-slate-50"}`} style={i === 0 ? { background: color } : undefined}>
              <div className="text-[10px] uppercase tracking-wider opacity-80">{l}</div>
              <div className="mt-1 text-[16px] font-semibold">{x}</div>
            </div>
          ))}
        </div>
        <SimpleTable head={["Méthode", "Valeur des titres", "Retenue", "Pondération"]} rows={r.methods.map((m) => [
          m.label, fmtEur(m.value), included.has(m.key) ? "Oui" : "—", included.has(m.key) && wTot ? fmtPct(sel[m.key].weight / wTot) : "",
        ])} />
        <div className="mt-5"><ValuationChart methods={r.methods} included={included} low={s.low} high={s.high} retained={s.retained} color={color} /></div>
        {v.synthesis.comment.trim() && <div className="mt-4"><Paragraphs text={v.synthesis.comment} /></div>}
        <Comment text={rc.synthese} color={color} />
      </>
    ));
  }
  if (on("diagnostic")) {
    DIAGNOSTIC.filter((d) => d.key !== "swot").forEach((d) => {
      const filled = d.fields.filter(([k]) => (v.diagnostic[k] ?? "").trim());
      if (!filled.length) return;
      add("diagnostic", `Diagnostic — ${d.title}`, (
        <div className="space-y-4">
          {filled.map(([k, l]) => (
            <div key={k}>
              <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color }}>{l}</div>
              <Paragraphs text={v.diagnostic[k]} />
            </div>
          ))}
        </div>
      ));
    });
  }
  if (on("swot")) {
    const q = (k: string, l: string, bg: string) => (
      <div className="rounded-md p-3" style={{ background: bg }}>
        <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-700">{l}</div>
        <p className="whitespace-pre-line text-[12px] text-slate-700">{v.diagnostic[k] || "—"}</p>
      </div>
    );
    add("swot", "SWOT et incidence sur la valeur", (
      <>
        <div className="grid grid-cols-2 gap-3">
          {q("forces", "Forces", "#ecfdf5")}{q("faiblesses", "Faiblesses", "#fef2f2")}
          {q("opportunites", "Opportunités", "#eff6ff")}{q("menaces", "Menaces", "#fffbeb")}
        </div>
        {(v.diagnostic.incidence || v.diagnostic.prime) && (
          <div className="mt-5 space-y-3">
            {v.diagnostic.incidence && <div><div className="mb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color }}>Incidence sur la valeur</div><Paragraphs text={v.diagnostic.incidence} /></div>}
            {v.diagnostic.prime && <div><div className="mb-1 text-[11px] font-semibold uppercase tracking-wider" style={{ color }}>Prime ou décote envisagée</div><Paragraphs text={v.diagnostic.prime} /></div>}
          </div>
        )}
      </>
    ));
  }
  if (on("historique")) {
    add("historique", "Comptes historiques", (
      <>
        <SimpleTable head={["Compte de résultat", ...v.years.map((y) => y.label)]} rows={AGG.map(([k, l]) => [l, ...r.originalYears.map((p) => fmtEur(sg(k, p[k])))])} />
        <div className="mt-5">
          <SimpleTable head={["Bilan", ...v.years.map((y) => y.label)]} rows={BS_LINES.map((b) => [b.label, ...v.years.map((y) => fmtEur(y.bs[b.key]))])} />
        </div>
        <Comment text={rc.historique} color={color} />
      </>
    ));
  }
  if (on("retraitements")) {
    add("retraitements", "Retraitements et compte de résultat normatif", (
      <>
        {v.restatements.length > 0 ? (
          <SimpleTable head={["Retraitement", "Ligne", ...v.years.map((y) => y.label), "Effet IS"]} rows={v.restatements.map((x) => [
            x.label, PL_LINES.find((l) => l.key === x.line)?.label ?? "", ...x.amounts.map((a) => fmtEur(a)), x.taxEffect ? "Oui" : "Non",
          ])} />
        ) : <p className="text-[12px] text-slate-600">Aucun retraitement n'a été jugé nécessaire.</p>}
        <div className="mt-5">
          <SimpleTable
            head={["", ...v.years.map((y) => `${y.label} retraité`), "Normatif"]}
            rows={AGG.map(([k, l]) => [l, ...r.restatedYears.map((p) => fmtEur(sg(k, p[k]))), fmtEur(sg(k, r.normative[k]))])}
          />
        </div>
        <p className="mt-2 text-[11px] text-slate-500">
          Pondération : {v.years.map((y, i) => `${y.label} ${v.weights[i]}`).join(" · ")}{v.normative.excludeExceptional ? " — résultat exceptionnel exclu" : ""}.
        </p>
        <Comment text={rc.retraitements} color={color} />
      </>
    ));
  }
  if (on("patrimoniale")) {
    const pm = v.methods.patrimonial;
    add("patrimoniale", "Approche patrimoniale", (
      <>
        <CalcBlock rows={[
          ["Actif net comptable", r.patrimonial.anc],
          ...pm.revaluations.map((x) => [`+ ${x.label}`, x.amount] as [string, number]),
          ["= Actif net comptable corrigé", r.patrimonial.ancc, true],
          ...(pm.goodwill ? [
            ["Résultat net normatif", r.normative.netResult],
            [`− Rémunération de l'ANCC à ${pm.assetReturnRate} %`, r.patrimonial.ancc * pm.assetReturnRate / 100],
            ["= Superbénéfice", r.patrimonial.superProfit],
            [`Goodwill (rente sur ${pm.years} ans actualisée à ${pm.discountRate} %)`, r.patrimonial.goodwill],
          ] as [string, number][] : []),
          ["Valeur patrimoniale des titres", r.patrimonial.value, true],
        ]} />
        <Comment text={c.patrimoniale} color={color} />
      </>
    ));
  }
  if (on("comparables") && v.methods.multiples.length) {
    add("comparables", "Approche par les multiples", (
      <>
        <SimpleTable head={["Agrégat normatif", "Montant", "Multiple", "Valeur d'entreprise", "Valeur des titres"]} rows={v.methods.multiples.map((m, i) => {
          const b = m.base === "revenue" ? r.normative.revenue : m.base === "ebitda" ? r.normative.ebitda : m.base === "ebit" ? r.normative.ebit : r.normative.netResult;
          return [MULTIPLE_LABELS[m.base], fmtEur(b), String(m.multiple).replace(".", ","), r.multiples[i].ev === null ? "—" : fmtEur(r.multiples[i].ev!), fmtEur(r.multiples[i].value)];
        })} />
        <div className="mt-4"><CalcBlock rows={[[r.netDebt >= 0 ? "Endettement financier net" : "Trésorerie nette", Math.abs(r.netDebt)], ...v.bridge.adjustments.map((a) => [a.label, a.amount] as [string, number])]} /></div>
        <Comment text={c.comparables} color={color} />
      </>
    ));
  }
  if (on("rentabilite") && v.methods.capitalisation.length) {
    add("rentabilite", "Approche par la rentabilité", (
      <>
        <SimpleTable head={["Agrégat normatif", "Montant", "Taux", "Valeur capitalisée", "Valeur des titres"]} rows={v.methods.capitalisation.map((cp, i) => {
          const b = cp.base === "ebitda" ? r.normative.ebitda : cp.base === "ebit" ? r.normative.ebit : cp.base === "caf" ? r.normative.caf : r.normative.netResult;
          return [CAP_LABELS[cp.base], fmtEur(b), `${String(cp.rate).replace(".", ",")} %`, fmtEur(cp.rate ? b / (cp.rate / 100) : 0), fmtEur(r.capitalisation[i].value)];
        })} />
        <Comment text={c.rentabilite} color={color} />
      </>
    ));
  }
  if (on("reprenabilite")) {
    const bo = v.methods.buyout;
    add("reprenabilite", "Approche par la reprenabilité", (
      <>
        <p className="mb-3 text-[12px] text-slate-600">Prix qu'un repreneur peut financer à partir des flux de la société : dette remboursable sur {bo.loanYears} ans au taux de {bo.loanRate} % et apport personnel de {bo.equityShare} % du prix.</p>
        <CalcBlock rows={[
          ["CAF normative", r.normative.caf],
          ["− Investissements de maintien", bo.maintenanceCapex],
          ["− Remboursements d'emprunts existants", bo.existingLoanRepayments],
          ["= Flux disponible", r.buyout.freeFlow],
          [`Capacité de remboursement (${bo.debtShare} %)`, r.buyout.annualCapacity],
          ["Dette finançable", r.buyout.debt],
          ["Apport du repreneur", r.buyout.equity],
          ["Prix finançable", r.buyout.value, true],
        ]} />
        <Comment text={c.reprenabilite} color={color} />
      </>
    ));
  }
  if (on("dcf")) {
    const d = v.methods.dcf;
    add("dcf", "Actualisation des flux de trésorerie (DCF)", r.dcf.error ? <p className="text-[12px] text-slate-600">Méthode non mise en œuvre : {r.dcf.error}</p> : (
      <>
        <SimpleTable head={["", ...r.dcf.flows.map((f) => f.label), "Terminale"]} rows={[
          ["Flux disponible", ...r.dcf.flows.map((f) => fmtEur(f.fcf)), fmtEur(r.dcf.terminal)],
          ["Valeur actualisée", ...r.dcf.flows.map((f) => fmtEur(f.discounted)), fmtEur(r.dcf.terminalDiscounted)],
        ]} />
        <p className="my-3 text-[11px] text-slate-500">
          Flux {d.source === "previsionnel" ? "issus du prévisionnel du dossier" : "construits à partir du normatif"} · taux d'actualisation {d.discountRate} % · croissance perpétuelle {d.perpetualGrowth} %.
        </p>
        <CalcBlock rows={[["Somme des flux actualisés", r.dcf.flows.reduce((a, f) => a + f.discounted, 0)], ["+ Valeur terminale actualisée", r.dcf.terminalDiscounted], ...toEquity(r.dcf.ev)]} />
        <Comment text={c.dcf} color={color} />
      </>
    ));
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

  return <ReportDocument pages={pages} branding={branding} report={report} company={company} period={`Évaluation au ${date}`} sections={VALUATION_SECTIONS} />;
}
