import type { OrderType } from "@cx/contracts";
import { computeOrderTotals, formatGnf } from "@cx/domain";
import { Alert, Button, cn } from "@cx/ui";
import { Minus, Plus, ShoppingBag } from "lucide-react";
import { cartLines } from "../lib/cart.ts";
import { useCart } from "../lib/cart-store.ts";

const TYPES: Record<OrderType, string> = {
  dine_in: "Sur place",
  takeaway: "À emporter",
  counter: "Comptoir",
};

/** Panier : lignes modifiables, total toujours visible, bouton Encaisser en bas (docs/10). */
export function CartPanel({
  onCheckout,
  onCancel,
}: {
  onCheckout: () => void;
  onCancel: () => void;
}) {
  const { items, type, order, change, setType, reset } = useCart();
  const lines = cartLines(items);
  const { total } = computeOrderTotals(lines);
  const locked = order !== null;

  return (
    <aside className="flex h-full flex-col border-l border-border bg-surface">
      <fieldset
        className="grid grid-cols-3 gap-1 border-b border-border p-3"
        aria-label="Type de commande"
      >
        {(Object.keys(TYPES) as OrderType[]).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={type === value}
            disabled={locked}
            className={cn(
              "h-11 rounded-[var(--radius-field)] text-sm font-semibold",
              type === value ? "bg-ink text-white" : "bg-background text-ink-muted",
            )}
            onClick={() => setType(value)}
          >
            {TYPES[value]}
          </button>
        ))}
      </fieldset>
      {items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center text-ink-muted">
          <ShoppingBag size={36} aria-hidden="true" />
          Touchez un produit pour l'ajouter.
        </div>
      ) : (
        <ul className="flex-1 overflow-y-auto" aria-label="Panier">
          {items.map((item, index) => {
            const line = lines[index];
            return (
              <li
                key={item.key}
                className="flex items-center gap-3 border-b border-border px-4 py-3"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-semibold leading-snug">{item.product.name}</p>
                  {line !== undefined && line.choices.length > 0 ? (
                    <p className="truncate text-sm text-ink-muted">
                      {line.choices.map((choice) => choice.name).join(", ")}
                    </p>
                  ) : null}
                  <p className="text-sm tabular-nums">{formatGnf(line?.lineTotal ?? 0)}</p>
                </div>
                <div className="flex items-center gap-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    className="h-11 w-11 px-0"
                    aria-label={`Retirer un ${item.product.name}`}
                    disabled={locked}
                    onClick={() => change(item.key, -1)}
                  >
                    <Minus size={18} aria-hidden="true" />
                  </Button>
                  <span className="w-8 text-center font-semibold tabular-nums">
                    {item.quantity}
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="h-11 w-11 px-0"
                    aria-label={`Ajouter un ${item.product.name}`}
                    disabled={locked}
                    onClick={() => change(item.key, 1)}
                  >
                    <Plus size={18} aria-hidden="true" />
                  </Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <div className="flex flex-col gap-3 border-t border-border p-4">
        {order !== null && order.remaining > 0 ? (
          <Alert tone="warning">
            Vente {order.number} en cours : reste {formatGnf(order.remaining)} à encaisser.
          </Alert>
        ) : null}
        <div className="flex items-baseline justify-between">
          <span className="text-lg">Total</span>
          <span className="font-display text-3xl font-semibold tabular-nums">
            {formatGnf(total)}
          </span>
        </div>
        <Button size="pos" className="w-full" disabled={items.length === 0} onClick={onCheckout}>
          Encaisser {formatGnf(order?.remaining ?? total)}
        </Button>
        {order === null ? (
          <Button variant="ghost" disabled={items.length === 0} onClick={reset}>
            Vider le panier
          </Button>
        ) : order.payments.length === 0 ? (
          <Button variant="ghost" onClick={onCancel}>
            Annuler la vente
          </Button>
        ) : null}
      </div>
    </aside>
  );
}
