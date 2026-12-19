import { z } from "zod";
import { amountSchema } from "./money.ts";

/** Mouvement d'espèces hors vente : apport (`in`) ou retrait (`out`). */
export const cashMovementSchema = z.object({
  kind: z.enum(["in", "out"]),
  amount: amountSchema.positive(),
  reason: z.string().trim().min(3).max(200),
});

export const cashSessionCloseInputSchema = z.object({
  countedCash: amountSchema,
  varianceReason: z.string().trim().min(3).max(200).nullable(),
});

export type CashMovement = z.infer<typeof cashMovementSchema>;
export type CashSessionCloseInput = z.infer<typeof cashSessionCloseInputSchema>;
