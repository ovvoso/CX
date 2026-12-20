"use client";

import { type ReceiptHeader, updateRestaurantInputSchema } from "@cx/contracts";
import { Alert, Button, Card, Field, Input } from "@cx/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { errorMessage } from "../../../../lib/api.ts";
import { useRestaurantSettings, useUpdateRestaurantSettings } from "../../../../lib/queries.ts";
import { useCurrentRestaurant } from "../../../../lib/restaurant.ts";

/**
 * Réglages : nom et coordonnées imprimés en tête des tickets (docs/08). Le propriétaire modifie,
 * le manager consulte. La caisse reçoit les changements à sa prochaine synchronisation.
 */
export default function SettingsPage() {
  const { restaurantId, restaurant } = useCurrentRestaurant();
  const settings = useRestaurantSettings(restaurantId);
  const canEdit = restaurant?.role === "owner";

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div>
        <h1 className="text-3xl">Réglages</h1>
        <p className="mt-1 text-ink-muted">
          Ces informations sont imprimées en haut et en bas des tickets clients.
        </p>
      </div>
      {!canEdit ? (
        <Alert tone="info">Seul le propriétaire peut modifier ces réglages.</Alert>
      ) : null}
      {settings.error !== null ? <Alert>{errorMessage(settings.error)}</Alert> : null}
      {settings.data !== undefined ? (
        <SettingsForm restaurantId={restaurantId} initial={settings.data} canEdit={canEdit} />
      ) : null}
    </div>
  );
}

function SettingsForm({
  restaurantId,
  initial,
  canEdit,
}: {
  restaurantId: string;
  initial: ReceiptHeader;
  canEdit: boolean;
}) {
  const update = useUpdateRestaurantSettings(restaurantId);
  const [saved, setSaved] = useState(false);
  const form = useForm({
    resolver: zodResolver(updateRestaurantInputSchema),
    defaultValues: {
      name: initial.name,
      address: initial.address ?? "",
      phone: initial.phone ?? "",
      receiptFooter: initial.receiptFooter ?? "",
    },
  });
  const { errors, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setSaved(false);
    const stored = await update.mutateAsync(values);
    form.reset({
      name: stored.name,
      address: stored.address ?? "",
      phone: stored.phone ?? "",
      receiptFooter: stored.receiptFooter ?? "",
    });
    setSaved(true);
  });

  return (
    <Card>
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <fieldset disabled={!canEdit} className="flex flex-col gap-4">
          <Field id="restaurant-name" label="Nom du restaurant" error={errors.name?.message}>
            <Input id="restaurant-name" autoComplete="organization" {...form.register("name")} />
          </Field>
          <Field
            id="restaurant-address"
            label="Adresse"
            hint="Facultatif. Exemple : Kaloum, avenue de la République, Conakry"
            error={errors.address?.message}
          >
            <Input id="restaurant-address" {...form.register("address")} />
          </Field>
          <Field
            id="restaurant-phone"
            label="Téléphone"
            hint="Facultatif"
            error={errors.phone?.message}
          >
            <Input
              id="restaurant-phone"
              type="tel"
              autoComplete="tel"
              {...form.register("phone")}
            />
          </Field>
          <Field
            id="receipt-footer"
            label="Message en bas du ticket"
            hint="Facultatif. Sans message, le ticket affiche « Merci de votre visite ! »"
            error={errors.receiptFooter?.message}
          >
            <Input id="receipt-footer" {...form.register("receiptFooter")} />
          </Field>
        </fieldset>
        {update.error !== null ? <Alert>{errorMessage(update.error)}</Alert> : null}
        {saved && !isDirty ? (
          <Alert tone="success">
            Enregistré. Les caisses imprimeront ces informations après leur prochaine
            synchronisation.
          </Alert>
        ) : null}
        {canEdit ? (
          <Button type="submit" className="self-start" disabled={update.isPending || !isDirty}>
            {update.isPending ? "Enregistrement…" : "Enregistrer"}
          </Button>
        ) : null}
      </form>
    </Card>
  );
}
