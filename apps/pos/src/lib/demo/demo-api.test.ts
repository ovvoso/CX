import { cashSessionSchema, menuSchema, orderSchema } from "@cx/contracts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiClientError } from "../api-error.ts";
import { verifyPin } from "../pin.ts";
import { demoRequest, resetDemo } from "./demo-api.ts";
import { DEMO_MENU, DEMO_PINS, DEMO_STAFF } from "./demo-data.ts";

const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (key: string) => store.get(key) ?? null,
  setItem: (key: string, value: string) => store.set(key, value),
  removeItem: (key: string) => store.delete(key),
});

const staffMemberId = DEMO_STAFF[0]?.id ?? "";
const id = (n: number) => `0190b000-0000-7000-8000-${String(n).padStart(12, "0")}`;
const burger = DEMO_MENU.products.find((p) => p.name === "Burger classique");
const coca = DEMO_MENU.products.find((p) => p.name === "Coca-Cola");
const grand = burger?.options[0]?.choices[1]?.id ?? "";

async function openSession(openingFloat = 100_000) {
  return cashSessionSchema.parse(
    await demoRequest("POST", "/v1/device/cash-sessions", {
      id: id(1),
      staffMemberId,
      openingFloat,
    }),
  );
}

function createOrder(expectedTotal: number, orderId = id(2)) {
  return demoRequest("POST", "/v1/device/orders", {
    id: orderId,
    staffMemberId,
    type: "takeaway",
    items: [
      { productId: burger?.id, quantity: 2, choiceIds: [grand] },
      { productId: coca?.id, quantity: 1, choiceIds: [] },
    ],
    expectedTotal,
  });
}

beforeEach(() => resetDemo());

describe("mode démo", () => {
  it("les PIN affichés correspondent aux hachages des employés fictifs", async () => {
    for (const [i, { pin }] of DEMO_PINS.entries()) {
      expect(await verifyPin(pin, DEMO_STAFF[i]?.pinHash ?? "")).toBe(true);
    }
  });

  it("sert un menu conforme au contrat", async () => {
    expect(menuSchema.parse(await demoRequest("GET", "/v1/device/menu", undefined))).toEqual(
      DEMO_MENU,
    );
  });

  it("exige une caisse ouverte avant de vendre", async () => {
    await expect(
      demoRequest("GET", "/v1/device/cash-sessions/current", undefined),
    ).rejects.toMatchObject({ status: 409, code: "NO_OPEN_CASH_SESSION" });
    await expect(createOrder(98_000)).rejects.toBeInstanceOf(ApiClientError);
  });

  it("vend avec paiement mixte et tient le tiroir à jour", async () => {
    await openSession();
    // 2 × (35 000 + 10 000 « Grand ») + 8 000 = 98 000
    const order = orderSchema.parse(await createOrder(98_000));
    expect(order).toMatchObject({ number: "01-0001", total: 98_000, status: "open" });

    const partial = orderSchema.parse(
      await demoRequest("POST", `/v1/device/orders/${order.id}/payments`, {
        id: id(3),
        staffMemberId,
        payment: { method: "orange_money", amount: 50_000, transactionRef: "OM12345" },
      }),
    );
    expect(partial.remaining).toBe(48_000);

    const paid = orderSchema.parse(
      await demoRequest("POST", `/v1/device/orders/${order.id}/payments`, {
        id: id(4),
        staffMemberId,
        payment: { method: "cash", amountReceived: 50_000 },
      }),
    );
    expect(paid).toMatchObject({ status: "paid", remaining: 0 });
    expect(paid.payments[1]?.changeGiven).toBe(2_000);

    const session = cashSessionSchema.parse(
      await demoRequest("GET", "/v1/device/cash-sessions/current", undefined),
    );
    expect(session.summary).toMatchObject({
      expectedCash: 148_000,
      totalsByMethod: { cash: 48_000, orange_money: 50_000, mtn_momo: 0 },
    });
  });

  it("ne crée pas de doublon quand un envoi est refait", async () => {
    await openSession();
    const first = orderSchema.parse(await createOrder(98_000));
    const again = orderSchema.parse(await createOrder(98_000));
    expect(again.id).toBe(first.id);
    const second = orderSchema.parse(await createOrder(98_000, id(9)));
    expect(second.number).toBe("01-0002");
  });

  it("refuse un total qui ne correspond pas au calcul", async () => {
    await openSession();
    await expect(createOrder(1_000)).rejects.toMatchObject({ code: "TOTAL_MISMATCH" });
  });

  it("transforme une règle métier refusée en erreur lisible", async () => {
    await openSession();
    await expect(
      demoRequest("POST", "/v1/device/orders", {
        id: id(5),
        staffMemberId,
        type: "takeaway",
        items: [{ productId: burger?.id, quantity: 1, choiceIds: [] }],
        expectedTotal: 35_000,
      }),
    ).rejects.toMatchObject({ status: 422, code: "TOO_FEW_CHOICES" });
  });
});
