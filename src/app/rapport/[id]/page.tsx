import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { normalizeForecast } from "@/lib/forecast/defaults";
import { computeForecast } from "@/lib/forecast/engine";
import { normalizeBranding } from "@/lib/branding";
import { Report } from "@/components/report/Report";
import { PrintBar } from "@/components/report/PrintBar";

export const dynamic = "force-dynamic";

export default async function RapportPage({ params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data: p } = await supabase
    .from("projects")
    .select("id, name, type, data, organizations(name, branding), dossiers(name)")
    .eq("id", params.id)
    .maybeSingle();
  if (!p || p.type !== "previsionnel") notFound();
  const org = p.organizations as any;
  const input = normalizeForecast(p.data, (p.dossiers as any)?.name ?? "");
  const result = computeForecast(input);
  const branding = normalizeBranding(org?.branding, org?.name ?? "");
  const file = `${input.companyName || "Previsionnel"} - ${p.name}`.replace(/[^\p{L}\p{N} _.-]/gu, "");

  return (
    <div className="min-h-screen bg-slate-200">
      <PrintBar backHref={`/projets/${p.id}`} fileName={file} />
      <div className="py-8">
        <Report input={input} result={result} branding={branding} report={input.report!} />
      </div>
    </div>
  );
}
