import { Alert, Button } from "@cx/ui";
import { Printer } from "lucide-react";
import { useState } from "react";
import { dropPrintJob, processPrintQueue, usePrintQueue } from "../lib/printing/queue.ts";
import { Dialog } from "./dialog.tsx";

/**
 * Tickets en attente d'impression (imprimante éteinte, sans papier…) : un bouton dans l'en-tête
 * les montre, avec « Réessayer ». Rien ne s'affiche quand tout est imprimé.
 */
export function PrintIndicator() {
  const waiting = usePrintQueue((state) => state.waiting);
  const busy = usePrintQueue((state) => state.busy);
  const [open, setOpen] = useState(false);
  if (waiting.length === 0) {
    return null;
  }
  return (
    <>
      <button
        type="button"
        className="flex h-10 items-center gap-2 rounded-full border border-warning/40 bg-warning/10 px-3 text-sm font-medium text-warning"
        onClick={() => setOpen(true)}
      >
        <Printer size={16} aria-hidden="true" />
        {waiting.length === 1 ? "1 ticket à imprimer" : `${waiting.length} tickets à imprimer`}
      </button>
      {open ? (
        <Dialog title="Tickets à imprimer" onClose={() => setOpen(false)}>
          <ul className="flex flex-col gap-2">
            {waiting.map((job) => (
              <li
                key={job.id}
                className="flex items-center justify-between gap-3 rounded-[var(--radius-field)] border border-border bg-background p-3"
              >
                <div>
                  <p className="font-semibold">{job.label}</p>
                  {job.error !== null ? <p className="text-sm text-danger">{job.error}</p> : null}
                </div>
                <Button variant="ghost" size="sm" onClick={() => void dropPrintJob(job.id)}>
                  Retirer
                </Button>
              </li>
            ))}
          </ul>
          <Button size="pos" disabled={busy} onClick={() => void processPrintQueue()}>
            {busy ? "Impression…" : "Réessayer"}
          </Button>
        </Dialog>
      ) : null}
    </>
  );
}

/** État de l'impression d'une vente, sous le récapitulatif de fin de vente. */
export function SalePrintStatus({ orderId }: { orderId: string }) {
  const job = usePrintQueue((state) =>
    state.waiting.find((candidate) => candidate.id.startsWith(`${orderId}:`)),
  );
  const busy = usePrintQueue((state) => state.busy);
  if (job === undefined) {
    return null;
  }
  if (job.status === "pending" || busy) {
    return <Alert tone="info">Impression du ticket…</Alert>;
  }
  return (
    <Alert>
      Ticket non imprimé : {job.error ?? "imprimante injoignable"}.{" "}
      <button
        type="button"
        className="font-semibold underline"
        onClick={() => void processPrintQueue()}
      >
        Réessayer
      </button>
    </Alert>
  );
}
