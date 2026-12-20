import { menuSchema } from "@cx/contracts";
import { TransportError } from "@cx/sync";
import { describe, expect, it } from "vitest";
import { verifyPin } from "../pin.ts";
import { DEMO_MENU, DEMO_PINS, DEMO_STAFF } from "./demo-data.ts";
import { demoTransport } from "./demo-transport.ts";

const mutation = {
  id: "0190d000-0000-7000-8000-000000000001",
  type: "cash_session.opened" as const,
  occurredAt: "2026-12-20T09:00:00.000Z",
  payload: {
    id: "0190d000-0000-7000-8000-000000000002",
    staffMemberId: DEMO_STAFF[0]?.id ?? "",
    openingFloat: 0,
  },
};

describe("mode démo", () => {
  it("les PIN affichés correspondent aux hachages des employés fictifs", async () => {
    for (const [i, { pin }] of DEMO_PINS.entries()) {
      expect(await verifyPin(pin, DEMO_STAFF[i]?.pinHash ?? "")).toBe(true);
    }
  });

  it("fournit un menu conforme au contrat, puis plus rien tant qu'il ne change pas", async () => {
    const transport = demoTransport(() => false);
    const first = await transport.pull(null);
    expect(menuSchema.parse(first.menu)).toEqual(DEMO_MENU);
    expect(first.staff).toEqual(DEMO_STAFF);
    const second = await transport.pull(first.cursor);
    expect(second.menu).toBeNull();
    expect(second.staff).toBeNull();
  });

  it("accepte chaque action une fois, et simule une coupure", async () => {
    let offline = false;
    const transport = demoTransport(() => offline);
    expect((await transport.push([mutation])).results[0]?.status).toBe("accepted");
    expect((await transport.push([mutation])).results[0]?.status).toBe("already_processed");
    offline = true;
    await expect(transport.push([mutation])).rejects.toBeInstanceOf(TransportError);
    await expect(transport.pull(null)).rejects.toMatchObject({ kind: "offline" });
  });
});
