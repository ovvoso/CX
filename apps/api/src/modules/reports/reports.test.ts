import { randomUUID } from "node:crypto";
import type { DailyReport, OrderLine, SyncPushResult } from "@cx/contracts";
import { businessDateOf, computeOrderTotals } from "@cx/domain";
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
let cashier: string;
let boss: string;
let deviceCode: number;
let burger: { id: string; name: string; price: number };
let soda: { id: string; name: string; price: number };
const today = businessDateOf(new Date(), "Africa/Conakry");
const yesterday = businessDateOf(new Date(Date.now() - 86_400_000), "Africa/Conakry");

const id = () => randomUUID();
const at = (minutes: number) => new Date(Date.now() - (60 - minutes) * 60_000).toISOString();

async function push(mutations: unknown[]): Promise<SyncPushResult> {
  const response = await ctx.app.request("/v1/sync/push", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ mutations }),
  });
  expect(response.status).toBe(200);
  return (await response.json()) as SyncPushResult;
}

function line(product: typeof burger, quantity: number): OrderLine {
  return {
    productId: product.id,
    productName: product.name,
    basePrice: product.price,
    choices: [],
    unitPrice: product.price,
    quantity,
    lineTotal: product.price * quantity,
  };
}

let rank = 0;
function sale(lines: OrderLine[], businessDate = today, discount = 0) {
  rank += 1;
  const orderId = id();
  const totals = computeOrderTotals(
    lines,
    discount === 0 ? null : { kind: "amount", value: discount },
  );
  return {
    orderId,
    total: totals.total,
    mutation: {
      id: id(),
      type: "order.created",
      occurredAt: at(rank),
      payload: {
        id: orderId,
        staffMemberId: cashier,
        type: "takeaway",
        number: `${String(deviceCode).padStart(2, "0")}-${String(rank).padStart(4, "0")}`,
        businessDate,
        lines,
        discount: discount === 0 ? null : { kind: "amount", value: discount },
        approvedBy: discount === 0 ? null : boss,
        totals,
      },
    },
  };
}

function pay(orderId: string, payment: Record<string, unknown>) {
  return {
    id: id(),
    type: "payment.recorded",
    occurredAt: at(30),
    payload: { id: id(), orderId, staffMemberId: cashier, payment },
  };
}

async function report(cookie: string, date = today, restaurant = restaurantId) {
  return ctx.app.request(
    `/v1/restaurants/${restaurant}/reports/daily?date=${date}`,
    asUser(cookie),
  );
}

beforeAll(async () => {
  ctx = await setupTestApp();
  ({ cookie: owner, restaurantId } = await seedOwner(ctx, "rapports@exemple.gn"));
  manager = await addMember(ctx, "gerant@exemple.gn", restaurantId, "manager");
  token = await seedDevice(ctx, owner, restaurantId);
  const base = `/v1/restaurants/${restaurantId}`;
  const post = async <T>(path: string, payload: unknown) =>
    (await (await ctx.app.request(`${base}${path}`, asUser(owner, "POST", payload))).json()) as T;
  const category = await post<{ id: string }>("/menu/categories", { name: "Carte" });
  burger = await post("/menu/products", { categoryId: category.id, name: "Burger", price: 40_000 });
  soda = await post("/menu/products", { categoryId: category.id, name: "Soda", price: 10_000 });
  cashier = (
    await post<{ id: string }>("/staff", { fullName: "Aminata", role: "cashier", pin: "2580" })
  ).id;
  boss = (
    await post<{ id: string }>("/staff", { fullName: "Ibrahima", role: "manager", pin: "1379" })
  ).id;
  const pulled = await ctx.app.request("/v1/sync/pull", asDevice(token));
  deviceCode = ((await pulled.json()) as { deviceCode: number }).deviceCode;

  // Une journée : 3 ventes payées (dont une remise et un paiement mixte), une annulée,
  // une vente datée de la veille, puis la clôture avec un manque de 5 000.
  const sessionId = id();
  const a = sale([line(burger, 2), line(soda, 1)]); // 90 000, espèces
  const b = sale([line(burger, 1)], today, 5_000); // 35 000, Orange Money
  const c = sale([line(soda, 3)]); // 30 000, OM 10 000 + espèces
  const cancelled = sale([line(burger, 1)]);
  const old = sale([line(burger, 5)], yesterday);
  const results = await push([
    {
      id: id(),
      type: "cash_session.opened",
      occurredAt: at(0),
      payload: { id: sessionId, staffMemberId: cashier, openingFloat: 50_000 },
    },
    a.mutation,
    pay(a.orderId, { method: "cash", amountReceived: 100_000 }),
    b.mutation,
    pay(b.orderId, { method: "orange_money", amount: 35_000, transactionRef: "OM12345678" }),
    c.mutation,
    pay(c.orderId, { method: "orange_money", amount: 10_000, transactionRef: "OM87654321" }),
    pay(c.orderId, { method: "cash", amountReceived: 20_000 }),
    cancelled.mutation,
    {
      id: id(),
      type: "order.cancelled",
      occurredAt: at(40),
      payload: { orderId: cancelled.orderId, staffMemberId: cashier, reason: "Client parti" },
    },
    old.mutation,
    pay(old.orderId, { method: "cash", amountReceived: 200_000 }),
  ]);
  expect(results.results.filter((r) => r.status !== "accepted")).toEqual([]);
  // Espèces attendues : 50 000 + 90 000 + 20 000 + 200 000 = 360 000 ; compté 355 000.
  const closed = await push([
    {
      id: id(),
      type: "cash_session.closed",
      occurredAt: at(50),
      payload: {
        sessionId,
        staffMemberId: cashier,
        countedCash: 355_000,
        varianceReason: "Erreur de rendu",
        approvedBy: boss,
      },
    },
  ]);
  expect(closed.results[0]?.status).toBe("accepted");
});

afterAll(async () => {
  await ctx.close();
});

describe("GET /reports/daily", () => {
  it("donne les chiffres exacts de la journée", async () => {
    const response = await report(owner);
    expect(response.status).toBe(200);
    const body = (await response.json()) as DailyReport;
    expect(body).toMatchObject({
      date: today,
      timezone: "Africa/Conakry",
      orders: 3,
      revenue: 155_000,
      averageTicket: 51_666,
      discounts: 5_000,
      cancelledOrders: 1,
      openOrders: 0,
      byPaymentMethod: { cash: 110_000, orange_money: 45_000, mtn_momo: 0 },
    });
    expect(body.byProduct).toEqual([
      { productId: burger.id, productName: "Burger", quantity: 3, revenue: 120_000 },
      { productId: soda.id, productName: "Soda", quantity: 4, revenue: 40_000 },
    ]);
    expect(body.cashSessions).toEqual([
      expect.objectContaining({
        openedBy: "Aminata",
        closedBy: "Aminata",
        openingFloat: 50_000,
        expectedCash: 360_000,
        countedCash: 355_000,
        variance: -5_000,
        varianceReason: "Erreur de rendu",
      }),
    ]);
  });

  it("sépare les jours : la vente de la veille n'apparaît que la veille", async () => {
    const body = (await (await report(owner, yesterday)).json()) as DailyReport;
    expect(body).toMatchObject({ orders: 1, revenue: 200_000 });
    expect(body.byProduct).toEqual([
      { productId: burger.id, productName: "Burger", quantity: 5, revenue: 200_000 },
    ]);
    const empty = (await (await report(owner, "2020-01-01")).json()) as DailyReport;
    expect(empty).toMatchObject({ orders: 0, revenue: 0, averageTicket: 0, byProduct: [] });
    expect(empty.cashSessions).toEqual([]);
  });

  it("le manager consulte ; un autre restaurant ne voit rien", async () => {
    expect((await report(manager)).status).toBe(200);
    const { cookie: stranger, restaurantId: other } = await seedOwner(ctx, "voisin@exemple.gn");
    expect((await report(stranger)).status).toBe(403);
    const own = (await (await report(stranger, today, other)).json()) as DailyReport;
    expect(own).toMatchObject({ orders: 0, revenue: 0, cashSessions: [] });
  });

  it("sans date : la journée en cours du restaurant", async () => {
    const response = await ctx.app.request(
      `/v1/restaurants/${restaurantId}/reports/daily`,
      asUser(owner),
    );
    expect(((await response.json()) as DailyReport).date).toBe(today);
  });

  it("refuse une date mal écrite", async () => {
    expect((await report(owner, "20-12-2026")).status).toBe(400);
  });
});
