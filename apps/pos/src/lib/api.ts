import { DomainError } from "@cx/domain";
import type { z } from "zod";
import { ApiClientError, OFFLINE_MESSAGE } from "./api-error.ts";
import { API_URL } from "./config.ts";
import { CaisseError } from "./local/caisse.ts";

export { ApiClientError, OFFLINE_MESSAGE };

/**
 * Appel de l'API par la caisse, avec son jeton d'appareil. La réponse est validée par le schéma
 * du contrat : une API qui dérive est détectée tout de suite.
 */
export async function posRequest<T extends z.ZodType>(
  token: string,
  path: string,
  schema: T,
  init: { method?: string; body?: unknown } = {},
): Promise<z.infer<T>> {
  let response: Response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: init.method ?? "GET",
      headers: {
        authorization: `Bearer ${token}`,
        ...(init.body === undefined ? {} : { "content-type": "application/json" }),
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    });
  } catch {
    throw new ApiClientError(0, "NETWORK_ERROR", OFFLINE_MESSAGE);
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = (payload as { error?: { code?: unknown; message?: unknown } } | null)?.error;
    throw new ApiClientError(
      response.status,
      typeof error?.code === "string" ? error.code : "HTTP_ERROR",
      typeof error?.message === "string" ? error.message : OFFLINE_MESSAGE,
    );
  }
  return schema.parse(payload);
}

/** Message à montrer : erreur de l'API, règle métier ou refus de la caisse. */
export function errorMessage(error: unknown): string {
  return error instanceof ApiClientError ||
    error instanceof DomainError ||
    error instanceof CaisseError
    ? error.message
    : "Opération impossible. Réessayez ; si cela continue, prévenez le responsable.";
}
