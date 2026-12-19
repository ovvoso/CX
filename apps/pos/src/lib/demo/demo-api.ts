import {
  type AddPaymentInput,
  addPaymentInputSchema,
  type CashSessionView,
  type CreateOrderInput,
  cancelOrderInputSchema,
  createOrderInputSchema,
  type OrderView,
  openCashSessionInputSchema,
  type Payment,
} from "@cx/contracts";
import {
  buildOrderLine,
  computeOrderTotals,
  DomainError,
  recordPayment,
  remainingToPay,
  summarizeCashSession,
} from "@cx/domain";
import { z } from "zod";
import { ApiClientError } from "../api-error.ts";
import { DEMO_DEVICE, DEMO_MENU, DEMO_STAFF } from "./demo-data.ts";

/*
 * Serveur imité du mode démo : il répond aux mêmes adresses que l'API, avec les mêmes règles de
 * calcul (@cx/domain), mais tout reste dans le stockage local de l'appareil. Les réponses passent
 * ensuite par les mêmes schémas que celles de la vraie API.
 */

const STORAGE_KEY = "cx.demo";

interface DemoState {
  session: CashSessionView | null;
  orders: OrderView[];
}

const demoStateSchema = z.object({
  session: z.custom<CashSessionView>().nullable(),
  orders: z.array(z.custom<OrderView>()),
});

function load(): DemoState {
  try {
    const parsed = demoStateSchema.safeParse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? ""));
    if (parsed.success) {
      return parsed.data;
    }
  } catch {
    // Stockage vide ou illisible : on repart de zéro.
  }
  return { session: null, orders: [] };
}

function save(state: DemoState) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/** Efface les ventes de démo (en quittant le mode démo). */
export function resetDemo() {
  localStorage.removeItem(STORAGE_KEY);
}

function fail(status: number, code: string, message: string): never {
  throw new ApiClientError(status, code, message);
}

function withSummary(state: DemoState, session: CashSessionView): CashSessionView {
  const payments: Payment[] = state.orders.flatMap((order) => order.payments);
  return { ...session, summary: summarizeCashSession(session.summary.openingFloat, payments, []) };
}

function requireSession(state: DemoState): CashSessionView {
  return (
    state.session ??
    fail(409, "NO_OPEN_CASH_SESSION", "Aucune session de caisse ouverte sur cette caisse.")
  );
}

function openSession(state: DemoState, body: unknown): CashSessionView {
  const input = openCashSessionInputSchema.parse(body);
  state.session ??= {
    id: input.id,
    deviceId: DEMO_DEVICE.id,
    openedBy: input.staffMemberId,
    openedAt: new Date().toISOString(),
    closedBy: null,
    closedAt: null,
    countedCash: null,
    variance: null,
    summary: summarizeCashSession(input.openingFloat, [], []),
  };
  return withSummary(state, state.session);
}

function createOrder(state: DemoState, input: CreateOrderInput): OrderView {
  requireSession(state);
  const existing = state.orders.find((order) => order.id === input.id);
  if (existing !== undefined) {
    return existing;
  }
  const lines = input.items.map((item) => {
    const product =
      DEMO_MENU.products.find((p) => p.id === item.productId) ??
      fail(422, "UNKNOWN_PRODUCT", "Produit inconnu");
    return buildOrderLine(product, item.quantity, item.choiceIds);
  });
  const totals = computeOrderTotals(lines, input.discount);
  if (totals.total !== input.expectedTotal) {
    fail(409, "TOTAL_MISMATCH", "Le total affiché ne correspond pas au calcul.");
  }
  const now = new Date();
  const order: OrderView = {
    id: input.id,
    number: `01-${String(state.orders.length + 1).padStart(4, "0")}`,
    businessDate: now.toISOString().slice(0, 10),
    type: input.type,
    status: totals.total === 0 ? "paid" : "open",
    staffMemberId: input.staffMemberId,
    ...totals,
    remaining: totals.total,
    lines,
    payments: [],
    cancelReason: null,
    createdAt: now.toISOString(),
    paidAt: totals.total === 0 ? now.toISOString() : null,
    cancelledAt: null,
  };
  state.orders.push(order);
  return order;
}

function requireOrder(state: DemoState, orderId: string): OrderView {
  return (
    state.orders.find((order) => order.id === orderId) ??
    fail(404, "NOT_FOUND", "Commande introuvable")
  );
}

function addPayment(state: DemoState, orderId: string, input: AddPaymentInput): OrderView {
  const order = requireOrder(state, orderId);
  if (order.payments.some((payment) => payment.id === input.id)) {
    return order;
  }
  if (order.status === "cancelled") {
    fail(409, "ORDER_CANCELLED", "Cette commande est annulée.");
  }
  const payment = recordPayment(order.total, order.payments, input.payment);
  const now = new Date().toISOString();
  order.payments.push({ ...payment, id: input.id, createdAt: now });
  order.remaining = remainingToPay(order.total, order.payments);
  if (order.remaining === 0) {
    order.status = "paid";
    order.paidAt = now;
  }
  return order;
}

function cancelOrder(state: DemoState, orderId: string, body: unknown): OrderView {
  const input = cancelOrderInputSchema.parse(body);
  const order = requireOrder(state, orderId);
  if (order.payments.length > 0) {
    fail(409, "ORDER_HAS_PAYMENTS", "Une commande déjà payée ne s'annule pas ici.");
  }
  order.status = "cancelled";
  order.cancelReason = input.reason;
  order.cancelledAt = new Date().toISOString();
  return order;
}

function route(state: DemoState, method: string, path: string, body: unknown): unknown {
  const orderAction = /^\/v1\/device\/orders\/([^/]+)\/(payments|cancel)$/.exec(path);
  if (method === "POST" && orderAction !== null) {
    const [, orderId = "", action] = orderAction;
    return action === "payments"
      ? addPayment(state, orderId, addPaymentInputSchema.parse(body))
      : cancelOrder(state, orderId, body);
  }
  switch (`${method} ${path}`) {
    case "GET /v1/device/me":
      return DEMO_DEVICE;
    case "GET /v1/device/staff":
      return DEMO_STAFF;
    case "GET /v1/device/menu":
      return DEMO_MENU;
    case "GET /v1/device/cash-sessions/current":
      return withSummary(state, requireSession(state));
    case "POST /v1/device/cash-sessions":
      return openSession(state, body);
    case "POST /v1/device/orders":
      return createOrder(state, createOrderInputSchema.parse(body));
    default:
      return fail(404, "NOT_FOUND", "Cette fonction n'existe pas encore en mode démo.");
  }
}

/** Répond comme l'API, sans réseau. Les règles métier refusées deviennent des erreurs 422. */
export async function demoRequest(method: string, path: string, body: unknown): Promise<unknown> {
  const state = load();
  try {
    const result = route(state, method, path, body);
    save(state);
    // Copie : l'appelant ne doit pas modifier l'état gardé.
    return structuredClone(result);
  } catch (error) {
    if (error instanceof DomainError) {
      throw new ApiClientError(422, error.code, error.message);
    }
    throw error;
  }
}
