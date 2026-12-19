import { z } from "zod";

/**
 * Montant en unité entière de la devise (GNF : pas de décimales).
 *
 * En TypeScript, un montant est un `number` entier sûr (≤ 2^53 − 1), ce qui couvre largement
 * tout montant réel en GNF et reste transportable en JSON. En base, il est stocké en `bigint`.
 */
export const amountSchema = z.number().int().safe().nonnegative();

/** Montant signé : utilisé pour les remboursements (négatifs) et les écarts de caisse. */
export const signedAmountSchema = z.number().int().safe();

/** Devises prises en charge. GNF au MVP, XOF prévu pour le Sénégal. */
export const currencySchema = z.enum(["GNF"]);

export type Amount = z.infer<typeof amountSchema>;
export type SignedAmount = z.infer<typeof signedAmountSchema>;
export type Currency = z.infer<typeof currencySchema>;
