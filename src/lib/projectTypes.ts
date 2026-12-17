export const PROJECT_TYPES = {
  previsionnel: { label: "Prévisionnel", dot: "bg-brand-500", available: true, description: "Compte de résultat, trésorerie mensuelle, bilan et plan de financement" },
  valorisation: { label: "Valorisation", dot: "bg-emerald-500", available: true, description: "Diagnostic, retraitements, normatif, cinq approches et synthèse" },
  reporting: { label: "Reporting", dot: "bg-amber-500", available: true, description: "Réel mensuel (Pennylane ou FEC), budget, N-1, atterrissage, indicateurs" },
} as const;
export type ProjectType = keyof typeof PROJECT_TYPES;
