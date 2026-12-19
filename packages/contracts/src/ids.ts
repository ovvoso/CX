import { z } from "zod";

/** Identifiant UUID (v7 recommandé, générable hors ligne par la caisse). */
export const idSchema = z.uuid();

export type Id = z.infer<typeof idSchema>;
