import type { MenuProduct, OptionInput } from "@cx/contracts";
import { schema, type TenantTransaction } from "@cx/db";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import { newId } from "../../lib/ids.ts";
import type { Patch } from "../../lib/types.ts";

export type CategoryRow = typeof schema.categories.$inferSelect;
export type ProductRow = typeof schema.products.$inferSelect;
/** Produit tel qu'il est stocké : la clé de la photo, pas encore son adresse publique. */
export type StoredProduct = Omit<MenuProduct, "imageUrl"> & { readonly imageKey: string | null };

const { categories, products, productOptions, optionChoices } = schema;

export function listCategories(tx: TenantTransaction): Promise<CategoryRow[]> {
  return tx
    .select()
    .from(categories)
    .where(isNull(categories.deletedAt))
    .orderBy(asc(categories.sortOrder), asc(categories.name));
}

export async function findCategory(
  tx: TenantTransaction,
  id: string,
): Promise<CategoryRow | undefined> {
  const [row] = await tx
    .select()
    .from(categories)
    .where(and(eq(categories.id, id), isNull(categories.deletedAt)));
  return row;
}

export async function insertCategory(
  tx: TenantTransaction,
  row: typeof categories.$inferInsert,
): Promise<void> {
  await tx.insert(categories).values(row);
}

export async function patchCategory(
  tx: TenantTransaction,
  id: string,
  patch: Patch<Pick<CategoryRow, "name" | "color" | "sortOrder" | "isActive" | "deletedAt">>,
): Promise<void> {
  await tx
    .update(categories)
    .set({ ...patch, updatedAt: new Date(), version: sql`${categories.version} + 1` })
    .where(eq(categories.id, id));
}

export async function countLiveProducts(
  tx: TenantTransaction,
  categoryId: string,
): Promise<number> {
  const [row] = await tx
    .select({ n: sql<number>`count(*)::int` })
    .from(products)
    .where(and(eq(products.categoryId, categoryId), isNull(products.deletedAt)));
  return row?.n ?? 0;
}

export async function insertProduct(
  tx: TenantTransaction,
  row: typeof products.$inferInsert,
): Promise<void> {
  await tx.insert(products).values(row);
}

export async function patchProduct(
  tx: TenantTransaction,
  id: string,
  patch: Patch<
    Pick<
      ProductRow,
      "categoryId" | "name" | "price" | "isAvailable" | "sortOrder" | "imageKey" | "deletedAt"
    >
  >,
): Promise<void> {
  await tx
    .update(products)
    .set({ ...patch, updatedAt: new Date(), version: sql`${products.version} + 1` })
    .where(eq(products.id, id));
}

/** Insère les options d'un produit et leurs choix ; les identifiants sont créés ici. */
export async function insertOptions(
  tx: TenantTransaction,
  restaurantId: string,
  productId: string,
  options: readonly OptionInput[],
): Promise<void> {
  for (const [index, option] of options.entries()) {
    const optionId = newId();
    await tx.insert(productOptions).values({
      id: optionId,
      restaurantId,
      productId,
      name: option.name,
      minChoices: option.minChoices,
      maxChoices: option.maxChoices,
      sortOrder: index,
    });
    await tx.insert(optionChoices).values(
      option.choices.map((choice, position) => ({
        id: newId(),
        restaurantId,
        optionId,
        name: choice.name,
        priceDelta: choice.priceDelta,
        sortOrder: position,
      })),
    );
  }
}

/**
 * Retire (suppression logique) toutes les options d'un produit et leurs choix. Les lignes
 * restent en base : les tickets déjà vendus y font référence.
 */
export async function retireOptions(tx: TenantTransaction, productId: string): Promise<void> {
  const now = new Date();
  const live = await tx
    .select({ id: productOptions.id })
    .from(productOptions)
    .where(and(eq(productOptions.productId, productId), isNull(productOptions.deletedAt)));
  if (live.length === 0) {
    return;
  }
  const optionIds = live.map((o) => o.id);
  await tx
    .update(optionChoices)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(inArray(optionChoices.optionId, optionIds), isNull(optionChoices.deletedAt)));
  await tx
    .update(productOptions)
    .set({ deletedAt: now, updatedAt: now })
    .where(inArray(productOptions.id, optionIds));
}

/** Produits (non supprimés) avec leurs options et choix, triés par ordre d'affichage. */
export async function loadProducts(
  tx: TenantTransaction,
  filter: { productId?: string; productIds?: readonly string[]; onlyAvailable?: boolean } = {},
): Promise<StoredProduct[]> {
  const conditions = [isNull(products.deletedAt)];
  if (filter.productId !== undefined) {
    conditions.push(eq(products.id, filter.productId));
  }
  if (filter.productIds !== undefined) {
    if (filter.productIds.length === 0) {
      return [];
    }
    conditions.push(inArray(products.id, [...filter.productIds]));
  }
  if (filter.onlyAvailable === true) {
    conditions.push(eq(products.isAvailable, true));
  }
  const rows = await tx
    .select()
    .from(products)
    .where(and(...conditions))
    .orderBy(asc(products.sortOrder), asc(products.name));
  if (rows.length === 0) {
    return [];
  }
  const options = await tx
    .select()
    .from(productOptions)
    .where(
      and(
        inArray(
          productOptions.productId,
          rows.map((r) => r.id),
        ),
        isNull(productOptions.deletedAt),
      ),
    )
    .orderBy(asc(productOptions.sortOrder));
  const choices =
    options.length === 0
      ? []
      : await tx
          .select()
          .from(optionChoices)
          .where(
            and(
              inArray(
                optionChoices.optionId,
                options.map((o) => o.id),
              ),
              isNull(optionChoices.deletedAt),
            ),
          )
          .orderBy(asc(optionChoices.sortOrder));

  return rows.map((product) => ({
    id: product.id,
    categoryId: product.categoryId,
    name: product.name,
    price: product.price,
    isAvailable: product.isAvailable,
    sortOrder: product.sortOrder,
    imageKey: product.imageKey,
    options: options
      .filter((option) => option.productId === product.id)
      .map((option) => ({
        id: option.id,
        name: option.name,
        minChoices: option.minChoices,
        maxChoices: option.maxChoices,
        choices: choices
          .filter((choice) => choice.optionId === option.id)
          .map((choice) => ({ id: choice.id, name: choice.name, priceDelta: choice.priceDelta })),
      })),
  }));
}
