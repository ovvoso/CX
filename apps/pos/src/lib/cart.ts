import type { CartItemInput, MenuProduct, OrderLine } from "@cx/contracts";
import { buildOrderLine } from "@cx/domain";

/** Article du panier : un produit, ses choix d'options et une quantité. */
export interface CartItem {
  /** Même produit avec les mêmes choix = même article (la quantité augmente). */
  readonly key: string;
  readonly product: MenuProduct;
  readonly choiceIds: readonly string[];
  readonly quantity: number;
}

export function itemKey(productId: string, choiceIds: readonly string[]): string {
  return [productId, ...[...choiceIds].sort()].join(":");
}

export function addItem(
  items: readonly CartItem[],
  product: MenuProduct,
  choiceIds: readonly string[] = [],
): CartItem[] {
  const key = itemKey(product.id, choiceIds);
  if (items.some((item) => item.key === key)) {
    return items.map((item) =>
      item.key === key ? { ...item, quantity: item.quantity + 1 } : item,
    );
  }
  return [...items, { key, product, choiceIds: [...choiceIds], quantity: 1 }];
}

/** Change la quantité d'un article ; à 0, l'article sort du panier. */
export function changeQuantity(items: readonly CartItem[], key: string, delta: number): CartItem[] {
  return items
    .map((item) => (item.key === key ? { ...item, quantity: item.quantity + delta } : item))
    .filter((item) => item.quantity > 0);
}

/** Lignes figées, calculées par le domaine : mêmes règles et mêmes prix que l'API. */
export function cartLines(items: readonly CartItem[]): OrderLine[] {
  return items.map((item) => buildOrderLine(item.product, item.quantity, item.choiceIds));
}

/** Ce que la caisse envoie à l'API : l'API recalcule et compare avec le total affiché. */
export function cartInputs(items: readonly CartItem[]): CartItemInput[] {
  return items.map((item) => ({
    productId: item.product.id,
    quantity: item.quantity,
    choiceIds: [...item.choiceIds],
  }));
}
