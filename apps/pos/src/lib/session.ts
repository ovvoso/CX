import type { DeviceStaffMember } from "@cx/contracts";
import { z } from "zod";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { initialLockout, type LockoutState } from "./lockout.ts";

/** Identité de la caisse, gardée pour démarrer même si le serveur ne répond pas. */
export const deviceIdentitySchema = z.object({
  id: z.uuid(),
  restaurantId: z.uuid(),
  code: z.number().int(),
  name: z.string(),
});
export type DeviceIdentity = z.infer<typeof deviceIdentitySchema>;

interface SessionState {
  /** Jeton d'appareil, lu depuis le coffre au démarrage. */
  token: string | null;
  device: DeviceIdentity | null;
  /** Employé connecté par PIN ; `null` = écran de choix de l'employé. */
  staff: DeviceStaffMember | null;
  lockout: LockoutState;
  activate(token: string, device: DeviceIdentity): void;
  deactivate(): void;
  signIn(staff: DeviceStaffMember): void;
  signOut(): void;
  setLockout(lockout: LockoutState): void;
}

/**
 * État de session de la caisse. Seuls l'identité de la caisse et le verrouillage sont gardés
 * d'un lancement à l'autre ; l'employé doit toujours ressaisir son PIN, et le jeton vit dans
 * le coffre (lib/vault.ts).
 */
export const useSession = create<SessionState>()(
  persist(
    (set) => ({
      token: null,
      device: null,
      staff: null,
      lockout: initialLockout,
      activate: (token, device) => set({ token, device, staff: null }),
      deactivate: () => set({ token: null, device: null, staff: null }),
      signIn: (staff) => set({ staff }),
      signOut: () => set({ staff: null }),
      setLockout: (lockout) => set({ lockout }),
    }),
    {
      name: "cx.session",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ device: state.device, lockout: state.lockout }),
    },
  ),
);
