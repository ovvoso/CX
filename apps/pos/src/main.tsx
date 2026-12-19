import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./app.css";
import { ApiClientError } from "./lib/api.ts";
import { DEMO_DEVICE, DEMO_TOKEN } from "./lib/demo/demo-data.ts";
import { useSession } from "./lib/session.ts";
import { deviceVault } from "./lib/vault.ts";
import { router } from "./router.tsx";

/** Caisse révoquée ou jeton refusé : retour à l'activation. */
async function onError(error: unknown) {
  if (error instanceof ApiClientError && error.status === 401) {
    await deviceVault.clear();
    useSession.getState().deactivate();
    await router.navigate({ to: "/activation" });
  }
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: (error) => void onError(error) }),
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      retry: (count, error) =>
        !(error instanceof ApiClientError && error.status < 500) && count < 2,
    },
  },
});

async function start() {
  const { device } = useSession.getState();
  // Le mode démo n'a pas de jeton dans le coffre : il se reconnaît à sa caisse fictive.
  const token = device?.id === DEMO_DEVICE.id ? DEMO_TOKEN : await deviceVault.read();
  if (token !== null && device !== null) {
    useSession.getState().activate(token, device);
  }
  const root = document.getElementById("root");
  if (root === null) {
    throw new Error("Élément #root introuvable");
  }
  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );
}

void start();
