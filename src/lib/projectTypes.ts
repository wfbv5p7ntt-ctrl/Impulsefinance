export const PROJECT_TYPES = {
  previsionnel: { label: "Prévisionnel", dot: "bg-brand-500", available: true, description: "Compte de résultat, trésorerie mensuelle, bilan et plan de financement" },
  valorisation: { label: "Valorisation", dot: "bg-emerald-500", available: false, description: "DCF, multiples, actif net corrigé — prochaine étape" },
  reporting: { label: "Reporting", dot: "bg-amber-500", available: false, description: "Tableaux de bord à partir du réel Pennylane — prochaine étape" },
} as const;
export type ProjectType = keyof typeof PROJECT_TYPES;
