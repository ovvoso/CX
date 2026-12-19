import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ApiClientError, apiRequest, errorMessage } from "./api.ts";

function respond(status: number, body: unknown) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("apiRequest", () => {
  it("valide la réponse avec le schéma du contrat", async () => {
    respond(200, { id: 1 });
    await expect(apiRequest("/v1/x", z.object({ id: z.number() }))).resolves.toEqual({ id: 1 });
    respond(200, { id: "1" });
    await expect(apiRequest("/v1/x", z.object({ id: z.number() }))).rejects.toThrow();
  });

  it("transmet le code stable des erreurs de l'API", async () => {
    respond(409, { error: { code: "CATEGORY_NOT_EMPTY", message: "Catégorie non vide" } });
    const error = await apiRequest("/v1/x", z.unknown()).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({
      status: 409,
      code: "CATEGORY_NOT_EMPTY",
      message: "Catégorie non vide",
    });
  });

  it("comprend le format d'erreur de Better Auth", async () => {
    respond(401, { code: "INVALID_EMAIL_OR_PASSWORD", message: "Invalid email or password" });
    await expect(apiRequest("/api/auth/sign-in/email", z.unknown())).rejects.toMatchObject({
      code: "INVALID_EMAIL_OR_PASSWORD",
    });
  });

  it("donne un message clair quand le réseau est coupé", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))),
    );
    const error = await apiRequest("/v1/x", z.unknown()).catch((e: unknown) => e);
    expect(error).toMatchObject({ code: "NETWORK_ERROR" });
    expect(errorMessage(error)).toContain("Le serveur ne répond pas");
  });
});
