import type { ReceiptHeader, SyncPullResult } from "@cx/contracts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addMember,
  asDevice,
  asUser,
  seedDevice,
  seedOwner,
  setupTestApp,
  type TestContext,
} from "../../test-app.test-utils.ts";

let ctx: TestContext;
let owner: string;
let manager: string;
let restaurantId: string;
let token: string;

beforeAll(async () => {
  ctx = await setupTestApp();
  ({ cookie: owner, restaurantId } = await seedOwner(ctx, "reglages@exemple.gn"));
  manager = await addMember(ctx, "gerant-reglages@exemple.gn", restaurantId, "manager");
  token = await seedDevice(ctx, owner, restaurantId);
});

afterAll(async () => {
  await ctx.close();
});

const url = () => `/v1/restaurants/${restaurantId}/settings`;
const settings = {
  name: "  Le Bon Goût  ",
  address: "Kaloum, avenue de la République",
  phone: "+224 620 00 00 00",
  receiptFooter: "",
};

describe("réglages du restaurant", () => {
  it("le propriétaire change les coordonnées ; un champ vide devient absent", async () => {
    const response = await ctx.app.request(url(), asUser(owner, "PATCH", settings));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      name: "Le Bon Goût",
      address: "Kaloum, avenue de la République",
      phone: "+224 620 00 00 00",
      receiptFooter: null,
    });
  });

  it("la caisse reçoit le nouvel en-tête des tickets", async () => {
    const response = await ctx.app.request("/v1/sync/pull", asDevice(token));
    const pulled = (await response.json()) as SyncPullResult;
    expect(pulled.restaurant).toMatchObject({ name: "Le Bon Goût", phone: "+224 620 00 00 00" });
  });

  it("le manager lit sans pouvoir modifier ; un nom vide est refusé", async () => {
    const read = await ctx.app.request(url(), asUser(manager));
    expect(read.status).toBe(200);
    expect(((await read.json()) as ReceiptHeader).name).toBe("Le Bon Goût");
    expect((await ctx.app.request(url(), asUser(manager, "PATCH", settings))).status).toBe(403);
    const empty = await ctx.app.request(url(), asUser(owner, "PATCH", { ...settings, name: " " }));
    expect(empty.status).toBe(400);
  });

  it("un autre propriétaire n'y a pas accès", async () => {
    const { cookie: stranger } = await seedOwner(ctx, "voisin-reglages@exemple.gn");
    expect((await ctx.app.request(url(), asUser(stranger))).status).toBe(403);
  });
});
