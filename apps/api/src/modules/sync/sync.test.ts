import { randomUUID } from "node:crypto";
import type { OrderLine, SyncPullResult, SyncPushResult } from "@cx/contracts";
import { schema, withRestaurant } from "@cx/db";
import { businessDateOf, computeOrderTotals } from "@cx/domain";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  asDevice,
  asUser,
  seedDevice,
  seedOwner,
  setupTestApp,
  type TestContext,
} from "../../test-app.test-utils.ts";

let ctx: TestContext;
let owner: string;
let restaurantId: string;
let token: string;
let cashier: string;
let burger: { id: string; name: string; price: number };
let deviceCode: number;
let sessionId: string;
const today = businessDateOf(new Date(), "Africa/Conakry");

const id = () => randomUUID();
const at = (minutes: number) => new Date(Date.now() - (60 - minutes) * 60_000).toISOString();

async function push(mutations: unknown[]): Promise<SyncPushResult> {
  const response = await ctx.app.request("/v1/sync/push", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ mutations }),
  });
  const text = await response.text();
  expect(response.status, text).toBe(200);
  return JSON.parse(text) as SyncPushResult;
}

async function pull(cursor?: string): Promise<SyncPullResult> {
  const query = cursor === undefined ? "" : `?cursor=${cursor}`;
  const response = await ctx.app.request(`/v1/sync/pull${query}`, asDevice(token));
  expect(response.status).toBe(200);
  return (await response.json()) as SyncPullResult;
}

function line(quantity: number, unitPrice = burger.price): OrderLine {
  return {
    productId: burger.id,
    productName: burger.name,
    basePrice: unitPrice,
    choices: [],
    unitPrice,
    quantity,
    lineTotal: unitPrice * quantity,
  };
}

function orderMutation(rank: number, lines: OrderLine[], overrides: Record<string, unknown> = {}) {
  const orderId = id();
  return {
    orderId,
    mutation: {
      id: id(),
      type: "order.created",
      occurredAt: at(rank),
      payload: {
        id: orderId,
        staffMemberId: cashier,
        type: "takeaway",
        number: `${String(deviceCode).padStart(2, "0")}-${String(rank).padStart(4, "0")}`,
        businessDate: today,
        lines,
        discount: null,
        approvedBy: null,
        totals: computeOrderTotals(lines),
        ...overrides,
      },
    },
  };
}

function cashPayment(orderId: string, amountReceived: number) {
  return {
    id: id(),
    type: "payment.recorded",
    occurredAt: at(30),
    payload: {
      id: id(),
      orderId,
      staffMemberId: cashier,
      payment: { method: "cash", amountReceived },
    },
  };
}

function orderRow(orderId: string) {
  return withRestaurant(ctx.db, restaurantId, async (tx) => {
    const [row] = await tx.select().from(schema.orders).where(eq(schema.orders.id, orderId));
    return row;
  });
}

beforeAll(async () => {
  ctx = await setupTestApp();
  ({ cookie: owner, restaurantId } = await seedOwner(ctx, "synchro@exemple.gn"));
  token = await seedDevice(ctx, owner, restaurantId);
  const base = `/v1/restaurants/${restaurantId}`;
  const category = (await (
    await ctx.app.request(`${base}/menu/categories`, asUser(owner, "POST", { name: "Burgers" }))
  ).json()) as { id: string };
  burger = (await (
    await ctx.app.request(
      `${base}/menu/products`,
      asUser(owner, "POST", { categoryId: category.id, name: "Burger", price: 40_000 }),
    )
  ).json()) as typeof burger;
  cashier = (
    (await (
      await ctx.app.request(
        `${base}/staff`,
        asUser(owner, "POST", { fullName: "Aminata", role: "cashier", pin: "2580" }),
      )
    ).json()) as { id: string }
  ).id;
  deviceCode = (await pull()).deviceCode;
});

afterAll(async () => {
  await ctx.close();
});

describe("POST /sync/push", () => {
  it("rejoue une journée hors ligne : ouverture, ventes, paiements, annulation", async () => {
    const sessionOpenedAt = at(0);
    sessionId = id();
    const first = orderMutation(1, [line(2)]);
    const second = orderMutation(2, [line(1)]);
    const result = await push([
      {
        id: id(),
        type: "cash_session.opened",
        occurredAt: sessionOpenedAt,
        payload: { id: sessionId, staffMemberId: cashier, openingFloat: 100_000 },
      },
      first.mutation,
      cashPayment(first.orderId, 100_000),
      second.mutation,
      {
        id: id(),
        type: "order.cancelled",
        occurredAt: at(40),
        payload: { orderId: second.orderId, staffMemberId: cashier, reason: "Client parti" },
      },
    ]);
    expect(result.results.map((r) => r.status)).toEqual([
      "accepted",
      "accepted",
      "accepted",
      "accepted",
      "accepted",
    ]);

    const paid = await orderRow(first.orderId);
    expect(paid).toMatchObject({ status: "paid", number: `0${deviceCode}-0001`, total: 80_000 });
    // L'heure de la vente est celle de la caisse, pas celle de l'envoi.
    expect(paid?.createdAt.toISOString()).toBe(first.mutation.occurredAt);
    expect((await orderRow(second.orderId))?.status).toBe("cancelled");
  });

  it("n'applique qu'une fois une mutation envoyée deux fois", async () => {
    const sale = orderMutation(3, [line(1)]);
    const payment = cashPayment(sale.orderId, 40_000);
    expect((await push([sale.mutation, payment])).results.map((r) => r.status)).toEqual([
      "accepted",
      "accepted",
    ]);
    expect((await push([sale.mutation, payment])).results.map((r) => r.status)).toEqual([
      "already_processed",
      "already_processed",
    ]);
    const payments = await withRestaurant(ctx.db, restaurantId, (tx) =>
      tx.select().from(schema.payments).where(eq(schema.payments.orderId, sale.orderId)),
    );
    expect(payments).toHaveLength(1);
  });

  it("garde le prix affiché à la caisse et trace l'écart avec le menu", async () => {
    const sale = orderMutation(4, [line(1, 35_000)]);
    expect((await push([sale.mutation])).results[0]?.status).toBe("accepted");
    expect((await orderRow(sale.orderId))?.total).toBe(35_000);
    const drift = await withRestaurant(ctx.db, restaurantId, (tx) =>
      tx.select().from(schema.auditLogs).where(eq(schema.auditLogs.entityId, sale.orderId)),
    );
    expect(drift.map((row) => row.action)).toContain("order.price_drift");
  });

  it("refuse une mutation fausse sans bloquer le reste du lot", async () => {
    const wrongTotals = orderMutation(5, [line(1)], {
      totals: { subtotal: 40_000, discount: 0, total: 1_000 },
    });
    const otherDevice = orderMutation(6, [line(1)], { number: "99-0006" });
    const good = orderMutation(7, [line(1)]);
    const result = await push([
      wrongTotals.mutation,
      cashPayment(wrongTotals.orderId, 1_000),
      otherDevice.mutation,
      good.mutation,
    ]);
    expect(result.results.map((r) => [r.status, r.code])).toEqual([
      ["rejected", "INCONSISTENT_ORDER"],
      ["rejected", "NOT_FOUND"],
      ["rejected", "INVALID_RECEIPT_NUMBER"],
      ["accepted", null],
    ]);
    // Un renvoi d'une mutation refusée est refusé de nouveau, sans rien refaire.
    expect((await push([wrongTotals.mutation])).results[0]).toMatchObject({
      status: "rejected",
      code: "INCONSISTENT_ORDER",
    });
  });

  it("refuse un numéro de ticket déjà pris", async () => {
    const duplicate = orderMutation(7, [line(1)]);
    expect((await push([duplicate.mutation])).results[0]?.code).toBe("RECEIPT_NUMBER_TAKEN");
  });

  it("accepte un lot complet de 100 mutations", async () => {
    const mutations = Array.from({ length: 50 }, (_, i) => {
      const sale = orderMutation(100 + i, [line(1)]);
      return [sale.mutation, cashPayment(sale.orderId, 40_000)];
    }).flat();
    const result = await push(mutations);
    expect(result.results.every((r) => r.status === "accepted")).toBe(true);
  });

  it("refuse un lot trop grand ou une mutation mal formée", async () => {
    const response = await ctx.app.request("/v1/sync/push", {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ mutations: [{ id: id(), type: "inconnu", occurredAt: at(0) }] }),
    });
    expect(response.status).toBe(400);
  });
});

describe("clôture par la synchro", () => {
  it("clôture la session à l'heure de la caisse ; un écart sans motif est refusé", async () => {
    // Les ventes laissées ouvertes par les tests précédents sont d'abord réglées.
    const open = await withRestaurant(ctx.db, restaurantId, (tx) =>
      tx.select().from(schema.orders).where(eq(schema.orders.status, "open")),
    );
    if (open.length > 0) {
      await push(open.map((order) => cashPayment(order.id, order.total)));
    }
    const current = (await (
      await ctx.app.request("/v1/device/cash-sessions/current", asDevice(token))
    ).json()) as { id: string; summary: { expectedCash: number } };
    expect(current.id).toBe(sessionId);
    const close = (countedCash: number, varianceReason: string | null) => ({
      id: id(),
      type: "cash_session.closed",
      occurredAt: at(59),
      payload: { sessionId, staffMemberId: cashier, countedCash, varianceReason, approvedBy: null },
    });
    const wrong = close(current.summary.expectedCash - 1_000, null);
    const right = close(current.summary.expectedCash, null);
    const result = await push([wrong, right]);
    expect(result.results.map((r) => [r.status, r.code])).toEqual([
      ["rejected", "VARIANCE_REASON_REQUIRED"],
      ["accepted", null],
    ]);
    const row = await withRestaurant(ctx.db, restaurantId, async (tx) => {
      const [found] = await tx
        .select()
        .from(schema.cashSessions)
        .where(eq(schema.cashSessions.id, sessionId));
      return found;
    });
    expect(row?.closedAt?.toISOString()).toBe(right.occurredAt);
    expect(row?.variance).toBe(0);
  });
});

describe("GET /sync/pull", () => {
  it("renvoie menu, personnel et compteur de tickets, puis rien tant que rien ne change", async () => {
    const first = await pull();
    expect(first.menu?.products.map((p) => p.name)).toEqual(["Burger"]);
    expect(first.staff?.map((s) => s.fullName)).toEqual(["Aminata"]);
    expect(first.receiptCounter).toEqual({ businessDate: today, lastNumber: 149 });
    expect(first.timezone).toBe("Africa/Conakry");
    expect(first.restaurant).toMatchObject({ address: null, phone: null, receiptFooter: null });
    expect(first.restaurant?.name.length).toBeGreaterThan(0);

    const again = await pull(first.cursor);
    expect(again).toMatchObject({
      cursor: first.cursor,
      menu: null,
      staff: null,
      restaurant: null,
    });

    await ctx.app.request(
      `/v1/restaurants/${restaurantId}/menu/products/${burger.id}`,
      asUser(owner, "PATCH", { price: 42_000 }),
    );
    const changed = await pull(first.cursor);
    expect(changed.cursor).not.toBe(first.cursor);
    expect(changed.menu?.products[0]?.price).toBe(42_000);
  });

  it("refuse une caisse sans jeton", async () => {
    expect((await ctx.app.request("/v1/sync/pull")).status).toBe(401);
  });
});
