"use client";

import {
  type Category,
  type CreateProductInput,
  createProductInputSchema,
  type MenuProduct,
} from "@cx/contracts";
import { Alert, Button, Card, Field, Input } from "@cx/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { Plus, Trash2, X } from "lucide-react";
import {
  type Control,
  type FieldErrors,
  type UseFormRegister,
  useFieldArray,
  useForm,
} from "react-hook-form";
import { errorMessage } from "../../lib/api.ts";
import { useSaveProduct } from "../../lib/queries.ts";
import { ProductPhoto } from "./product-photo.tsx";

interface Props {
  readonly restaurantId: string;
  readonly categories: readonly Category[];
  readonly categoryId: string;
  readonly product: MenuProduct | null;
  readonly onClose: () => void;
}

function toValues(product: MenuProduct | null, categoryId: string): CreateProductInput {
  return {
    categoryId: product?.categoryId ?? categoryId,
    name: product?.name ?? "",
    price: product?.price ?? 0,
    isAvailable: product?.isAvailable ?? true,
    options: (product?.options ?? []).map((option) => ({
      name: option.name,
      minChoices: option.minChoices,
      maxChoices: option.maxChoices,
      choices: option.choices.map((choice) => ({
        name: choice.name,
        priceDelta: choice.priceDelta,
      })),
    })),
  };
}

/** Création ou modification d'un produit et de ses options (« Taille », « Suppléments »…). */
export function ProductForm({ restaurantId, categories, categoryId, product, onClose }: Props) {
  const save = useSaveProduct(restaurantId);
  const form = useForm<CreateProductInput>({
    resolver: zodResolver(createProductInputSchema),
    defaultValues: toValues(product, categoryId),
  });
  const options = useFieldArray({ control: form.control, name: "options" });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (input) => {
    await save.mutateAsync({ id: product?.id ?? null, input });
    onClose();
  });

  return (
    <Card>
      <form onSubmit={onSubmit} className="flex flex-col gap-5" noValidate>
        <div className="flex items-center justify-between">
          <h2 className="text-xl">
            {product === null ? "Nouveau produit" : `Modifier « ${product.name} »`}
          </h2>
          <Button variant="ghost" size="sm" aria-label="Fermer" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id="product-name" label="Nom" error={errors.name?.message}>
            <Input
              id="product-name"
              aria-invalid={errors.name !== undefined}
              {...form.register("name")}
            />
          </Field>
          <Field
            id="product-price"
            label="Prix (GNF)"
            error={errors.price && "Prix entier, 0 ou plus"}
          >
            <Input
              id="product-price"
              type="number"
              inputMode="numeric"
              min={0}
              step={500}
              className="tabular-nums"
              aria-invalid={errors.price !== undefined}
              {...form.register("price", { valueAsNumber: true })}
            />
          </Field>
          <Field id="product-category" label="Catégorie">
            <select
              id="product-category"
              className="h-12 rounded-[var(--radius-field)] border border-border bg-surface px-3"
              {...form.register("categoryId")}
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </Field>
          <label className="flex items-center gap-3 self-end pb-3">
            <input
              type="checkbox"
              className="h-5 w-5 accent-brand"
              {...form.register("isAvailable")}
            />
            Disponible à la caisse
          </label>
        </div>

        {product === null ? (
          <p className="text-sm text-ink-muted">
            La photo s'ajoute une fois le produit enregistré.
          </p>
        ) : (
          <ProductPhoto restaurantId={restaurantId} product={product} />
        )}

        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 font-display text-lg font-semibold">Options</legend>
          {options.fields.length === 0 ? (
            <p className="text-sm text-ink-muted">
              Aucune option. Exemple : « Taille » (Normal, Grand +5 000).
            </p>
          ) : null}
          {options.fields.map((field, index) => (
            <OptionEditor
              key={field.id}
              index={index}
              control={form.control}
              register={form.register}
              errors={errors}
              onRemove={() => options.remove(index)}
            />
          ))}
          <Button
            variant="secondary"
            size="sm"
            className="self-start"
            onClick={() =>
              options.append({
                name: "",
                minChoices: 0,
                maxChoices: 1,
                choices: [{ name: "", priceDelta: 0 }],
              })
            }
          >
            <Plus size={18} aria-hidden="true" /> Ajouter une option
          </Button>
        </fieldset>

        {save.error !== null ? <Alert>{errorMessage(save.error)}</Alert> : null}
        <div className="flex gap-3">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? "Enregistrement…" : "Enregistrer"}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Annuler
          </Button>
        </div>
      </form>
    </Card>
  );
}

function OptionEditor({
  index,
  control,
  register,
  errors,
  onRemove,
}: {
  index: number;
  control: Control<CreateProductInput>;
  register: UseFormRegister<CreateProductInput>;
  errors: FieldErrors<CreateProductInput>;
  onRemove: () => void;
}) {
  const choices = useFieldArray({ control, name: `options.${index}.choices` });
  const error = errors.options?.[index];
  const message =
    error?.root?.message ??
    error?.message ??
    (error?.name !== undefined ? "Nom de l'option requis" : undefined);
  const prefix = `option-${index}`;
  return (
    <div className="flex flex-col gap-3 rounded-[var(--radius-field)] border border-border p-4">
      <div className="grid gap-3 sm:grid-cols-[1fr_8rem_8rem_auto] sm:items-end">
        <Field id={`${prefix}-name`} label="Option">
          <Input
            id={`${prefix}-name`}
            placeholder="Taille"
            {...register(`options.${index}.name`)}
          />
        </Field>
        <Field id={`${prefix}-min`} label="Choix minimum">
          <Input
            id={`${prefix}-min`}
            type="number"
            min={0}
            {...register(`options.${index}.minChoices`, { valueAsNumber: true })}
          />
        </Field>
        <Field id={`${prefix}-max`} label="Choix maximum">
          <Input
            id={`${prefix}-max`}
            type="number"
            min={1}
            {...register(`options.${index}.maxChoices`, { valueAsNumber: true })}
          />
        </Field>
        <Button variant="ghost" aria-label="Retirer l'option" onClick={onRemove}>
          <Trash2 size={18} aria-hidden="true" />
        </Button>
      </div>
      <ul className="flex flex-col gap-2">
        {choices.fields.map((field, choice) => (
          <li key={field.id} className="flex items-center gap-2">
            <label htmlFor={`${prefix}-choice-${choice}`} className="sr-only">
              Choix {choice + 1}
            </label>
            <Input
              id={`${prefix}-choice-${choice}`}
              placeholder="Grand"
              {...register(`options.${index}.choices.${choice}.name`)}
            />
            <label htmlFor={`${prefix}-delta-${choice}`} className="sr-only">
              Supplément du choix {choice + 1} (GNF)
            </label>
            <Input
              id={`${prefix}-delta-${choice}`}
              type="number"
              step={500}
              className="w-40 tabular-nums"
              {...register(`options.${index}.choices.${choice}.priceDelta`, {
                valueAsNumber: true,
              })}
            />
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Retirer le choix ${choice + 1}`}
              disabled={choices.fields.length === 1}
              onClick={() => choices.remove(choice)}
            >
              <X size={18} aria-hidden="true" />
            </Button>
          </li>
        ))}
      </ul>
      <Button
        variant="ghost"
        size="sm"
        className="self-start"
        onClick={() => choices.append({ name: "", priceDelta: 0 })}
      >
        <Plus size={18} aria-hidden="true" /> Ajouter un choix
      </Button>
      {message !== undefined ? (
        <p role="alert" className="text-sm text-danger">
          {message}
        </p>
      ) : null}
    </div>
  );
}
