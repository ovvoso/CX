import { Button } from "@cx/ui";
import { useNavigate } from "@tanstack/react-router";
import { resetDemo } from "../lib/demo/demo-api.ts";
import { DEMO_PINS, DEMO_TOKEN } from "../lib/demo/demo-data.ts";
import { useSession } from "../lib/session.ts";

/** Bandeau toujours visible en mode démo : on ne confond pas une vente fictive avec une vraie. */
export function DemoBanner() {
  const navigate = useNavigate();
  const demo = useSession((state) => state.token === DEMO_TOKEN);
  const deactivate = useSession((state) => state.deactivate);
  if (!demo) {
    return null;
  }
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 bg-ink px-4 py-2 text-sm text-white">
      <p>
        <strong>Mode démo</strong> : ventes fictives, rien n'est envoyé.{" "}
        {DEMO_PINS.map(({ name, pin }) => `${name} : PIN ${pin}`).join(" · ")}
      </p>
      <Button
        size="sm"
        variant="secondary"
        onClick={async () => {
          resetDemo();
          deactivate();
          await navigate({ to: "/activation" });
        }}
      >
        Quitter la démo
      </Button>
    </div>
  );
}
