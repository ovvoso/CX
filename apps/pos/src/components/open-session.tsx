import { formatGnf } from "@cx/domain";
import { Alert, Button, Card, Field, Input } from "@cx/ui";
import { FileText } from "lucide-react";
import { useState } from "react";
import { v7 as uuidv7 } from "uuid";
import { errorMessage } from "../lib/api.ts";
import { useCaisse } from "../lib/local/store.ts";
import { useSession } from "../lib/session.ts";
import { ClosingReport } from "./close-session.tsx";

/** Début de journée : on compte le fond de caisse avant la première vente. */
export function OpenSession() {
  const staff = useSession((state) => state.staff);
  const caisse = useCaisse((store) => store.caisse);
  const lastClosed = useCaisse((store) => store.state?.day.closed ?? null);
  const [report, setReport] = useState(false);
  const [value, setValue] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const amount = Number(value.replace(/\D/g, ""));

  return (
    <Card className="mx-auto mt-12 flex w-full max-w-md flex-col gap-5 p-8">
      <div>
        <h1 className="text-2xl">Ouvrir la caisse</h1>
        <p className="mt-1 text-ink-muted">
          Comptez les espèces présentes dans le tiroir avant la première vente.
        </p>
      </div>
      <form
        className="flex flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (staff === null || caisse === null) {
            return;
          }
          setPending(true);
          caisse
            .openSession({ id: uuidv7(), staffMemberId: staff.id, openingFloat: amount })
            .catch((failure: unknown) => setError(errorMessage(failure)))
            .finally(() => setPending(false));
        }}
      >
        <Field id="opening-float" label="Fond de caisse (GNF)">
          <Input
            id="opening-float"
            inputMode="numeric"
            autoComplete="off"
            className="text-xl tabular-nums"
            value={value === "" ? "" : formatGnf(amount, { withCurrency: false })}
            onChange={(event) => setValue(event.target.value)}
          />
        </Field>
        <Button type="submit" size="pos" disabled={pending}>
          Ouvrir avec {formatGnf(amount)}
        </Button>
      </form>
      {error !== null ? <Alert>{error}</Alert> : null}
      {lastClosed !== null ? (
        <Button variant="ghost" onClick={() => setReport(true)}>
          <FileText size={18} aria-hidden="true" /> Dernier rapport de clôture
        </Button>
      ) : null}
      {report && lastClosed !== null ? (
        <ClosingReport closed={lastClosed} duplicate onDone={() => setReport(false)} />
      ) : null}
    </Card>
  );
}
