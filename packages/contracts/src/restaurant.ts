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

export type MemberRole = z.infer<typeof memberRoleSchema>;
export type MyRestaurant = z.infer<typeof myRestaurantSchema>;
