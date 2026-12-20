import { memoryExecutor } from "@cx/db-local/testing";
import { buildOrderLine } from "@cx/domain";
import type { Ticket } from "@cx/printing";
import { TransportError } from "@cx/sync";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEMO_MENU, DEMO_STAFF } from "../demo/demo-data.ts";
import { openCaisse } from "../local/caisse.ts";
import { useCaisse } from "../local/store.ts";
import { ticketHtml } from "./browser-print.ts";
import { usePrinterSettings } from "./settings.ts";

// Les réglages (Zustand persist) lisent le stockage du navigateur : on l'imite.
vi.hoisted(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key),
  });
});

const sent: Ticket[] = [];
let failure: string | null = null;
vi.mock("./drivers.ts", () => ({
  sendTicket: async (ticket: Ticket) => {
    if (failure !== null) {
      throw failure;
    }
    sent.push(ticket);
  },
  printErrorMessage: (error: unknown) => String(error),
  listWindowsPrinters: async () => [],
}));

const { printSale, processPrintQueue, usePrintQueue } = await import("./queue.ts");

const id = (n: number) => `0190f000-0000-7000-8000-${String(n).padStart(12, "0")}`;
const cashier = DEMO_STAFF[0];
const coca = DEMO_MENU.products.find((p) => p.name === "Coca-Cola");

async function saleReady() {
  const caisse = await openCaisse({
    executor: memoryExecutor(),
    deviceCode: 1,
    transport: {
      push: () => Promise.reject(new TransportError("offline", "test")),
      pull: () => Promise.reject(new TransportError("offline", "test")),
    },
  });
  useCaisse.setState({ caisse, state: caisse.getState() });
  await caisse.openSession({ id: id(1), staffMemberId: cashier?.id ?? "", openingFloat: 0 });
  if (coca === undefined || cashier === undefined) {
    throw new Error("Données de démo incomplètes");
  }
  const order = await caisse.sell({
    id: id(2),
    staffMemberId: cashier.id,
    type: "counter",
    lines: [buildOrderLine(coca, 1, [])],
  });
  return caisse.pay(order.id, {
    id: id(3),
    staffMemberId: cashier.id,
    payment: { method: "cash", amountReceived: 10_000 },
  });
}

beforeEach(() => {
  sent.length = 0;
  failure = null;
  usePrinterSettings.setState({
    connection: { kind: "network", host: "10.0.0.5", port: 9100 },
    kitchenTicket: true,
  });
});

describe("file d'impression de la caisse", () => {
  it("imprime le ticket client et le ticket cuisine une seule fois", async () => {
    const order = await saleReady();
    await printSale(order);
    await printSale(order);
    expect(sent).toHaveLength(2);
    expect(sent[0]?.openDrawer).toBe(true);
    expect(usePrintQueue.getState().waiting).toEqual([]);
  });

  it("garde les tickets quand l'imprimante est éteinte, puis les imprime au nouvel essai", async () => {
    const order = await saleReady();
    failure = "Imprimante injoignable (10.0.0.5:9100)";
    await printSale(order);
    expect(sent).toHaveLength(0);
    const waiting = usePrintQueue.getState().waiting;
    expect(waiting.map((job) => job.status)).toEqual(["failed", "pending"]);
    expect(waiting[0]?.error).toContain("injoignable");

    failure = null;
    await processPrintQueue();
    expect(sent).toHaveLength(2);
    expect(usePrintQueue.getState().waiting).toEqual([]);
  });

  it("réimprime en duplicata, sans ticket cuisine ni tiroir", async () => {
    const order = await saleReady();
    await printSale(order);
    await printSale(order, { duplicate: true });
    expect(sent).toHaveLength(3);
    expect(sent[2]?.openDrawer).toBe(false);
    expect(JSON.stringify(sent[2])).toContain("DUPLICATA");
  });

  it("n'imprime rien sans imprimante", async () => {
    usePrinterSettings.setState({ connection: { kind: "none" } });
    await printSale(await saleReady());
    expect(sent).toHaveLength(0);
  });
});

describe("impression par le navigateur", () => {
  it("échappe le texte du ticket", () => {
    const html = ticketHtml({
      blocks: [{ kind: "text", text: "<script>alert(1)</script> & co", bold: true }],
      openDrawer: false,
    });
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&#60;script&#62;");
    expect(html).toContain("size: 80mm auto");
  });
});
