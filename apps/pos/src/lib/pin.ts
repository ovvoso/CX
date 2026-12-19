import { argon2Verify } from "hash-wasm";

/**
 * Vérifie un PIN avec son hachage Argon2id reçu de l'API (docs/06). Le calcul se fait sur la
 * caisse, ce qui marchera aussi hors ligne (étape 5) ; le PIN ne quitte jamais l'appareil.
 */
export async function verifyPin(pin: string, pinHash: string): Promise<boolean> {
  try {
    return await argon2Verify({ password: pin, hash: pinHash });
  } catch {
    return false;
  }
}
