import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

/** Caisse : application monopage, servie à Tauri 2 (Windows, Android) ou en PWA (ADR 0002). */
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Port fixe : Tauri le connaît, et l'API l'autorise dans CORS_ORIGINS en développement.
  server: { port: 5173, strictPort: true },
  preview: { port: 5173, strictPort: true },
  clearScreen: false,
  envPrefix: ["VITE_"],
  build: { target: "es2022", sourcemap: true },
});
