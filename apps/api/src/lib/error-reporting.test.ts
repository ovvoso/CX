import { Hono } from "hono";
import { afterEach, describe, expect, it } from "vitest";
import { initErrorReporting, parseDsn, setErrorReporter, stackFrames } from "./error-reporting.ts";
import { ApiError, handleError } from "./errors.ts";

function appThatFails(error: Error) {
  const app = new Hono();
  app.post("/v1/ventes", () => {
    throw error;
  });
  app.onError(handleError);
  return app;
}

afterEach(() => setErrorReporter(() => {}));

describe("suivi des erreurs", () => {
  it("reste éteint sans SENTRY_DSN", () => {
    expect(initErrorReporting(undefined, "test")).toBe(false);
  });

  it("signale une erreur inattendue avec son chemin, rien d'autre", async () => {
    const reported: unknown[] = [];
    setErrorReporter((error, context) => reported.push([error.message, context]));
    const response = await appThatFails(new Error("panne")).request("/v1/ventes", {
      method: "POST",
      body: JSON.stringify({ pin: "2580" }),
    });
    expect(response.status).toBe(500);
    expect(reported).toEqual([["panne", { path: "/v1/ventes" }]]);
  });

  it("ne signale pas une erreur prévue (refus, validation)", async () => {
    const reported: unknown[] = [];
    setErrorReporter((error) => reported.push(error));
    const failure = new ApiError(403, "FORBIDDEN", "Action non autorisée");
    const response = await appThatFails(failure).request("/v1/ventes", { method: "POST" });
    expect(response.status).toBe(403);
    expect(reported).toEqual([]);
  });
});

describe("envoi au format Sentry", () => {
  const dsn = "https://cle123@o42.ingest.sentry.io/4507";

  it("lit le DSN et refuse un DSN incomplet", () => {
    expect(parseDsn(dsn)).toEqual({
      url: dsn,
      publicKey: "cle123",
      endpoint: "https://o42.ingest.sentry.io/api/4507/envelope/",
    });
    expect(() => parseDsn("https://o42.ingest.sentry.io/4507")).toThrow(/SENTRY_DSN/);
  });

  it("lit la pile d'appels, du plus ancien au plus récent", () => {
    const frames = stackFrames(
      "Error: panne\n    at vendre (/repo/apps/api/src/ventes.ts:12:7)\n    at node:internal/x:1:2",
    );
    expect(frames.map((f) => [f.function, f.lineno, f.in_app])).toEqual([
      ["<anonyme>", 1, false],
      ["vendre", 12, true],
    ]);
  });

  it("envoie l'erreur et le chemin, sans données de la requête", async () => {
    const sent: { url: string; body: string }[] = [];
    const send = (async (url: string, init: RequestInit) => {
      sent.push({ url, body: String(init.body) });
      return new Response(null, { status: 200 });
    }) as typeof fetch;
    expect(initErrorReporting(dsn, "production", send)).toBe(true);
    await appThatFails(new TypeError("total manquant")).request("/v1/ventes", {
      method: "POST",
      headers: { cookie: "session=secret" },
      body: JSON.stringify({ pin: "2580" }),
    });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.url).toBe("https://o42.ingest.sentry.io/api/4507/envelope/");
    const [, item, event] = (sent[0]?.body ?? "").split("\n");
    expect(JSON.parse(item ?? "")).toEqual({ type: "event" });
    expect(JSON.parse(event ?? "")).toMatchObject({
      environment: "production",
      tags: { path: "/v1/ventes" },
      exception: { values: [{ type: "TypeError", value: "total manquant" }] },
    });
    expect(sent[0]?.body).not.toMatch(/2580|secret/);
  });
});
