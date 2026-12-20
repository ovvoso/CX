import { DomainError } from "@cx/domain";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { reportError } from "./error-reporting.ts";
import { logger } from "./logger.ts";

/** Erreur applicative avec un code stable, renvoyée telle quelle au client. */
export class ApiError extends Error {
  readonly status: ContentfulStatusCode;
  readonly code: string;
  readonly details: unknown;

  constructor(status: ContentfulStatusCode, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const unauthenticated = (): ApiError =>
  new ApiError(401, "UNAUTHENTICATED", "Authentification requise");
export const forbidden = (): ApiError => new ApiError(403, "FORBIDDEN", "Action non autorisée");
export const notFound = (what: string): ApiError =>
  new ApiError(404, "NOT_FOUND", `${what} introuvable`);

/** Corps d'erreur unique de l'API (docs/03, « Erreurs »). */
export interface ErrorBody {
  readonly error: { readonly code: string; readonly message: string; readonly details?: unknown };
}

function body(code: string, message: string, details?: unknown): ErrorBody {
  return { error: details === undefined ? { code, message } : { code, message, details } };
}

/** Traduit toute erreur en réponse JSON ; aucun détail technique n'est exposé au client. */
export function handleError(error: Error, c: Context): Response {
  if (error instanceof ApiError) {
    return c.json(body(error.code, error.message, error.details), error.status);
  }
  if (error instanceof DomainError) {
    return c.json(body(error.code, error.message), 422);
  }
  if (error instanceof HTTPException) {
    return c.json(body("HTTP_ERROR", error.message), error.status);
  }
  logger.error({ err: error, path: c.req.path }, "Erreur inattendue");
  reportError(error, { path: c.req.path });
  return c.json(body("INTERNAL_ERROR", "Erreur interne"), 500);
}
