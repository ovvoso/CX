import { schema, withRestaurant } from "@cx/db";
import { verify } from "@node-rs/argon2";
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

interface StaffBody {
  id: string;
  fullName: string;
  role: string;
  isActive: boolean;
  pinHash?: string;
}

beforeAll(async () => {
  ctx = await setupTestApp();
  ({ cookie: owner, restaurantId } = await seedOwner(ctx, "proprio@exemple.gn"));
  manager = await addMember(ctx, "manager@exemple.gn", restaurantId, "manager");
  token = await seedDevice(ctx, owner, restaurantId);
});

afterAll(async () => {
  await ctx.close();
});

const url = (path = "") => `/v1/restaurants/${restaurantId}/staff${path}`;

describe("personnel", () => {
  let aminata: StaffBody;

  it("le propriétaire ajoute un caissier ; le PIN n'est jamais renvoyé", async () => {
    const response = await ctx.app.request(
      url(),
      asUser(owner, "POST", { fullName: "Aminata Diallo", role: "cashier", pin: "2580" }),
    );
    expect(response.status).toBe(201);
    aminata = (await response.json()) as StaffBody;
    expect(aminata).toEqual({
      id: aminata.id,
      fullName: "Aminata Diallo",
      role: "cashier",
      isActive: true,
    });
  });

  it("refuse un PIN trop simple", async () => {
    const response = await ctx.app.request(
      url(),
      asUser(owner, "POST", { fullName: "X", role: "cashier", pin: "1234" }),
    );
    expect(response.status).toBe(400);
  });

  it("le manager consulte mais ne peut pas gérer le personnel", async () => {
    expect((await ctx.app.request(url(), asUser(manager))).status).toBe(200);
    const denied = await ctx.app.request(
      url(),
      asUser(manager, "POST", { fullName: "Y", role: "cashier", pin: "2580" }),
    );
    expect(denied.status).toBe(403);
  });

  it("la caisse reçoit le PIN haché en Argon2id, qui vérifie le bon PIN", async () => {
    const response = await ctx.app.request("/v1/device/staff", asDevice(token));
    const [member] = (await response.json()) as StaffBody[];
    expect(member?.pinHash).toMatch(/^\$argon2id\$/);
    expect(await verify(member?.pinHash ?? "", "2580")).toBe(true);
    expect(await verify(member?.pinHash ?? "", "0852")).toBe(false);
  });

  it("change le PIN et le rôle, et trace sans jamais écrire le PIN", async () => {
    expect(
      (await ctx.app.request(url(`/${aminata.id}/pin`), asUser(owner, "POST", { pin: "7391" })))
        .status,
    ).toBe(204);
    const promoted = await ctx.app.request(
      url(`/${aminata.id}`),
      asUser(owner, "PATCH", { role: "manager" }),
    );
    expect(((await promoted.json()) as StaffBody).role).toBe("manager");

    const [member] = (await (
      await ctx.app.request("/v1/device/staff", asDevice(token))
    ).json()) as StaffBody[];
    expect(await verify(member?.pinHash ?? "", "7391")).toBe(true);

    const logs = await withRestaurant(ctx.db, restaurantId, (tx) =>
      tx.select().from(schema.auditLogs),
    );
    expect(logs.map((l) => l.action)).toEqual(
      expect.arrayContaining(["staff.created", "staff.pin_reset", "staff.role_changed"]),
    );
    const serialized = JSON.stringify(logs);
    expect(serialized).not.toContain("7391");
    expect(serialized).not.toContain("2580");
    expect(serialized).not.toContain("argon2");
  });

  it("un employé désactivé ou retiré disparaît de la caisse", async () => {
    await ctx.app.request(url(`/${aminata.id}`), asUser(owner, "PATCH", { isActive: false }));
    expect(await (await ctx.app.request("/v1/device/staff", asDevice(token))).json()).toEqual([]);

    expect((await ctx.app.request(url(`/${aminata.id}`), asUser(owner, "DELETE"))).status).toBe(
      204,
    );
    expect(await (await ctx.app.request(url(), asUser(owner))).json()).toEqual([]);
    expect((await ctx.app.request(url(`/${aminata.id}`), asUser(owner, "DELETE"))).status).toBe(
      404,
    );
  });
});
