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

/** Rapport de clôture d'une session de caisse (docs/08, docs/09 « Clôture »). */
export interface ClosingReportInput {
  readonly restaurant: Pick<RestaurantHeader, "name">;
  readonly openedAt: string;
  readonly openedBy: string;
  readonly closedAt: string;
  readonly closedBy: string;
  /** Manager qui a validé l'écart, `null` sans écart. */
  readonly approvedBy: string | null;
  readonly orders: readonly OrderView[];
  readonly openingFloat: number;
  readonly expectedCash: number;
  readonly countedCash: number;
  readonly totalsByMethod: Readonly<Record<PaymentMethod, number>>;
  readonly varianceReason: string | null;
  readonly timezone: string;
  readonly duplicate?: boolean;
}

const signedMoney = (amount: number) => (amount > 0 ? `+${money(amount)}` : money(amount));

/**
 * Ticket de clôture (rapport Z) : qui a ouvert et fermé, nombre de ventes, total par moyen de
 * paiement, espèces attendues, comptées, écart et son motif. Il se garde avec le fond de caisse.
 */
export function closingTicket(input: ClosingReportInput): Ticket {
  const { orders, timezone } = input;
  const paid = orders.filter((order) => order.status !== "cancelled");
  const cancelled = orders.length - paid.length;
  const revenue = paid.reduce((sum, order) => sum + order.total, 0);
  const variance = input.countedCash - input.expectedCash;
  const numbers = paid.map((order) => order.number);

  const blocks: TicketBlock[] = [
    { kind: "text", text: input.restaurant.name, align: "center", bold: true },
    { kind: "text", text: "CLÔTURE DE CAISSE", align: "center", bold: true, large: true },
    ...duplicateMark(input.duplicate ?? false),
    { kind: "separator" },
    { kind: "columns", left: "Ouverture", right: formatTicketDate(input.openedAt, timezone) },
    { kind: "text", text: `   par ${input.openedBy}` },
    { kind: "columns", left: "Clôture", right: formatTicketDate(input.closedAt, timezone) },
    { kind: "text", text: `   par ${input.closedBy}` },
    { kind: "separator" },
    { kind: "columns", left: `Ventes (${paid.length})`, right: money(revenue), bold: true },
  ];
  if (numbers.length > 0) {
    blocks.push({ kind: "text", text: `   Tickets ${numbers[0]} à ${numbers.at(-1)}` });
  }
  if (cancelled > 0) {
    blocks.push({ kind: "columns", left: "Ventes annulées", right: String(cancelled) });
  }
  blocks.push({ kind: "separator" });
  for (const [method, label] of Object.entries(PAYMENT_METHODS) as [PaymentMethod, string][]) {
    blocks.push({ kind: "columns", left: label, right: money(input.totalsByMethod[method]) });
  }
  blocks.push(
    { kind: "separator" },
    { kind: "columns", left: "Fond de caisse", right: money(input.openingFloat) },
    { kind: "columns", left: "Espèces attendues", right: money(input.expectedCash) },
    { kind: "columns", left: "Espèces comptées", right: money(input.countedCash), bold: true },
    {
      kind: "columns",
      left: variance === 0 ? "Écart" : variance > 0 ? "Écart (excédent)" : "Écart (manque)",
      right: signedMoney(variance),
      bold: true,
    },
  );
  if (variance !== 0) {
    if (input.varianceReason !== null) {
      blocks.push({ kind: "text", text: `Motif : ${input.varianceReason}` });
    }
    if (input.approvedBy !== null) {
      blocks.push({ kind: "text", text: `Validé par ${input.approvedBy}` });
    }
  }
  blocks.push(
    { kind: "separator" },
    { kind: "text", text: "Signature :" },
    { kind: "feed", lines: 3 },
  );
  return { blocks, openDrawer: false };
}
