import type { z } from "zod";
import { API_URL } from "./config.ts";

/** Erreur renvoyée par l'API, avec son code stable (docs/03, « Erreurs »). */
export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

export const OFFLINE_MESSAGE = "Le serveur ne répond pas. Vérifiez la connexion internet.";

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

export function errorMessage(error: unknown): string {
  return error instanceof ApiClientError ? error.message : OFFLINE_MESSAGE;
}
