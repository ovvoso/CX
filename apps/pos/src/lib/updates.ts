import { isTauri } from "@tauri-apps/api/core";
import { relaunch } from "@tauri-apps/plugin-process";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { create } from "zustand";

interface UpdateState {
  /** Nouvelle version publiée et vérifiée (signature), prête à installer. */
  available: Update | null;
  installing: boolean;
  error: string | null;
}

export const useUpdates = create<UpdateState>()(() => ({
  available: null,
  installing: false,
  error: null,
}));

/**
 * Cherche une nouvelle version (application installée sur ordinateur, version publiée).
 * Rien ne s'installe tout seul : la caisse le propose au manager, entre deux ventes.
 * Hors ligne ou sans mise à jour configurée, on réessaie plus tard sans rien afficher.
 */
export async function checkForUpdate(): Promise<void> {
  if (!isTauri()) {
    return;
  }
  try {
    const update = await check();
    useUpdates.setState({ available: update });
  } catch {
    // Pas de réseau, ou version de développement sans mise à jour : rien à signaler.
  }
}

/** Télécharge, vérifie la signature, installe puis redémarre la caisse. */
export async function installUpdate(): Promise<void> {
  const { available } = useUpdates.getState();
  if (available === null) {
    return;
  }
  useUpdates.setState({ installing: true, error: null });
  try {
    await available.downloadAndInstall();
    await relaunch();
  } catch (error) {
    useUpdates.setState({
      installing: false,
      error: `La mise à jour a échoué : ${error instanceof Error ? error.message : String(error)}`,
    });
  }
}

/** Au démarrage, puis toutes les 6 heures. */
export function startUpdateChecks(): () => void {
  void checkForUpdate();
  const timer = setInterval(() => void checkForUpdate(), 6 * 60 * 60 * 1_000);
  return () => clearInterval(timer);
}
