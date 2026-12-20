import type { OrderView } from "@cx/contracts";
import {
  addPrintJob,
  cancelPrintJob,
  markPrinted,
  markPrintFailed,
  type PrintJob,
  waitingPrintJobs,
} from "@cx/db-local";
import { closingTicket, customerTicket, kitchenTicket, type Ticket } from "@cx/printing";
import { v7 as uuidv7 } from "uuid";
import { z } from "zod";
import { create } from "zustand";
import type { Caisse } from "../local/caisse.ts";
import type { ClosedSession } from "../local/day.ts";
import { useCaisse } from "../local/store.ts";
import { printErrorMessage, sendTicket } from "./drivers.ts";
import { usePrinterSettings } from "./settings.ts";

/** Description de ticket relue depuis la file : revalidée avant d'être imprimée. */
const ticketSchema: z.ZodType<Ticket> = z.object({
  blocks: z.array(
    z.discriminatedUnion("kind", [
      z.object({
        kind: z.literal("text"),
        text: z.string(),
        align: z.enum(["left", "center", "right"]).optional(),
        bold: z.boolean().optional(),
        large: z.boolean().optional(),
      }),
      z.object({
        kind: z.literal("columns"),
        left: z.string(),
        right: z.string(),
        bold: z.boolean().optional(),
      }),
      z.object({ kind: z.literal("separator"), char: z.enum(["-", "="]).optional() }),
      z.object({ kind: z.literal("feed"), lines: z.number().int().min(0).max(10) }),
    ]),
  ),
  openDrawer: z.boolean(),
});

interface PrintQueueState {
  /** Tickets pas encore sortis de l'imprimante (en attente ou en échec). */
  waiting: readonly PrintJob[];
  busy: boolean;
}

export const usePrintQueue = create<PrintQueueState>()(() => ({ waiting: [], busy: false }));

function currentCaisse(): Caisse | null {
  return useCaisse.getState().caisse;
}

async function refresh(caisse: Caisse) {
  usePrintQueue.setState({ waiting: await waitingPrintJobs(caisse.db) });
}

let running: Promise<void> | null = null;

/**
 * Imprime les tickets de la file, du plus ancien au plus récent. Au premier échec (imprimante
 * éteinte, sans papier…), on s'arrête : le ticket reste en file et pourra être réessayé.
 */
export function processPrintQueue(): Promise<void> {
  running ??= (async () => {
    const caisse = currentCaisse();
    if (caisse === null) {
      return;
    }
    usePrintQueue.setState({ busy: true });
    try {
      const { connection } = usePrinterSettings.getState();
      for (const job of await waitingPrintJobs(caisse.db)) {
        try {
          await sendTicket(ticketSchema.parse(JSON.parse(job.ticket)), connection);
          await markPrinted(caisse.db, job.id);
        } catch (error) {
          await markPrintFailed(caisse.db, job.id, printErrorMessage(error));
          break;
        }
      }
    } finally {
      await refresh(caisse);
      usePrintQueue.setState({ busy: false });
    }
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Retire un ticket de la file sans l'imprimer (la vente reste réimprimable). */
export async function dropPrintJob(id: string): Promise<void> {
  const caisse = currentCaisse();
  if (caisse !== null) {
    await cancelPrintJob(caisse.db, id);
    await refresh(caisse);
  }
}

/**
 * Met en file les tickets d'une vente payée : ticket client, et ticket cuisine si la caisse le
 * demande. Un même ticket n'est mis en file qu'une fois ; une réimpression est un duplicata.
 */
export async function printSale(order: OrderView, options: { duplicate?: boolean } = {}) {
  const caisse = currentCaisse();
  const settings = usePrinterSettings.getState();
  if (caisse === null || settings.connection.kind === "none") {
    return;
  }
  const { restaurant, staff, timezone } = caisse.getState();
  const duplicate = options.duplicate ?? false;
  const cashierName =
    staff?.find((member) => member.id === order.staffMemberId)?.fullName ?? "Caisse";
  const jobs: { id: string; label: string; ticket: Ticket }[] = [
    {
      id: duplicate ? uuidv7() : `${order.id}:client`,
      label: `Ticket client ${order.number}${duplicate ? " (duplicata)" : ""}`,
      ticket: customerTicket({
        restaurant: restaurant ?? { name: "", address: null, phone: null, receiptFooter: null },
        order,
        cashierName,
        timezone,
        duplicate,
      }),
    },
  ];
  if (settings.kitchenTicket && !duplicate) {
    jobs.push({
      id: `${order.id}:cuisine`,
      label: `Ticket cuisine ${order.number}`,
      ticket: kitchenTicket({ order, timezone }),
    });
  }
  const createdAt = new Date().toISOString();
  for (const job of jobs) {
    await addPrintJob(caisse.db, { ...job, ticket: JSON.stringify(job.ticket), createdAt });
  }
  await processPrintQueue();
}

/**
 * Met en file le rapport de clôture d'une session. Imprimé une fois à la clôture ; chaque
 * réimpression est un duplicata.
 */
export async function printClosing(closed: ClosedSession, options: { duplicate?: boolean } = {}) {
  const caisse = currentCaisse();
  if (caisse === null || usePrinterSettings.getState().connection.kind === "none") {
    return;
  }
  const { restaurant, staff, timezone } = caisse.getState();
  const duplicate = options.duplicate ?? false;
  const nameOf = (id: string) => staff?.find((member) => member.id === id)?.fullName ?? "Employé";
  const ticket = closingTicket({
    restaurant: { name: restaurant?.name ?? "" },
    openedAt: closed.session.openedAt,
    openedBy: nameOf(closed.session.openedBy),
    closedAt: closed.closedAt,
    closedBy: nameOf(closed.closedBy),
    approvedBy: closed.approvedBy === null ? null : nameOf(closed.approvedBy),
    orders: closed.orders,
    openingFloat: closed.summary.openingFloat,
    expectedCash: closed.summary.expectedCash,
    countedCash: closed.countedCash,
    totalsByMethod: closed.summary.totalsByMethod,
    varianceReason: closed.varianceReason,
    timezone,
    duplicate,
  });
  await addPrintJob(caisse.db, {
    id: duplicate ? uuidv7() : `${closed.session.id}:cloture`,
    label: `Rapport de clôture${duplicate ? " (duplicata)" : ""}`,
    ticket: JSON.stringify(ticket),
    createdAt: new Date().toISOString(),
  });
  await processPrintQueue();
}

/** Ticket d'essai, pour vérifier le branchement depuis les réglages. */
export async function printTestTicket(): Promise<void> {
  const caisse = currentCaisse();
  const ticket: Ticket = {
    blocks: [
      { kind: "text", text: "TICKET DE TEST", align: "center", bold: true, large: true },
      { kind: "text", text: caisse?.getState().restaurant?.name ?? "CX", align: "center" },
      { kind: "separator" },
      { kind: "text", text: "Accents : é è ê à ç ù ô î « »" },
      { kind: "columns", left: "Montant aligné à droite", right: "125 000 GNF" },
      { kind: "separator" },
      { kind: "text", text: "L'imprimante fonctionne.", align: "center" },
      { kind: "feed", lines: 1 },
    ],
    openDrawer: false,
  };
  await sendTicket(ticket, usePrinterSettings.getState().connection);
}

/** Relit la file au démarrage de la caisse et relance l'impression de ce qui attend. */
export async function resumePrinting(): Promise<void> {
  const caisse = currentCaisse();
  if (caisse !== null) {
    await refresh(caisse);
    if (usePrintQueue.getState().waiting.some((job) => job.status === "pending")) {
      await processPrintQueue();
    }
  }
}
