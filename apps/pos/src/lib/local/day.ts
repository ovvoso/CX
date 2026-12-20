import type { OrderView, SyncMutation } from "@cx/contracts";
import {
  type CashSessionSummary,
  DomainError,
  recordPayment,
  remainingToPay,
  summarizeCashSession,
} from "@cx/domain";

/** Session de caisse ouverte sur cette caisse (fond de caisse compté le matin). */
export interface LocalSession {
  readonly id: string;
  readonly openedBy: string;
  readonly openedAt: string;
  readonly openingFloat: number;
}

/** État du jour, recalculé à partir du journal : rien d'autre n'est rangé (ADR 0010). */
export interface DayState {
  readonly session: LocalSession | null;
  /** Ventes de la session, de la plus ancienne à la plus récente. */
  readonly orders: readonly OrderView[];
  readonly summary: CashSessionSummary | null;
}

export const EMPTY_DAY: DayState = { session: null, orders: [], summary: null };

/**
 * Rejoue les actions du journal, dans l'ordre, avec les règles de @cx/domain : on obtient la
 * session ouverte, les ventes (payées, en cours, annulées) et les espèces attendues. Une action
 * que les règles refusent est ignorée, comme le serveur la refuserait.
 */
export function deriveDay(mutations: readonly SyncMutation[]): DayState {
  let session: LocalSession | null = null;
  let orders = new Map<string, OrderView>();

  for (const mutation of mutations) {
    switch (mutation.type) {
      case "cash_session.opened": {
        const { id, staffMemberId, openingFloat } = mutation.payload;
        session = { id, openedBy: staffMemberId, openedAt: mutation.occurredAt, openingFloat };
        orders = new Map();
        break;
      }
      case "order.created": {
        const order = mutation.payload;
        if (session === null || orders.has(order.id)) {
          break;
        }
        const free = order.totals.total === 0;
        orders.set(order.id, {
          id: order.id,
          number: order.number,
          businessDate: order.businessDate,
          type: order.type,
          status: free ? "paid" : "open",
          staffMemberId: order.staffMemberId,
          ...order.totals,
          remaining: order.totals.total,
          lines: order.lines,
          payments: [],
          cancelReason: null,
          createdAt: mutation.occurredAt,
          paidAt: free ? mutation.occurredAt : null,
          cancelledAt: null,
        });
        break;
      }
      case "payment.recorded": {
        const { orderId, id, payment } = mutation.payload;
        const order = orders.get(orderId);
        if (
          order === undefined ||
          order.status === "cancelled" ||
          order.payments.some((p) => p.id === id)
        ) {
          break;
        }
        try {
          const recorded = recordPayment(order.total, order.payments, payment);
          const payments = [...order.payments, { ...recorded, id, createdAt: mutation.occurredAt }];
          const remaining = remainingToPay(order.total, payments);
          orders.set(orderId, {
            ...order,
            payments,
            remaining,
            status: remaining === 0 ? "paid" : "open",
            paidAt: remaining === 0 ? mutation.occurredAt : null,
          });
        } catch (error) {
          if (!(error instanceof DomainError)) {
            throw error;
          }
        }
        break;
      }
      case "order.cancelled": {
        const order = orders.get(mutation.payload.orderId);
        if (order !== undefined && order.payments.length === 0) {
          orders.set(order.id, {
            ...order,
            status: "cancelled",
            cancelReason: mutation.payload.reason,
            cancelledAt: mutation.occurredAt,
          });
        }
        break;
      }
    }
  }

  const list = [...orders.values()];
  return {
    session,
    orders: list,
    summary:
      session === null
        ? null
        : summarizeCashSession(
            session.openingFloat,
            list.flatMap((order) => order.payments),
            [],
          ),
  };
}
