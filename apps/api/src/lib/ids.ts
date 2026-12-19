import { v7 } from "uuid";

/** Nouvel identifiant UUIDv7 (ordonné dans le temps). */
export function newId(): string {
  return v7();
}
