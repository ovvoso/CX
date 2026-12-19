import {
  createHashHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  redirect,
} from "@tanstack/react-router";
import { DemoBanner } from "./components/demo-banner.tsx";
import { useSession } from "./lib/session.ts";
import { ActivationScreen } from "./screens/activation.tsx";
import { SaleScreen } from "./screens/sale.tsx";
import { StaffLoginScreen } from "./screens/staff-login.tsx";

const rootRoute = createRootRoute({
  component: () => (
    <div className="flex h-dvh flex-col bg-background text-ink">
      <DemoBanner />
      <div className="min-h-0 flex-1 overflow-auto">
        <Outlet />
      </div>
    </div>
  ),
});

/** Caisse non activée : seul l'écran d'activation est accessible. */
function requireDevice() {
  if (useSession.getState().token === null) {
    throw redirect({ to: "/activation" });
  }
}

const activationRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/activation",
  beforeLoad: () => {
    if (useSession.getState().token !== null) {
      throw redirect({ to: "/" });
    }
  },
  component: ActivationScreen,
});

const staffLoginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  beforeLoad: () => {
    requireDevice();
    if (useSession.getState().staff !== null) {
      throw redirect({ to: "/vente" });
    }
  },
  component: StaffLoginScreen,
});

const saleRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/vente",
  beforeLoad: () => {
    requireDevice();
    if (useSession.getState().staff === null) {
      throw redirect({ to: "/" });
    }
  },
  component: SaleScreen,
});

export const router = createRouter({
  routeTree: rootRoute.addChildren([activationRoute, staffLoginRoute, saleRoute]),
  // Adresses en « #/vente » : l'application marche servie par Tauri, en PWA ou depuis un fichier,
  // sans réglage de serveur.
  history: createHashHistory(),
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
