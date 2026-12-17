import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { computeForecast } from "@/lib/forecast/engine";
import { emptyForecast } from "@/lib/forecast/defaults";
import { forecastWorkbook } from "@/lib/forecast/excel";
import type { ForecastInput } from "@/lib/forecast/types";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const supabase = createClient();
  const { data: p } = await supabase.from("projects").select("name, type, data").eq("id", params.id).maybeSingle();
  if (!p || p.type !== "previsionnel") return NextResponse.json({ error: "Introuvable" }, { status: 404 });
  const base = emptyForecast();
  const s = p.data as Partial<ForecastInput>;
  const input: ForecastInput = { ...base, ...s, opening: { ...base.opening, ...s.opening }, wc: { ...base.wc, ...s.wc }, tax: { ...base.tax, ...s.tax } };
  const buf = await forecastWorkbook(p.name, input, computeForecast(input));
  const file = `${p.name.replace(/[^\p{L}\p{N} _.-]/gu, "").trim() || "previsionnel"}.xlsx`;
  return new NextResponse(buf as ArrayBuffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file)}`,
    },
  });
}
