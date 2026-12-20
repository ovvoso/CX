import { encodeEscPos, type Ticket } from "@cx/printing";
import { invoke, isTauri } from "@tauri-apps/api/core";
import { printInBrowser } from "./browser-print.ts";
import type { PrinterConnection } from "./settings.ts";

/** Pilote selon le branchement choisi : la partie native envoie les octets ESC/POS. */
export async function sendTicket(ticket: Ticket, connection: PrinterConnection): Promise<void> {
  switch (connection.kind) {
    case "none":
      return;
    case "browser":
      return printInBrowser(ticket);
    case "network":
    case "windows": {
      if (!isTauri()) {
        throw new Error(
          "Cette imprimante se commande depuis l'application installée. Ici, choisissez l'impression du système.",
        );
      }
      const data = Array.from(encodeEscPos(ticket));
      return connection.kind === "network"
        ? invoke("printer_send_network", { host: connection.host, port: connection.port, data })
        : invoke("printer_send_windows", { name: connection.name, data });
    }
  }
}

/** Imprimantes installées dans Windows ; vide ailleurs. */
export async function listWindowsPrinters(): Promise<string[]> {
  return isTauri() ? invoke<string[]>("printer_list_windows") : [];
}

/** Message lisible d'un échec d'impression (la partie native renvoie un texte). */
export function printErrorMessage(error: unknown): string {
  if (typeof error === "string") {
    return error;
  }
  return error instanceof Error ? error.message : "Impression impossible";
}
