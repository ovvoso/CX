import { invoke, isTauri } from "@tauri-apps/api/core";

/**
 * Coffre du jeton d'appareil (docs/06). Dans l'application Tauri, il est confié à la partie
 * native (coffre du système sur Windows, dossier privé de l'application sur Android) ; en mode
 * navigateur (PWA de secours, développement), il reste dans le stockage local du navigateur.
 */
export interface DeviceVault {
  read(): Promise<string | null>;
  write(token: string): Promise<void>;
  clear(): Promise<void>;
}

const KEY = "cx.deviceToken";

export const browserVault: DeviceVault = {
  read: async () => localStorage.getItem(KEY),
  write: async (token) => localStorage.setItem(KEY, token),
  clear: async () => localStorage.removeItem(KEY),
};

export const tauriVault: DeviceVault = {
  read: () => invoke<string | null>("vault_read"),
  write: (token) => invoke("vault_write", { token }),
  clear: () => invoke("vault_clear"),
};

/** Coffre de la plateforme où tourne la caisse. */
export const deviceVault: DeviceVault = isTauri() ? tauriVault : browserVault;

/** Forme du jeton : `cxd.<restaurantId>.<deviceId>.<secret>` (docs/06). */
export function looksLikeDeviceToken(value: string): boolean {
  return /^cxd\.[0-9a-f-]{36}\.[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/.test(value.trim());
}
