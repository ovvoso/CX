import { type MenuProduct, PHOTO_MAX_BYTES, type PhotoType } from "@cx/contracts";
import { type Database, withRestaurant } from "@cx/db";
import type { Actor } from "../../lib/actor.ts";
import { ApiError } from "../../lib/errors.ts";
import { newId } from "../../lib/ids.ts";
import { logger } from "../../lib/logger.ts";
import type { PhotoStorage } from "../../lib/photo-storage.ts";
import { patchProduct } from "./menu.repository.ts";
import { audit, presentProduct, requireProduct } from "./menu.service.ts";

const EXTENSIONS: Record<PhotoType, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const startsWith = (bytes: Uint8Array, signature: readonly number[], offset = 0) =>
  signature.every((byte, index) => bytes[offset + index] === byte);

/** Reconnaît le format d'après les premiers octets du fichier, sans se fier à ce que dit le client. */
export function detectPhotoType(bytes: Uint8Array): PhotoType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
    return "image/jpeg";
  }
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "image/png";
  }
  // « RIFF » … « WEBP »
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8)
  ) {
    return "image/webp";
  }
  return null;
}

export const photoStorageDisabled = (): ApiError =>
  new ApiError(503, "PHOTO_STORAGE_DISABLED", "Le stockage des photos n'est pas configuré");

export const photoTooLarge = (): ApiError =>
  new ApiError(413, "PHOTO_TOO_LARGE", "La photo dépasse 2 Mo");

/** Une photo remplacée ou retirée n'est plus utile ; un échec ne laisse qu'un fichier orphelin. */
async function removeQuietly(photos: PhotoStorage, key: string): Promise<void> {
  try {
    await photos.remove(key);
  } catch (error) {
    logger.warn({ err: error, key }, "Photo non supprimée du stockage");
  }
}

/**
 * Pose (ou remplace) la photo d'un produit. Le fichier part d'abord au stockage sous une clé
 * nouvelle, puis la base pointe dessus : la caisse ne voit jamais une photo à moitié envoyée.
 */
export async function setProductPhoto(
  db: Database,
  photos: PhotoStorage | null,
  actor: Actor,
  id: string,
  bytes: Uint8Array,
): Promise<MenuProduct> {
  if (photos === null) {
    throw photoStorageDisabled();
  }
  if (bytes.byteLength > PHOTO_MAX_BYTES) {
    throw photoTooLarge();
  }
  const type = detectPhotoType(bytes);
  if (type === null) {
    throw new ApiError(415, "PHOTO_UNSUPPORTED", "Format accepté : JPEG, PNG ou WebP");
  }
  await withRestaurant(db, actor.restaurantId, (tx) => requireProduct(tx, id));

  const key = `restaurants/${actor.restaurantId}/products/${id}/${newId()}.${EXTENSIONS[type]}`;
  await photos.put(key, bytes, type);
  let previous: string | null = null;
  let product: MenuProduct;
  try {
    product = await withRestaurant(db, actor.restaurantId, async (tx) => {
      const before = await requireProduct(tx, id);
      previous = before.imageKey;
      await patchProduct(tx, id, { imageKey: key });
      await audit(tx, actor, "product.photo_changed", "products", id, {
        before: { imageKey: before.imageKey },
        after: { imageKey: key },
      });
      return presentProduct(photos, { ...before, imageKey: key });
    });
  } catch (error) {
    await removeQuietly(photos, key);
    throw error;
  }
  if (previous !== null) {
    await removeQuietly(photos, previous);
  }
  return product;
}

/** Retire la photo d'un produit. */
export async function removeProductPhoto(
  db: Database,
  photos: PhotoStorage | null,
  actor: Actor,
  id: string,
): Promise<MenuProduct> {
  let previous: string | null = null;
  const product = await withRestaurant(db, actor.restaurantId, async (tx) => {
    const before = await requireProduct(tx, id);
    previous = before.imageKey;
    if (before.imageKey !== null) {
      await patchProduct(tx, id, { imageKey: null });
      await audit(tx, actor, "product.photo_changed", "products", id, {
        before: { imageKey: before.imageKey },
        after: { imageKey: null },
      });
    }
    return presentProduct(photos, { ...before, imageKey: null });
  });
  if (previous !== null && photos !== null) {
    await removeQuietly(photos, previous);
  }
  return product;
}
