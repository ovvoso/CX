# 0002 — Caisse en React + Vite emballée par Tauri 2

- **Statut** : accepté
- **Date** : 19/12/2026

## Contexte
La caisse doit fonctionner hors ligne, sur PC Windows et sur tablette Android, imprimer en ESC/POS et rester rapide sur du matériel modeste. Le rendu serveur n'apporte rien à la caisse.

## Décision
Application monopage React + Vite dans `apps/pos`, emballée par Tauri 2 pour Windows et Android ; servie aussi en PWA en secours. Next.js est réservé au site, au back-office et au super-admin.

## Alternatives écartées
- Caisse dans Next.js : rendu serveur inutile, hors ligne plus difficile.
- Electron : plus mature mais beaucoup plus lourd en mémoire, pas d'Android.
- Application Android native séparée : deux codes à maintenir.

## Conséquences
Un seul code de caisse pour toutes les plateformes. Une petite partie native en Rust (impression, coffre sécurisé) à maintenir.
