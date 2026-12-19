/** Erreur renvoyée par l'API, avec son code stable (docs/03, « Erreurs »). */
export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

export const OFFLINE_MESSAGE = "Le serveur ne répond pas. Vérifiez la connexion internet.";
