import type { PL } from "@/lib/reporting/types";
import { derive } from "@/lib/reporting/engine";
import { fmtUnit, type Unit } from "@/components/forecast/FinTable";

const nf1 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export interface PLRow { label: string; get: (p: PL) => number; total?: boolean; pct?: boolean; cost?: boolean }

/** Lignes du compte de résultat de gestion (charges affichées en négatif) */
export const PL_ROWS: PLRow[] = [
  { label: "Chiffre d'affaires", get: (p) => p.revenue, total: true },
  { label: "Achats consommés", get: (p) => -p.consumption, cost: true },
  { label: "Marge brute", get: (p) => derive(p).grossMargin, total: true },
  { label: "Charges externes", get: (p) => -p.externalCharges, cost: true },
  { label: "Autres produits et charges d'exploitation", get: (p) => p.otherOperating },
  { label: "Impôts et taxes", get: (p) => -p.taxes, cost: true },
  { label: "Frais de personnel", get: (p) => -p.personnel, cost: true },
  { label: "Excédent brut d'exploitation", get: (p) => derive(p).ebitda, total: true },
  { label: "Dotations nettes aux amortissements et provisions", get: (p) => -p.depreciation, cost: true },
  { label: "Résultat d'exploitation", get: (p) => derive(p).ebit, total: true },
  { label: "Résultat financier", get: (p) => p.financial },
  { label: "Résultat exceptionnel", get: (p) => p.exceptional },
  { label: "Impôt sur les sociétés", get: (p) => -p.incomeTax, cost: true },
  { label: "Résultat net", get: (p) => derive(p).netResult, total: true },
  { label: "Marge brute (% du CA)", get: (p) => (p.revenue ? derive(p).grossMargin / p.revenue : 0), pct: true },
  { label: "EBE (% du CA)", get: (p) => (p.revenue ? derive(p).ebitda / p.revenue : 0), pct: true },
];

export const SIG_ROWS: PLRow[] = [
  { label: "Chiffre d'affaires", get: (p) => p.revenue },
  { label: "Consommations de l'exercice", get: (p) => -p.consumption, cost: true },
  { label: "Marge globale", get: (p) => derive(p).grossMargin, total: true },
  { label: "Consommations en provenance des tiers", get: (p) => -p.externalCharges, cost: true },
  { label: "Valeur ajoutée", get: (p) => derive(p).valueAdded, total: true },
  { label: "Autres produits et charges d'exploitation", get: (p) => p.otherOperating },
  { label: "Impôts, taxes et versements assimilés", get: (p) => -p.taxes, cost: true },
  { label: "Charges de personnel", get: (p) => -p.personnel, cost: true },
  { label: "Excédent brut d'exploitation", get: (p) => derive(p).ebitda, total: true },
  { label: "Dotations nettes", get: (p) => -p.depreciation, cost: true },
  { label: "Résultat d'exploitation", get: (p) => derive(p).ebit, total: true },
  { label: "Résultat financier", get: (p) => p.financial },
  { label: "Résultat courant avant impôts", get: (p) => derive(p).ebit + p.financial, total: true },
  { label: "Résultat exceptionnel", get: (p) => p.exceptional },
  { label: "Impôt sur les bénéfices", get: (p) => -p.incomeTax, cost: true },
  { label: "Résultat de l'exercice", get: (p) => derive(p).netResult, total: true },
  { label: "Capacité d'autofinancement", get: (p) => derive(p).caf },
];

export type Col =
  | { kind: "value"; label: string; pl: PL | null; muted?: boolean }
  | { kind: "diff"; label: string; a: PL | null; b: PL | null }
  | { kind: "pct"; label: string; a: PL | null; b: PL | null };

/** Tableau de compte de résultat à colonnes libres (valeurs, écarts, écarts en %). */
export function PLTable({ rows, cols, unit, groups, compact }: { rows: PLRow[]; cols: Col[]; unit: Unit; groups?: { label: string; span: number }[]; compact?: boolean }) {
  const cell = compact ? "!px-1.5 !py-[3px] text-[10px]" : "";
  return (
    <div className={compact ? "" : "overflow-x-auto"}>
      <table className={`table-fin ${compact ? "w-full text-[10px]" : ""}`}>
        <thead>
          {groups && (
            <tr>
              <th className={cell} />
              {groups.map((g, i) => <th key={i} colSpan={g.span} className={`${cell} !text-center`}>{g.label}</th>)}
            </tr>
          )}
          <tr>
            <th className={`${cell} ${compact ? "min-w-[120px]" : "min-w-[240px]"}`}>{unit === "keur" ? "en k€" : "en €"}</th>
            {cols.map((c, i) => <th key={i} className={`${cell} ${c.kind !== "value" ? "bg-brand-50 text-brand-700" : c.muted ? "italic text-slate-400" : ""}`}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.label} className={r.total ? "total" : ""}>
              <td className={cell}>{r.label}</td>
              {cols.map((c, i) => {
                if (c.kind === "value") {
                  if (!c.pl) return <td key={i} className={cell}>—</td>;
                  const v = r.get(c.pl);
                  return <td key={i} className={`${cell} ${c.muted ? "italic text-slate-400" : v < -0.5 && !r.pct ? "text-red-600" : ""}`}>{r.pct ? `${nf1.format(v * 100)} %` : fmtUnit(v, unit)}</td>;
                }
                if (!c.a || !c.b) return <td key={i} className={`${cell} bg-brand-50/40`}>—</td>;
                const a = r.get(c.a), b = r.get(c.b);
                const d = a - b;
                const good = d >= 0;
                if (c.kind === "diff") {
                  return <td key={i} className={`${cell} bg-brand-50/40 ${Math.abs(d) < 0.5 ? "" : good ? "text-emerald-700" : "text-red-600"}`}>{r.pct ? `${d >= 0 ? "+" : ""}${nf1.format(d * 100)} pt` : `${d > 0 ? "+" : ""}${fmtUnit(d, unit)}`}</td>;
                }
                if (r.pct || Math.abs(b) < 0.5) return <td key={i} className={`${cell} bg-brand-50/40`}>—</td>;
                const p = d / Math.abs(b);
                return <td key={i} className={`${cell} bg-brand-50/40 ${good ? "text-emerald-700" : "text-red-600"}`}>{`${p >= 0 ? "+" : ""}${nf1.format(p * 100)} %`}</td>;
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
