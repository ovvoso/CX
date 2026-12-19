import type { Amount, CashMovement, Payment, SignedAmount } from "@cx/contracts";
import { DomainError } from "./errors.ts";
import { assertAmount, sumAmounts } from "./money.ts";

/** Résumé d'une session de caisse, par moyen de paiement. */
export interface CashSessionSummary {
  readonly openingFloat: Amount;
  readonly cashSales: SignedAmount;
  readonly cashIn: Amount;
  readonly cashOut: Amount;
  readonly expectedCash: SignedAmount;
  readonly totalsByMethod: Readonly<Record<Payment["method"], SignedAmount>>;
}

/**
 * Calcule ce qui doit se trouver dans le tiroir :
 * fond de caisse + espèces nettes encaissées + apports − retraits.
 */
export function summarizeCashSession(
  openingFloat: Amount,
  payments: readonly Payment[],
  movements: readonly CashMovement[],
): CashSessionSummary {
  const totalFor = (method: Payment["method"]): SignedAmount =>
    sumAmounts(payments.filter((p) => p.method === method).map((p) => p.amount));
  const cashSales = totalFor("cash");
  const cashIn = sumAmounts(movements.filter((m) => m.kind === "in").map((m) => m.amount));
  const cashOut = sumAmounts(movements.filter((m) => m.kind === "out").map((m) => m.amount));
  return {
    openingFloat: assertAmount(openingFloat, "Fond de caisse"),
    cashSales,
    cashIn,
    cashOut,
    expectedCash: sumAmounts([openingFloat, cashSales, cashIn, -cashOut]),
    totalsByMethod: {
      cash: cashSales,
      orange_money: totalFor("orange_money"),
      mtn_momo: totalFor("mtn_momo"),
    },
  };
}

/** Résultat de la clôture : écart positif = excédent, négatif = manque. */
export interface CashSessionClosing {
  readonly expectedCash: SignedAmount;
  readonly countedCash: Amount;
  readonly variance: SignedAmount;
}

/**
 * Clôture une session : compare les espèces comptées aux espèces attendues.
 * Un écart non nul exige un motif (et, côté application, le PIN d'un manager).
 */
export function closeCashSession(
  expectedCash: SignedAmount,
  countedCash: Amount,
  varianceReason: string | null,
): CashSessionClosing {
  const counted = assertAmount(countedCash, "Montant compté");
  const variance = counted - expectedCash;
  if (variance !== 0 && (varianceReason === null || varianceReason.trim().length < 3)) {
    throw new DomainError("VARIANCE_REASON_REQUIRED", "Un écart de caisse doit être justifié");
  }
  return { expectedCash, countedCash: counted, variance };
}
