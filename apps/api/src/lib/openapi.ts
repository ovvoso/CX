import { OpenAPIHono, z } from "@hono/zod-openapi";
import type { Env } from "hono";
import { ApiError } from "./errors.ts";

/** Corps d'erreur commun, décrit une fois pour tout le contrat OpenAPI. */
export const errorSchema = z
  .object({
    error: z.object({
      code: z.string(),
      message: z.string(),
      details: z.unknown().optional(),
    }),
  })
  .openapi("Erreur");

export function jsonContent<T extends z.ZodType>(schema: T, description: string) {
  return { content: { "application/json": { schema } }, description } as const;
}

export const errorResponses = {
  400: jsonContent(errorSchema, "Requête invalide"),
  401: jsonContent(errorSchema, "Non authentifié"),
  403: jsonContent(errorSchema, "Accès refusé"),
  404: jsonContent(errorSchema, "Introuvable"),
  409: jsonContent(errorSchema, "Conflit avec l'état actuel"),
} as const;

/** Corps JSON obligatoire validé par `schema`. */
export function body<T extends z.ZodType>(schema: T) {
  return { content: { "application/json": { schema } }, required: true } as const;
}

export const restaurantParams = z.object({ restaurantId: z.uuid() });

/** Toute erreur de validation devient un 400 VALIDATION_ERROR au format commun. */
export function createRouter<E extends Env>(): OpenAPIHono<E> {
  return new OpenAPIHono<E>({
    defaultHook: (result) => {
      if (!result.success) {
        throw new ApiError(
          400,
          "VALIDATION_ERROR",
          "Données invalides",
          result.error.issues.map((issue) => ({
            path: issue.path.join("."),
            message: issue.message,
          })),
        );
      }
    },
  });
}
