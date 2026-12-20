import { Button } from "@cx/ui";
import { useNavigate } from "@tanstack/react-router";
import { DEMO_PINS, DEMO_TOKEN } from "../lib/demo/demo-data.ts";
import { resetDemo, stopCaisse, useCaisse } from "../lib/local/store.ts";
import { useSession } from "../lib/session.ts";

/** Bandeau toujours visible en mode démo : on ne confond pas une vente fictive avec une vraie. */
export function DemoBanner() {
  const navigate = useNavigate();
  const demo = useSession((state) => state.token === DEMO_TOKEN);
  const deactivate = useSession((state) => state.deactivate);
  const offline = useCaisse((store) => store.demoOffline);
  const setOffline = useCaisse((store) => store.setDemoOffline);
  if (!demo) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 bg-ink px-4 py-2 text-sm text-white">
      <p>
        <strong>Mode démo</strong> : ventes fictives, rien n'est envoyé au serveur.{" "}
        {DEMO_PINS.map(({ name, pin }) => `${name} : PIN ${pin}`).join(" · ")}
      </p>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" onClick={() => setOffline(!offline)}>
          {offline ? "Rétablir le réseau" : "Simuler une coupure"}
        </Button>
        <Button
          size="sm"
          variant="secondary"
          onClick={async () => {
            stopCaisse();
            deactivate();
            await resetDemo();
            await navigate({ to: "/activation" });
          }}
        >
          Quitter la démo
        </Button>
      </div>
    </div>
  );
}
