import { describe, expect, it } from "vitest";
import { verifyPin } from "./pin.ts";

// Hachage produit par l'API (@node-rs/argon2, Argon2id, 19 Mio, 2 itérations) pour le PIN « 4826 ».
const HASH =
  "$argon2id$v=19$m=19456,t=2,p=1$LcXC8MDGrmfixpG4+rjEBQ$WHFI+qYmsHVRzhwfnrOqI/20KKQKDxZp+Z7v1YLCnQw";

describe("verifyPin", () => {
  it("accepte le bon PIN et refuse les autres", async () => {
    expect(await verifyPin("4826", HASH)).toBe(true);
    expect(await verifyPin("4827", HASH)).toBe(false);
  });

  it("refuse un hachage illisible sans lever d'erreur", async () => {
    expect(await verifyPin("4826", "pas-un-hachage")).toBe(false);
  });
});
