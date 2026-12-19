import type { Database } from "@cx/db";
import type { Auth } from "./auth/better-auth.ts";
import type { PhotoStorage } from "./lib/photo-storage.ts";

export type MemberRole = "owner" | "manager";

/** Variables posées par les middlewares d'authentification sur chaque requête. */
export interface AppEnv {
  Variables: {
    user: { readonly id: string; readonly email: string; readonly name: string } | null;
    member: { readonly restaurantId: string; readonly role: MemberRole };
    device: {
      readonly id: string;
      readonly restaurantId: string;
      readonly code: number;
      readonly name: string;
    };
  };
}

/** Dépendances injectées dans l'application (facilite les tests). */
export interface AppDeps {
  readonly db: Database;
  readonly auth: Auth;
  readonly corsOrigins: readonly string[];
  /** `null` : stockage des photos non configuré (les envois répondent 503). */
  readonly photos: PhotoStorage | null;
}
