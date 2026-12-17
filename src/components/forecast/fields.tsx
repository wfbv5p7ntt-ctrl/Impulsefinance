"use client";

import { useEffect, useState } from "react";
import { monthLabel } from "@/lib/forecast/engine";

const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });

function parse(s: string): number {
  const clean = s.replace(/\s|\u202f|\u00a0|€|%/g, "").replace(",", ".");
  const n = Number(clean);
  return Number.isFinite(n) ? n : 0;
}

export function NumberField({
  value,
  onChange,
  suffix,
  className = "",
  disabled,
  width = "w-28",
}: {
  value: number;
  onChange: (n: number) => void;
  suffix?: string;
  className?: string;
  disabled?: boolean;
  width?: string;
}) {
  const [text, setText] = useState(nf.format(value));
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!focused) setText(nf.format(value));
  }, [value, focused]);
  return (
    <div className={`relative ${width} ${className}`}>
      <input
        className={`input text-right tabular-nums ${suffix ? "pr-7" : ""}`}
        inputMode="decimal"
        value={text}
        disabled={disabled}
        onFocus={(e) => {
          setFocused(true);
          setText(String(value).replace(".", ","));
          requestAnimationFrame(() => e.target.select());
        }}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          setFocused(false);
          const n = parse(text);
          if (n !== value) onChange(n);
          setText(nf.format(n));
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
      />
      {suffix && <span className="pointer-events-none absolute right-2 top-1.5 text-sm text-slate-400">{suffix}</span>}
    </div>
  );
}

export function TextField({ value, onChange, placeholder, className = "" }: { value: string; onChange: (s: string) => void; placeholder?: string; className?: string }) {
  return <input className={`input ${className}`} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;
}

export function MonthSelect({ start, months, value, onChange, allowNone }: { start: string; months: number; value: number | null; onChange: (m: number | null) => void; allowNone?: boolean }) {
  return (
    <select
      className="input w-32"
      value={value === null ? "" : value}
      onChange={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
    >
      {allowNone && <option value="">Fin du plan</option>}
      {Array.from({ length: months }, (_, m) => (
        <option key={m} value={m}>{monthLabel(start, m)}</option>
      ))}
    </select>
  );
}

export function Section({ title, hint, children, action }: { title: string; hint?: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="card">
      <div className="flex items-center gap-3 border-b border-slate-200 px-5 py-3">
        <div>
          <h2 className="font-medium text-slate-900">{title}</h2>
          {hint && <p className="text-xs text-slate-500">{hint}</p>}
        </div>
        <div className="ml-auto">{action}</div>
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function RemoveButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600" title="Supprimer">
      ✕
    </button>
  );
}
