"use client";

import { createStaffInputSchema, pinSchema, type StaffMember, type StaffRole } from "@cx/contracts";
import { Alert, Badge, Button, Card, Field, Input } from "@cx/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { KeyRound, Trash2, UserPlus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { errorMessage } from "../../../../lib/api.ts";
import {
  useCreateStaff,
  useDeleteStaff,
  useResetPin,
  useStaff,
  useUpdateStaff,
} from "../../../../lib/queries.ts";
import { useCurrentRestaurant } from "../../../../lib/restaurant.ts";

const ROLES: Record<StaffRole, string> = {
  cashier: "Caissier",
  manager: "Manager",
  owner: "Propriétaire",
};

const selectClass = "h-12 rounded-[var(--radius-field)] border border-border bg-surface px-3";

/** Personnel : le propriétaire gère, le manager consulte (docs/06, « Autorisations »). */
export default function StaffPage() {
  const { restaurantId, restaurant } = useCurrentRestaurant();
  const staff = useStaff(restaurantId);
  const canManage = restaurant?.role === "owner";

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-3xl">Personnel</h1>
        <p className="mt-1 text-ink-muted">
          Chaque employé se connecte à la caisse avec son PIN. Les managers valident remises,
          remboursements et écarts.
        </p>
      </div>
      {canManage ? (
        <AddStaffForm restaurantId={restaurantId} />
      ) : (
        <Alert tone="info">Seul le propriétaire peut modifier le personnel.</Alert>
      )}
      <Card className="p-0">
        <h2 className="border-b border-border px-6 py-4 text-lg">Équipe</h2>
        {staff.error !== null ? <Alert className="m-4">{errorMessage(staff.error)}</Alert> : null}
        {staff.data?.length === 0 ? (
          <p className="px-6 py-4 text-ink-muted">Aucun employé pour l'instant.</p>
        ) : null}
        <ul>
          {staff.data?.map((member) => (
            <StaffRow
              key={member.id}
              restaurantId={restaurantId}
              member={member}
              canManage={canManage}
            />
          ))}
        </ul>
      </Card>
    </div>
  );
}

function AddStaffForm({ restaurantId }: { restaurantId: string }) {
  const create = useCreateStaff(restaurantId);
  const form = useForm({
    resolver: zodResolver(createStaffInputSchema),
    defaultValues: { fullName: "", role: "cashier" as StaffRole, pin: "" },
  });
  const { errors, isSubmitting } = form.formState;
  const onSubmit = form.handleSubmit(async (values) => {
    try {
      await create.mutateAsync(values);
      form.reset();
    } catch {
      // L'erreur est affichée via create.error.
    }
  });
  return (
    <Card>
      <form
        onSubmit={onSubmit}
        className="grid gap-4 sm:grid-cols-[1fr_10rem_8rem_auto] sm:items-start"
        noValidate
      >
        <Field id="staff-name" label="Nom complet" error={errors.fullName?.message}>
          <Input
            id="staff-name"
            autoComplete="off"
            aria-invalid={errors.fullName !== undefined}
            {...form.register("fullName")}
          />
        </Field>
        <Field id="staff-role" label="Rôle">
          <select id="staff-role" className={selectClass} {...form.register("role")}>
            {Object.entries(ROLES).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Field id="staff-pin" label="PIN" error={errors.pin?.message}>
          <Input
            id="staff-pin"
            type="password"
            inputMode="numeric"
            autoComplete="new-password"
            maxLength={6}
            aria-invalid={errors.pin !== undefined}
            {...form.register("pin")}
          />
        </Field>
        <Button type="submit" className="sm:mt-7" disabled={isSubmitting}>
          <UserPlus size={18} aria-hidden="true" /> Ajouter
        </Button>
      </form>
      {create.error !== null ? <Alert className="mt-4">{errorMessage(create.error)}</Alert> : null}
    </Card>
  );
}

function StaffRow({
  restaurantId,
  member,
  canManage,
}: {
  restaurantId: string;
  member: StaffMember;
  canManage: boolean;
}) {
  const update = useUpdateStaff(restaurantId);
  const remove = useDeleteStaff(restaurantId);
  const [mode, setMode] = useState<"idle" | "pin" | "delete">("idle");
  const failure = update.error ?? remove.error;

  return (
    <li className="flex flex-col gap-3 border-b border-border px-6 py-4 last:border-b-0">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex-1">
          <span className="block font-semibold">{member.fullName}</span>
          {member.isActive ? <Badge tone="success">Actif</Badge> : <Badge>Désactivé</Badge>}
        </span>
        {canManage ? (
          <>
            <label htmlFor={`role-${member.id}`} className="sr-only">
              Rôle de {member.fullName}
            </label>
            <select
              id={`role-${member.id}`}
              className={selectClass}
              value={member.role}
              onChange={(event) =>
                update.mutate({ id: member.id, role: event.target.value as StaffRole })
              }
            >
              {Object.entries(ROLES).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => update.mutate({ id: member.id, isActive: !member.isActive })}
            >
              {member.isActive ? "Désactiver" : "Réactiver"}
            </Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setMode(mode === "pin" ? "idle" : "pin")}
            >
              <KeyRound size={16} aria-hidden="true" /> PIN
            </Button>
            {mode === "delete" ? (
              <>
                <Button variant="danger" size="sm" onClick={() => remove.mutate(member.id)}>
                  Confirmer le retrait
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setMode("idle")}>
                  Annuler
                </Button>
              </>
            ) : (
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Retirer ${member.fullName}`}
                onClick={() => setMode("delete")}
              >
                <Trash2 size={18} aria-hidden="true" />
              </Button>
            )}
          </>
        ) : (
          <Badge tone="info">{ROLES[member.role]}</Badge>
        )}
      </div>
      {mode === "pin" ? (
        <PinForm restaurantId={restaurantId} member={member} onDone={() => setMode("idle")} />
      ) : null}
      {failure !== null ? <Alert>{errorMessage(failure)}</Alert> : null}
    </li>
  );
}

function PinForm({
  restaurantId,
  member,
  onDone,
}: {
  restaurantId: string;
  member: StaffMember;
  onDone: () => void;
}) {
  const reset = useResetPin(restaurantId);
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const id = `pin-${member.id}`;
  return (
    <form
      className="flex flex-wrap items-start gap-3"
      noValidate
      onSubmit={async (event) => {
        event.preventDefault();
        const parsed = pinSchema.safeParse(pin);
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? "PIN invalide");
          return;
        }
        setError(null);
        try {
          await reset.mutateAsync({ id: member.id, pin: parsed.data });
          onDone();
        } catch {
          // L'erreur est affichée via reset.error.
        }
      }}
    >
      <Field id={id} label={`Nouveau PIN de ${member.fullName}`} error={error ?? undefined}>
        <Input
          id={id}
          type="password"
          inputMode="numeric"
          autoComplete="new-password"
          maxLength={6}
          className="w-40"
          value={pin}
          onChange={(event) => setPin(event.target.value)}
        />
      </Field>
      <Button type="submit" size="sm" className="mt-7" disabled={reset.isPending}>
        Enregistrer le PIN
      </Button>
      {reset.error !== null ? <Alert className="w-full">{errorMessage(reset.error)}</Alert> : null}
    </form>
  );
}
