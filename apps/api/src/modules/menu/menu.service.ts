import type {
  Category,
  CreateCategoryInput,
  CreateProductInput,
  Menu,
  MenuProduct,
  UpdateCategoryInput,
  UpdateProductInput,
} from "@cx/contracts";
import { type Database, type TenantTransaction, withRestaurant } from "@cx/db";
import type { Actor } from "../../lib/actor.ts";
import { writeAudit } from "../../lib/audit.ts";
import { ApiError, notFound } from "../../lib/errors.ts";
import { newId } from "../../lib/ids.ts";
import type { PhotoStorage } from "../../lib/photo-storage.ts";
import {
  type CategoryRow,
  countLiveProducts,
  findCategory,
  insertCategory,
  insertOptions,
  insertProduct,
  listCategories,
  loadProducts,
  patchCategory,
  patchProduct,
  retireOptions,
  type StoredProduct,
} from "./menu.repository.ts";

/** Remplace la clé de la photo par son adresse publique. */
export function presentProduct(photos: PhotoStorage | null, product: StoredProduct): MenuProduct {
  const { imageKey, ...rest } = product;
  return {
    ...rest,
    imageUrl: imageKey === null || photos === null ? null : photos.urlOf(imageKey),
  };
}

function toCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    name: row.name,
    color: row.color,
    sortOrder: row.sortOrder,
    isActive: row.isActive,
  };
}

export function audit(
  tx: TenantTransaction,
  actor: Actor,
  action: string,
  entity: string,
  entityId: string,
  extra = {},
) {
  return writeAudit(tx, {
    restaurantId: actor.restaurantId,
    actorType: "user",
    actorId: actor.userId,
    action,
    entity,
    entityId,
    ...extra,
  });
}

/**
 * Menu complet. Pour le back-office : tout ce qui n'est pas supprimé. Pour la caisse : seulement
 * les catégories actives et les produits disponibles de ces catégories.
 */
export function getMenu(
  db: Database,
  photos: PhotoStorage | null,
  restaurantId: string,
  audience: "back-office" | "pos",
): Promise<Menu> {
  return withRestaurant(db, restaurantId, async (tx) => {
    const all = (await listCategories(tx)).map(toCategory);
    const categories = audience === "pos" ? all.filter((c) => c.isActive) : all;
    const visible = new Set(categories.map((c) => c.id));
    const products = (await loadProducts(tx, { onlyAvailable: audience === "pos" }))
      .filter((p) => visible.has(p.categoryId))
      .map((p) => presentProduct(photos, p));
    return { categories, products };
  });
}

export function createCategory(
  db: Database,
  actor: Actor,
  input: CreateCategoryInput,
): Promise<Category> {
  return withRestaurant(db, actor.restaurantId, async (tx) => {
    const id = newId();
    await insertCategory(tx, {
      id,
      restaurantId: actor.restaurantId,
      name: input.name,
      color: input.color ?? null,
      sortOrder: input.sortOrder ?? 0,
    });
    await audit(tx, actor, "category.created", "categories", id, { after: input });
    return toCategory(await requireCategory(tx, id));
  });
}

export function updateCategory(
  db: Database,
  actor: Actor,
  id: string,
  input: UpdateCategoryInput,
): Promise<Category> {
  return withRestaurant(db, actor.restaurantId, async (tx) => {
    const before = await requireCategory(tx, id);
    await patchCategory(tx, id, input);
    await audit(tx, actor, "category.updated", "categories", id, {
      before: toCategory(before),
      after: input,
    });
    return toCategory(await requireCategory(tx, id));
  });
}

/** Supprime une catégorie vide. Une catégorie qui contient encore des produits est refusée. */
export function deleteCategory(db: Database, actor: Actor, id: string): Promise<void> {
  return withRestaurant(db, actor.restaurantId, async (tx) => {
    await requireCategory(tx, id);
    if ((await countLiveProducts(tx, id)) > 0) {
      throw new ApiError(
        409,
        "CATEGORY_NOT_EMPTY",
        "Déplacez ou supprimez d'abord les produits de cette catégorie",
      );
    }
    await patchCategory(tx, id, { deletedAt: new Date() });
    await audit(tx, actor, "category.deleted", "categories", id);
  });
}

export function createProduct(
  db: Database,
  photos: PhotoStorage | null,
  actor: Actor,
  input: CreateProductInput,
): Promise<MenuProduct> {
  return withRestaurant(db, actor.restaurantId, async (tx) => {
    await requireCategory(tx, input.categoryId);
    const id = newId();
    await insertProduct(tx, {
      id,
      restaurantId: actor.restaurantId,
      categoryId: input.categoryId,
      name: input.name,
      price: input.price,
      isAvailable: input.isAvailable ?? true,
      sortOrder: input.sortOrder ?? 0,
    });
    await insertOptions(tx, actor.restaurantId, id, input.options ?? []);
    const product = await requireProduct(tx, id);
    await audit(tx, actor, "product.created", "products", id, { after: product });
    return presentProduct(photos, product);
  });
}

/**
 * Met à jour un produit. Si `options` est fourni, il remplace toutes les options : les anciennes
 * sont retirées (suppression logique), car des tickets déjà vendus peuvent y faire référence.
 * Un changement de prix est tracé à part (`product.price_changed`, docs/06).
 */
export function updateProduct(
  db: Database,
  photos: PhotoStorage | null,
  actor: Actor,
  id: string,
  input: UpdateProductInput,
): Promise<MenuProduct> {
  return withRestaurant(db, actor.restaurantId, async (tx) => {
    const before = await requireProduct(tx, id);
    if (input.categoryId !== undefined) {
      await requireCategory(tx, input.categoryId);
    }
    const { options, ...fields } = input;
    await patchProduct(tx, id, fields);
    if (options !== undefined) {
      await retireOptions(tx, id);
      await insertOptions(tx, actor.restaurantId, id, options);
    }
    const after = await requireProduct(tx, id);
    if (before.price !== after.price) {
      await audit(tx, actor, "product.price_changed", "products", id, {
        before: { price: before.price },
        after: { price: after.price },
      });
    }
    await audit(tx, actor, "product.updated", "products", id, { before, after });
    return presentProduct(photos, after);
  });
}

export function deleteProduct(db: Database, actor: Actor, id: string): Promise<void> {
  return withRestaurant(db, actor.restaurantId, async (tx) => {
    await requireProduct(tx, id);
    await retireOptions(tx, id);
    await patchProduct(tx, id, { deletedAt: new Date() });
    await audit(tx, actor, "product.deleted", "products", id);
  });
}

async function requireCategory(tx: TenantTransaction, id: string): Promise<CategoryRow> {
  const row = await findCategory(tx, id);
  if (row === undefined) {
    throw notFound("Catégorie");
  }
  return row;
}

export async function requireProduct(tx: TenantTransaction, id: string): Promise<StoredProduct> {
  const [product] = await loadProducts(tx, { productId: id });
  if (product === undefined) {
    throw notFound("Produit");
  }
  return product;
}
