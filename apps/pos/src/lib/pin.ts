import { argon2Verify } from "hash-wasm";

/** Le PIN n'a pas pu être vérifié (hachage illisible, calcul bloqué) : ce n'est pas un échec. */
export class PinCheckError extends Error {
  constructor(cause: unknown) {
    super("Vérification du PIN impossible sur cette caisse", { cause });
    this.name = "PinCheckError";
  }
}

/**
 * Vérifie un PIN avec son hachage Argon2id reçu de l'API (docs/06). Le calcul se fait sur la
 * caisse, ce qui marchera aussi hors ligne (étape 5) ; le PIN ne quitte jamais l'appareil.
 * Une panne de vérification lève `PinCheckError` au lieu de compter comme un PIN faux : elle ne
 * doit pas rapprocher l'employé du blocage.
 */
export async function verifyPin(pin: string, pinHash: string): Promise<boolean> {
  try {
    return await argon2Verify({ password: pin, hash: pinHash });
  } catch (error) {
    throw new PinCheckError(error);
  }
}
