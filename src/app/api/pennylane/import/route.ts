import { NextResponse } from "next/server";
import { fetchTrialBalance, mapTrialBalance } from "@/lib/pennylane";
import { isDate, pennylaneTokenFor } from "@/lib/pennylaneAccess";

export async function POST(req: Request) {
  const { projectId, periodStart, periodEnd } = await req.json();
  if (!isDate(periodStart) || !isDate(periodEnd)) return NextResponse.json({ error: "Dates invalides" }, { status: 400 });
  const access = await pennylaneTokenFor(projectId);
  if ("error" in access) return access.error;
  try {
    return NextResponse.json(mapTrialBalance(await fetchTrialBalance(access.token, periodStart, periodEnd)));
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Erreur Pennylane" }, { status: 502 });
  }
}
