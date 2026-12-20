import type { OrderView } from "@cx/contracts";
import { describe, expect, it } from "vitest";
import {
  closingTicket,
  customerTicket,
  ESCPOS,
  encodeEscPos,
  encodePc850,
  formatTicketDate,
  kitchenTicket,
  LINE_WIDTH,
  layoutTicket,
  renderText,
  wrap,
} from "./index.ts";

const id = (n: number) => `0190e000-0000-7000-8000-${String(n).padStart(12, "0")}`;

const order: OrderView = {
  id: id(1),
  number: "01-0042",
  businessDate: "2026-12-20",
  type: "takeaway",
  status: "paid",
  staffMemberId: id(2),
  subtotal: 73_000,
  discount: 0,
  total: 73_000,
  remaining: 0,
  lines: [
    {
      productId: id(3),
      productName: "Burger poulet croustillant",
      basePrice: 45_000,
      choices: [
        { choiceId: id(4), name: "Grand", priceDelta: 5_000 },
        { choiceId: id(5), name: "Fromage", priceDelta: 5_000 },
      ],
      unitPrice: 55_000,
      quantity: 1,
      lineTotal: 55_000,
    },
    {
      productId: id(6),
      productName: "Jus de bissap",
      basePrice: 9_000,
      choices: [],
      unitPrice: 9_000,
      quantity: 2,
      lineTotal: 18_000,
    },
  ],
  payments: [
    {
      id: id(7),
      method: "orange_money",
      amount: 20_000,
      amountReceived: null,
      changeGiven: null,
      transactionRef: "MP261220.1405.A12345",
      reason: null,
      createdAt: "2026-12-20T14:05:30.000Z",
    },
    {
      id: id(8),
      method: "cash",
      amount: 53_000,
      amountReceived: 60_000,
      changeGiven: 7_000,
      transactionRef: null,
      reason: null,
      createdAt: "2026-12-20T14:05:40.000Z",
    },
  ],
  cancelReason: null,
  createdAt: "2026-12-20T14:05:12.000Z",
  paidAt: "2026-12-20T14:05:40.000Z",
  cancelledAt: null,
};

const restaurant = {
  name: "Le Bon Goût",
  address: "Kaloum, avenue de la République, Conakry",
  phone: "+224 620 00 00 00",
  receiptFooter: null,
};

const input = { restaurant, order, cashierName: "Mamadou Bah", timezone: "Africa/Conakry" };

describe("ticket client", () => {
  it("met en page le ticket sur 48 caractères", async () => {
    const text = renderText(customerTicket(input));
    await expect(text).toMatchFileSnapshot("__snapshots__/ticket-client.txt");
    for (const line of layoutTicket(customerTicket(input))) {
      expect(line.text.length).toBeLessThanOrEqual(line.large ? LINE_WIDTH / 2 : LINE_WIDTH);
    }
  });

  it("ouvre le tiroir quand il y a des espèces, jamais pour un duplicata", () => {
    expect(customerTicket(input).openDrawer).toBe(true);
    expect(customerTicket({ ...input, duplicate: true }).openDrawer).toBe(false);
    const mobileOnly = { ...order, payments: order.payments.slice(0, 1) };
    expect(customerTicket({ ...input, order: mobileOnly }).openDrawer).toBe(false);
  });

  it("marque le duplicata, la remise, le reste à payer et l'annulation", async () => {
    const partial: OrderView = {
      ...order,
      subtotal: 80_000,
      discount: 7_000,
      payments: order.payments.slice(0, 1),
      remaining: 53_000,
      status: "open",
    };
    const text = renderText(
      customerTicket({
        ...input,
        order: partial,
        duplicate: true,
        restaurant: { ...restaurant, address: null, phone: " ", receiptFooter: "À bientôt !" },
      }),
    );
    await expect(text).toMatchFileSnapshot("__snapshots__/ticket-duplicata.txt");
    expect(text).toContain("DUPLICATA");
    const cancelled = renderText(
      customerTicket({ ...input, order: { ...order, status: "cancelled", payments: [] } }),
    );
    expect(cancelled).toContain("VENTE ANNULÉE");
  });
});

describe("ticket cuisine", () => {
  it("grand numéro, options en gras, sans prix", async () => {
    const ticket = kitchenTicket({ order, timezone: "Africa/Conakry" });
    await expect(renderText(ticket)).toMatchFileSnapshot("__snapshots__/ticket-cuisine.txt");
    expect(renderText(ticket)).not.toContain("GNF");
    expect(layoutTicket(ticket).find((l) => l.text.includes("Fromage"))?.bold).toBe(true);
    expect(renderText(kitchenTicket({ order, timezone: "UTC", duplicate: true }))).toContain(
      "DUPLICATA",
    );
  });
});

describe("ticket de clôture", () => {
  const closing = {
    restaurant,
    openedAt: "2026-12-20T08:00:00.000Z",
    openedBy: "Mamadou Bah",
    closedAt: "2026-12-20T22:15:00.000Z",
    closedBy: "Mamadou Bah",
    approvedBy: "Kadiatou Diallo",
    orders: [
      order,
      { ...order, id: id(20), number: "01-0043", status: "cancelled" as const, payments: [] },
      { ...order, id: id(21), number: "01-0044" },
    ],
    openingFloat: 100_000,
    expectedCash: 206_000,
    countedCash: 201_000,
    totalsByMethod: { cash: 106_000, orange_money: 40_000, mtn_momo: 0 },
    varianceReason: "Erreur de rendu",
    timezone: "Africa/Conakry",
  };

  it("résume la session : ventes, moyens de paiement, écart et motif", async () => {
    const ticket = closingTicket(closing);
    const text = renderText(ticket);
    await expect(text).toMatchFileSnapshot("__snapshots__/ticket-cloture.txt");
    expect(text).toContain("Tickets 01-0042 à 01-0044");
    expect(text).toContain("Validé par Kadiatou Diallo");
    expect(ticket.openDrawer).toBe(false);
    for (const line of layoutTicket(ticket)) {
      expect(line.text.length).toBeLessThanOrEqual(line.large ? LINE_WIDTH / 2 : LINE_WIDTH);
    }
  });

  it("sans écart ni vente : pas de motif, pas de tickets", () => {
    const text = renderText(
      closingTicket({
        ...closing,
        orders: [],
        countedCash: 206_000,
        approvedBy: null,
        duplicate: true,
      }),
    );
    expect(text).not.toContain("Motif");
    expect(text).not.toContain("Tickets");
    expect(text).toContain("DUPLICATA");
    expect(renderText(closingTicket({ ...closing, countedCash: 210_000 }))).toContain("excédent");
  });
});

describe("mise en page", () => {
  it("coupe aux espaces et coupe les mots trop longs", () => {
    expect(wrap("un deux trois", 7)).toEqual(["un deux", "trois"]);
    expect(wrap("abcdefghij", 4)).toEqual(["abcd", "efgh", "ij"]);
    expect(wrap("ab abcdefghij", 4)).toEqual(["ab", "abcd", "efgh", "ij"]);
    expect(wrap("a\nb", 10)).toEqual(["a", "b"]);
  });

  it("date dans le fuseau du restaurant", () => {
    expect(formatTicketDate("2026-12-19T23:30:00Z", "Africa/Conakry")).toBe("19/12/2026 23:30");
    expect(formatTicketDate("2026-12-19T23:30:00Z", "Asia/Tokyo")).toBe("20/12/2026 08:30");
  });
});

describe("ESC/POS", () => {
  it("encode les accents en PC850 et remplace l'inconnu", () => {
    expect(encodePc850("éèàçù")).toEqual([0x82, 0x8a, 0x85, 0x87, 0x97]);
    expect(encodePc850("’…œ")).toEqual([0x27, 0x2e, 0x2e, 0x2e, 0x6f, 0x65]);
    expect(encodePc850("ñ")).toEqual([0x6e]);
    expect(encodePc850("€")).toEqual([0x3f]);
  });

  it("initialise, coupe le papier et ouvre le tiroir", () => {
    const bytes = [...encodeEscPos(customerTicket(input))];
    expect(bytes.slice(0, 5)).toEqual([...ESCPOS.init, ...ESCPOS.codePage]);
    expect(bytes.slice(-ESCPOS.openDrawer.length)).toEqual([...ESCPOS.openDrawer]);
    const kitchen = [...encodeEscPos(kitchenTicket({ order, timezone: "UTC" }))];
    expect(kitchen.slice(-ESCPOS.cut.length)).toEqual([...ESCPOS.cut]);
    // Les styles sont remis à zéro en fin de ticket.
    expect(kitchen).toContain(0x45);
  });
});
