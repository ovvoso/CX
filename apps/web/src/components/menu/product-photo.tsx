"use client";

import { type MenuProduct, PHOTO_TYPES } from "@cx/contracts";
import { Alert, Button } from "@cx/ui";
import { ImageIcon, Trash2, Upload } from "lucide-react";
import { useId, useRef, useState } from "react";
import { errorMessage } from "../../lib/api.ts";
import { PhotoError, shrinkPhoto } from "../../lib/photo.ts";
import { useRemoveProductPhoto, useSetProductPhoto } from "../../lib/queries.ts";

/** Photo d'un produit : envoyée tout de suite, sans attendre « Enregistrer » (ADR 0009). */
export function ProductPhoto({
  restaurantId,
  product,
}: {
  restaurantId: string;
  product: MenuProduct;
}) {
  const upload = useSetProductPhoto(restaurantId);
  const remove = useRemoveProductPhoto(restaurantId);
  const input = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const [imageUrl, setImageUrl] = useState(product.imageUrl);
  const [failure, setFailure] = useState<string | null>(null);
  const busy = upload.isPending || remove.isPending;

  async function onFile(file: File | undefined) {
    if (file === undefined) {
      return;
    }
    setFailure(null);
    try {
      const photo = await shrinkPhoto(file);
      const saved = await upload.mutateAsync({ id: product.id, photo });
      setImageUrl(saved.imageUrl);
    } catch (error) {
      setFailure(error instanceof PhotoError ? error.message : errorMessage(error));
    } finally {
      if (input.current !== null) {
        input.current.value = "";
      }
    }
  }

  async function onRemove() {
    setFailure(null);
    try {
      await remove.mutateAsync(product.id);
      setImageUrl(null);
    } catch (error) {
      setFailure(errorMessage(error));
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <span className="font-medium">Photo</span>
      <div className="flex flex-wrap items-center gap-4">
        {imageUrl === null ? (
          <span className="flex h-24 w-24 items-center justify-center rounded-[var(--radius-field)] border border-dashed border-border text-ink-muted">
            <ImageIcon size={28} aria-hidden="true" />
          </span>
        ) : (
          // Photo servie par le stockage S3 : pas d'optimisation Next.js à faire, elle est déjà réduite.
          // biome-ignore lint/performance/noImgElement: image déjà réduite, servie par le stockage
          <img
            src={imageUrl}
            alt={product.name}
            className="h-24 w-24 rounded-[var(--radius-field)] border border-border object-cover"
          />
        )}
        <input
          ref={input}
          id={inputId}
          type="file"
          accept={PHOTO_TYPES.join(",")}
          className="sr-only"
          disabled={busy}
          onChange={(event) => void onFile(event.target.files?.[0])}
        />
        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={() => input.current?.click()}
        >
          <Upload size={16} aria-hidden="true" />
          {upload.isPending
            ? "Envoi…"
            : imageUrl === null
              ? "Ajouter une photo"
              : "Changer la photo"}
        </Button>
        {imageUrl !== null ? (
          <Button variant="ghost" size="sm" disabled={busy} onClick={() => void onRemove()}>
            <Trash2 size={16} aria-hidden="true" /> Retirer
          </Button>
        ) : null}
      </div>
      <label htmlFor={inputId} className="sr-only">
        Choisir la photo de {product.name}
      </label>
      {failure !== null ? <Alert>{failure}</Alert> : null}
    </div>
  );
}
