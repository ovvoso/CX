import { AwsClient } from "aws4fetch";

/**
 * Stockage des photos des produits : n'importe quel service compatible S3 (ADR 0009). Le
 * fournisseur se choisit au déploiement, par les variables S3_* ; le code ne change pas.
 */
export interface PhotoStorage {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  remove(key: string): Promise<void>;
  /** Adresse publique de la photo, servie directement par le stockage (ou son CDN). */
  urlOf(key: string): string;
}

export interface S3Settings {
  readonly endpoint: string;
  readonly region: string;
  readonly bucket: string;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  readonly publicUrl: string;
}

const trimSlash = (value: string) => value.replace(/\/+$/, "");

export function createS3Storage(settings: S3Settings): PhotoStorage {
  const client = new AwsClient({
    accessKeyId: settings.accessKeyId,
    secretAccessKey: settings.secretAccessKey,
    region: settings.region,
    service: "s3",
  });
  // Adressage « chemin » (endpoint/bucket/clé) : accepté par tous les services compatibles S3.
  const objectUrl = (key: string) =>
    `${trimSlash(settings.endpoint)}/${settings.bucket}/${encodeURI(key)}`;

  async function send(key: string, init: RequestInit): Promise<void> {
    const response = await client.fetch(objectUrl(key), init);
    if (!response.ok && response.status !== 404) {
      throw new Error(`Stockage S3 : ${init.method ?? "GET"} ${key} → ${response.status}`);
    }
  }

  return {
    put: (key, bytes, contentType) =>
      send(key, {
        method: "PUT",
        body: bytes,
        headers: {
          "content-type": contentType,
          "cache-control": "public, max-age=31536000, immutable",
        },
      }),
    remove: (key) => send(key, { method: "DELETE" }),
    urlOf: (key) => `${trimSlash(settings.publicUrl)}/${encodeURI(key)}`,
  };
}
