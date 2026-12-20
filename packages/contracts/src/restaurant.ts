import { z } from "zod";
import { idSchema } from "./ids.ts";

/** Rôle d'un compte back-office dans un restaurant. */
export const memberRoleSchema = z.enum(["owner", "manager"]);

/** Restaurant auquel le compte connecté a accès. */
export const myRestaurantSchema = z.object({
  id: idSchema,
  name: z.string(),
  role: memberRoleSchema,
});

/** Coordonnées imprimées en tête du ticket client (docs/08), reçues par la caisse. */
export const receiptHeaderSchema = z.object({
  name: z.string(),
  address: z.string().nullable(),
  phone: z.string().nullable(),
  receiptFooter: z.string().nullable(),
});

/**
 * Réglages du restaurant modifiables par le propriétaire (page Réglages du back-office).
 * Un champ vide est enregistré comme absent.
 */
export const updateRestaurantInputSchema = z.strictObject({
  name: z.string().trim().min(1, "Le nom est obligatoire").max(80),
  address: z.string().trim().max(120).nullable(),
  phone: z.string().trim().max(30).nullable(),
  receiptFooter: z.string().trim().max(120).nullable(),
});

export type ReceiptHeader = z.infer<typeof receiptHeaderSchema>;
export type UpdateRestaurantInput = z.infer<typeof updateRestaurantInputSchema>;
export type MemberRole = z.infer<typeof memberRoleSchema>;
export type MyRestaurant = z.infer<typeof myRestaurantSchema>;
