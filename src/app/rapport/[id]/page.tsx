import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { normalizeForecast } from "@/lib/forecast/defaults";
import { applyScenario, computeAllScenarios } from "@/lib/forecast/scenarios";
import { computeForecast } from "@/lib/forecast/engine";
import { normalizeValuation } from "@/lib/valuation/defaults";
import { computeValuation } from "@/lib/valuation/engine";
import { normalizeBranding } from "@/lib/branding";
import { Report } from "@/components/report/Report";
import { ValuationReport } from "@/components/report/ValuationReport";
import { PrintBar } from "@/components/report/PrintBar";
import { ReportingReport } from "@/components/report/ReportingReport";
import { normalizeReporting } from "@/lib/reporting/defaults";
import { budgetFromForecast, buildView } from "@/lib/reporting/engine";

export const dynamic = "force-dynamic";

export default async function RapportPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data: p } = await supabase
    .from("projects")
    .select("id, name, type, data, dossier_id, organizations(name, branding), dossiers(name)")
    .eq("id", params.id)
    .maybeSingle();
  if (!p) notFound();
  const org = p.organizations as any;
  const dossierName = (p.dossiers as any)?.name ?? "";
  const branding = normalizeBranding(org?.branding, org?.name ?? "");

  let body: React.ReactNode;
  let company: string;
  if (p.type === "reporting") {
    const rp = normalizeReporting(p.data, dossierName);
    let budget = null;
    if (rp.budgetProjectId) {
      const { data: fp } = await supabase.from("projects").select("data").eq("id", rp.budgetProjectId).maybeSingle();
      if (fp) {
        const fi = normalizeForecast(fp.data, dossierName);
        budget = budgetFromForecast(fi, computeForecast(applyScenario(fi, fi.scenarios.active)));
      }
    }
    company = rp.companyName || dossierName;
    body = <ReportingReport r={rp} v={buildView(rp, budget)} branding={branding} report={rp.report!} />;
  } else if (p.type === "valorisation") {
    const v = normalizeValuation(p.data, dossierName);
    let forecast = null;
    if (v.methods.dcf.source === "previsionnel" && v.methods.dcf.forecastProjectId) {
      const { data: fp } = await supabase.from("projects").select("data").eq("id", v.methods.dcf.forecastProjectId).maybeSingle();
      if (fp) {
        const fi = normalizeForecast(fp.data, dossierName);
        forecast = computeForecast(applyScenario(fi, fi.scenarios.active));
      }
    }
    company = v.companyName || dossierName;
    body = <ValuationReport v={v} r={computeValuation(v, forecast)} branding={branding} report={v.report!} />;
  } else {
    const central = normalizeForecast(p.data, dossierName);
    const all = computeAllScenarios(central);
    const input = applyScenario(central, central.scenarios.active);
    company = input.companyName || dossierName;
    body = <Report input={input} result={all[central.scenarios.active]} branding={branding} report={input.report!} all={all} />;
  }
  const file = `${company || "Rapport"} - ${p.name}`.replace(/[^\p{L}\p{N} _.-]/gu, "");

  return (
    <div className="min-h-screen bg-slate-200">
      <PrintBar backHref={`/projets/${p.id}`} fileName={file} />
      <div className="report-wrap py-8">{body}</div>
    </div>
  );
}
