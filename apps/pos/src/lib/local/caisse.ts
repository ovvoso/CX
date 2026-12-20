import {
  type AddPaymentInput,
  type DeviceStaffMember,
  deviceStaffMemberSchema,
  type Menu,
  menuSchema,
  type OrderLine,
  type OrderType,
  type OrderView,
  type ReceiptHeader,
  receiptHeaderSchema,
  type SyncMutation,
  type SyncPullResult,
} from "@cx/contracts";
import {
  getValue,
  type JournalEntry,
  listActions,
  localDatabase,
  migrate,
  pruneSent,
  type SqlExecutor,
  setValue,
} from "@cx/db-local";
import {
  businessDateOf,
  closeCashSession,
  computeOrderTotals,
  formatReceiptNumber,
  mergeReceiptCounter,
  nextReceiptCounter,
  type ReceiptCounter,
  recordPayment,
} from "@cx/domain";
import { createSyncEngine, type SyncStatus, type SyncTransport } from "@cx/sync";
import { z } from "zod";
import { type DayState, deriveDay, EMPTY_DAY } from "./day.ts";

/** Erreur de la caisse elle-même (pas de session ouverte, vente inconnue…), pour l'utilisateur. */
export class CaisseError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = "CaisseError";
    this.code = code;
  }
}

/** Action refusée par le serveur : la caisse la garde et la montre au manager (docs/07). */
export interface RejectedAction {
  readonly id: string;
  readonly type: SyncMutation["type"];
  readonly occurredAt: string;
  /** Numéro du ticket concerné, quand il y en a un. */
  readonly receipt: string | null;
  readonly code: string | null;
  readonly message: string | null;
}

export interface CaisseState {
  /** Menu et personnel reçus du serveur ; `null` tant que la caisse n'a jamais été synchronisée. */
  readonly menu: Menu | null;
  readonly staff: readonly DeviceStaffMember[] | null;
  /** En-tête des tickets (nom, adresse, téléphone, pied de page du restaurant). */
  readonly restaurant: ReceiptHeader | null;
  /** Fuseau du restaurant (heure des tickets, jour d'exploitation). */
  readonly timezone: string;
  readonly day: DayState;
  readonly sync: SyncStatus;
  readonly rejected: readonly RejectedAction[];
}

export interface CaisseOptions {
  readonly executor: SqlExecutor;
  readonly transport: SyncTransport;
  /** Code de la caisse (préfixe des tickets), connu dès l'activation. */
  readonly deviceCode: number;
  readonly onChange?: (state: CaisseState) => void;
  /** Appelé après chaque action écrite : l'application lance alors un envoi sans l'attendre. */
  readonly onRecorded?: () => void;
  readonly now?: () => Date;
}

/** Fuseau utilisé tant que le serveur n'a pas donné celui du restaurant. */
export const DEFAULT_TIMEZONE = "Africa/Conakry";

const KEYS = {
  menu: "ref.menu",
  staff: "ref.staff",
  restaurant: "ref.restaurant",
  timezone: "ref.timezone",
  counter: "receipt.counter",
} as const;

const counterSchema = z.object({ businessDate: z.iso.date(), lastNumber: z.number().int() });

/** Valeur gardée en local, revalidée à la lecture : une valeur abîmée est ignorée. */
async function readJson<T>(
  db: ReturnType<typeof localDatabase>,
  key: string,
  schema: z.ZodType<T>,
): Promise<T | null> {
  const raw = await getValue(db, key);
  if (raw === null) {
    return null;
  }
  try {
    const parsed = schema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function receiptOf(mutation: SyncMutation, day: DayState): string | null {
  switch (mutation.type) {
    case "order.created":
      return mutation.payload.number;
    case "payment.recorded":
    case "order.cancelled":
      return day.orders.find((order) => order.id === mutation.payload.orderId)?.number ?? null;
    default:
      return null;
  }
}

/**
 * La caisse hors ligne : chaque geste (ouverture, vente, paiement, annulation) est une action
 * écrite dans le journal local, puis envoyée par le moteur de synchro quand le réseau le permet
 * (ADR 0010). L'état affiché est recalculé à partir du journal après chaque écriture.
 */
export async function openCaisse(options: CaisseOptions) {
  const { executor, transport, deviceCode } = options;
  const now = options.now ?? (() => new Date());
  await migrate(executor);
  const db = localDatabase(executor);

  let state: CaisseState = {
    menu: null,
    staff: null,
    restaurant: null,
    timezone: DEFAULT_TIMEZONE,
    day: EMPTY_DAY,
    sync: { state: "offline", pending: 0, rejected: 0, lastSyncAt: null },
    rejected: [],
  };

  function emit(next: Partial<CaisseState>) {
    state = { ...state, ...next };
    options.onChange?.(state);
  }

  async function loadReferences() {
    emit({
      menu: await readJson(db, KEYS.menu, menuSchema),
      staff: await readJson(db, KEYS.staff, z.array(deviceStaffMemberSchema)),
      restaurant: await readJson(db, KEYS.restaurant, receiptHeaderSchema),
      timezone: (await getValue(db, KEYS.timezone)) ?? DEFAULT_TIMEZONE,
    });
  }

  async function loadDay() {
    const entries: JournalEntry[] = await listActions(db);
    const day = deriveDay(entries.map((entry) => entry.mutation));
    emit({
      day,
      rejected: entries
        .filter((entry) => entry.status === "rejected")
        .map((entry) => ({
          id: entry.mutation.id,
          type: entry.mutation.type,
          occurredAt: entry.mutation.occurredAt,
          receipt: receiptOf(entry.mutation, day),
          code: entry.errorCode,
          message: entry.errorMessage,
        })),
    });
  }

  async function onPull(result: SyncPullResult) {
    if (result.menu !== null) {
      await setValue(db, KEYS.menu, JSON.stringify(result.menu));
    }
    if (result.staff !== null) {
      await setValue(db, KEYS.staff, JSON.stringify(result.staff));
    }
    if (result.restaurant !== null) {
      await setValue(db, KEYS.restaurant, JSON.stringify(result.restaurant));
    }
    await setValue(db, KEYS.timezone, result.timezone);
    const local = await readJson(db, KEYS.counter, counterSchema);
    await setValue(
      db,
      KEYS.counter,
      JSON.stringify(mergeReceiptCounter(local, result.receiptCounter)),
    );
    await loadReferences();
  }

  const engine = createSyncEngine({
    db,
    transport,
    now,
    onPull,
    onStatus: (sync) => emit({ sync }),
  });

  // Les écritures passent une par une : deux ventes ne peuvent pas prendre le même numéro.
  let queue: Promise<unknown> = Promise.resolve();
  function serial<T>(task: () => Promise<T>): Promise<T> {
    const run = queue.then(task, task);
    queue = run.catch(() => undefined);
    return run;
  }

  async function record(mutation: SyncMutation) {
    await engine.record(mutation);
    await loadDay();
    options.onRecorded?.();
  }

  function requireOrder(orderId: string): OrderView {
    const order = state.day.orders.find((candidate) => candidate.id === orderId);
    if (order === undefined) {
      throw new CaisseError("ORDER_NOT_FOUND", "Cette vente est introuvable sur la caisse.");
    }
    return order;
  }

  async function nextNumber(): Promise<{ number: string; businessDate: string }> {
    const timezone = (await getValue(db, KEYS.timezone)) ?? DEFAULT_TIMEZONE;
    const businessDate = businessDateOf(now(), timezone);
    const counter: ReceiptCounter = nextReceiptCounter(
      await readJson(db, KEYS.counter, counterSchema),
      businessDate,
    );
    await setValue(db, KEYS.counter, JSON.stringify(counter));
    return { number: formatReceiptNumber(deviceCode, counter.lastNumber), businessDate };
  }

  /** Échange avec le serveur, puis relit le journal (des actions ont pu être refusées). */
  async function sync(): Promise<SyncStatus> {
    const status = await engine.sync();
    await loadDay();
    return status;
  }

  await loadReferences();
  await loadDay();
  emit({ sync: await engine.status() });

  return {
    getState: () => state,
    /** Base locale, pour la file d'impression. */
    db,
    /** Moteur à confier à la boucle de synchro (`startSyncLoop`). */
    engine: { ...engine, sync },
    sync,

    /** Début de journée : fond de caisse compté. Sans effet si une session est déjà ouverte. */
    openSession(input: { id: string; staffMemberId: string; openingFloat: number }) {
      return serial(async () => {
        if (state.day.session === null) {
          const occurredAt = now().toISOString();
          // Les actions des sessions déjà clôturées et reçues par le serveur ne servent plus.
          await pruneSent(db, occurredAt);
          await record({ id: input.id, type: "cash_session.opened", occurredAt, payload: input });
        }
        return state.day.session;
      });
    },

    /**
     * Enregistre la vente avec les prix affichés et un numéro de ticket pris sur la caisse.
     * Refaite avec le même identifiant, elle renvoie la vente déjà enregistrée.
     */
    sell(input: { id: string; staffMemberId: string; type: OrderType; lines: OrderLine[] }) {
      return serial(async () => {
        const existing = state.day.orders.find((order) => order.id === input.id);
        if (existing !== undefined) {
          return existing;
        }
        if (state.day.session === null) {
          throw new CaisseError("NO_OPEN_CASH_SESSION", "Ouvrez la caisse avant de vendre.");
        }
        const { number, businessDate } = await nextNumber();
        await record({
          id: input.id,
          type: "order.created",
          occurredAt: now().toISOString(),
          payload: {
            id: input.id,
            staffMemberId: input.staffMemberId,
            type: input.type,
            number,
            businessDate,
            lines: input.lines,
            discount: null,
            approvedBy: null,
            totals: computeOrderTotals(input.lines),
          },
        });
        return requireOrder(input.id);
      });
    },

    /** Paiement (espèces ou mobile money), vérifié par les règles du domaine avant d'être écrit. */
    pay(orderId: string, input: AddPaymentInput) {
      return serial(async () => {
        const order = requireOrder(orderId);
        if (order.payments.some((payment) => payment.id === input.id)) {
          return order;
        }
        if (order.status === "cancelled") {
          throw new CaisseError("ORDER_CANCELLED", "Cette vente est annulée.");
        }
        // Lève une erreur métier (montant, reste à payer) avant toute écriture.
        recordPayment(order.total, order.payments, input.payment);
        await record({
          id: input.id,
          type: "payment.recorded",
          occurredAt: now().toISOString(),
          payload: { ...input, orderId },
        });
        return requireOrder(orderId);
      });
    },

    /**
     * Clôture : espèces comptées, écart calculé par le domaine. Un écart exige un motif et la
     * validation d'un manager (`approvedBy`). Impossible tant qu'une vente reste à encaisser.
     */
    closeSession(input: {
      id: string;
      staffMemberId: string;
      countedCash: number;
      varianceReason: string | null;
      approvedBy: string | null;
    }) {
      return serial(async () => {
        const { session, summary, orders } = state.day;
        if (session === null || summary === null) {
          throw new CaisseError("NO_OPEN_CASH_SESSION", "Aucune caisse ouverte à clôturer.");
        }
        if (orders.some((order) => order.status === "open")) {
          throw new CaisseError(
            "OPEN_ORDERS_REMAIN",
            "Encaissez ou annulez les ventes en cours avant la clôture.",
          );
        }
        const reason = input.varianceReason?.trim() || null;
        const closing = closeCashSession(summary.expectedCash, input.countedCash, reason);
        if (closing.variance !== 0 && input.approvedBy === null) {
          throw new CaisseError(
            "APPROVAL_REQUIRED",
            "Un écart de caisse doit être validé par un manager.",
          );
        }
        await record({
          id: input.id,
          type: "cash_session.closed",
          occurredAt: now().toISOString(),
          payload: {
            sessionId: session.id,
            staffMemberId: input.staffMemberId,
            countedCash: closing.countedCash,
            varianceReason: reason,
            approvedBy: closing.variance === 0 ? null : input.approvedBy,
          },
        });
        return state.day.closed;
      });
    },

    /** Annule une vente pas encore payée (abandon par le client). */
    cancel(orderId: string, input: { id: string; staffMemberId: string; reason: string }) {
      return serial(async () => {
        const order = requireOrder(orderId);
        if (order.payments.length > 0) {
          throw new CaisseError("ORDER_HAS_PAYMENTS", "Une vente déjà payée ne s'annule pas ici.");
        }
        if (order.status !== "cancelled") {
          await record({
            id: input.id,
            type: "order.cancelled",
            occurredAt: now().toISOString(),
            payload: { orderId, staffMemberId: input.staffMemberId, reason: input.reason },
          });
        }
        return requireOrder(orderId);
      });
    },
  };
}

export type Caisse = Awaited<ReturnType<typeof openCaisse>>;
