import { randomUUID } from "node:crypto";
import { logger } from "./logger.ts";

/**
 * Suivi des erreurs (docs/02, « Sentry ou équivalent compatible ») : seules les erreurs
 * inattendues (500) sont envoyées, au format d'enveloppe de Sentry, sans SDK. Rien de personnel
 * ne part : ni corps de requête (PIN, mots de passe), ni cookies, ni en-têtes, ni adresse IP
 * (docs/06) ; seulement le type, le message, la pile d'appels et le chemin de la route.
 */
export type ErrorReporter = (error: Error, context: { path: string }) => void;

let reporter: ErrorReporter = () => {};

/** Erreur inattendue : envoyée au suivi s'il est configuré. */
export function reportError(error: Error, context: { path: string }): void {
  reporter(error, context);
}

/** Pour les tests : remplace l'envoi. */
export function setErrorReporter(next: ErrorReporter): void {
  reporter = next;
}

interface Dsn {
  readonly url: string;
  readonly endpoint: string;
  readonly publicKey: string;
}

/** `https://<clé>@<hôte>/<projet>` → adresse d'envoi des enveloppes. */
export function parseDsn(dsn: string): Dsn {
  const url = new URL(dsn);
  const projectId = url.pathname.split("/").filter(Boolean).at(-1);
  const prefix = url.pathname.slice(0, url.pathname.lastIndexOf("/"));
  if (url.username === "" || projectId === undefined) {
    throw new Error("SENTRY_DSN invalide : https://<clé>@<hôte>/<projet> attendu");
  }
  return {
    url: dsn,
    publicKey: url.username,
    endpoint: `${url.protocol}//${url.host}${prefix}/api/${projectId}/envelope/`,
  };
}

interface Frame {
  readonly function: string;
  readonly filename: string;
  readonly lineno: number;
  readonly colno: number;
  readonly in_app: boolean;
}

const FRAME = /^\s*at (?:(.+?) \()?(.+?):(\d+):(\d+)\)?$/;

/** Pile V8 → cadres Sentry, du plus ancien au plus récent. */
export function stackFrames(stack: string | undefined): Frame[] {
  const frames: Frame[] = [];
  for (const line of (stack ?? "").split("\n")) {
    const match = FRAME.exec(line);
    if (match === null) {
      continue;
    }
    const [, fn, filename = "", lineno = "0", colno = "0"] = match;
    frames.push({
      function: fn ?? "<anonyme>",
      filename,
      lineno: Number(lineno),
      colno: Number(colno),
      in_app: !filename.includes("node_modules") && !filename.startsWith("node:"),
    });
  }
  return frames.reverse();
}

/** Enveloppe Sentry d'un seul évènement d'erreur. */
export function errorEnvelope(
  dsn: Dsn,
  error: Error,
  context: { path: string; environment: string; now: Date },
): string {
  const eventId = randomUUID().replaceAll("-", "");
  const event = {
    event_id: eventId,
    timestamp: context.now.getTime() / 1000,
    platform: "node",
    level: "error",
    environment: context.environment,
    tags: { path: context.path },
    exception: {
      values: [
        {
          type: error.name,
          value: error.message,
          stacktrace: { frames: stackFrames(error.stack) },
        },
      ],
    },
  };
  return [
    JSON.stringify({ event_id: eventId, sent_at: context.now.toISOString(), dsn: dsn.url }),
    JSON.stringify({ type: "event" }),
    JSON.stringify(event),
  ].join("\n");
}

/** Active l'envoi si `SENTRY_DSN` est fourni ; sans DSN, les erreurs restent dans les journaux. */
export function initErrorReporting(
  dsnValue: string | undefined,
  environment: string,
  send: typeof fetch = fetch,
): boolean {
  if (dsnValue === undefined) {
    return false;
  }
  const dsn = parseDsn(dsnValue);
  setErrorReporter((error, { path }) => {
    const body = errorEnvelope(dsn, error, { path, environment, now: new Date() });
    // Sans attendre : une panne du suivi ne doit jamais ralentir ni casser une réponse.
    send(dsn.endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/x-sentry-envelope",
        "x-sentry-auth": `Sentry sentry_version=7, sentry_key=${dsn.publicKey}, sentry_client=cx-api/1.0`,
      },
      body,
      signal: AbortSignal.timeout(5_000),
    }).catch((failure: unknown) => {
      logger.warn({ err: failure }, "Envoi au suivi des erreurs impossible");
    });
  });
  return true;
}
