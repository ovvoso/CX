import { startSyncLoop } from "@cx/sync";
import { isTauri } from "@tauri-apps/api/core";
import { create } from "zustand";
import { DEMO_DEVICE, DEMO_TOKEN } from "../demo/demo-data.ts";
import { demoTransport } from "../demo/demo-transport.ts";
import type { DeviceIdentity } from "../session.ts";
import { type Caisse, type CaisseState, openCaisse } from "./caisse.ts";
import { deleteBrowserDatabase, openBrowserDatabase } from "./sqljs-executor.ts";
import { openTauriDatabase } from "./tauri-executor.ts";
import { httpTransport } from "./transport.ts";

interface CaisseStore {
  caisse: Caisse | null;
  state: CaisseState | null;
  /** La base locale n'a pas pu s'ouvrir : la caisse ne peut pas vendre. */
  failure: string | null;
  /** Mode démo : coupure de réseau simulée. */
  demoOffline: boolean;
  setDemoOffline(offline: boolean): void;
}

export const useCaisse = create<CaisseStore>()((set) => ({
  caisse: null,
  state: null,
  failure: null,
  demoOffline: false,
  setDemoOffline: (demoOffline) => {
    set({ demoOffline });
    if (!demoOffline) {
      void useCaisse
        .getState()
        .caisse?.sync()
        .catch(() => undefined);
    }
  },
}));

/** Nom de la base : une par caisse activée, pour ne jamais mélanger deux restaurants. */
const databaseName = (device: DeviceIdentity) =>
  device.id === DEMO_DEVICE.id ? "cx-demo" : `cx-${device.id}`;

let running: { stop(): void } | null = null;
/** Change à chaque démarrage ou arrêt : une caisse arrêtée ne met plus l'écran à jour. */
let generation = 0;

/**
 * Ouvre la base locale de la caisse et lance la synchro en tâche de fond : tout de suite, puis
 * toutes les 30 s, et dès que le réseau revient.
 */
export async function startCaisse(
  device: DeviceIdentity,
  token: string,
  onUnauthorized: () => void,
): Promise<void> {
  stopCaisse();
  const current = generation;
  const live = () => current === generation;
  const demo = token === DEMO_TOKEN;
  try {
    // Le mode démo reste dans le navigateur, même dans l'application : il s'efface en entier.
    const executor =
      isTauri() && !demo
        ? await openTauriDatabase(databaseName(device))
        : await openBrowserDatabase(databaseName(device));
    let opened: Caisse | null = null;
    const caisse = await openCaisse({
      executor,
      transport: demo
        ? demoTransport(() => useCaisse.getState().demoOffline)
        : httpTransport(token),
      deviceCode: device.code,
      // Envoi tout de suite après la vente quand le réseau est là ; sinon, la boucle réessaie.
      onRecorded: () => void opened?.sync().catch(() => undefined),
      onChange: (state) => {
        if (!live()) {
          return;
        }
        useCaisse.setState({ state });
        if (state.sync.state === "unauthorized") {
          onUnauthorized();
        }
      },
    });
    opened = caisse;
    if (!live()) {
      return;
    }
    useCaisse.setState({ caisse, state: caisse.getState(), failure: null });
    const loop = startSyncLoop(caisse.engine);
    const onOnline = () => void caisse.sync().catch(() => undefined);
    window.addEventListener("online", onOnline);
    running = {
      stop() {
        loop.stop();
        window.removeEventListener("online", onOnline);
      },
    };
  } catch (error) {
    if (!live()) {
      return;
    }
    useCaisse.setState({
      failure: `Base locale inaccessible : ${error instanceof Error ? error.message : String(error)}`,
    });
  }
}

export function stopCaisse(): void {
  generation += 1;
  running?.stop();
  running = null;
  useCaisse.setState({ caisse: null, state: null, failure: null, demoOffline: false });
}

/** Efface les ventes de démo (en quittant le mode démo). */
export function resetDemo(): Promise<unknown> {
  return deleteBrowserDatabase(databaseName(DEMO_DEVICE));
}
