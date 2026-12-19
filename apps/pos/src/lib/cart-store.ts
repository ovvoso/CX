import type { MenuProduct, OrderType, OrderView } from "@cx/contracts";
import { v7 as uuidv7 } from "uuid";
import { create } from "zustand";
import { addItem, type CartItem, changeQuantity } from "./cart.ts";

interface CartState {
  items: CartItem[];
  type: OrderType;
  /**
   * Commande déjà créée sur le serveur et pas encore réglée. Tant qu'elle existe, le panier est
   * figé : on finit d'encaisser (paiement mixte possible) ou on annule la vente.
   */
  order: OrderView | null;
  /**
   * Identifiant de la commande, créé dès le début de la vente : si l'envoi échoue puis est
   * refait, l'API reconnaît la même commande et n'en crée pas une seconde.
   */
  draftId: string;
  add(product: MenuProduct, choiceIds?: readonly string[]): void;
  change(key: string, delta: number): void;
  setType(type: OrderType): void;
  setOrder(order: OrderView | null): void;
  reset(): void;
}

/** Panier de la vente en cours (en mémoire ; gardé sur disque à l'étape 5, hors ligne). */
export const useCart = create<CartState>()((set) => ({
  items: [],
  type: "dine_in",
  order: null,
  draftId: uuidv7(),
  add: (product, choiceIds = []) =>
    set((state) => ({ items: addItem(state.items, product, choiceIds) })),
  change: (key, delta) => set((state) => ({ items: changeQuantity(state.items, key, delta) })),
  setType: (type) => set({ type }),
  setOrder: (order) => set({ order }),
  reset: () => set({ items: [], order: null, type: "dine_in", draftId: uuidv7() }),
}));
