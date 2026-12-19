import type { z } from "zod";

/** Erreur renvoyée par l'API, avec son code stable (docs/03, « Erreurs »). */
export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const FALLBACK = "Le serveur ne répond pas. Vérifiez la connexion et réessayez.";

/**
 * Appelle l'API (même origine, relayée par Next.js) avec le cookie de session.
 * La réponse est validée par le schéma du contrat : une API qui dérive est détectée tout de suite.
 */
export async function apiRequest<T extends z.ZodType>(
  path: string,
  schema: T,
  init: { method?: string; body?: unknown } = {},
): Promise<z.infer<T>> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: init.method ?? "GET",
      credentials: "same-origin",
      ...encodeBody(init.body),
    });
  } catch {
    throw new ApiClientError(0, "NETWORK_ERROR", FALLBACK);
  }
  if (response.status === 204) {
    return schema.parse(undefined);
  }
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw toError(response.status, payload);
  }
  return schema.parse(payload);
}

/** JSON par défaut ; un fichier (Blob) part tel quel, avec son type. */
function encodeBody(body: unknown): RequestInit {
  if (body === undefined) {
    return {};
  }
  if (body instanceof Blob) {
    return { headers: { "content-type": body.type }, body };
  }
  return { headers: { "content-type": "application/json" }, body: JSON.stringify(body) };
}

function toError(status: number, payload: unknown): ApiClientError {
  if (typeof payload === "object" && payload !== null) {
    const body = payload as {
      error?: { code?: unknown; message?: unknown; details?: unknown };
      message?: unknown;
      code?: unknown;
    };
    if (body.error !== undefined && typeof body.error.code === "string") {
      return new ApiClientError(
        status,
        body.error.code,
        String(body.error.message ?? FALLBACK),
        body.error.details,
      );
    }
    // Better Auth renvoie { code, message }.
    if (typeof body.code === "string") {
      return new ApiClientError(status, body.code, String(body.message ?? FALLBACK));
    }
  }
  return new ApiClientError(status, "HTTP_ERROR", FALLBACK);
}

/** Message à afficher pour une erreur inattendue. */
export function errorMessage(error: unknown): string {
  return error instanceof ApiClientError ? error.message : FALLBACK;
}
