import { describe, expect, it } from "vitest";
import {
  amountSchema,
  cartItemInputSchema,
  deviceRegistrationSchema,
  discountSchema,
  paymentInputSchema,
  productOptionSchema,
  registerDeviceInputSchema,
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
