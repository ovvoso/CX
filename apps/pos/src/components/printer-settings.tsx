import { Alert, Button, cn, Field, Input } from "@cx/ui";
import { isTauri } from "@tauri-apps/api/core";
import { useEffect, useState } from "react";
import { listWindowsPrinters, printErrorMessage } from "../lib/printing/drivers.ts";
import { printTestTicket } from "../lib/printing/queue.ts";
import {
  type PrinterConnection,
  printerSettingsSchema,
  usePrinterSettings,
} from "../lib/printing/settings.ts";
import { Dialog } from "./dialog.tsx";

type Kind = PrinterConnection["kind"];

const KINDS: { kind: Kind; label: string; hint: string; native: boolean }[] = [
  { kind: "none", label: "Aucune", hint: "Pas de ticket imprimé.", native: false },
  {
    kind: "network",
    label: "Réseau",
    hint: "Imprimante thermique branchée en Ethernet ou Wi-Fi (adresse IP).",
    native: true,
  },
  {
    kind: "windows",
    label: "USB (Windows)",
    hint: "Imprimante thermique installée dans Windows.",
    native: true,
  },
  {
    kind: "browser",
    label: "Impression du système",
    hint: "Fenêtre d'impression habituelle : dépannage, ou imprimante non thermique.",
    native: false,
  },
];

/** Réglages de l'imprimante de cette caisse, avec un ticket d'essai (docs/08). */
export function PrinterSettingsDialog({ onClose }: { onClose: () => void }) {
  const settings = usePrinterSettings();
  const native = isTauri();
  const [kind, setKind] = useState<Kind>(settings.connection.kind);
  const [host, setHost] = useState(
    settings.connection.kind === "network" ? settings.connection.host : "",
  );
  const [port, setPort] = useState(
    String(settings.connection.kind === "network" ? settings.connection.port : 9100),
  );
  const [name, setName] = useState(
    settings.connection.kind === "windows" ? settings.connection.name : "",
  );
  const [kitchen, setKitchen] = useState(settings.kitchenTicket);
  const [printers, setPrinters] = useState<string[]>([]);
  const [message, setMessage] = useState<{ tone: "info" | "danger"; text: string } | null>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    if (kind === "windows") {
      listWindowsPrinters()
        .then(setPrinters)
        .catch(() => setPrinters([]));
    }
  }, [kind]);

  function connection(): PrinterConnection {
    switch (kind) {
      case "network":
        return { kind, host: host.trim(), port: Number(port) };
      case "windows":
        return { kind, name };
      default:
        return { kind };
    }
  }

  /** Enregistre ; renvoie faux si le réglage est incomplet. */
  function save(): boolean {
    const parsed = printerSettingsSchema.safeParse({
      connection: connection(),
      kitchenTicket: kitchen,
    });
    if (!parsed.success) {
      setMessage({
        tone: "danger",
        text:
          kind === "network"
            ? "Saisissez l'adresse IP de l'imprimante et son port (9100 en général)."
            : "Choisissez l'imprimante dans la liste.",
      });
      return false;
    }
    settings.save(parsed.data);
    return true;
  }

  async function test() {
    if (!save()) {
      return;
    }
    setTesting(true);
    setMessage(null);
    try {
      await printTestTicket();
      setMessage({ tone: "info", text: "Ticket d'essai envoyé. Vérifiez qu'il est bien sorti." });
    } catch (error) {
      setMessage({ tone: "danger", text: printErrorMessage(error) });
    } finally {
      setTesting(false);
    }
  }

  return (
    <Dialog title="Imprimante de cette caisse" onClose={onClose} wide>
      <fieldset className="grid grid-cols-2 gap-2" aria-label="Branchement">
        {KINDS.filter((option) => native || !option.native || option.kind === kind).map(
          (option) => (
            <button
              key={option.kind}
              type="button"
              aria-pressed={kind === option.kind}
              className={cn(
                "flex flex-col items-start gap-1 rounded-[var(--radius-button)] border p-3 text-left",
                kind === option.kind ? "border-brand bg-brand-soft" : "border-border bg-surface",
              )}
              onClick={() => {
                setKind(option.kind);
                setMessage(null);
              }}
            >
              <span className="font-semibold">{option.label}</span>
              <span className="text-sm text-ink-muted">{option.hint}</span>
            </button>
          ),
        )}
      </fieldset>
      {!native ? (
        <Alert tone="info">
          Les imprimantes réseau et USB se commandent depuis l'application installée.
        </Alert>
      ) : null}
      {kind === "network" ? (
        <div className="grid grid-cols-[1fr_8rem] gap-3">
          <Field id="printer-host" label="Adresse IP" hint="Imprimée sur le ticket d'auto-test">
            <Input
              id="printer-host"
              inputMode="decimal"
              autoComplete="off"
              placeholder="192.168.1.100"
              value={host}
              onChange={(event) => setHost(event.target.value)}
            />
          </Field>
          <Field id="printer-port" label="Port">
            <Input
              id="printer-port"
              inputMode="numeric"
              autoComplete="off"
              value={port}
              onChange={(event) => setPort(event.target.value.replace(/\D/g, ""))}
            />
          </Field>
        </div>
      ) : null}
      {kind === "windows" ? (
        <Field
          id="printer-name"
          label="Imprimante"
          hint={printers.length === 0 ? "Aucune imprimante installée dans Windows." : undefined}
        >
          <select
            id="printer-name"
            className="h-12 rounded-[var(--radius-field)] border border-border bg-surface px-3"
            value={name}
            onChange={(event) => setName(event.target.value)}
          >
            <option value="">Choisir…</option>
            {printers.map((printer) => (
              <option key={printer} value={printer}>
                {printer}
              </option>
            ))}
          </select>
        </Field>
      ) : null}
      {kind !== "none" ? (
        <label className="flex items-center gap-3">
          <input
            type="checkbox"
            className="size-5"
            checked={kitchen}
            onChange={(event) => setKitchen(event.target.checked)}
          />
          Imprimer aussi le ticket cuisine après chaque vente
        </label>
      ) : null}
      {message !== null ? <Alert tone={message.tone}>{message.text}</Alert> : null}
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="secondary"
          size="pos"
          disabled={kind === "none" || testing}
          onClick={() => void test()}
        >
          {testing ? "Impression…" : "Ticket d'essai"}
        </Button>
        <Button
          size="pos"
          onClick={() => {
            if (save()) {
              onClose();
            }
          }}
        >
          Enregistrer
        </Button>
      </div>
    </Dialog>
  );
}
