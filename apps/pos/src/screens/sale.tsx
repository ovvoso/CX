import type { MenuProduct } from "@cx/contracts";
import { Alert, Button, Logo } from "@cx/ui";
import { useNavigate } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { useState } from "react";
import { CartPanel } from "../components/cart-panel.tsx";
import { CheckoutDialog } from "../components/checkout-dialog.tsx";
import { OpenSession } from "../components/open-session.tsx";
import { OptionsDialog } from "../components/options-dialog.tsx";
import { CategoryBar, ProductGrid } from "../components/product-grid.tsx";
import { errorMessage } from "../lib/api.ts";
import { useCart } from "../lib/cart-store.ts";
import { useCancelOrder, useCashSession, useMenu } from "../lib/queries.ts";
import { useSession } from "../lib/session.ts";

/** Écran de vente : catégories en haut, produits au centre, panier à droite (docs/10). */
export function SaleScreen() {
  const navigate = useNavigate();
  const { staff, device, signOut } = useSession();
  const session = useCashSession();

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center justify-between gap-4 border-b border-border bg-surface px-4 py-2">
        <div className="flex items-center gap-3">
          <Logo size={36} />
          <span className="text-ink-muted">{device?.name}</span>
        </div>
        <div className="flex items-center gap-3">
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
      {session.isPending ? null : session.error !== null ? (
        <Alert className="m-6">{errorMessage(session.error)}</Alert>
      ) : session.data === null ? (
        <OpenSession />
      ) : (
        <SaleWorkspace />
      )}
    </div>
  );
}

function SaleWorkspace() {
  const menu = useMenu();
  const staff = useSession((state) => state.staff);
  const { add, order, reset } = useCart();
  const cancel = useCancelOrder();
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [choosing, setChoosing] = useState<MenuProduct | null>(null);
  const [checkout, setCheckout] = useState(false);

  const categories = menu.data?.categories ?? [];
  const active = categoryId ?? categories[0]?.id ?? null;
  const products = (menu.data?.products ?? []).filter((product) => product.categoryId === active);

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
        {menu.error !== null ? <Alert>{errorMessage(menu.error)}</Alert> : null}
        {menu.data !== undefined && categories.length === 0 ? (
          <Alert tone="info">Le menu est vide. Ajoutez des produits dans le back-office.</Alert>
        ) : null}
        <CategoryBar categories={categories} active={active} onSelect={setCategoryId} />
        <ProductGrid products={products} disabled={order !== null} onPick={pick} />
      </main>
      <CartPanel
        onCheckout={() => setCheckout(true)}
        onCancel={() => {
          if (order !== null && staff !== null) {
            cancel.mutate({ orderId: order.id, staffMemberId: staff.id }, { onSuccess: reset });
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
