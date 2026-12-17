import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Impulse Finance — Outils financiers",
  description: "Prévisionnel, valorisation et reporting — espace réservé",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
