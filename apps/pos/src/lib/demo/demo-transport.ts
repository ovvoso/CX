import { type SyncPullResult, syncMutationSchema } from "@cx/contracts";
import { businessDateOf } from "@cx/domain";
import { type SyncTransport, TransportError } from "@cx/sync";
import { DEMO_DEVICE, DEMO_MENU, DEMO_RESTAURANT, DEMO_STAFF } from "./demo-data.ts";

const TIMEZONE = "Africa/Conakry";

/**
 * Serveur imité du mode démo : il accepte toutes les actions et fournit le menu et les employés
 * fictifs. `isOffline` simule une coupure de réseau, pour voir la caisse travailler sans lui.
 */
export function demoTransport(isOffline: () => boolean): SyncTransport {
  const received = new Set<string>();
  const check = () => {
    if (isOffline()) {
      throw new TransportError("offline", "Coupure simulée (mode démo)");
    }
  };
  return {
    async push(mutations) {
      check();
      return {
        results: mutations.map((mutation) => {
          const { id } = syncMutationSchema.parse(mutation);
          const status = received.has(id) ? "already_processed" : "accepted";
          received.add(id);
          return { id, status, code: null, message: null };
        }),
      };
    },
    async pull(cursor): Promise<SyncPullResult> {
      check();
      const unchanged = cursor === "demo";
      return {
        cursor: "demo",
        timezone: TIMEZONE,
        deviceCode: DEMO_DEVICE.code,
        receiptCounter: { businessDate: businessDateOf(new Date(), TIMEZONE), lastNumber: 0 },
        menu: unchanged ? null : DEMO_MENU,
        staff: unchanged ? null : DEMO_STAFF,
        restaurant: unchanged ? null : DEMO_RESTAURANT,
      };
    },
  };
}
