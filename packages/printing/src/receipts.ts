import type { OrderType, OrderView, PaymentMethod } from "@cx/contracts";
import { formatGnf } from "@cx/domain";
import type { Ticket, TicketBlock } from "./ticket.ts";

/** En-tête du ticket client : réglages du restaurant dans le back-office. */
export interface RestaurantHeader {
  readonly name: string;
  readonly address: string | null;
  readonly phone: string | null;
  readonly receiptFooter: string | null;
}

export interface TicketInput {
  readonly restaurant: RestaurantHeader;
  readonly order: OrderView;
  readonly cashierName: string;
  /** Fuseau du restaurant, pour l'heure imprimée. */
  readonly timezone: string;
  /** Réimpression : le ticket porte « DUPLICATA » et n'ouvre pas le tiroir. */
  readonly duplicate?: boolean;
}

export const ORDER_TYPES: Readonly<Record<OrderType, string>> = {
  dine_in: "Sur place",
  takeaway: "À emporter",
  counter: "Comptoir",
};

export const PAYMENT_METHODS: Readonly<Record<PaymentMethod, string>> = {
  cash: "Espèces",
  orange_money: "Orange Money",
  mtn_momo: "MTN MoMo",
};

const DEFAULT_FOOTER = "Merci de votre visite !";

const money = (amount: number) => formatGnf(amount, { separator: " " });

/** Date et heure du ticket, dans le fuseau du restaurant : « 20/12/2026 14:05 ». */
export function formatTicketDate(iso: string, timezone: string): string {
  const parts = new Intl.DateTimeFormat("fr-FR", {
    timeZone: timezone,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(iso));
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("day")}/${get("month")}/${get("year")} ${get("hour")}:${get("minute")}`;
}

function duplicateMark(duplicate: boolean): TicketBlock[] {
  return duplicate
    ? [{ kind: "text", text: "DUPLICATA", align: "center", bold: true, large: true }]
    : [];
}

/** Ticket client (docs/08) : en-tête du restaurant, lignes, total, paiements, rendu. */
export function customerTicket(input: TicketInput): Ticket {
  const { restaurant, order, cashierName, timezone } = input;
  const duplicate = input.duplicate ?? false;
  const blocks: TicketBlock[] = [
    { kind: "text", text: restaurant.name, align: "center", bold: true, large: true },
  ];
  for (const info of [restaurant.address, restaurant.phone]) {
    if (info !== null && info.trim() !== "") {
      blocks.push({ kind: "text", text: info, align: "center" });
    }
  }
  blocks.push(
    ...duplicateMark(duplicate),
    { kind: "separator" },
    { kind: "columns", left: `Ticket ${order.number}`, right: ORDER_TYPES[order.type], bold: true },
    { kind: "text", text: formatTicketDate(order.createdAt, timezone) },
    { kind: "text", text: `Caissier : ${cashierName}` },
    { kind: "separator" },
  );

  for (const line of order.lines) {
    blocks.push({
      kind: "columns",
      left: `${line.quantity} x ${line.productName}`,
      right: money(line.lineTotal),
    });
    for (const choice of line.choices) {
      blocks.push({ kind: "text", text: `   + ${choice.name}` });
    }
  }

  blocks.push({ kind: "separator" });
  if (order.discount > 0) {
    blocks.push(
      { kind: "columns", left: "Sous-total", right: money(order.subtotal) },
      { kind: "columns", left: "Remise", right: `-${money(order.discount)}` },
    );
  }
  blocks.push({ kind: "columns", left: "TOTAL", right: money(order.total), bold: true });

  for (const payment of order.payments) {
    const reference = payment.transactionRef === null ? "" : ` ${payment.transactionRef}`;
    blocks.push({
      kind: "columns",
      left: `${PAYMENT_METHODS[payment.method]}${reference}`,
      right: money(payment.amount),
    });
    if (payment.method === "cash" && payment.amountReceived !== null) {
      blocks.push(
        { kind: "columns", left: "   Reçu", right: money(payment.amountReceived) },
        { kind: "columns", left: "   Rendu", right: money(payment.changeGiven ?? 0) },
      );
    }
  }
  if (order.status === "cancelled") {
    blocks.push({ kind: "text", text: "VENTE ANNULÉE", align: "center", bold: true });
  } else if (order.remaining > 0) {
    blocks.push({
      kind: "columns",
      left: "Reste à payer",
      right: money(order.remaining),
      bold: true,
    });
  }

  blocks.push(
    { kind: "separator" },
    { kind: "text", text: restaurant.receiptFooter?.trim() || DEFAULT_FOOTER, align: "center" },
    { kind: "feed", lines: 1 },
  );

  return {
    blocks,
    openDrawer: !duplicate && order.payments.some((payment) => payment.method === "cash"),
  };
}

/** Ticket cuisine (docs/08) : grand numéro, type, heure, lignes et options en gras, sans prix. */
export function kitchenTicket(input: Omit<TicketInput, "restaurant" | "cashierName">): Ticket {
  const { order, timezone } = input;
  const blocks: TicketBlock[] = [
    { kind: "text", text: order.number, align: "center", bold: true, large: true },
    { kind: "text", text: ORDER_TYPES[order.type], align: "center", bold: true, large: true },
    ...duplicateMark(input.duplicate ?? false),
    { kind: "text", text: formatTicketDate(order.createdAt, timezone), align: "center" },
    { kind: "separator", char: "=" },
  ];
  for (const line of order.lines) {
    blocks.push({ kind: "text", text: `${line.quantity} x ${line.productName}`, large: true });
    for (const choice of line.choices) {
      blocks.push({ kind: "text", text: `   > ${choice.name}`, bold: true });
    }
  }
  blocks.push({ kind: "separator", char: "=" }, { kind: "feed", lines: 1 });
  return { blocks, openDrawer: false };
}
