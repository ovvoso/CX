import type { NextConfig } from "next";

/*
 * Le navigateur ne parle qu'au site : /api/auth/* (Better Auth) et /v1/* (API) sont relayés
 * vers l'API. Les cookies de session restent donc sur le domaine du site, sans CORS côté
 * navigateur (docs/01, « Les trois applications »).
 */
const apiUrl = process.env.API_URL ?? "http://localhost:3000";

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  transpilePackages: ["@cx/ui", "@cx/contracts"],
  // Les types sont vérifiés par `pnpm typecheck` (TypeScript 7) en CI, pas par `next build`.
  typescript: { ignoreBuildErrors: true },
  async rewrites() {
    return [
      { source: "/api/auth/:path*", destination: `${apiUrl}/api/auth/:path*` },
      { source: "/v1/:path*", destination: `${apiUrl}/v1/:path*` },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};

export default config;
