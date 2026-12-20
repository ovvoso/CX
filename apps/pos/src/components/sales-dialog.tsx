import type { OrderStatus, OrderView } from "@cx/contracts";
import { formatGnf } from "@cx/domain";
import { ORDER_TYPES } from "@cx/printing";
import { Alert, Badge, Button } from "@cx/ui";
import { Printer } from "lucide-react";
import { useState } from "react";
import { errorMessage } from "../lib/api.ts";
import { useCaisse } from "../lib/local/store.ts";
import { printSale } from "../lib/printing/queue.ts";
import { usePrinterSettings } from "../lib/printing/settings.ts";
import { Dialog } from "./dialog.tsx";

const STATUS: Record<OrderStatus, { label: string; tone: "success" | "warning" | "neutral" }> = {
  paid: { label: "Payée", tone: "success" },
  open: { label: "À encaisser", tone: "warning" },
  cancelled: { label: "Annulée", tone: "neutral" },
};

const NONE: readonly OrderView[] = [];

/** Heure locale de la caisse : « 14:05 ». */
const timeOf = (iso: string) =>
  new Date(iso).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });

/**
 * Ventes de la session en cours, la plus récente en haut. Un client redemande son reçu :
 * « Réimprimer » sort un duplicata (docs/08), qui n'ouvre pas le tiroir.
 */
export function SalesDialog({ onClose }: { onClose: () => void }) {
  const orders = useCaisse((store) => store.state?.day.orders ?? NONE);
  const printing = usePrinterSettings((state) => state.connection.kind !== "none");
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const paid = orders.filter((order) => order.status === "paid");
  const revenue = paid.reduce((sum, order) => sum + order.total, 0);

  return (
    <Dialog title="Ventes du jour" onClose={onClose} wide>
      <p className="text-ink-muted">
        {paid.length === 0
          ? "Aucune vente payée depuis l'ouverture de la caisse."
          : `${paid.length} vente${paid.length > 1 ? "s" : ""} payée${paid.length > 1 ? "s" : ""} · ${formatGnf(revenue)}`}
      </p>
      {!printing ? (
        <Alert tone="info">
          Aucune imprimante n'est réglée sur cette caisse : un manager la choisit avec le bouton «
          Imprimante ».
        </Alert>
      ) : null}
      {error !== null ? <Alert>{error}</Alert> : null}
      <ul className="flex flex-col divide-y divide-border">
        {[...orders].reverse().map((order) => (
          <li key={order.id} className="flex items-center gap-4 py-3">
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="font-semibold tabular-nums">
                {order.number} · {timeOf(order.createdAt)}
              </span>
              <span className="truncate text-sm text-ink-muted">
                {ORDER_TYPES[order.type]} ·{" "}
                {order.lines.map((line) => `${line.quantity} ${line.productName}`).join(", ")}
              </span>
            </div>
            <span className="font-semibold tabular-nums">{formatGnf(order.total)}</span>
            <Badge tone={STATUS[order.status].tone}>{STATUS[order.status].label}</Badge>
            <Button
              variant="secondary"
              disabled={!printing || order.status !== "paid"}
              onClick={() => {
                setError(null);
                printSale(order, { duplicate: true })
                  .then(() => setSent(order.id))
                  .catch((failure: unknown) => setError(errorMessage(failure)));
              }}
            >
              <Printer size={18} aria-hidden="true" />
              {sent === order.id ? "Envoyé" : "Réimprimer"}
            </Button>
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
