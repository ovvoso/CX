import { randomUUID } from "node:crypto";
import { schema, withRestaurant } from "@cx/db";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  asDevice,
  asUser,
  seedDevice,
  seedOwner,
  setupTestApp,
  type TestContext,
} from "../../test-app.test-utils.ts";
import { businessDateOf, formatReceiptNumber } from "./orders.service.ts";

let ctx: TestContext;
let owner: string;
let restaurantId: string;
let token: string;
let otherToken: string;
let cashier: string;
let manager: string;
let burger: { id: string; options: { choices: { id: string; name: string }[] }[] };
let large: string;
let normal: string;
let sessionId: string;

interface OrderBody {
  id: string;
  number: string;
  status: string;
  subtotal: number;
  discount: number;
  total: number;
  remaining: number;
  lines: { productName: string; unitPrice: number; lineTotal: number; choices: unknown[] }[];
  payments: { method: string; amount: number; changeGiven: number | null }[];
}
interface SessionBody {
  id: string;
  closedAt: string | null;
  variance: number | null;
  summary: { expectedCash: number; cashSales: number; totalsByMethod: Record<string, number> };
}
interface ErrorBody {
  error: { code: string; details?: unknown };
}

const id = () => randomUUID();

async function send(path: string, payload: unknown, deviceToken = token): Promise<Response> {
  return ctx.app.request(`/v1/device${path}`, {
    method: "POST",
    headers: { authorization: `Bearer ${deviceToken}`, "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
}

async function ok<T>(response: Response): Promise<T> {
  const text = await response.text();
  expect(response.status, text).toBe(200);
  return JSON.parse(text) as T;
}

async function code(response: Response): Promise<string> {
  return ((await response.json()) as ErrorBody).error.code;
}

beforeAll(async () => {
  ctx = await setupTestApp();
  ({ cookie: owner, restaurantId } = await seedOwner(ctx, "proprio@exemple.gn"));
  token = await seedDevice(ctx, owner, restaurantId);
  otherToken = await seedDevice(ctx, owner, restaurantId);
  const base = `/v1/restaurants/${restaurantId}`;
  const category = (await (
    await ctx.app.request(`${base}/menu/categories`, asUser(owner, "POST", { name: "Burgers" }))
  ).json()) as { id: string };
  burger = (await (
    await ctx.app.request(
      `${base}/menu/products`,
      asUser(owner, "POST", {
        categoryId: category.id,
        name: "Cheese burger",
        price: 40_000,
        options: [
          {
            name: "Taille",
            minChoices: 1,
            maxChoices: 1,
            choices: [
              { name: "Normal", priceDelta: 0 },
              { name: "Grand", priceDelta: 5_000 },
            ],
          },
        ],
      }),
    )
  ).json()) as typeof burger;
  normal = burger.options[0]?.choices[0]?.id ?? "";
  large = burger.options[0]?.choices[1]?.id ?? "";
  const staff = async (fullName: string, role: string, pin: string) =>
    (
      (await (
        await ctx.app.request(`${base}/staff`, asUser(owner, "POST", { fullName, role, pin }))
      ).json()) as {
        id: string;
      }
    ).id;
  cashier = await staff("Aminata", "cashier", "2580");
  manager = await staff("Mamadou", "manager", "7391");
});

afterAll(async () => {
  await ctx.close();
});

const order = (overrides: Record<string, unknown> = {}) => ({
  id: id(),
  staffMemberId: cashier,
  type: "takeaway",
  items: [
    { productId: burger.id, quantity: 2, choiceIds: [large] },
    { productId: burger.id, quantity: 1, choiceIds: [normal] },
  ],
  expectedTotal: 130_000,
  ...overrides,
});

describe("outils", () => {
  it("date comptable dans le fuseau du restaurant et numéro lisible", () => {
    expect(businessDateOf(new Date("2026-12-19T23:30:00Z"), "Africa/Conakry")).toBe("2026-12-19");
    expect(businessDateOf(new Date("2026-12-19T23:30:00Z"), "Asia/Tokyo")).toBe("2026-12-20");
    expect(formatReceiptNumber(1, 42)).toBe("01-0042");
  });
});

describe("caisse : du fond de caisse à la clôture", () => {
  it("refuse une commande tant que la caisse n'est pas ouverte", async () => {
    expect(await code(await send("/orders", order()))).toBe("NO_OPEN_CASH_SESSION");
  });

  it("ouvre la caisse ; un renvoi ne crée pas de doublon ; une 2e ouverture est refusée", async () => {
    const payload = { id: id(), staffMemberId: cashier, openingFloat: 50_000 };
    const session = await ok<SessionBody>(await send("/cash-sessions", payload));
    sessionId = session.id;
    expect(session.summary.expectedCash).toBe(50_000);
    expect((await ok<SessionBody>(await send("/cash-sessions", payload))).id).toBe(sessionId);
    const second = await send("/cash-sessions", { ...payload, id: id() });
    expect(await code(second)).toBe("CASH_SESSION_ALREADY_OPEN");
  });

  it("refuse un employé inconnu", async () => {
    expect(await code(await send("/orders", order({ staffMemberId: id() })))).toBe(
      "STAFF_NOT_ALLOWED",
    );
  });

  let paidOrder: OrderBody;

  it("crée une commande : prix du menu, choix copiés, numéro du jour", async () => {
    paidOrder = await ok<OrderBody>(await send("/orders", order()));
    expect(paidOrder.number).toBe("01-0001");
    expect(paidOrder.status).toBe("open");
    expect(paidOrder).toMatchObject({
      subtotal: 130_000,
      discount: 0,
      total: 130_000,
      remaining: 130_000,
    });
    expect(paidOrder.lines.map((l) => [l.unitPrice, l.lineTotal])).toEqual([
      [45_000, 90_000],
      [40_000, 40_000],
    ]);
  });

  it("refuse un total qui ne correspond pas au menu (prix modifié côté caisse)", async () => {
    const response = await send("/orders", order({ expectedTotal: 100 }));
    expect(response.status).toBe(409);
    expect(((await response.json()) as ErrorBody).error).toEqual({
      code: "TOTALS_MISMATCH",
      message: expect.any(String),
      details: { expectedTotal: 130_000 },
    });
  });

  it("applique les règles du domaine (choix obligatoire manquant → 422)", async () => {
    const response = await send(
      "/orders",
      order({
        items: [{ productId: burger.id, quantity: 1, choiceIds: [] }],
        expectedTotal: 40_000,
      }),
    );
    expect(response.status).toBe(422);
    expect(await code(response)).toBe("TOO_FEW_CHOICES");
  });

  it("exige un manager pour une remise", async () => {
    const discounted = order({ discount: { kind: "percent", value: 10 }, expectedTotal: 117_000 });
    expect(await code(await send("/orders", discounted))).toBe("MANAGER_APPROVAL_REQUIRED");
    expect(await code(await send("/orders", { ...discounted, approvedBy: cashier }))).toBe(
      "MANAGER_APPROVAL_REQUIRED",
    );
    const accepted = await ok<OrderBody>(
      await send("/orders", { ...discounted, approvedBy: manager }),
    );
    expect(accepted).toMatchObject({ discount: 13_000, total: 117_000, number: "01-0002" });
    await ok(
      await send(`/orders/${accepted.id}/cancel`, {
        staffMemberId: cashier,
        reason: "Client parti",
      }),
    );
  });

  it("encaisse en mixte : mobile money puis espèces avec rendu de monnaie", async () => {
    const om = {
      id: id(),
      staffMemberId: cashier,
      payment: { method: "orange_money", amount: 30_000, transactionRef: "OM-778899" },
    };
    const afterOm = await ok<OrderBody>(await send(`/orders/${paidOrder.id}/payments`, om));
    expect(afterOm.remaining).toBe(100_000);
    // Un renvoi (coupure réseau) ne double pas le paiement.
    expect(
      (await ok<OrderBody>(await send(`/orders/${paidOrder.id}/payments`, om))).payments,
    ).toHaveLength(1);

    const cash = {
      id: id(),
      staffMemberId: cashier,
      payment: { method: "cash", amountReceived: 120_000 },
    };
    const paid = await ok<OrderBody>(await send(`/orders/${paidOrder.id}/payments`, cash));
    expect(paid.status).toBe("paid");
    expect(paid.remaining).toBe(0);
    expect(paid.payments.at(-1)).toMatchObject({
      method: "cash",
      amount: 100_000,
      changeGiven: 20_000,
    });
  });

  it("refuse tout paiement sur une commande payée, et son annulation", async () => {
    const more = {
      id: id(),
      staffMemberId: cashier,
      payment: { method: "cash", amountReceived: 1_000 },
    };
    expect(await code(await send(`/orders/${paidOrder.id}/payments`, more))).toBe("ORDER_SETTLED");
    expect(
      await code(
        await send(`/orders/${paidOrder.id}/cancel`, { staffMemberId: cashier, reason: "Erreur" }),
      ),
    ).toBe("ORDER_SETTLED");
  });

  it("refuse un mobile money supérieur au reste à payer", async () => {
    const open = await ok<OrderBody>(await send("/orders", order()));
    const tooMuch = {
      id: id(),
      staffMemberId: cashier,
      payment: { method: "mtn_momo", amount: 200_000, transactionRef: "MTN-1234" },
    };
    const response = await send(`/orders/${open.id}/payments`, tooMuch);
    expect(response.status).toBe(422);
    expect(await code(response)).toBe("PAYMENT_EXCEEDS_REMAINING");
    await ok(await send(`/orders/${open.id}/cancel`, { staffMemberId: cashier, reason: "Test" }));
  });

  it("rembourse avec validation manager, dans la limite de l'encaissé", async () => {
    const refund = {
      id: id(),
      staffMemberId: cashier,
      approvedBy: manager,
      method: "cash",
      amount: 10_000,
      reason: "Burger froid",
    };
    expect(
      await code(await send(`/orders/${paidOrder.id}/refunds`, { ...refund, approvedBy: cashier })),
    ).toBe("MANAGER_APPROVAL_REQUIRED");
    expect(
      await code(
        await send(`/orders/${paidOrder.id}/refunds`, { ...refund, id: id(), amount: 500_000 }),
      ),
    ).toBe("REFUND_EXCEEDS_PAID");
    const refunded = await ok<OrderBody>(await send(`/orders/${paidOrder.id}/refunds`, refund));
    expect(refunded.payments.at(-1)).toMatchObject({ method: "cash", amount: -10_000 });
    expect(refunded.status).toBe("paid");
  });

  it("une autre caisse ne voit pas la commande", async () => {
    const response = await ctx.app.request(
      `/v1/device/orders/${paidOrder.id}`,
      asDevice(otherToken),
    );
    expect(response.status).toBe(404);
  });

  it("apport et retrait d'espèces, puis résumé de la session", async () => {
    await ok(
      await send(`/cash-sessions/${sessionId}/movements`, {
        id: id(),
        staffMemberId: cashier,
        kind: "out",
        amount: 5_000,
        reason: "Achat de pain",
      }),
    );
    const current = await ok<SessionBody>(
      await ctx.app.request("/v1/device/cash-sessions/current", asDevice(token)),
    );
    // fond 50 000 + espèces 100 000 − remboursement 10 000 − retrait 5 000
    expect(current.summary.expectedCash).toBe(135_000);
    expect(current.summary.totalsByMethod).toEqual({
      cash: 90_000,
      orange_money: 30_000,
      mtn_momo: 0,
    });
  });

  it("refuse la clôture tant qu'une commande est ouverte", async () => {
    const open = await ok<OrderBody>(await send("/orders", order()));
    const close = {
      staffMemberId: cashier,
      countedCash: 135_000,
      varianceReason: null,
      approvedBy: null,
    };
    expect(await code(await send(`/cash-sessions/${sessionId}/close`, close))).toBe(
      "OPEN_ORDERS_REMAIN",
    );
    await ok(
      await send(`/orders/${open.id}/cancel`, { staffMemberId: cashier, reason: "Annulée" }),
    );
  });

  it("un écart exige un motif et un manager ; il est tracé", async () => {
    const short = {
      staffMemberId: cashier,
      countedCash: 130_000,
      varianceReason: null,
      approvedBy: null,
    };
    const noReason = await send(`/cash-sessions/${sessionId}/close`, short);
    expect(noReason.status).toBe(422);
    expect(await code(noReason)).toBe("VARIANCE_REASON_REQUIRED");
    const withReason = { ...short, varianceReason: "Erreur de rendu" };
    expect(await code(await send(`/cash-sessions/${sessionId}/close`, withReason))).toBe(
      "MANAGER_APPROVAL_REQUIRED",
    );

    const closed = await ok<SessionBody>(
      await send(`/cash-sessions/${sessionId}/close`, { ...withReason, approvedBy: manager }),
    );
    expect(closed.closedAt).not.toBeNull();
    expect(closed.variance).toBe(-5_000);

    const logs = await withRestaurant(ctx.db, restaurantId, (tx) =>
      tx.select().from(schema.auditLogs),
    );
    expect(logs.map((l) => l.action)).toEqual(
      expect.arrayContaining([
        "cash_session.opened",
        "order.created",
        "order.discount_applied",
        "order.cancelled",
        "payment.recorded",
        "order.refunded",
        "cash_movement.out",
        "cash_session.closed",
        "cash_session.variance",
      ]),
    );
    expect(await code(await send("/orders", order()))).toBe("NO_OPEN_CASH_SESSION");
  });
});
