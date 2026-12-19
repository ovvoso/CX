import { hash, verify } from "@node-rs/argon2";

/**
 * Hachage Argon2id des mots de passe et des PIN (docs/06).
 * Paramètres recommandés par l'OWASP : 19 Mio de mémoire, 2 itérations.
 */
const OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export function hashSecret(secret: string): Promise<string> {
  return hash(secret, OPTIONS);
}

export async function verifySecret(hashed: string, secret: string): Promise<boolean> {
  try {
    return await verify(hashed, secret);
  } catch {
    return false;
  }
}
