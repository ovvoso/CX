import { PHOTO_MAX_BYTES } from "@cx/contracts";

/** Photo illisible ou impossible à préparer : message destiné à l'utilisateur. */
export class PhotoError extends Error {}

/** Côté le plus long d'une photo de produit : assez pour la caisse, léger sur un réseau mobile. */
export const PHOTO_MAX_SIDE = 800;

/** Dimensions réduites pour tenir dans `max` × `max`, proportions gardées (jamais agrandies). */
export function fitWithin(
  width: number,
  height: number,
  max = PHOTO_MAX_SIDE,
): { width: number; height: number } {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

/**
 * Réduit une photo dans le navigateur avant l'envoi (WebP, 800 px au plus) : une photo de
 * téléphone de 4 Mo devient ~100 Ko. Le serveur revérifie format et taille.
 */
export async function shrinkPhoto(file: File): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new PhotoError("Ce fichier n'est pas une image lisible (JPEG, PNG ou WebP).");
  }
  const { width, height } = fitWithin(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/webp", 0.85),
  );
  if (blob === null || blob.size > PHOTO_MAX_BYTES) {
    throw new PhotoError("Impossible de préparer cette photo. Essayez une autre image.");
  }
  return blob;
}
