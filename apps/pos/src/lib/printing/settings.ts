import { z } from "zod";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * Branchement de l'imprimante (docs/08), réglé sur chaque caisse par un manager :
 * - `none` : pas d'impression ;
 * - `browser` : impression du système (PWA de secours, ou toute imprimante installée) ;
 * - `network` : imprimante thermique en réseau, port TCP 9100 en général ;
 * - `windows` : imprimante installée dans Windows (USB), octets ESC/POS envoyés tels quels.
 */
export const printerConnectionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("none") }),
  z.object({ kind: z.literal("browser") }),
  z.object({
    kind: z.literal("network"),
    host: z.string().trim().min(1).max(253),
    port: z.number().int().min(1).max(65_535),
  }),
  z.object({ kind: z.literal("windows"), name: z.string().trim().min(1).max(256) }),
]);
export type PrinterConnection = z.infer<typeof printerConnectionSchema>;

export const printerSettingsSchema = z.object({
  connection: printerConnectionSchema,
  /** Imprimer aussi le ticket cuisine après chaque vente. */
  kitchenTicket: z.boolean(),
});
export type PrinterSettings = z.infer<typeof printerSettingsSchema>;

export const DEFAULT_PRINTER_SETTINGS: PrinterSettings = {
  connection: { kind: "none" },
  kitchenTicket: false,
};

interface PrinterStore extends PrinterSettings {
  save(settings: PrinterSettings): void;
}

/** Réglages gardés sur la caisse, relus et revalidés à chaque démarrage. */
export const usePrinterSettings = create<PrinterStore>()(
  persist(
    (set) => ({
      ...DEFAULT_PRINTER_SETTINGS,
      save: (settings) => set(printerSettingsSchema.parse(settings)),
    }),
    {
      name: "cx.printer",
      storage: createJSONStorage(() => localStorage),
      partialize: ({ connection, kitchenTicket }) => ({ connection, kitchenTicket }),
      merge: (stored, current) => {
        const parsed = printerSettingsSchema.safeParse(stored);
        return parsed.success ? { ...current, ...parsed.data } : current;
      },
    },
  ),
);
