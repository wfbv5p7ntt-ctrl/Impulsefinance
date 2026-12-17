import type { FormalityStatus } from "./types";

export const STATUS: Record<FormalityStatus, { l: string; c: string }> = {
  brouillon: { l: "Brouillon", c: "bg-slate-100 text-slate-600" },
  formulaire: { l: "Saisie", c: "bg-sky-50 text-sky-700" },
  documents: { l: "Actes prêts", c: "bg-indigo-50 text-indigo-700" },
  signature: { l: "En signature", c: "bg-amber-50 text-amber-700" },
  signe: { l: "Signé", c: "bg-teal-50 text-teal-700" },
  depot: { l: "Dépôt en cours", c: "bg-violet-50 text-violet-700" },
  cloture: { l: "Clôturé", c: "bg-emerald-50 text-emerald-700" },
};
