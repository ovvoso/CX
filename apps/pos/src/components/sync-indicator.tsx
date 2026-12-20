import { Button, cn } from "@cx/ui";
import { AlertTriangle, CloudOff, RefreshCw, Wifi } from "lucide-react";
import { useState } from "react";
import type { RejectedAction } from "../lib/local/caisse.ts";
import { useCaisse } from "../lib/local/store.ts";
import { Dialog } from "./dialog.tsx";

const ACTIONS: Record<RejectedAction["type"], string> = {
  "cash_session.opened": "Ouverture de caisse",
  "order.created": "Vente",
  "payment.recorded": "Paiement",
  "order.cancelled": "Annulation",
  "cash_session.closed": "Clôture de caisse",
};

const NONE: readonly RejectedAction[] = [];

const pendingLabel = (n: number) => (n === 1 ? "1 en attente" : `${n} en attente`);

/**
 * Indicateur discret de synchronisation (docs/07, « Ce que voit l'utilisateur ») : « En ligne »,
 * « Hors ligne », « Synchronisation… (n en attente) ». Un appui relance l'envoi. Les actions
 * refusées par le serveur apparaissent à côté, pour le manager.
 */
export function SyncIndicator() {
  const caisse = useCaisse((store) => store.caisse);
  const sync = useCaisse((store) => store.state?.sync);
  const rejected = useCaisse((store) => store.state?.rejected ?? NONE);
  const [showRejected, setShowRejected] = useState(false);
  if (caisse === null || sync === undefined) {
    return null;
  }

  const offline = sync.state === "offline" || sync.state === "unauthorized";
  const syncing = sync.state === "syncing" || (!offline && sync.pending > 0);
  const label = offline
    ? `Hors ligne${sync.pending > 0 ? ` · ${pendingLabel(sync.pending)}` : ""}`
    : syncing
      ? `Synchronisation…${sync.pending > 0 ? ` (${pendingLabel(sync.pending)})` : ""}`
      : "En ligne";
  const Icon = offline ? CloudOff : syncing ? RefreshCw : Wifi;

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        title="Synchroniser maintenant"
        className={cn(
          "flex h-10 items-center gap-2 rounded-full border px-3 text-sm font-medium",
          offline
            ? "border-warning/40 bg-warning/10 text-warning"
            : "border-success/30 bg-success/10 text-success",
        )}
        onClick={() => void caisse.sync()}
      >
        <Icon size={16} aria-hidden="true" className={syncing ? "animate-spin" : undefined} />
        <span role="status">{label}</span>
      </button>
      {rejected.length > 0 ? (
        <button
          type="button"
          className="flex h-10 items-center gap-2 rounded-full border border-danger/30 bg-danger/10 px-3 text-sm font-medium text-danger"
          onClick={() => setShowRejected(true)}
        >
          <AlertTriangle size={16} aria-hidden="true" />
          {rejected.length === 1 ? "1 refusée" : `${rejected.length} refusées`}
        </button>
      ) : null}
      {showRejected ? (
        <Dialog title="Actions refusées par le serveur" onClose={() => setShowRejected(false)}>
          <p className="text-ink-muted">
            Ces actions sont gardées sur la caisse mais le serveur les a refusées. Le manager doit
            les vérifier dans le back-office.
          </p>
          <ul className="flex flex-col gap-2">
            {rejected.map((action) => (
              <li
                key={action.id}
                className="rounded-[var(--radius-field)] border border-border bg-background p-3"
              >
                <p className="font-semibold">
                  {ACTIONS[action.type]}
                  {action.receipt === null ? "" : ` · ticket ${action.receipt}`}
                  <span className="ml-2 font-normal text-ink-muted">
                    {new Date(action.occurredAt).toLocaleString("fr-FR")}
                  </span>
                </p>
                <p className="text-sm text-danger">
                  {action.message ?? action.code ?? "Refus sans motif"}
                </p>
              </li>
            ))}
          </ul>
          <Button variant="secondary" onClick={() => setShowRejected(false)}>
            Fermer
          </Button>
        </Dialog>
      ) : null}
    </div>
  );
}
