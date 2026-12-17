import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { applyScenario, computeAllScenarios } from "@/lib/forecast/scenarios";
import { normalizeForecast } from "@/lib/forecast/defaults";
import { forecastWorkbook } from "@/lib/forecast/excel";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data: p } = await supabase.from("projects").select("name, type, data").eq("id", params.id).maybeSingle();
  if (!p || p.type !== "previsionnel") return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  const central = normalizeForecast(p.data);
  const all = computeAllScenarios(central);
  const input = applyScenario(central, central.scenarios.active);
  const buf = await forecastWorkbook(p.name, input, all[central.scenarios.active], all);
  const file = `${p.name.replace(/[^\p{L}\p{N} _.-]/gu, "").trim() || "previsionnel"}.xlsx`;
  return new NextResponse(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file)}`,
    },
  });
}
