import { NextResponse } from "next/server";
import { fetchTrialBalance } from "@/lib/pennylane";
import { isDate, pennylaneTokenFor } from "@/lib/pennylaneAccess";

/** Balance brute (mouvements de la période, compte par compte) — utilisée par le reporting mois par mois. */
export async function POST(req: Request) {
  const { projectId, periodStart, periodEnd } = await req.json();
  if (!isDate(periodStart) || !isDate(periodEnd)) return NextResponse.json({ error: "Dates invalides" }, { status: 400 });
  const access = await pennylaneTokenFor(projectId);
  if ("error" in access) return access.error;
  try {
    const rows = await fetchTrialBalance(access.token, periodStart, periodEnd);
    return NextResponse.json({ rows });
  } catch (e: any) {
    return NextResponse.json({ error: e.message ?? "Erreur Pennylane" }, { status: 502 });
  }
}
