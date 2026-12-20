import { syncPullResultSchema, syncPushResultSchema } from "@cx/contracts";
import { type SyncTransport, TransportError } from "@cx/sync";
import { ApiClientError, posRequest } from "../api.ts";

/** Traduit une erreur d'appel en raison d'échec pour le moteur de synchro. */
function toTransportError(error: unknown): unknown {
  if (!(error instanceof ApiClientError)) {
    return error;
  }
  if (error.status === 0) {
    return new TransportError("offline", error.message);
  }
  if (error.status === 401) {
    return new TransportError("unauthorized", error.message);
  }
  // Toute autre réponse refuse le lot entier : on le garde et on réessaiera plus tard.
  return new TransportError("server", `${error.code} : ${error.message}`);
}

/** Accès au serveur réel, avec le jeton de la caisse. */
export function httpTransport(token: string): SyncTransport {
  return {
    async push(mutations) {
      try {
        return await posRequest(token, "/v1/sync/push", syncPushResultSchema, {
          method: "POST",
          body: { mutations },
        });
      } catch (error) {
        throw toTransportError(error);
      }
    },
    async pull(cursor) {
      const query = cursor === null ? "" : `?cursor=${encodeURIComponent(cursor)}`;
      try {
        return await posRequest(token, `/v1/sync/pull${query}`, syncPullResultSchema);
      } catch (error) {
        throw toTransportError(error);
      }
    },
  };
}
