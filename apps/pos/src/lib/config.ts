import { z } from "zod";

/** Adresse de l'API, fixée à la construction (`VITE_API_URL`), validée au démarrage (docs/03). */
export const API_URL = z
  .url()
  .default("http://localhost:3000")
  .parse(import.meta.env.VITE_API_URL || undefined)
  .replace(/\/+$/, "");
