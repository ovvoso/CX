"use client";

import type { MenuProduct } from "@cx/contracts";
import { Alert, Badge, Button, Card } from "@cx/ui";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useMemo, useState } from "react";
import { CategoryList } from "../../../../components/menu/category-list.tsx";
import { ProductForm } from "../../../../components/menu/product-form.tsx";
import { errorMessage } from "../../../../lib/api.ts";
import { formatDelta, formatGnf } from "../../../../lib/money.ts";
import { useDeleteProduct, useMenu, useUpdateProduct } from "../../../../lib/queries.ts";
import { useCurrentRestaurant } from "../../../../lib/restaurant.ts";

type Editing = { product: MenuProduct | null } | null;

/** Menu : catégories à gauche, produits de la catégorie choisie à droite. */
export default function MenuPage() {
  const { restaurantId } = useCurrentRestaurant();
  const menu = useMenu(restaurantId);
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing>(null);

  const categories = menu.data?.categories ?? [];
  const categoryId = selected ?? categories[0]?.id ?? null;
  const category = categories.find((c) => c.id === categoryId);
  const products = (menu.data?.products ?? []).filter((p) => p.categoryId === categoryId);
  const counts = useMemo(() => {
    const result = new Map<string, number>();
    for (const product of menu.data?.products ?? []) {
      result.set(product.categoryId, (result.get(product.categoryId) ?? 0) + 1);
    }
    return result;
  }, [menu.data]);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-3xl">Menu</h1>
        <p className="mt-1 text-ink-muted">
          Ce que la caisse affiche : catégories visibles et produits disponibles.
        </p>
      </div>
      {menu.error !== null ? <Alert>{errorMessage(menu.error)}</Alert> : null}
      <div className="grid gap-8 lg:grid-cols-[18rem_1fr]">
        <CategoryList
          restaurantId={restaurantId}
          categories={categories}
          counts={counts}
          selectedId={categoryId}
          onSelect={(id) => {
            setSelected(id);
            setEditing(null);
          }}
        />
        <section aria-labelledby="products-title" className="flex flex-col gap-4">
          {category === undefined ? (
            <Card>
              <p>Commencez par créer une catégorie, par exemple « Burgers » ou « Boissons ».</p>
            </Card>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <h2 id="products-title" className="text-lg">
                  {category.name}
                </h2>
                <Button onClick={() => setEditing({ product: null })}>
                  <Plus size={18} aria-hidden="true" /> Nouveau produit
                </Button>
              </div>
              {editing !== null ? (
                <ProductForm
                  key={editing.product?.id ?? "nouveau"}
                  restaurantId={restaurantId}
                  categories={categories}
                  categoryId={category.id}
                  product={editing.product}
                  onClose={() => setEditing(null)}
                />
              ) : null}
              {products.length === 0 && editing === null ? (
                <p className="text-ink-muted">Aucun produit dans cette catégorie.</p>
              ) : null}
              <ul className="flex flex-col gap-3">
                {products.map((product) => (
                  <ProductRow
                    key={product.id}
                    restaurantId={restaurantId}
                    product={product}
                    onEdit={() => setEditing({ product })}
                  />
                ))}
              </ul>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

function ProductRow({
  restaurantId,
  product,
  onEdit,
}: {
  restaurantId: string;
  product: MenuProduct;
  onEdit: () => void;
}) {
  const update = useUpdateProduct(restaurantId);
  const remove = useDeleteProduct(restaurantId);
  const [confirming, setConfirming] = useState(false);
  return (
    <li>
      <Card className="flex flex-col gap-3 p-4">
        <div className="flex flex-wrap items-center gap-3">
          {product.imageUrl === null ? null : (
            // biome-ignore lint/performance/noImgElement: image déjà réduite, servie par le stockage
            <img
              src={product.imageUrl}
              alt=""
              className="h-12 w-12 rounded-[var(--radius-field)] object-cover"
            />
          )}
          <span className="flex-1">
            <span className="block font-semibold">{product.name}</span>
            <span className="font-semibold tabular-nums text-brand">
              {formatGnf(product.price)}
            </span>
          </span>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              className="h-5 w-5 accent-brand"
              // Affiche tout de suite le nouvel état pendant l'enregistrement.
              checked={
                update.isPending
                  ? (update.variables.isAvailable ?? product.isAvailable)
                  : product.isAvailable
              }
              onChange={() => update.mutate({ id: product.id, isAvailable: !product.isAvailable })}
            />
            {product.isAvailable ? "Disponible" : <Badge tone="warning">Épuisé</Badge>}
          </label>
          <Button variant="secondary" size="sm" onClick={onEdit}>
            <Pencil size={16} aria-hidden="true" /> Modifier
          </Button>
          {confirming ? (
            <>
              <Button variant="danger" size="sm" onClick={() => remove.mutate(product.id)}>
                Confirmer la suppression
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                Annuler
              </Button>
            </>
          ) : (
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Supprimer « ${product.name} »`}
              onClick={() => setConfirming(true)}
            >
              <Trash2 size={18} aria-hidden="true" />
            </Button>
          )}
        </div>
        {product.options.length > 0 ? (
          <ul className="flex flex-col gap-1 text-sm text-ink-muted">
            {product.options.map((option) => (
              <li key={option.id}>
                <span className="font-medium text-ink">{option.name}</span> :{" "}
                {option.choices
                  .map((choice) => `${choice.name} (${formatDelta(choice.priceDelta)})`)
                  .join(", ")}
              </li>
            ))}
          </ul>
        ) : null}
        {update.error !== null || remove.error !== null ? (
          <Alert>{errorMessage(update.error ?? remove.error)}</Alert>
        ) : null}
      </Card>
    </li>
  );
}
