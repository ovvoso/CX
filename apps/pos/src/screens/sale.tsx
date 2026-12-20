import type { MenuProduct } from "@cx/contracts";
import { Alert, Button, Logo } from "@cx/ui";
import { useNavigate } from "@tanstack/react-router";
import { ClipboardList, Lock, LogOut, Printer } from "lucide-react";
import { useState } from "react";
import { v7 as uuidv7 } from "uuid";
import { CartPanel } from "../components/cart-panel.tsx";
import { CheckoutDialog } from "../components/checkout-dialog.tsx";
import { CloseSessionDialog } from "../components/close-session.tsx";
import { OpenSession } from "../components/open-session.tsx";
import { OptionsDialog } from "../components/options-dialog.tsx";
import { PrintIndicator } from "../components/print-status.tsx";
import { PrinterSettingsDialog } from "../components/printer-settings.tsx";
import { CategoryBar, ProductGrid } from "../components/product-grid.tsx";
import { SalesDialog } from "../components/sales-dialog.tsx";
import { SyncIndicator } from "../components/sync-indicator.tsx";
import { UpdateButton } from "../components/update-button.tsx";
import { errorMessage } from "../lib/api.ts";
import { useCart } from "../lib/cart-store.ts";
import { useCaisse } from "../lib/local/store.ts";
import { useSession } from "../lib/session.ts";

/** Écran de vente : catégories en haut, produits au centre, panier à droite (docs/10). */
export function SaleScreen() {
  const navigate = useNavigate();
  const { staff, device, signOut } = useSession();
  const failure = useCaisse((store) => store.failure);
  const day = useCaisse((store) => store.state?.day);
  const [printerSettings, setPrinterSettings] = useState(false);
  const [sales, setSales] = useState(false);
  const [closing, setClosing] = useState(false);
  const open = day?.session != null;
  const manager = staff?.role === "manager" || staff?.role === "owner";

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between gap-4 border-b border-border bg-surface px-4 py-2">
        <div className="flex items-center gap-3">
          <Logo size={36} />
          <span className="text-ink-muted">{device?.name}</span>
        </div>
        <div className="flex items-center gap-3">
          <PrintIndicator />
          <SyncIndicator />
          {open ? (
            <>
              <Button variant="secondary" onClick={() => setSales(true)}>
                <ClipboardList size={18} aria-hidden="true" /> Ventes
              </Button>
              <Button variant="secondary" onClick={() => setClosing(true)}>
                <Lock size={18} aria-hidden="true" /> Clôturer
              </Button>
            </>
          ) : null}
          {manager ? <UpdateButton /> : null}
          {manager ? (
            <Button variant="secondary" onClick={() => setPrinterSettings(true)}>
              <Printer size={18} aria-hidden="true" /> Imprimante
            </Button>
          ) : null}
          <span className="font-semibold">{staff?.fullName}</span>
          <Button
            variant="secondary"
            onClick={() => {
              signOut();
              void navigate({ to: "/" });
            }}
          >
            <LogOut size={18} aria-hidden="true" /> Changer d'employé
          </Button>
        </div>
      </header>
      {failure !== null ? (
        <Alert className="m-6">{failure}</Alert>
      ) : day === undefined ? null : day.session === null ? (
        <OpenSession />
      ) : (
        <SaleWorkspace />
      )}
      {printerSettings ? <PrinterSettingsDialog onClose={() => setPrinterSettings(false)} /> : null}
      {sales ? <SalesDialog onClose={() => setSales(false)} /> : null}
      {closing ? <CloseSessionDialog onClose={() => setClosing(false)} /> : null}
    </div>
  );
}

function SaleWorkspace() {
  const menu = useCaisse((store) => store.state?.menu ?? null);
  const caisse = useCaisse((store) => store.caisse);
  const staff = useSession((state) => state.staff);
  const { add, order, reset } = useCart();
  const [error, setError] = useState<string | null>(null);
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [choosing, setChoosing] = useState<MenuProduct | null>(null);
  const [checkout, setCheckout] = useState(false);

  const categories = menu?.categories ?? [];
  const active = categoryId ?? categories[0]?.id ?? null;
  const products = (menu?.products ?? []).filter((product) => product.categoryId === active);

  function pick(product: MenuProduct) {
    if (product.options.length > 0) {
      setChoosing(product);
    } else {
      add(product);
    }
  }

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[1fr_24rem]">
      <main className="flex min-h-0 flex-col gap-4 overflow-y-auto p-4">
        {error !== null ? <Alert>{error}</Alert> : null}
        {menu === null ? (
          <Alert tone="info">
            Le menu n'est pas encore arrivé sur cette caisse. Il arrive dès qu'elle a accès à
            internet.
          </Alert>
        ) : null}
        {menu !== null && categories.length === 0 ? (
          <Alert tone="info">Le menu est vide. Ajoutez des produits dans le back-office.</Alert>
        ) : null}
        <CategoryBar categories={categories} active={active} onSelect={setCategoryId} />
        <ProductGrid products={products} disabled={order !== null} onPick={pick} />
      </main>
      <CartPanel
        onCheckout={() => setCheckout(true)}
        onCancel={() => {
          if (order !== null && staff !== null && caisse !== null) {
            caisse
              .cancel(order.id, {
                id: uuidv7(),
                staffMemberId: staff.id,
                reason: "Vente abandonnée avant paiement",
              })
              .then(() => {
                setError(null);
                reset();
              })
              .catch((failure: unknown) => setError(errorMessage(failure)));
          }
        }}
      />
      {choosing !== null ? (
        <OptionsDialog
          product={choosing}
          onClose={() => setChoosing(null)}
          onAdd={(choiceIds) => {
            add(choosing, choiceIds);
            setChoosing(null);
          }}
        />
      ) : null}
      {checkout ? <CheckoutDialog onClose={() => setCheckout(false)} /> : null}
    </div>
  );
}
