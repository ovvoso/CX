import type { OrderLine, OrderLineChoice, Product } from "@cx/contracts";
import { DomainError } from "./errors.ts";
import { multiplyAmount, sumAmounts } from "./money.ts";

/**
 * Construit une ligne de commande figée à partir d'un produit du menu.
 *
 * Règles :
 * - le produit doit être disponible ;
 * - chaque choix doit appartenir à une option du produit, sans doublon ;
 * - chaque option respecte son nombre de choix minimum et maximum ;
 * - prix unitaire = prix de base + somme des suppléments, jamais négatif ;
 * - nom et prix sont copiés : un changement de menu ultérieur ne modifie pas la vente.
 */
export function buildOrderLine(
  product: Product,
  quantity: number,
  choiceIds: readonly string[],
): OrderLine {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
    throw new DomainError("INVALID_QUANTITY", `Quantité invalide : ${quantity}`);
  }
  if (!product.isAvailable) {
    throw new DomainError("PRODUCT_UNAVAILABLE", `« ${product.name} » n'est pas disponible`);
  }

  const requested = new Set(choiceIds);
  if (requested.size !== choiceIds.length) {
    throw new DomainError("UNKNOWN_CHOICE", "Un même choix est sélectionné deux fois");
  }

  const selected: OrderLineChoice[] = [];
  for (const option of product.options) {
    const picked = option.choices.filter((choice) => requested.has(choice.id));
    if (picked.length < option.minChoices) {
      throw new DomainError(
        "TOO_FEW_CHOICES",
        `Choisir au moins ${option.minChoices} « ${option.name} »`,
      );
    }
    if (picked.length > option.maxChoices) {
      throw new DomainError(
        "TOO_MANY_CHOICES",
        `Choisir au plus ${option.maxChoices} « ${option.name} »`,
      );
    }
    for (const choice of picked) {
      selected.push({ choiceId: choice.id, name: choice.name, priceDelta: choice.priceDelta });
      requested.delete(choice.id);
    }
  }
  if (requested.size > 0) {
    throw new DomainError("UNKNOWN_CHOICE", "Choix inconnu pour ce produit");
  }

  const unitPrice = sumAmounts([product.price, ...selected.map((choice) => choice.priceDelta)]);
  if (unitPrice < 0) {
    throw new DomainError("NEGATIVE_UNIT_PRICE", "Le prix unitaire ne peut pas être négatif");
  }

  return {
    productId: product.id,
    productName: product.name,
    basePrice: product.price,
    choices: selected,
    unitPrice,
    quantity,
    lineTotal: multiplyAmount(unitPrice, quantity),
  };
}
