import { schema, withRestaurant } from "@cx/db";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createRestaurantWithOwner } from "./modules/restaurants/restaurants.service.ts";
import { ORIGIN, setupTestApp, signUp, type TestContext } from "./test-app.test-utils.ts";

let ctx: TestContext;
let ownerCookie: string;
let strangerCookie: string;
let restaurantId: string;
let otherRestaurantId: string;

const json = (
  cookie: string,
  body?: unknown,
  method = body === undefined ? "GET" : "POST",
): RequestInit => ({
  method,
  headers: { cookie, origin: ORIGIN, "content-type": "application/json" },
  ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});

beforeAll(async () => {
  ctx = await setupTestApp();
  ownerCookie = await signUp(ctx.app, "gerant@exemple.gn");
  strangerCookie = await signUp(ctx.app, "autre@exemple.gn", "Autre gérant");
  ({ restaurantId } = await createRestaurantWithOwner(ctx.db, {
    name: "Le Bon Goût",
    ownerEmail: "gerant@exemple.gn",
  }));
  ({ restaurantId: otherRestaurantId } = await createRestaurantWithOwner(ctx.db, {
    name: "Chez l'autre",
    ownerEmail: "autre@exemple.gn",
  }));
});

afterAll(async () => {
  await ctx.close();
});

describe("socle HTTP", () => {
  it("répond à /health avec les en-têtes de sécurité", async () => {
    const response = await ctx.app.request("/health");
    expect(response.status).toBe(200);
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("x-frame-options")).toBe("SAMEORIGIN");
  });

  it("n'autorise CORS que pour les origines configurées", async () => {
    const allowed = await ctx.app.request("/health", { headers: { origin: ORIGIN } });
    expect(allowed.headers.get("access-control-allow-origin")).toBe(ORIGIN);
    const denied = await ctx.app.request("/health", {
      headers: { origin: "https://pirate.example" },
    });
    expect(denied.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("renvoie le format d'erreur commun pour une route inconnue", async () => {
    const response = await ctx.app.request("/v1/inexistant");
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({
      error: { code: "NOT_FOUND", message: "Route introuvable" },
    });
  });

  it("publie le contrat OpenAPI", async () => {
    const response = await ctx.app.request("/openapi.json");
    const doc = (await response.json()) as { openapi: string; paths: Record<string, unknown> };
    expect(doc.openapi).toBe("3.1.0");
    expect(Object.keys(doc.paths)).toEqual(
      expect.arrayContaining([
        "/v1/me/restaurants",
        "/v1/restaurants/{restaurantId}/devices",
        "/v1/device/me",
      ]),
    );
  });
});

describe("connexion du back-office", () => {
  it("connecte un compte avec le bon mot de passe et refuse un mauvais", async () => {
    const ok = await ctx.app.request("/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN },
      body: JSON.stringify({ email: "gerant@exemple.gn", password: "motdepasse-solide" }),
    });
    expect(ok.status).toBe(200);
    const ko = await ctx.app.request("/api/auth/sign-in/email", {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN },
      body: JSON.stringify({ email: "gerant@exemple.gn", password: "mauvais-mot-de-passe" }),
    });
    expect(ko.status).toBe(401);
  });

  it("stocke le mot de passe haché en Argon2id", async () => {
    const [account] = await ctx.db
      .select({ password: schema.authAccounts.password })
      .from(schema.authAccounts);
    expect(account?.password).toMatch(/^\$argon2id\$/);
  });

  it("liste les restaurants du compte connecté, et seulement les siens", async () => {
    const response = await ctx.app.request("/v1/me/restaurants", json(ownerCookie));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([
      { id: restaurantId, name: "Le Bon Goût", role: "owner" },
    ]);
  });

  it("refuse l'accès sans session", async () => {
    const response = await ctx.app.request("/v1/me/restaurants");
    expect(response.status).toBe(401);
    expect(((await response.json()) as { error: { code: string } }).error.code).toBe(
      "UNAUTHENTICATED",
    );
  });
});

describe("caisses", () => {
  let token: string;
  let deviceId: string;

  it("enregistre une caisse et renvoie son jeton une seule fois", async () => {
    const response = await ctx.app.request(
      `/v1/restaurants/${restaurantId}/devices`,
      json(ownerCookie, { name: "Caisse comptoir", platform: "windows" }),
    );
    expect(response.status).toBe(201);
    const body = (await response.json()) as { device: { id: string; code: number }; token: string };
    expect(body.device.code).toBe(1);
    expect(body.token).toMatch(/^cxd\./);
    token = body.token;
    deviceId = body.device.id;

    const [row] = await ctx.db.select().from(schema.devices).where(eq(schema.devices.id, deviceId));
    expect(row).toBeUndefined(); // invisible hors transaction de restaurant (RLS)
    const listed = await ctx.app.request(
      `/v1/restaurants/${restaurantId}/devices`,
      json(ownerCookie),
    );
    expect(JSON.stringify(await listed.json())).not.toContain(token.split(".")[3]);
  });

  it("valide les données reçues (400 VALIDATION_ERROR)", async () => {
    const response = await ctx.app.request(
      `/v1/restaurants/${restaurantId}/devices`,
      json(ownerCookie, { name: "", platform: "ios" }),
    );
    expect(response.status).toBe(400);
    const body = (await response.json()) as { error: { code: string; details: unknown[] } };
    expect(body.error.code).toBe("VALIDATION_ERROR");
    expect(body.error.details).toHaveLength(2);
  });

  it("interdit de gérer les caisses d'un autre restaurant (403)", async () => {
    const response = await ctx.app.request(
      `/v1/restaurants/${restaurantId}/devices`,
      json(strangerCookie, { name: "Intrus", platform: "web" }),
    );
    expect(response.status).toBe(403);
    const list = await ctx.app.request(
      `/v1/restaurants/${otherRestaurantId}/devices`,
      json(ownerCookie),
    );
    expect(list.status).toBe(403);
  });

  it("authentifie la caisse avec son jeton", async () => {
    const response = await ctx.app.request("/v1/device/me", {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: deviceId,
      restaurantId,
      code: 1,
      name: "Caisse comptoir",
    });
  });

  it("refuse un jeton falsifié ou mal formé", async () => {
    const forged = `${token.slice(0, -4)}AAAA`;
    for (const value of [`Bearer ${forged}`, "Bearer n-importe-quoi", ""]) {
      const response = await ctx.app.request("/v1/device/me", {
        headers: { authorization: value },
      });
      expect(response.status).toBe(401);
    }
  });

  it("refuse un jeton présenté avec un autre restaurant", async () => {
    const [, , device, secret] = token.split(".");
    const swapped = `cxd.${otherRestaurantId}.${device}.${secret}`;
    const response = await ctx.app.request("/v1/device/me", {
      headers: { authorization: `Bearer ${swapped}` },
    });
    expect(response.status).toBe(401);
  });

  it("révoque une caisse : son jeton est refusé aussitôt, et c'est tracé", async () => {
    const response = await ctx.app.request(
      `/v1/restaurants/${restaurantId}/devices/${deviceId}/revoke`,
      json(ownerCookie, {}),
    );
    expect(response.status).toBe(200);
    expect(((await response.json()) as { revokedAt: string | null }).revokedAt).not.toBeNull();

    const denied = await ctx.app.request("/v1/device/me", {
      headers: { authorization: `Bearer ${token}` },
    });
    expect(denied.status).toBe(401);
    expect(((await denied.json()) as { error: { code: string } }).error.code).toBe(
      "DEVICE_REVOKED",
    );

    const actions = await withRestaurant(ctx.db, restaurantId, (tx) =>
      tx.select({ action: schema.auditLogs.action }).from(schema.auditLogs),
    );
    expect(actions.map((a) => a.action)).toEqual(
      expect.arrayContaining(["restaurant.created", "device.registered", "device.revoked"]),
    );
  });

  it("renvoie 404 pour une caisse inconnue", async () => {
    const response = await ctx.app.request(
      `/v1/restaurants/${restaurantId}/devices/00000000-0000-7000-8000-00000000ffff/revoke`,
      json(ownerCookie, {}),
    );
    expect(response.status).toBe(404);
  });
});
