import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";
import { Providers } from "./providers.tsx";

export const metadata: Metadata = {
  title: { default: "CX", template: "%s · CX" },
  description: "Gestion de restaurant : menu, personnel, caisses.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="fr">
      <body className="min-h-dvh bg-background text-ink">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
