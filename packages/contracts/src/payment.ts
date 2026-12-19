import { z } from "zod";
import { amountSchema, signedAmountSchema } from "./money.ts";

export const paymentMethodSchema = z.enum(["cash", "orange_money", "mtn_momo"]);
export const mobileMoneyMethodSchema = z.enum(["orange_money", "mtn_momo"]);

/** Référence de transaction mobile money, telle qu'affichée dans le SMS de confirmation. */
export const transactionRefSchema = z.string().trim().min(4).max(64);

/** Ce que le caissier saisit pour un paiement. */
export const paymentInputSchema = z.discriminatedUnion("method", [
  z.object({ method: z.literal("cash"), amountReceived: amountSchema.positive() }),
  z.object({
    method: mobileMoneyMethodSchema,
    amount: amountSchema.positive(),
    transactionRef: transactionRefSchema,
  }),
]);

/**
 * Paiement enregistré. `amount` est ce qui est imputé à la commande (négatif pour un
 * remboursement). Pour les espèces, `amountReceived` et `changeGiven` sont renseignés.
 */
export const paymentSchema = z.object({
  method: paymentMethodSchema,
  amount: signedAmountSchema,
  amountReceived: amountSchema.nullable(),
  changeGiven: amountSchema.nullable(),
  transactionRef: z.string().nullable(),
  reason: z.string().nullable(),
});

export type PaymentMethod = z.infer<typeof paymentMethodSchema>;
export type MobileMoneyMethod = z.infer<typeof mobileMoneyMethodSchema>;
export type PaymentInput = z.infer<typeof paymentInputSchema>;
export type Payment = z.infer<typeof paymentSchema>;
