import { z } from "zod";
import { idSchema } from "./ids.ts";
import { amountSchema, signedAmountSchema } from "./money.ts";

export const orderTypeSchema = z.enum(["dine_in", "takeaway", "counter"]);
export const orderStatusSchema = z.enum(["open", "paid", "cancelled"]);

/** Quantité d'une ligne : au moins 1, plafonnée pour éviter les erreurs de saisie. */
export const quantitySchema = z.number().int().min(1).max(999);

/** Ce que la caisse demande : « tel produit, telle quantité, tels choix ». */
export const cartItemInputSchema = z.object({
  productId: idSchema,
  quantity: quantitySchema,
  choiceIds: z.array(idSchema),
});

/** Choix figé dans une ligne de commande (nom et prix copiés au moment de la vente). */
export const orderLineChoiceSchema = z.object({
  choiceId: idSchema,
  name: z.string(),
  priceDelta: signedAmountSchema,
});

/** Ligne de commande figée : le menu peut changer ensuite sans modifier la vente. */
export const orderLineSchema = z.object({
  productId: idSchema,
  productName: z.string(),
  basePrice: amountSchema,
  choices: z.array(orderLineChoiceSchema),
  unitPrice: amountSchema,
  quantity: quantitySchema,
  lineTotal: amountSchema,
});

/** Remise sur la commande : montant fixe, ou pourcentage entier de 1 à 100. */
export const discountSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("amount"), value: amountSchema.positive() }),
  z.object({ kind: z.literal("percent"), value: z.number().int().min(1).max(100) }),
]);

export const orderTotalsSchema = z.object({
  subtotal: amountSchema,
  discount: amountSchema,
  total: amountSchema,
});

export type OrderType = z.infer<typeof orderTypeSchema>;
export type OrderStatus = z.infer<typeof orderStatusSchema>;
export type CartItemInput = z.infer<typeof cartItemInputSchema>;
export type OrderLineChoice = z.infer<typeof orderLineChoiceSchema>;
export type OrderLine = z.infer<typeof orderLineSchema>;
export type Discount = z.infer<typeof discountSchema>;
export type OrderTotals = z.infer<typeof orderTotalsSchema>;
