import { Card, Logo } from "@cx/ui";
import type { ReactNode } from "react";

/** Mise en page des écrans de connexion et d'inscription. */
export function AuthShell({
  title,
  children,
  footer,
}: {
  title: string;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-12">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <div className="flex items-center gap-3">
          <Logo size={40} />
          <span className="font-display text-2xl font-semibold">CX</span>
        </div>
        <Card className="flex flex-col gap-6">
          <h1 className="text-2xl">{title}</h1>
          {children}
        </Card>
        <p className="text-center text-sm text-ink-muted">{footer}</p>
      </div>
    </main>
  );
}
