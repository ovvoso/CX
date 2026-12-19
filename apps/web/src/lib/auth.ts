import { z } from "zod";
import { ApiClientError, apiRequest } from "./api.ts";

const sessionSchema = z
  .object({ user: z.object({ id: z.string(), email: z.string(), name: z.string() }) })
  .nullable();
const anySchema = z.unknown();

export const signInSchema = z.object({
  email: z.email("Adresse e-mail invalide"),
  password: z.string().min(1, "Mot de passe requis"),
});

export const signUpSchema = z.object({
  name: z.string().trim().min(2, "Votre nom, au moins 2 caractères"),
  email: z.email("Adresse e-mail invalide"),
  password: z.string().min(10, "Au moins 10 caractères").max(128),
});

export type SignInValues = z.infer<typeof signInSchema>;
export type SignUpValues = z.infer<typeof signUpSchema>;

/** Messages français pour les codes de Better Auth les plus courants. */
const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "E-mail ou mot de passe incorrect.",
  USER_ALREADY_EXISTS: "Un compte existe déjà avec cet e-mail.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "Un compte existe déjà avec cet e-mail.",
  PASSWORD_TOO_SHORT: "Mot de passe trop court (10 caractères minimum).",
};

function translate(error: unknown): never {
  if (error instanceof ApiClientError && MESSAGES[error.code] !== undefined) {
    throw new ApiClientError(error.status, error.code, MESSAGES[error.code] ?? error.message);
  }
  throw error;
}

export async function signIn(values: SignInValues): Promise<void> {
  await apiRequest("/api/auth/sign-in/email", anySchema, { method: "POST", body: values }).catch(
    translate,
  );
}

export async function signUp(values: SignUpValues): Promise<void> {
  await apiRequest("/api/auth/sign-up/email", anySchema, { method: "POST", body: values }).catch(
    translate,
  );
}

export async function signOut(): Promise<void> {
  await apiRequest("/api/auth/sign-out", anySchema, { method: "POST", body: {} });
}

export function getSession() {
  return apiRequest("/api/auth/get-session", sessionSchema);
}
