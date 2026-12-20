# 13 — Feuille de route du MVP

Chaque étape se termine par une PR fusionnée et une démonstration. On ne passe à l'étape suivante que lorsque la précédente est validée.

```mermaid
flowchart LR
  E0["0 · Socle<br/>monorepo, outillage, CI"] --> E1["1 · Domaine<br/>règles d'argent + tests"]
  E1 --> E2["2 · Base et API<br/>schéma, RLS, auth"]
  E2 --> E3["3 · Back-office<br/>menu, personnel"]
  E2 --> E4["4 · Caisse en ligne<br/>vente, encaissement"]
  E4 --> E5["5 · Hors ligne<br/>SQLite, outbox, synchro"]
  E5 --> E6["6 · Impression<br/>tickets 80 mm, tiroir"]
  E3 & E6 --> E7["7 · Clôture et rapports"]
  E7 --> E8["8 · Pilote<br/>installation au restaurant"]
```

| Étape | Contenu | Livrable vérifiable |
|---|---|---|
| **0 · Socle** ✅ terminé (PR 1) | pnpm + Turborepo, TypeScript strict, Biome, dependency-cruiser, Vitest, CI GitHub Actions, paquets vides | `pnpm check` vert en CI |
| **1 · Domaine** ✅ terminé (PR 2) | `packages/contracts` et `packages/domain` : produits, options, panier, totaux, paiements, rendu, clôture | Tests unitaires ≥ 95 % de couverture |
| **2 · Base et API** ✅ terminé (PR 3 à 6) | Schéma Drizzle, migrations, RLS, Better Auth, modules `menu`, `staff`, `devices`, `orders`, `payments` | Contrat OpenAPI publié ; tests d'isolation RLS |
| **3 · Back-office** ✅ terminé (PR 8 à 11 : connexion et caisses, menu, personnel, photos des produits) | Next.js : connexion, gestion du menu avec photos, personnel et PIN, enregistrement des caisses | Un manager crée le menu complet du restaurant pilote |
| **4 · Caisse en ligne** ✅ terminé (PR 12 à 17 : activation et PIN, vente et encaissement, application Windows, mode démo, Android) | Tauri + React : PIN, prise de commande, encaissement espèces / Orange Money / MTN MoMo | Une vente complète en moins de 15 s : mesuré le 20/12/2026 en comptant 1 s par appui, vente simple 4 appuis en 3,1 s, burger avec option et boisson payés en espèces avec rendu 8 appuis en 8,2 s |
| **5 · Hors ligne** ✅ terminé (PR 19 à 21 : serveur de synchro, journal local et moteur, caisse branchée sur le journal) | SQLite local, outbox, `/sync/push` et `/sync/pull`, indicateur de synchro | Journée simulée sans réseau, zéro perte, zéro doublon : test automatique de 40 ventes hors ligne (paiements mixtes, annulations, rendu) puis envoi, et essai le 20/12/2026 avec la vraie API, réseau coupé dans le navigateur : 6 ventes et 13 actions arrivées une fois chacune, numéros 04-0001 à 04-0006 sans trou |
| **6 · Impression** ✅ code terminé (PR 22 et 23 : mise en page des tickets et ESC/POS, pilotes réseau et USB Windows, file d'impression, réglages). Essai sur de vraies imprimantes à faire avant le pilote (aucune imprimante disponible le 20/12/2026) | `packages/printing`, pilotes ESC/POS Windows et Android, file d'impression | Tickets imprimés sur 2 modèles d'imprimantes |
| **7 · Clôture et rapports** ✅ terminé (PR 24 : clôture sur la caisse, ventes du jour et réimpression ; PR 25 : rapport du jour au back-office) | Sessions de caisse, écarts, rapports du jour | Clôture validée et rapport du jour exact : test automatique d'une journée (remise, paiement mixte, annulation, vente de la veille, manque de caisse validé par un manager) qui retrouve chaque montant attendu, et parcours complet vérifié en mode démo et sur le back-office le 20/12/2026 |
| **8 · Pilote** (en cours : 8a guides de formation, liste de mise en service, réglages du restaurant ; hébergement choisi le 20/12/2026 : plateformes gérées en Europe) | Builds signés, installation, formation, suivi des erreurs | Le restaurant pilote vend une semaine avec CX |

---
_Dernière révision : 20/12/2026_
