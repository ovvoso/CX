/**
 * Coffre du jeton d'appareil. Dans l'application Tauri, le jeton ira dans le coffre du système
 * (docs/06) ; en mode navigateur (PWA de secours, développement), il reste dans le stockage
 * local du navigateur.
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

/** Forme du jeton : `cxd.<restaurantId>.<deviceId>.<secret>` (docs/06). */
export function looksLikeDeviceToken(value: string): boolean {
  return /^cxd\.[0-9a-f-]{36}\.[0-9a-f-]{36}\.[A-Za-z0-9_-]{43}$/.test(value.trim());
}
