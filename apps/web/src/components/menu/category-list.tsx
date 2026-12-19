"use client";

import { type Category, createCategoryInputSchema } from "@cx/contracts";
import { Alert, Badge, Button, cn, Input } from "@cx/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, Plus, Trash2 } from "lucide-react";
import { useForm } from "react-hook-form";
import { errorMessage } from "../../lib/api.ts";
import { useCreateCategory, useDeleteCategory, useUpdateCategory } from "../../lib/queries.ts";

interface Props {
  readonly restaurantId: string;
  readonly categories: readonly Category[];
  readonly counts: ReadonlyMap<string, number>;
  readonly selectedId: string | null;
  readonly onSelect: (id: string) => void;
}

/** Colonne des catégories : choisir, ajouter, masquer à la caisse, supprimer (si vide). */
export function CategoryList({ restaurantId, categories, counts, selectedId, onSelect }: Props) {
  const create = useCreateCategory(restaurantId);
  const update = useUpdateCategory(restaurantId);
  const remove = useDeleteCategory(restaurantId);
  const form = useForm({
    resolver: zodResolver(createCategoryInputSchema),
    defaultValues: { name: "" },
  });

  const onSubmit = form.handleSubmit(async (values) => {
    const category = await create.mutateAsync(values);
    form.reset();
    onSelect(category.id);
  });

  const failure = create.error ?? update.error ?? remove.error;

  return (
    <section aria-labelledby="categories-title" className="flex flex-col gap-3">
      <h2 id="categories-title" className="text-lg">
        Catégories
      </h2>
      <ul className="flex flex-col gap-1">
        {categories.map((category) => {
          const selected = category.id === selectedId;
          return (
            <li key={category.id} className="group flex items-center gap-1">
              <button
                type="button"
                onClick={() => onSelect(category.id)}
                aria-current={selected ? "true" : undefined}
                className={cn(
                  "flex h-12 flex-1 items-center gap-2 rounded-[var(--radius-button)] px-3 text-left font-medium",
                  selected ? "bg-brand-soft text-brand" : "hover:bg-surface",
                  !category.isActive && "text-ink-muted",
                )}
              >
                <span className="flex-1 truncate">{category.name}</span>
                {!category.isActive ? <Badge>masquée</Badge> : null}
                <span className="text-sm tabular-nums text-ink-muted">
                  {counts.get(category.id) ?? 0}
                </span>
              </button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={
                  category.isActive
                    ? `Masquer « ${category.name} » à la caisse`
                    : `Afficher « ${category.name} » à la caisse`
                }
                onClick={() => update.mutate({ id: category.id, isActive: !category.isActive })}
              >
                {category.isActive ? (
                  <Eye size={18} aria-hidden="true" />
                ) : (
                  <EyeOff size={18} aria-hidden="true" />
                )}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Supprimer « ${category.name} »`}
                disabled={(counts.get(category.id) ?? 0) > 0}
                title={
                  (counts.get(category.id) ?? 0) > 0 ? "Videz d'abord la catégorie" : undefined
                }
                onClick={() => remove.mutate(category.id)}
              >
                <Trash2 size={18} aria-hidden="true" />
              </Button>
            </li>
          );
        })}
      </ul>
      <form onSubmit={onSubmit} className="flex gap-2" noValidate>
        <label htmlFor="new-category" className="sr-only">
          Nouvelle catégorie
        </label>
        <Input id="new-category" placeholder="Nouvelle catégorie" {...form.register("name")} />
        <Button
          type="submit"
          variant="secondary"
          aria-label="Ajouter la catégorie"
          disabled={create.isPending}
        >
          <Plus size={18} aria-hidden="true" />
        </Button>
      </form>
      {form.formState.errors.name !== undefined ? (
        <p role="alert" className="text-sm text-danger">
          Donnez un nom à la catégorie.
        </p>
      ) : null}
      {failure !== null ? <Alert>{errorMessage(failure)}</Alert> : null}
    </section>
  );
}
