/** Mise à jour partielle : un champ absent ou `undefined` n'est pas modifié (Drizzle l'ignore). */
export type Patch<T> = { [K in keyof T]?: T[K] | undefined };
