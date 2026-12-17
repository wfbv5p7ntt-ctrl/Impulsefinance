"use client";

import type { Address, Company, LegalForm } from "@/lib/legal/types";
import type { Field } from "@/lib/legal/operations";
import { FORMS, partyName } from "@/lib/legal/helpers";

export function Labeled({ label, help, children, wide }: { label: string; help?: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <label className="label normal-case tracking-normal">{label}</label>
      {children}
      {help && <p className="mt-0.5 text-xs text-slate-400">{help}</p>}
    </div>
  );
}

export function AddressInput({ value, onChange, disabled }: { value: Address | undefined; onChange: (a: Address) => void; disabled?: boolean }) {
  const a = value ?? { line: "", zip: "", city: "", country: "France" };
  const set = (k: keyof Address, v: string) => onChange({ ...a, [k]: v });
  return (
    <div className="grid grid-cols-[1fr_90px_1fr] gap-1.5">
      <input className="input col-span-3" placeholder="Numéro et voie" value={a.line} disabled={disabled} onChange={(e) => set("line", e.target.value)} />
      <input className="input" placeholder="CP" value={a.zip} disabled={disabled} onChange={(e) => set("zip", e.target.value)} />
      <input className="input" placeholder="Ville" value={a.city} disabled={disabled} onChange={(e) => set("city", e.target.value)} />
      <input className="input" placeholder="Pays" value={a.country} disabled={disabled} onChange={(e) => set("country", e.target.value)} />
    </div>
  );
}

export function PartySelect({ company, value, onChange, disabled, empty = "—" }: { company: Company; value: string; onChange: (v: string) => void; disabled?: boolean; empty?: string }) {
  return (
    <select className="input" value={value ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      <option value="">{empty}</option>
      {company.parties.map((p) => <option key={p.id} value={p.id}>{partyName(p)}</option>)}
    </select>
  );
}

/** Champ d'une opération (formulaire généré depuis le catalogue) */
export function FieldInput({ field, value, onChange, company, answers, disabled }: {
  field: Field; value: any; onChange: (v: any) => void; company: Company; answers: Record<string, any>; disabled?: boolean;
}) {
  if (field.show && !field.show(answers, company)) return null;
  const wide = field.type === "textarea" || field.type === "list" || field.type === "address";
  let input: React.ReactNode;
  switch (field.type) {
    case "textarea":
      input = <textarea className="input min-h-[90px]" value={value ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value)} />;
      break;
    case "number":
    case "money":
      input = (
        <div className="relative">
          <input className="input pr-7 text-right tabular-nums" type="number" step="any" value={value ?? ""} disabled={disabled}
            onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))} />
          {field.type === "money" && <span className="pointer-events-none absolute right-2 top-1.5 text-sm text-slate-400">€</span>}
        </div>
      );
      break;
    case "date":
      input = <input className="input" type="date" value={value ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value)} />;
      break;
    case "select":
      input = (
        <select className="input" value={value ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
          <option value="">—</option>
          {field.options?.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
        </select>
      );
      break;
    case "form":
      input = (
        <select className="input" value={value ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value as LegalForm)}>
          <option value="">—</option>
          {(Object.keys(FORMS) as LegalForm[]).filter((k) => k !== company.form).map((k) => <option key={k} value={k}>{FORMS[k].label} — {FORMS[k].long}</option>)}
        </select>
      );
      break;
    case "party":
      input = <PartySelect company={company} value={value} onChange={onChange} disabled={disabled} empty="Choisir une personne du dossier" />;
      break;
    case "bool":
      return (
        <label className="flex items-start gap-2 text-sm text-slate-700 sm:col-span-2">
          <input type="checkbox" className="mt-0.5" checked={!!value} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
          <span>{field.label}{field.help && <span className="block text-xs text-slate-400">{field.help}</span>}</span>
        </label>
      );
    case "address":
      input = <AddressInput value={value} onChange={onChange} disabled={disabled} />;
      break;
    case "list": {
      const rows: Record<string, any>[] = Array.isArray(value) ? value : [];
      const item = field.item ?? [];
      input = (
        <div className="space-y-2">
          {rows.map((r, i) => (
            <div key={i} className="relative rounded-md border border-slate-200 bg-slate-50 p-3">
              <div className="grid gap-2 sm:grid-cols-2">
                {item.map((it) => (
                  <FieldInput key={it.key} field={it} value={r[it.key]} company={company} answers={r} disabled={disabled}
                    onChange={(v) => onChange(rows.map((x, j) => (j === i ? { ...x, [it.key]: v } : x)))} />
                ))}
              </div>
              {!disabled && <button type="button" className="absolute right-2 top-1 text-xs text-red-500 hover:underline" onClick={() => onChange(rows.filter((_, j) => j !== i))}>Retirer</button>}
            </div>
          ))}
          {!disabled && (
            <button type="button" className="btn-ghost text-xs" onClick={() => onChange([...rows, Object.fromEntries(item.filter((x) => x.def !== undefined).map((x) => [x.key, x.def]))])}>
              + Ajouter une ligne
            </button>
          )}
        </div>
      );
      break;
    }
    default:
      input = <input className="input" value={value ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value)} />;
  }
  return <Labeled label={field.label} help={field.help} wide={wide}>{input}</Labeled>;
}
