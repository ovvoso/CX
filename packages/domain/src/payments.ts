import type { Amount, Payment, PaymentInput } from "@cx/contracts";
import { DomainError } from "./errors.ts";
import { assertAmount, sumAmounts } from "./money.ts";

/** Somme nette encaissée sur une commande (remboursements déduits). */
export function totalPaid(payments: readonly Payment[]): number {
  return sumAmounts(payments.map((payment) => payment.amount));
}

/** Reste à payer sur une commande (jamais négatif). */
export function remainingToPay(total: Amount, payments: readonly Payment[]): Amount {
  return Math.max(0, total - totalPaid(payments));
}

/** Une commande est soldée quand le net encaissé atteint le total. */
export function isSettled(total: Amount, payments: readonly Payment[]): boolean {
  return totalPaid(payments) >= total;
}

/**
 * Enregistre un paiement sur une commande et renvoie le paiement figé.
 *
 * - Espèces : on impute au plus le reste à payer ; l'excédent est rendu au client
 *   (ex. reste 126 000, reçu 200 000 → imputé 126 000, rendu 74 000). Un montant reçu
 *   inférieur au reste est un paiement partiel (paiement mixte).
 * - Mobile money : le montant ne peut pas dépasser le reste à payer (pas de rendu possible),
 *   et la référence de transaction est obligatoire (validée par le contrat).
 */
export function recordPayment(
  total: Amount,
  previous: readonly Payment[],
  input: PaymentInput,
): Payment {
  const remaining = remainingToPay(total, previous);
  if (remaining === 0) {
    throw new DomainError("ORDER_ALREADY_SETTLED", "Cette commande est déjà réglée");
  }

  if (input.method === "cash") {
    const received = assertAmount(input.amountReceived, "Montant reçu");
    const applied = Math.min(received, remaining);
    return {
      method: "cash",
      amount: applied,
      amountReceived: received,
      changeGiven: received - applied,
      transactionRef: null,
      reason: null,
    };
  }

  const amount = assertAmount(input.amount);
  if (amount > remaining) {
    throw new DomainError(
      "PAYMENT_EXCEEDS_REMAINING",
      "Le montant mobile money dépasse le reste à payer",
    );
  }
  return {
    method: input.method,
    amount,
    amountReceived: null,
    changeGiven: null,
    transactionRef: input.transactionRef,
    reason: null,
  };
}

/**
 * Crée un remboursement (paiement négatif) sur une commande déjà encaissée.
 * Le montant remboursé ne peut pas dépasser le net encaissé. La validation par un manager
 * et le journal d'audit sont gérés par l'application, pas ici.
 */
export function createRefund(
  previous: readonly Payment[],
  method: Payment["method"],
  amount: Amount,
  reason: string,
): Payment {
  const value = assertAmount(amount, "Montant remboursé");
  if (value === 0 || value > totalPaid(previous)) {
    throw new DomainError("REFUND_EXCEEDS_PAID", "Remboursement supérieur au montant encaissé");
  }
  return {
    method,
    amount: -value,
    amountReceived: null,
    changeGiven: null,
    transactionRef: null,
    reason,
  };
}
