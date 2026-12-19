"use client";

import { type Device, type DevicePlatform, registerDeviceInputSchema } from "@cx/contracts";
import { Alert, Badge, Button, Card, Field, Input } from "@cx/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { Check, Copy, KeyRound } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { errorMessage } from "../../../../lib/api.ts";
import { useDevices, useRegisterDevice, useRevokeDevice } from "../../../../lib/queries.ts";
import { useCurrentRestaurant } from "../../../../lib/restaurant.ts";

const PLATFORMS: Record<DevicePlatform, string> = {
  windows: "PC Windows",
  android: "Tablette Android",
  web: "Navigateur",
};

/** Caisses : enregistrement (jeton montré une seule fois) et révocation d'un poste perdu. */
export default function DevicesPage() {
  const { restaurantId } = useCurrentRestaurant();
  const devices = useDevices(restaurantId);
  const [token, setToken] = useState<{ name: string; value: string } | null>(null);

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-3xl">Caisses</h1>
        <p className="mt-1 text-ink-muted">
          Chaque poste de caisse est enregistré ici, puis reçoit son code une seule fois.
        </p>
      </div>
      {token !== null ? (
        <TokenPanel name={token.name} token={token.value} onDone={() => setToken(null)} />
      ) : null}
      <RegisterForm restaurantId={restaurantId} onRegistered={setToken} />
      <Card className="p-0">
        <h2 className="border-b border-border px-6 py-4 text-lg">Postes enregistrés</h2>
        {devices.error !== null ? (
          <Alert className="m-4">{errorMessage(devices.error)}</Alert>
        ) : null}
        {devices.data?.length === 0 ? (
          <p className="px-6 py-4 text-ink-muted">Aucune caisse pour l'instant.</p>
        ) : null}
        <ul>
          {devices.data?.map((device) => (
            <DeviceRow key={device.id} restaurantId={restaurantId} device={device} />
          ))}
        </ul>
      </Card>
    </div>
  );
}

function RegisterForm({
  restaurantId,
  onRegistered,
}: {
  restaurantId: string;
  onRegistered: (token: { name: string; value: string }) => void;
}) {
  const register = useRegisterDevice(restaurantId);
  const form = useForm({
    resolver: zodResolver(registerDeviceInputSchema),
    defaultValues: { name: "", platform: "windows" as DevicePlatform },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    const result = await register.mutateAsync(values);
    onRegistered({ name: result.device.name, value: result.token });
    form.reset();
  });

  return (
    <Card>
      <form onSubmit={onSubmit} className="flex flex-col gap-4 sm:flex-row sm:items-end" noValidate>
        <div className="flex-1">
          <Field id="device-name" label="Nom du poste" error={errors.name?.message}>
            <Input
              id="device-name"
              placeholder="Caisse comptoir"
              aria-invalid={errors.name !== undefined}
              {...form.register("name")}
            />
          </Field>
        </div>
        <Field id="device-platform" label="Type">
          <select
            id="device-platform"
            className="h-12 rounded-[var(--radius-field)] border border-border bg-surface px-3"
            {...form.register("platform")}
          >
            {Object.entries(PLATFORMS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </Field>
        <Button type="submit" disabled={register.isPending}>
          {register.isPending ? "Enregistrement…" : "Enregistrer"}
        </Button>
      </form>
      {register.error !== null ? (
        <Alert className="mt-4">{errorMessage(register.error)}</Alert>
      ) : null}
    </Card>
  );
}

/** Le jeton n'est jamais réaffiché : on insiste pour qu'il soit saisi sur le poste maintenant. */
function TokenPanel({ name, token, onDone }: { name: string; token: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <Card className="flex flex-col gap-4 border-brand bg-brand-soft">
      <h2 className="flex items-center gap-2 text-lg">
        <KeyRound size={20} aria-hidden="true" className="text-brand" /> Code d'activation de «{" "}
        {name} »
      </h2>
      <p className="text-sm">
        Saisissez ce code sur le poste de caisse. <strong>Il ne sera plus jamais affiché</strong> :
        en cas de perte, révoquez le poste et enregistrez-le à nouveau.
      </p>
      <code className="break-all rounded-[var(--radius-field)] border border-border bg-surface p-3 text-sm">
        {token}
      </code>
      <div className="flex gap-3">
        <Button
          variant="secondary"
          onClick={async () => {
            await navigator.clipboard.writeText(token);
            setCopied(true);
          }}
        >
          {copied ? <Check size={18} aria-hidden="true" /> : <Copy size={18} aria-hidden="true" />}
          {copied ? "Copié" : "Copier le code"}
        </Button>
        <Button onClick={onDone}>J'ai saisi le code</Button>
      </div>
    </Card>
  );
}

function DeviceRow({ restaurantId, device }: { restaurantId: string; device: Device }) {
  const revoke = useRevokeDevice(restaurantId);
  const [confirming, setConfirming] = useState(false);
  const revoked = device.revokedAt !== null;
  return (
    <li className="flex flex-wrap items-center gap-4 border-b border-border px-6 py-4 last:border-b-0">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-background font-semibold tabular-nums">
        {String(device.code).padStart(2, "0")}
      </span>
      <span className="flex-1">
        <span className="block font-semibold">{device.name}</span>
        <span className="text-sm text-ink-muted">{PLATFORMS[device.platform]}</span>
      </span>
      {revoked ? (
        <Badge tone="danger">Révoquée</Badge>
      ) : confirming ? (
        <span className="flex gap-2">
          <Button
            variant="danger"
            size="sm"
            disabled={revoke.isPending}
            onClick={() => revoke.mutate(device.id)}
          >
            Confirmer la révocation
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
            Annuler
          </Button>
        </span>
      ) : (
        <>
          <Badge tone="success">Active</Badge>
          <Button variant="secondary" size="sm" onClick={() => setConfirming(true)}>
            Révoquer
          </Button>
        </>
      )}
      {revoke.error !== null ? (
        <Alert className="w-full">{errorMessage(revoke.error)}</Alert>
      ) : null}
    </li>
  );
}
