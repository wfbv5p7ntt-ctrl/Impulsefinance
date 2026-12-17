const eur = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const eurK = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });
const pct = new Intl.NumberFormat("fr-FR", { style: "percent", maximumFractionDigits: 1 });

export const fmt = (n: number) => (Math.abs(n) < 0.5 ? "–" : eur.format(Math.round(n)));
export const fmtEur = (n: number) => `${eur.format(Math.round(n))} €`;
export const fmtK = (n: number) => `${eurK.format(n / 1000)} k€`;
export const fmtPct = (n: number) => pct.format(n);
