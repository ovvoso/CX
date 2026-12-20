import type { MobileMoneyMethod, OrderView, PaymentInput, PaymentMethod } from "@cx/contracts";
import { computeOrderTotals, formatGnf } from "@cx/domain";
import { Alert, Button, cn, Field, Input } from "@cx/ui";
import { CheckCircle2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { v7 as uuidv7 } from "uuid";
import { errorMessage } from "../lib/api.ts";
import { cartLines } from "../lib/cart.ts";
import { useCart } from "../lib/cart-store.ts";
import { quickAmounts } from "../lib/cash.ts";
import { useCaisse } from "../lib/local/store.ts";
import { printSale } from "../lib/printing/queue.ts";
import { usePrinterSettings } from "../lib/printing/settings.ts";
import { useSession } from "../lib/session.ts";
import { Dialog } from "./dialog.tsx";
import { SalePrintStatus } from "./print-status.tsx";

const METHODS: Record<PaymentMethod, string> = {
  cash: "Espèces",
  orange_money: "Orange Money",
  mtn_momo: "MTN MoMo",
};

const digitsOf = (value: string) => Number(value.replace(/\D/g, "") || "0");

/**
 * Encaissement : la vente est enregistrée sur la caisse au premier paiement (numéro de ticket
 * compris), puis chaque paiement s'y ajoute (paiement mixte possible) jusqu'à ce qu'il ne reste
 * rien à payer. Tout est écrit dans le journal local : le réseau n'est jamais attendu.
 */
export function CheckoutDialog({ onClose }: { onClose: () => void }) {
  const staff = useSession((state) => state.staff);
  const { items, type, order, draftId, setOrder, reset } = useCart();
  const caisse = useCaisse((store) => store.caisse);
  const [busy, setBusy] = useState(false);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [received, setReceived] = useState("");
  const [reference, setReference] = useState("");
  const [mobileAmount, setMobileAmount] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ order: OrderView; change: number } | null>(null);
  // Un paiement qui échoue est renvoyé avec le même identifiant : pas de double encaissement.
  const paymentId = useRef(uuidv7());

  const { total } = computeOrderTotals(cartLines(items));
  const due = order?.remaining ?? total;

  function buildPayment(): PaymentInput | string {
    if (method === "cash") {
      const amount = digitsOf(received);
      return amount > 0 ? { method, amountReceived: amount } : "Saisissez le montant reçu.";
    }
    const amount = mobileAmount === "" ? due : digitsOf(mobileAmount);
    if (amount <= 0 || amount > due) {
      return `Le montant doit être entre 1 et ${formatGnf(due)}.`;
    }
    if (reference.trim().length < 4) {
      return "Saisissez la référence de la transaction (reçue par SMS).";
    }
    return { method: method as MobileMoneyMethod, amount, transactionRef: reference.trim() };
  }

  async function pay(payment: PaymentInput) {
    if (staff === null || caisse === null) {
      return;
    }
    setError(null);
    setBusy(true);
    try {
      const current =
        order ??
        (await caisse.sell({
          id: draftId,
          staffMemberId: staff.id,
          type,
          lines: cartLines(items),
        }));
      setOrder(current);
      const updated = await caisse.pay(current.id, {
        id: paymentId.current,
        staffMemberId: staff.id,
        payment,
      });
      paymentId.current = uuidv7();
      setOrder(updated);
      setReceived("");
      setReference("");
      setMobileAmount("");
      if (updated.remaining === 0) {
        const last = updated.payments.at(-1);
        setDone({ order: updated, change: last?.changeGiven ?? 0 });
      }
    } catch (failure) {
      setError(errorMessage(failure));
    } finally {
      setBusy(false);
    }
  }

  function submit() {
    const payment = buildPayment();
    if (typeof payment === "string") {
      setError(payment);
      return;
    }
    void pay(payment);
  }

  function finish() {
    reset();
    onClose();
  }

  if (done !== null) {
    return <SaleDone order={done.order} change={done.change} onNext={finish} />;
  }

  const change = method === "cash" ? Math.max(0, digitsOf(received) - due) : 0;

  return (
    <Dialog title={`Encaisser ${formatGnf(due)}`} onClose={onClose} wide>
      <fieldset className="grid grid-cols-3 gap-2" aria-label="Moyen de paiement">
        {(Object.keys(METHODS) as PaymentMethod[]).map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={method === value}
            className={cn(
              "h-14 rounded-[var(--radius-button)] border font-semibold",
              method === value
                ? "border-brand bg-brand-soft text-brand"
                : "border-border bg-surface",
            )}
            onClick={() => {
              setMethod(value);
              setError(null);
            }}
          >
            {METHODS[value]}
          </button>
        ))}
      </fieldset>
      <form
        className="flex flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        {method === "cash" ? (
          <>
            <Field id="cash-received" label="Montant reçu (GNF)">
              <AutoFocusInput
                id="cash-received"
                inputMode="numeric"
                autoComplete="off"
                className="h-14 text-2xl tabular-nums"
                value={
                  received === "" ? "" : formatGnf(digitsOf(received), { withCurrency: false })
                }
                onChange={(event) => {
                  setReceived(event.target.value);
                  setError(null);
                }}
              />
            </Field>
            <div className="grid grid-cols-4 gap-2">
              {quickAmounts(due).map((amount) => (
                <Button
                  key={amount}
                  variant="secondary"
                  size="pos"
                  className="px-2 text-base tabular-nums"
                  disabled={busy}
                  onClick={() => void pay({ method: "cash", amountReceived: amount })}
                >
                  {amount === due ? "Exact" : formatGnf(amount, { withCurrency: false })}
                </Button>
              ))}
            </div>
            <p className="flex items-baseline justify-between text-lg">
              <span>À rendre</span>
              <span className="font-display text-3xl font-semibold tabular-nums">
                {formatGnf(change)}
              </span>
            </p>
          </>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="mobile-reference" label="Référence de la transaction">
              <AutoFocusInput
                id="mobile-reference"
                autoComplete="off"
                className="h-14 font-mono text-lg"
                value={reference}
                onChange={(event) => {
                  setReference(event.target.value);
                  setError(null);
                }}
              />
            </Field>
            <Field id="mobile-amount" label="Montant (GNF)" hint="Par défaut : tout le reste">
              <Input
                id="mobile-amount"
                inputMode="numeric"
                autoComplete="off"
                className="h-14 text-lg tabular-nums"
                placeholder={formatGnf(due, { withCurrency: false })}
                value={
                  mobileAmount === ""
                    ? ""
                    : formatGnf(digitsOf(mobileAmount), { withCurrency: false })
                }
                onChange={(event) => {
                  setMobileAmount(event.target.value);
                  setError(null);
                }}
              />
            </Field>
          </div>
        )}
        {error !== null ? <Alert>{error}</Alert> : null}
        <Button type="submit" size="pos" disabled={busy}>
          {busy ? "Enregistrement…" : "Valider le paiement"}
        </Button>
      </form>
    </Dialog>
  );
}

/** Champ qui prend le focus à l'ouverture : le caissier tape tout de suite au clavier. */
function AutoFocusInput(props: React.ComponentProps<typeof Input> & { id: string }) {
  useEffect(() => document.getElementById(props.id)?.focus(), [props.id]);
  return <Input {...props} />;
}

/** Fin de vente : numéro du ticket et monnaie à rendre, en grand. */
function SaleDone({
  order,
  change,
  onNext,
}: {
  order: OrderView;
  change: number;
  onNext: () => void;
}) {
  const printing = usePrinterSettings((state) => state.connection.kind !== "none");
  useEffect(() => document.getElementById("next-sale")?.focus(), []);
  // Ticket imprimé dès la fin de la vente ; un second appel ne le remet pas en file.
  useEffect(() => void printSale(order), [order]);
  return (
    <Dialog title={`Vente ${order.number}`} onClose={onNext}>
      <div className="flex flex-col items-center gap-2 text-center">
        <CheckCircle2 size={56} className="text-success" aria-hidden="true" />
        <p className="text-lg">Payée · {formatGnf(order.total)}</p>
        {change > 0 ? (
          <p className="font-display text-4xl font-semibold tabular-nums">
            À rendre : {formatGnf(change)}
          </p>
        ) : null}
      </div>
      <ul className="flex flex-col gap-1 rounded-[var(--radius-field)] bg-background p-4 text-sm">
        {order.lines.map((line, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: lignes figées d'un ticket
          <li key={index} className="flex justify-between gap-4">
            <span>
              {line.quantity} × {line.productName}
              {line.choices.length > 0
                ? ` (${line.choices.map((choice) => choice.name).join(", ")})`
                : ""}
            </span>
            <span className="tabular-nums">{formatGnf(line.lineTotal)}</span>
          </li>
        ))}
        {order.payments.map((payment) => (
          <li key={payment.id} className="flex justify-between gap-4 text-ink-muted">
            <span>
              {METHODS[payment.method]}
              {payment.transactionRef ? ` · ${payment.transactionRef}` : ""}
            </span>
            <span className="tabular-nums">{formatGnf(payment.amount)}</span>
          </li>
        ))}
      </ul>
      <SalePrintStatus orderId={order.id} />
      <div className={printing ? "grid grid-cols-[auto_1fr] gap-2" : "grid"}>
        {printing ? (
          <Button
            variant="secondary"
            size="pos"
            onClick={() => void printSale(order, { duplicate: true })}
          >
            Réimprimer
          </Button>
        ) : null}
        <Button id="next-sale" size="pos" onClick={onNext}>
          Nouvelle vente
        </Button>
      </div>
    </Dialog>
  );
}
