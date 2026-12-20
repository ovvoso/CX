import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { SyncMutation, SyncPullResult } from "@cx/contracts";
import { memoryExecutor } from "@cx/db-local/testing";
import { buildOrderLine, DomainError } from "@cx/domain";
import { type SyncTransport, TransportError } from "@cx/sync";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEMO_MENU, DEMO_RESTAURANT, DEMO_STAFF } from "../demo/demo-data.ts";
import { CaisseError, openCaisse } from "./caisse.ts";

const cashier = DEMO_STAFF[0]?.id ?? "";
const id = (n: number) => `0190c000-0000-7000-8000-${String(n).padStart(12, "0")}`;
const product = (name: string) => {
  const found = DEMO_MENU.products.find((p) => p.name === name);
  if (found === undefined) {
    throw new Error(`Produit de démo introuvable : ${name}`);
  }
  return found;
};
const coca = product("Coca-Cola");
const burger = product("Burger classique");
const large = burger.options[0]?.choices[1]?.id ?? "";

/** Serveur de test : garde chaque action reçue, peut être coupé, peut refuser une action. */
class FakeServer implements SyncTransport {
  online = true;
  received: SyncMutation[] = [];
  refuse = new Set<string>();
  counter = { businessDate: "2026-12-20", lastNumber: 0 };

  private check() {
    if (!this.online) {
      throw new TransportError("offline", "Pas de réseau");
    }
  }

  async push(mutations: readonly SyncMutation[]) {
    this.check();
    return {
      results: mutations.map((mutation) => {
        if (this.refuse.has(mutation.id)) {
          return {
            id: mutation.id,
            status: "rejected" as const,
            code: "RECEIPT_NUMBER_TAKEN",
            message: "Numéro de ticket déjà utilisé",
          };
        }
        const known = this.received.some((m) => m.id === mutation.id);
        if (!known) {
          this.received.push(mutation);
        }
        return {
          id: mutation.id,
          status: known ? ("already_processed" as const) : ("accepted" as const),
          code: null,
          message: null,
        };
      }),
    };
  }

  async pull(cursor: string | null): Promise<SyncPullResult> {
    this.check();
    const unchanged = cursor === "v1";
    return {
      cursor: "v1",
      timezone: "Africa/Conakry",
      deviceCode: 1,
      receiptCounter: this.counter,
      menu: unchanged ? null : DEMO_MENU,
      staff: unchanged ? null : DEMO_STAFF,
      restaurant: unchanged ? null : DEMO_RESTAURANT,
    };
  }
}

let dir: string;
let server: FakeServer;
let clock: Date;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "cx-caisse-"));
  server = new FakeServer();
  clock = new Date("2026-12-20T09:00:00Z");
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

/** Ouvre la caisse sur un fichier : on peut la « redémarrer » en la rouvrant. */
function start(transport: SyncTransport = server) {
  const executor = memoryExecutor(join(dir, "caisse.db"));
  return openCaisse({
    executor,
    transport,
    deviceCode: 1,
    now: () => {
      clock = new Date(clock.getTime() + 1_000);
      return clock;
    },
  });
}

describe("caisse hors ligne", () => {
  it("vend toute une journée sans réseau, puis envoie tout une seule fois", async () => {
    const caisse = await start();
    await caisse.sync();
    expect(caisse.getState().menu?.products.length).toBe(DEMO_MENU.products.length);
    expect(caisse.getState().restaurant).toEqual(DEMO_RESTAURANT);
    expect(caisse.getState().timezone).toBe("Africa/Conakry");

    server.online = false;
    await caisse.openSession({ id: id(1), staffMemberId: cashier, openingFloat: 100_000 });
    let cashExpected = 100_000;
    let mobile = 0;
    for (let n = 1; n <= 40; n += 1) {
      const lines = [buildOrderLine(burger, 1, [large])];
      if (n % 3 > 0) {
        lines.push(buildOrderLine(coca, n % 3, []));
      }
      const order = await caisse.sell({
        id: id(100 + n),
        staffMemberId: cashier,
        type: "takeaway",
        lines,
      });
      expect(order.number).toBe(`01-${String(n).padStart(4, "0")}`);
      if (n % 10 === 0) {
        await caisse.cancel(order.id, {
          id: id(300 + n),
          staffMemberId: cashier,
          reason: "Client parti",
        });
        continue;
      }
      if (n % 4 === 0) {
        // Paiement mixte : une partie en Orange Money, le reste en espèces avec rendu.
        await caisse.pay(order.id, {
          id: id(400 + n),
          staffMemberId: cashier,
          payment: { method: "orange_money", amount: 10_000, transactionRef: `OM${n}XYZ` },
        });
        mobile += 10_000;
      }
      const due = caisse.getState().day.orders.find((o) => o.id === order.id)?.remaining ?? 0;
      const paid = await caisse.pay(order.id, {
        id: id(500 + n),
        staffMemberId: cashier,
        payment: { method: "cash", amountReceived: due + 5_000 },
      });
      expect(paid.status).toBe("paid");
      expect(paid.payments.at(-1)?.changeGiven).toBe(5_000);
      cashExpected += due;
    }

    // Sync pendant la coupure : rien ne part, rien ne se perd.
    expect((await caisse.sync()).state).toBe("offline");
    const day = caisse.getState().day;
    expect(day.orders).toHaveLength(40);
    expect(day.orders.filter((o) => o.status === "cancelled")).toHaveLength(4);
    expect(day.summary?.expectedCash).toBe(cashExpected);
    expect(day.summary?.totalsByMethod.orange_money).toBe(mobile);
    const pending = caisse.getState().sync.pending;
    expect(pending).toBeGreaterThan(80);

    server.online = true;
    const status = await caisse.sync();
    expect(status).toMatchObject({ state: "online", pending: 0, rejected: 0 });
    expect(server.received).toHaveLength(pending);
    expect(new Set(server.received.map((m) => m.id)).size).toBe(pending);
    // Dans l'ordre de la caisse : l'ouverture d'abord, chaque vente avant ses paiements.
    expect(server.received[0]?.type).toBe("cash_session.opened");
    const position = new Map(server.received.map((m, index) => [m.id, index]));
    expect(position.get(id(101)) ?? 0).toBeLessThan(position.get(id(501)) ?? 0);

    // Un second envoi n'envoie rien de plus.
    await caisse.sync();
    expect(server.received).toHaveLength(pending);
  });

  it("retrouve sa journée et sa numérotation après un redémarrage", async () => {
    server.online = false;
    const first = await start();
    await first.openSession({ id: id(1), staffMemberId: cashier, openingFloat: 50_000 });
    const lines = [buildOrderLine(coca, 2, [])];
    const order = await first.sell({ id: id(2), staffMemberId: cashier, type: "counter", lines });
    await first.pay(order.id, {
      id: id(3),
      staffMemberId: cashier,
      payment: { method: "cash", amountReceived: order.total },
    });

    const second = await start();
    const day = second.getState().day;
    expect(day.session?.id).toBe(id(1));
    expect(day.orders.map((o) => [o.number, o.status])).toEqual([["01-0001", "paid"]]);
    expect(day.summary?.expectedCash).toBe(50_000 + order.total);
    expect(second.getState().sync.pending).toBe(3);
    const next = await second.sell({ id: id(4), staffMemberId: cashier, type: "counter", lines });
    expect(next.number).toBe("01-0002");
  });

  it("ne crée pas de doublon quand une vente ou un paiement est refait", async () => {
    const caisse = await start();
    await caisse.openSession({ id: id(1), staffMemberId: cashier, openingFloat: 0 });
    await caisse.openSession({ id: id(9), staffMemberId: cashier, openingFloat: 999 });
    const input = {
      id: id(2),
      staffMemberId: cashier,
      type: "dine_in" as const,
      lines: [buildOrderLine(coca, 1, [])],
    };
    const a = await caisse.sell(input);
    const b = await caisse.sell(input);
    expect(b.number).toBe(a.number);
    const payment = {
      id: id(3),
      staffMemberId: cashier,
      payment: { method: "cash" as const, amountReceived: 20_000 },
    };
    await caisse.pay(a.id, payment);
    await caisse.pay(a.id, payment);
    expect(caisse.getState().day.orders[0]?.payments).toHaveLength(1);
    expect(caisse.getState().day.session?.openingFloat).toBe(0);
    expect(caisse.getState().sync.pending).toBe(3);
  });

  it("reprend après le dernier numéro connu du serveur (réinstallation)", async () => {
    server.counter = { businessDate: "2026-12-20", lastNumber: 41 };
    const caisse = await start();
    await caisse.sync();
    await caisse.openSession({ id: id(1), staffMemberId: cashier, openingFloat: 0 });
    const order = await caisse.sell({
      id: id(2),
      staffMemberId: cashier,
      type: "counter",
      lines: [buildOrderLine(coca, 1, [])],
    });
    expect(order.number).toBe("01-0042");
  });

  it("garde de côté une action refusée et continue avec les suivantes", async () => {
    const caisse = await start();
    await caisse.openSession({ id: id(1), staffMemberId: cashier, openingFloat: 0 });
    const lines = [buildOrderLine(coca, 1, [])];
    await caisse.sell({ id: id(2), staffMemberId: cashier, type: "counter", lines });
    await caisse.sell({ id: id(3), staffMemberId: cashier, type: "counter", lines });
    server.refuse.add(id(2));
    const status = await caisse.sync();
    expect(status).toMatchObject({ state: "online", pending: 0, rejected: 1 });
    expect(caisse.getState().rejected).toEqual([
      expect.objectContaining({
        id: id(2),
        type: "order.created",
        receipt: "01-0001",
        code: "RECEIPT_NUMBER_TAKEN",
      }),
    ]);
    expect(server.received.map((m) => m.id)).toEqual([id(1), id(3)]);
  });

  it("refuse avant d'écrire : vente sans caisse ouverte, paiement mobile trop élevé", async () => {
    const caisse = await start();
    const lines = [buildOrderLine(coca, 1, [])];
    await expect(
      caisse.sell({ id: id(2), staffMemberId: cashier, type: "counter", lines }),
    ).rejects.toBeInstanceOf(CaisseError);
    await caisse.openSession({ id: id(1), staffMemberId: cashier, openingFloat: 0 });
    const order = await caisse.sell({ id: id(2), staffMemberId: cashier, type: "counter", lines });
    await expect(
      caisse.pay(order.id, {
        id: id(3),
        staffMemberId: cashier,
        payment: { method: "mtn_momo", amount: order.total + 1, transactionRef: "MOMO1234" },
      }),
    ).rejects.toBeInstanceOf(DomainError);
    await expect(
      caisse.cancel(id(99), { id: id(4), staffMemberId: cashier, reason: "Erreur" }),
    ).rejects.toBeInstanceOf(CaisseError);
    expect(caisse.getState().sync.pending).toBe(2);
  });
});

describe("clôture de caisse", () => {
  async function dayWithOneSale() {
    const caisse = await start();
    await caisse.openSession({ id: id(1), staffMemberId: cashier, openingFloat: 50_000 });
    const lines = [buildOrderLine(coca, 2, [])];
    const order = await caisse.sell({ id: id(2), staffMemberId: cashier, type: "counter", lines });
    return { caisse, order };
  }

  it("refuse tant qu'une vente reste à encaisser, puis clôture sans écart", async () => {
    const { caisse, order } = await dayWithOneSale();
    const close = { id: id(9), staffMemberId: cashier, varianceReason: null, approvedBy: null };
    await expect(caisse.closeSession({ ...close, countedCash: 50_000 })).rejects.toMatchObject({
      code: "OPEN_ORDERS_REMAIN",
    });
    await caisse.pay(order.id, {
      id: id(3),
      staffMemberId: cashier,
      payment: { method: "cash", amountReceived: order.total },
    });
    const closed = await caisse.closeSession({ ...close, countedCash: 50_000 + order.total });
    expect(closed).toMatchObject({ variance: 0, approvedBy: null, closedBy: cashier });
    expect(closed?.orders.map((o) => o.number)).toEqual(["01-0001"]);
    const day = caisse.getState().day;
    expect(day.session).toBeNull();
    expect(day.orders).toHaveLength(0);
    expect(day.closed?.summary.expectedCash).toBe(50_000 + order.total);
  });

  it("exige un motif et un manager quand le compte ne tombe pas juste", async () => {
    const { caisse, order } = await dayWithOneSale();
    await caisse.pay(order.id, {
      id: id(3),
      staffMemberId: cashier,
      payment: { method: "cash", amountReceived: order.total },
    });
    const short = { id: id(9), staffMemberId: cashier, countedCash: 45_000 + order.total };
    await expect(
      caisse.closeSession({ ...short, varianceReason: "  ", approvedBy: null }),
    ).rejects.toBeInstanceOf(DomainError);
    await expect(
      caisse.closeSession({ ...short, varianceReason: "Erreur de rendu", approvedBy: null }),
    ).rejects.toMatchObject({ code: "APPROVAL_REQUIRED" });
    const manager = DEMO_STAFF.find((s) => s.role === "manager")?.id ?? "";
    const closed = await caisse.closeSession({
      ...short,
      varianceReason: "Erreur de rendu",
      approvedBy: manager,
    });
    expect(closed).toMatchObject({ variance: -5_000, varianceReason: "Erreur de rendu" });
    expect(caisse.getState().sync.pending).toBe(4);
  });

  it("vide le journal envoyé à l'ouverture suivante, sans perdre ce qui reste à envoyer", async () => {
    const { caisse, order } = await dayWithOneSale();
    await caisse.pay(order.id, {
      id: id(3),
      staffMemberId: cashier,
      payment: { method: "cash", amountReceived: order.total },
    });
    await caisse.closeSession({
      id: id(9),
      staffMemberId: cashier,
      countedCash: 50_000 + order.total,
      varianceReason: null,
      approvedBy: null,
    });
    await caisse.sync();
    expect(server.received).toHaveLength(4);
    await caisse.openSession({ id: id(10), staffMemberId: cashier, openingFloat: 20_000 });
    const restarted = await start();
    expect(restarted.getState().day).toMatchObject({ closed: null, orders: [] });
    expect(restarted.getState().day.session?.id).toBe(id(10));
    expect(restarted.getState().sync.pending).toBe(1);
    const next = await restarted.sell({
      id: id(11),
      staffMemberId: cashier,
      type: "counter",
      lines: [buildOrderLine(coca, 1, [])],
    });
    expect(next.number).toBe("01-0002");
  });
});
