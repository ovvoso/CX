import { Button, Card, Logo } from "@cx/ui";
import { useNavigate } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { useSession } from "../lib/session.ts";

/** Écran de vente. La prise de commande et l'encaissement arrivent aux étapes 4b et 4c. */
export function SaleScreen() {
  const navigate = useNavigate();
  const { staff, device, signOut } = useSession();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between border-b border-border bg-surface px-6 py-3">
        <Logo />
        <div className="flex items-center gap-4">
          <span className="text-ink-muted">{device?.name}</span>
          <span className="font-semibold">{staff?.fullName}</span>
          <Button
            variant="secondary"
            onClick={() => {
              signOut();
              void navigate({ to: "/" });
            }}
          >
            <LogOut size={18} aria-hidden="true" /> Changer d'employé
          </Button>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center p-6">
        <Card className="max-w-md p-8 text-center">
          <h1 className="text-2xl">Caisse prête</h1>
          <p className="mt-2 text-ink-muted">
            {staff?.fullName} est connecté. La prise de commande arrive à l'étape suivante.
          </p>
        </Card>
      </main>
    </div>
  );
}
