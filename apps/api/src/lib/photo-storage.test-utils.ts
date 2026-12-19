import type { PhotoStorage } from "./photo-storage.ts";

/** Stockage en mémoire pour les tests : garde les objets pour pouvoir les vérifier. */
export function createMemoryStorage(): PhotoStorage & {
  readonly objects: Map<string, { bytes: Uint8Array; contentType: string }>;
} {
  const objects = new Map<string, { bytes: Uint8Array; contentType: string }>();
  return {
    objects,
    put: async (key, bytes, contentType) => {
      objects.set(key, { bytes, contentType });
    },
    remove: async (key) => {
      objects.delete(key);
    },
    urlOf: (key) => `https://photos.exemple.test/${key}`,
  };
}
