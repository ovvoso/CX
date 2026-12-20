import type { Discount, OrderLine, OrderTotals } from "@cx/contracts";
import { DomainError } from "./errors.ts";
import { multiplyAmount, sumAmounts } from "./money.ts";
import { computeOrderTotals } from "./totals.ts";

/**
 * Vérifie une commande calculée par la caisse, éventuellement hors ligne (docs/07). Les prix
 * sont ceux affichés au moment de la vente et ne sont pas comparés au menu ici : on contrôle
 * seulement que chaque ligne et les totaux sont justes. Une caisse ne peut donc pas envoyer un
 * total qui ne correspond pas à ses propres lignes.
 *
 * - prix unitaire = prix de base + suppléments, jamais négatif ;
 * - total de ligne = prix unitaire × quantité ;
 * - totaux = ceux calculés par `computeOrderTotals` avec la même remise.
 */
export function verifyOrderTotals(
  lines: readonly OrderLine[],
  discount: Discount | null,
  totals: OrderTotals,
): void {
  for (const line of lines) {
    const unitPrice = sumAmounts([line.basePrice, ...line.choices.map((c) => c.priceDelta)]);
    if (unitPrice < 0 || line.unitPrice !== unitPrice) {
      throw new DomainError(
        "INCONSISTENT_ORDER",
        `Prix unitaire faux pour « ${line.productName} »`,
      );
    }
    if (line.lineTotal !== multiplyAmount(line.unitPrice, line.quantity)) {
      throw new DomainError(
        "INCONSISTENT_ORDER",
        `Total de ligne faux pour « ${line.productName} »`,
      );
    }
  }
  const expected = computeOrderTotals(lines, discount);
  if (
    expected.subtotal !== totals.subtotal ||
    expected.discount !== totals.discount ||
    expected.total !== totals.total
  ) {
    throw new DomainError("INCONSISTENT_ORDER", "Les totaux ne correspondent pas aux lignes");
  }
}
