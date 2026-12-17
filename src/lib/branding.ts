export interface Branding {
  logo: string | null;
  color: string;
  firmName: string;
  signatoryName: string;
  signatoryTitle: string;
  address: string;
  city: string;
  footer: string;
  closingText: string;
}

export function normalizeBranding(raw: unknown, firmName = ""): Branding {
  const b = (raw ?? {}) as Partial<Branding>;
  return {
    logo: b.logo ?? null,
    color: b.color || "#1d3a8a",
    firmName: b.firmName || firmName,
    signatoryName: b.signatoryName ?? "",
    signatoryTitle: b.signatoryTitle || "Expert-comptable",
    address: b.address ?? "",
    city: b.city ?? "",
    footer: b.footer ?? "",
    closingText: b.closingText ?? "",
  };
}
