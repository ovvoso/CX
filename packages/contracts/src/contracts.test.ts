import { describe, expect, it } from "vitest";
import {
  amountSchema,
  cartItemInputSchema,
  deviceRegistrationSchema,
  discountSchema,
  optionInputSchema,
  paymentInputSchema,
  pinSchema,
  productOptionSchema,
  receiptNumberSchema,
  registerDeviceInputSchema,
  SYNC_BATCH_MAX,
  syncMutationSchema,
  syncPushInputSchema,
  updateCategoryInputSchema,
} from "./index.ts";

const id = "00000000-0000-7000-8000-000000000001";

describe("amountSchema", () => {
  it("accepte les entiers positifs ou nuls", () => {
    expect(amountSchema.parse(125_000)).toBe(125_000);
    expect(amountSchema.parse(0)).toBe(0);
  });

  it.each([-1, 10.5, Number.MAX_SAFE_INTEGER + 1])("refuse %s", (value) => {
    expect(amountSchema.safeParse(value).success).toBe(false);
  });
});

describe("productOptionSchema", () => {
  const choice = { id, name: "Grand", priceDelta: 5_000 };

  it("refuse minChoices > maxChoices", () => {
    const result = productOptionSchema.safeParse({
      id,
      name: "Taille",
      minChoices: 2,
      maxChoices: 1,
      choices: [choice, choice],
    });
    expect(result.success).toBe(false);
  });

  it("refuse maxChoices supérieur au nombre de choix", () => {
    const result = productOptionSchema.safeParse({
      id,
      name: "Taille",
      minChoices: 0,
      maxChoices: 3,
      choices: [choice],
    });
    expect(result.success).toBe(false);
  });
});

describe("cartItemInputSchema", () => {
  it("refuse une quantité nulle", () => {
    expect(
      cartItemInputSchema.safeParse({ productId: id, quantity: 0, choiceIds: [] }).success,
    ).toBe(false);
  });
});

describe("discountSchema", () => {
  it("borne le pourcentage entre 1 et 100", () => {
    expect(discountSchema.safeParse({ kind: "percent", value: 101 }).success).toBe(false);
    expect(discountSchema.safeParse({ kind: "percent", value: 10 }).success).toBe(true);
  });
});

describe("paymentInputSchema", () => {
  it("exige une référence pour le mobile money", () => {
    expect(
      paymentInputSchema.safeParse({ method: "orange_money", amount: 10_000, transactionRef: "" })
        .success,
    ).toBe(false);
  });

  it("accepte un paiement espèces", () => {
    expect(paymentInputSchema.parse({ method: "cash", amountReceived: 200_000 })).toEqual({
      method: "cash",
      amountReceived: 200_000,
    });
  });

  it("refuse un moyen de paiement inconnu", () => {
    expect(paymentInputSchema.safeParse({ method: "wave", amount: 1_000 }).success).toBe(false);
  });
});

describe("registerDeviceInputSchema", () => {
  it("nettoie le nom et refuse une plateforme inconnue", () => {
    expect(registerDeviceInputSchema.parse({ name: "  Caisse 1 ", platform: "android" })).toEqual({
      name: "Caisse 1",
      platform: "android",
    });
    expect(registerDeviceInputSchema.safeParse({ name: "Caisse", platform: "ios" }).success).toBe(
      false,
    );
    expect(registerDeviceInputSchema.safeParse({ name: "   ", platform: "web" }).success).toBe(
      false,
    );
  });
});

describe("deviceRegistrationSchema", () => {
  it("borne le code de caisse entre 1 et 99", () => {
    const device = {
      id,
      name: "Caisse 1",
      platform: "windows",
      code: 100,
      revokedAt: null,
      createdAt: "2026-12-19T10:00:00.000Z",
    };
    expect(deviceRegistrationSchema.safeParse({ device, token: "t" }).success).toBe(false);
    expect(
      deviceRegistrationSchema.safeParse({ device: { ...device, code: 1 }, token: "t" }).success,
    ).toBe(true);
  });
});

describe("pinSchema", () => {
  it.each(["2580", "40917", "731946"])("accepte %s", (pin) => {
    expect(pinSchema.safeParse(pin).success).toBe(true);
  });

  it.each(["123", "1234567", "12a4", "0000", "1234", "9876", "456789"])("refuse %s", (pin) => {
    expect(pinSchema.safeParse(pin).success).toBe(false);
  });
});

describe("optionInputSchema", () => {
  it("refuse plus de choix exigés que de choix proposés", () => {
    const option = {
      name: "Taille",
      minChoices: 1,
      maxChoices: 2,
      choices: [{ name: "Normal", priceDelta: 0 }],
    };
    expect(optionInputSchema.safeParse(option).success).toBe(false);
    expect(optionInputSchema.safeParse({ ...option, maxChoices: 1 }).success).toBe(true);
  });

  it("refuse min > max", () => {
    const choices = [
      { name: "A", priceDelta: 0 },
      { name: "B", priceDelta: 0 },
    ];
    expect(
      optionInputSchema.safeParse({ name: "X", minChoices: 2, maxChoices: 1, choices }).success,
    ).toBe(false);
  });
});

describe("updateCategoryInputSchema", () => {
  it("refuse les champs inconnus et les couleurs mal formées", () => {
    expect(updateCategoryInputSchema.safeParse({ name: "Boissons", pirate: true }).success).toBe(
      false,
    );
    expect(updateCategoryInputSchema.safeParse({ color: "rouge" }).success).toBe(false);
    expect(updateCategoryInputSchema.safeParse({ color: "#C2410C", isActive: false }).success).toBe(
      true,
    );
  });
});

describe("syncMutationSchema", () => {
  const ids = {
    mutation: "0190a000-0000-7000-8000-000000000001",
    order: "0190a000-0000-7000-8000-000000000002",
    staff: "0190a000-0000-7000-8000-000000000003",
    payment: "0190a000-0000-7000-8000-000000000004",
  };
  const payment = {
    id: ids.mutation,
    type: "payment.recorded",
    occurredAt: "2026-12-20T10:00:00Z",
    payload: {
      id: ids.payment,
      orderId: ids.order,
      staffMemberId: ids.staff,
      payment: { method: "cash", amountReceived: 50_000 },
    },
  };

  it("accepte une mutation connue et refuse un type inconnu ou un champ en trop", () => {
    expect(syncMutationSchema.safeParse(payment).success).toBe(true);
    expect(syncMutationSchema.safeParse({ ...payment, type: "order.deleted" }).success).toBe(false);
    expect(
      syncMutationSchema.safeParse({ ...payment, payload: { ...payment.payload, pirate: 1 } })
        .success,
    ).toBe(false);
  });

  it("n'accepte que des numéros de ticket « caisse-rang »", () => {
    expect(receiptNumberSchema.safeParse("01-0042").success).toBe(true);
    expect(receiptNumberSchema.safeParse("1-42").success).toBe(false);
    expect(receiptNumberSchema.safeParse("01-0042-1").success).toBe(false);
  });

  it("limite un lot à 100 mutations", () => {
    expect(syncPushInputSchema.safeParse({ mutations: [] }).success).toBe(false);
    const many = Array.from({ length: SYNC_BATCH_MAX + 1 }, () => payment);
    expect(syncPushInputSchema.safeParse({ mutations: many }).success).toBe(false);
  });
});
