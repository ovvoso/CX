import pino from "pino";

/** Journal JSON structuré. Ne jamais y écrire de mot de passe, PIN, jeton ni donnée personnelle. */
export const logger = pino({
  level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === "test" ? "silent" : "info"),
  redact: ["req.headers.authorization", "req.headers.cookie", "*.password", "*.pin", "*.token"],
});
