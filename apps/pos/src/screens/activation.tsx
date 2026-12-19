import { Alert, Button, Card, Field, Logo } from "@cx/ui";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ApiClientError, errorMessage, posRequest } from "../lib/api.ts";
import { DEMO_DEVICE, DEMO_TOKEN } from "../lib/demo/demo-data.ts";
import { deviceIdentitySchema, useSession } from "../lib/session.ts";
import { deviceVault, looksLikeDeviceToken } from "../lib/vault.ts";

/** Première ouverture : la caisse reçoit le code d'activation créé dans le back-office. */
export function ActivationScreen() {
  const navigate = useNavigate();
  const activate = useSession((state) => state.activate);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const token = code.trim();
    if (!looksLikeDeviceToken(token)) {
      setError("Ce code n'a pas la bonne forme. Copiez-le en entier depuis le back-office.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const device = await posRequest(token, "/v1/device/me", deviceIdentitySchema);
      await deviceVault.write(token);
      activate(token, device);
      await navigate({ to: "/" });
    } catch (failure) {
      setError(
        failure instanceof ApiClientError && failure.status === 401
          ? "Code refusé : il est inconnu ou la caisse a été révoquée."
          : errorMessage(failure),
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-full max-w-xl flex-col justify-center gap-8 p-6">
      <Logo />
      <Card className="flex flex-col gap-6 p-8">
        <div>
          <h1 className="text-3xl">Activer cette caisse</h1>
          <p className="mt-2 text-ink-muted">
            Dans le back-office, ouvrez <strong>Caisses</strong>, ajoutez cette caisse, puis collez
            ici le code d'activation affiché.
          </p>
        </div>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <Field id="activation-code" label="Code d'activation" error={error ?? undefined}>
            <textarea
              id="activation-code"
              rows={3}
              spellCheck={false}
              autoComplete="off"
              className="rounded-[var(--radius-field)] border border-border bg-surface p-3 font-mono text-sm"
              aria-invalid={error !== null}
              value={code}
              onChange={(event) => {
                setCode(event.target.value);
                setError(null);
              }}
            />
          </Field>
          <Button type="submit" size="pos" disabled={pending || code.trim() === ""}>
            {pending ? "Vérification…" : "Activer"}
          </Button>
        </form>
      </Card>
      <Card className="flex flex-col gap-3 p-6">
        <p className="text-ink-muted">
          Pas encore de code ? Essayez la caisse avec un menu et des employés fictifs. Rien n'est
          envoyé au serveur.
        </p>
        <Button
          variant="secondary"
          size="pos"
          onClick={async () => {
            activate(DEMO_TOKEN, DEMO_DEVICE);
            await navigate({ to: "/" });
          }}
        >
          Essayer en démo
        </Button>
      </Card>
      {import.meta.env.DEV ? (
        <Alert tone="info">
          Mode développement : l'API attendue est{" "}
          {import.meta.env.VITE_API_URL ?? "http://localhost:3000"}.
        </Alert>
      ) : null}
    </main>
  );
}
