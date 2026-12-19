import type { Discount, OrderLine, OrderTotals } from "@cx/contracts";
import { sumAmounts } from "./money.ts";

/**
 * Calcule les totaux d'une commande.
 *
 * - Remise en montant : plafonnée au sous-total (le total ne devient jamais négatif).
 * - Remise en pourcentage : arrondie au franc inférieur
 *   (ex. 10 % de 35 005 GNF = 3 500 GNF de remise).
 */
export function computeOrderTotals(
  lines: readonly OrderLine[],
  discount: Discount | null = null,
): OrderTotals {
  const subtotal = sumAmounts(lines.map((line) => line.lineTotal));
  const discountAmount = computeDiscount(subtotal, discount);
  return { subtotal, discount: discountAmount, total: subtotal - discountAmount };
}

function computeDiscount(subtotal: number, discount: Discount | null): number {
  if (discount === null) {
    return 0;
  }
  if (discount.kind === "amount") {
    return Math.min(discount.value, subtotal);
  }
  return Math.floor((subtotal * discount.value) / 100);
}
