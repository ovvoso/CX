import type { MenuProduct, ProductOption } from "@cx/contracts";
import { formatGnf, sumAmounts } from "@cx/domain";
import { Button, cn } from "@cx/ui";
import { useState } from "react";
import { formatDelta } from "../lib/format.ts";
import { Dialog } from "./dialog.tsx";

function hint(option: ProductOption): string {
  if (option.minChoices === option.maxChoices) {
    return option.minChoices === 1 ? "1 choix" : `${option.minChoices} choix`;
  }
  return option.minChoices === 0
    ? `jusqu'à ${option.maxChoices}`
    : `${option.minChoices} à ${option.maxChoices} choix`;
}

/** Choix des options d'un produit (« Taille », « Suppléments »…) avant l'ajout au panier. */
export function OptionsDialog({
  product,
  onClose,
  onAdd,
}: {
  product: MenuProduct;
  onClose: () => void;
  onAdd: (choiceIds: string[]) => void;
}) {
  // Option à un seul choix obligatoire : le premier choix est présélectionné.
  const [picked, setPicked] = useState<string[]>(() =>
    product.options.flatMap((option) =>
      option.minChoices === 1 && option.maxChoices === 1 && option.choices[0] !== undefined
        ? [option.choices[0].id]
        : [],
    ),
  );

  function toggle(option: ProductOption, choiceId: string) {
    setPicked((current) => {
      if (current.includes(choiceId)) {
        return current.filter((id) => id !== choiceId);
      }
      const inOption = option.choices.map((choice) => choice.id);
      const mine = current.filter((id) => inOption.includes(id));
      // Option à choix unique : le nouveau choix remplace l'ancien.
      if (option.maxChoices === 1) {
        return [...current.filter((id) => !inOption.includes(id)), choiceId];
      }
      return mine.length >= option.maxChoices ? current : [...current, choiceId];
    });
  }

  const complete = product.options.every((option) => {
    const count = option.choices.filter((choice) => picked.includes(choice.id)).length;
    return count >= option.minChoices && count <= option.maxChoices;
  });
  const unitPrice = sumAmounts([
    product.price,
    ...product.options
      .flatMap((option) => option.choices)
      .filter((choice) => picked.includes(choice.id))
      .map((choice) => choice.priceDelta),
  ]);

  return (
    <Dialog title={product.name} onClose={onClose}>
      {product.options.map((option) => (
        <fieldset key={option.id} className="flex flex-col gap-3">
          <legend className="mb-2 font-semibold">
            {option.name} <span className="font-normal text-ink-muted">· {hint(option)}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {option.choices.map((choice) => {
              const on = picked.includes(choice.id);
              return (
                <button
                  key={choice.id}
                  type="button"
                  aria-pressed={on}
                  className={cn(
                    "flex h-14 min-w-28 flex-col items-center justify-center rounded-[var(--radius-button)] border px-4",
                    on ? "border-brand bg-brand-soft text-brand" : "border-border bg-surface",
                  )}
                  onClick={() => toggle(option, choice.id)}
                >
                  <span className="font-semibold">{choice.name}</span>
                  {choice.priceDelta !== 0 ? (
                    <span className="text-sm tabular-nums">{formatDelta(choice.priceDelta)}</span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
      <Button size="pos" disabled={!complete} onClick={() => onAdd(picked)}>
        Ajouter · {formatGnf(unitPrice)}
      </Button>
    </Dialog>
  );
}
