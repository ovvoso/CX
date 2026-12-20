# Image de production de l'API (docs/01, « Architecture de déploiement », ADR 0011).
# Construite depuis la racine du dépôt : docker build -f apps/api/Dockerfile .
#
# Le dépôt garde sa forme de monorepo : Node exécute les sources TypeScript des paquets
# (`@cx/db`, `@cx/domain`…) par leur vrai chemin, hors de node_modules, comme en développement.
FROM node:26-slim
# Node 26 ne fournit plus corepack : pnpm à la version de `packageManager`.
RUN npm install --global pnpm@12.30.1
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile --prod --filter @cx/api... \
  && pnpm store prune
ENV NODE_ENV=production
USER node
WORKDIR /repo/apps/api
EXPOSE 3000
# Avant chaque déploiement (commande de pré-déploiement de l'hébergeur) :
#   node ../../packages/db/src/scripts/migrate.ts
CMD ["node", "src/server.ts"]
