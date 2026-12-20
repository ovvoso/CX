import { Alert, Button } from "@cx/ui";
import { Download } from "lucide-react";
import { useState } from "react";
import { useCart } from "../lib/cart-store.ts";
import { installUpdate, useUpdates } from "../lib/updates.ts";
import { Dialog } from "./dialog.tsx";

/**
 * Nouvelle version de la caisse : un bouton dans l'en-tête, pour le manager. L'installation
 * redémarre la caisse ; les ventes sont déjà dans la base locale, rien n'est perdu.
 */
export function UpdateButton() {
  const available = useUpdates((state) => state.available);
  const installing = useUpdates((state) => state.installing);
  const error = useUpdates((state) => state.error);
  const cartBusy = useCart((state) => state.items.length > 0);
  const [open, setOpen] = useState(false);
  if (available === null) {
    return null;
  }
  return (
    <>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        <Download size={18} aria-hidden="true" /> Mise à jour
      </Button>
      {open ? (
        <Dialog title={`Version ${available.version} disponible`} onClose={() => setOpen(false)}>
          <p>
            La caisse va télécharger la nouvelle version, l'installer puis redémarrer (environ une
            minute). Les ventes enregistrées sont conservées.
          </p>
          {cartBusy ? (
            <Alert tone="info">Terminez ou videz la vente en cours avant de mettre à jour.</Alert>
          ) : null}
          {error !== null ? <Alert>{error}</Alert> : null}
          <Button size="pos" disabled={installing || cartBusy} onClick={() => void installUpdate()}>
            {installing ? "Installation…" : "Installer et redémarrer"}
          </Button>
        </Dialog>
      ) : null}
    </>
  );
}
