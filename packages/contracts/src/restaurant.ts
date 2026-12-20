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

export type ReceiptHeader = z.infer<typeof receiptHeaderSchema>;
export type MemberRole = z.infer<typeof memberRoleSchema>;
export type MyRestaurant = z.infer<typeof myRestaurantSchema>;
