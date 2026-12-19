import type { Category, MenuProduct } from "@cx/contracts";
import { formatGnf } from "@cx/domain";
import { cn } from "@cx/ui";
import { UtensilsCrossed } from "lucide-react";

/** Barre de catégories : défilement horizontal, catégorie active en Braise (docs/10). */
export function CategoryBar({
  categories,
  active,
  onSelect,
}: {
  categories: readonly Category[];
  active: string | null;
  onSelect: (id: string) => void;
}) {
  return (
    <nav aria-label="Catégories" className="flex gap-2 overflow-x-auto pb-1">
      {categories.map((category) => (
        <button
          key={category.id}
          type="button"
          aria-pressed={category.id === active}
          className={cn(
            "h-12 shrink-0 rounded-full border px-5 font-semibold",
            category.id === active
              ? "border-brand bg-brand text-white"
              : "border-border bg-surface text-ink",
          )}
          onClick={() => onSelect(category.id)}
        >
          {category.name}
        </button>
      ))}
    </nav>
  );
}

/** Tuiles produit : photo, nom sur deux lignes au plus, prix ; un appui ajoute au panier. */
export function ProductGrid({
  products,
  disabled,
  onPick,
}: {
  products: readonly MenuProduct[];
  disabled: boolean;
  onPick: (product: MenuProduct) => void;
}) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-3">
      {products.map((product) => (
        <li key={product.id}>
          <button
            type="button"
            disabled={disabled}
            className="flex h-full w-full flex-col overflow-hidden rounded-[var(--radius-card)] border border-border bg-surface text-left active:scale-[0.98] disabled:opacity-50"
            onClick={() => onPick(product)}
          >
            {product.imageUrl === null ? (
              <span className="flex aspect-[4/3] w-full items-center justify-center bg-background text-ink-muted">
                <UtensilsCrossed size={32} aria-hidden="true" />
              </span>
            ) : (
              <img
                src={product.imageUrl}
                alt=""
                className="aspect-[4/3] w-full object-cover"
                loading="lazy"
              />
            )}
            <span className="flex flex-1 flex-col justify-between gap-1 p-3">
              <span className="line-clamp-2 font-semibold leading-snug">{product.name}</span>
              <span className="font-semibold tabular-nums text-brand">
                {formatGnf(product.price)}
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}
