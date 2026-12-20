import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./app.css";
import { DEMO_DEVICE, DEMO_TOKEN } from "./lib/demo/demo-data.ts";
import { startCaisse, stopCaisse, useCaisse } from "./lib/local/store.ts";
import { resumePrinting } from "./lib/printing/queue.ts";
import { useSession } from "./lib/session.ts";
import { startUpdateChecks } from "./lib/updates.ts";
import { deviceVault } from "./lib/vault.ts";
import { router } from "./router.tsx";

/** Caisse révoquée ou jeton refusé : retour à l'activation. La base locale reste sur le disque. */
async function onUnauthorized() {
  await deviceVault.clear();
  useSession.getState().deactivate();
  await router.navigate({ to: "/activation" });
}

/** La base locale suit l'activation : ouverte pour la caisse activée, fermée sinon. */
function followActivation() {
  let current: string | null = null;
  const apply = () => {
    const { token, device } = useSession.getState();
    const key = token !== null && device !== null ? `${device.id}:${token}` : null;
    if (key === current) {
      return;
    }
    current = key;
    if (token !== null && device !== null) {
      void startCaisse(device, token, () => void onUnauthorized());
    } else {
      stopCaisse();
    }
  };
  useSession.subscribe(apply);
  apply();
}

async function start() {
  const { device } = useSession.getState();
  // Le mode démo n'a pas de jeton dans le coffre : il se reconnaît à sa caisse fictive.
  const token = device?.id === DEMO_DEVICE.id ? DEMO_TOKEN : await deviceVault.read();
  if (token !== null && device !== null) {
    useSession.getState().activate(token, device);
  }
  followActivation();
  // Tickets restés en file (imprimante éteinte, caisse fermée) : relancés à l'ouverture.
  useCaisse.subscribe((state, previous) => {
    if (state.caisse !== null && state.caisse !== previous.caisse) {
      void resumePrinting();
    }
  });
  // Application installée : nouvelle version proposée au manager (docs/06, mises à jour signées).
  startUpdateChecks();
  const root = document.getElementById("root");
  if (root === null) {
    throw new Error("Élément #root introuvable");
  }
  createRoot(root).render(
    <StrictMode>
      <RouterProvider router={router} />
    </StrictMode>,
  );
}

void start();
