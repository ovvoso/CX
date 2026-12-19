# 06 — Sécurité

Référence : OWASP ASVS (niveau 2) et OWASP Top 10.

## Authentification

- **Back-office et super-admin** : e-mail + mot de passe (Better Auth), hachage Argon2id, sessions en cookie `HttpOnly`, `Secure`, `SameSite=Lax`. Double authentification obligatoire pour le super-admin, recommandée pour les propriétaires.
- **Caisse** : l'appareil s'authentifie d'abord (enregistrement par un manager, jeton d'appareil stocké dans le coffre sécurisé du système). Ensuite, chaque employé se connecte par **code PIN** (4 à 6 chiffres) pour changer d'utilisateur en une seconde.
- PIN hachés (Argon2id) ; verrouillage temporaire après 5 essais ratés.
- Hors ligne, la caisse vérifie les PIN avec la copie locale hachée.
- Verrouillage automatique de la caisse après inactivité (durée réglable).

### Mise en service d'une caisse puis connexion d'un employé

```mermaid
sequenceDiagram
  autonumber
  actor M as Manager
  actor C as Caissier
  participant P as Caisse
  participant K as Coffre sécurisé du système
  participant A as API
  M->>P: se connecte (e-mail + mot de passe)
  P->>A: demande d'enregistrement de l'appareil
  A-->>P: jeton d'appareil (révocable)
  P->>K: stocke le jeton
  A-->>P: liste du personnel avec PIN hachés
  Note over P: Ensuite, chaque jour, même hors ligne
  C->>P: saisit son PIN
  P->>P: vérifie le hachage localement (5 essais max)
  P-->>C: session caissier ouverte
  P->>A: chaque envoi porte jeton d'appareil + id employé
```

### Défense en profondeur

```mermaid
flowchart LR
  U["Requête"] --> T["HTTPS / HSTS"]
  T --> RL["Limitation de débit"]
  RL --> AU["Authentification<br/>session ou jeton d'appareil"]
  AU --> Z["Validation Zod"]
  Z --> RB["Contrôle du rôle"]
  RB --> AP["Filtre restaurant_id<br/>(application)"]
  AP --> RLS["RLS PostgreSQL"]
  RLS --> AUD["Journal d'audit"]
```

## Autorisations (rôles)

| Action | Caissier | Manager | Propriétaire | Super-admin |
|---|---|---|---|---|
| Prendre une commande, encaisser | ✅ | ✅ | ✅ | — |
| Annuler une ligne avant paiement | ✅ | ✅ | ✅ | — |
| Annuler / rembourser une commande payée | ❌ (code manager) | ✅ | ✅ | — |
| Appliquer une remise | ❌ (code manager) | ✅ | ✅ | — |
| Ouvrir / clôturer la caisse | ✅ | ✅ | ✅ | — |
| Modifier le menu et les prix | ❌ | ✅ | ✅ | — |
| Gérer le personnel | ❌ | ❌ | ✅ | — |
| Voir les rapports | ❌ | ✅ | ✅ | — |
| Gérer les restaurants et abonnements | — | — | — | ✅ |

Les autorisations sont vérifiées **côté serveur** (et côté caisse pour l'affichage). Le refus est la règle par défaut.

## Journal d'audit

Enregistré pour : connexion, changement d'utilisateur, annulation, remboursement, remise, modification de prix, ouverture/clôture de caisse, écart de caisse, modification de rôle, action du super-admin. Le journal est en **ajout seul** (aucune modification ni suppression).

## API

- HTTPS uniquement (TLS 1.2+), HSTS.
- Validation Zod de toutes les entrées ; rejet des champs inconnus.
- Limitation de débit sur la connexion et les PIN.
- En-têtes de sécurité (CSP, X-Content-Type-Options, Referrer-Policy).
- CORS limité aux domaines CX.
- Requêtes SQL uniquement via Drizzle (requêtes paramétrées).
- Messages d'erreur sans détail technique côté client.

## Secrets

- Jamais dans le code, jamais dans Git. `.env` ignoré ; `.env.example` sans valeurs réelles.
- Secrets de production dans le gestionnaire de l'hébergeur.
- Analyse automatique des secrets en CI.
- Rotation immédiate de tout secret exposé.

## Caisse (application installée)

- Mises à jour signées (Tauri updater) ; refuser une mise à jour non signée.
- Permissions Tauri minimales (liste blanche).
- Base SQLite dans le dossier applicatif ; jeton d'appareil dans le coffre du système.
- Un appareil perdu ou volé est révoqué depuis le back-office.

## Chaîne d'approvisionnement

- Dépendances verrouillées, mises à jour par PR (Dependabot ou Renovate).
- Les scripts d'installation des dépendances sont bloqués par défaut ; seuls les paquets listés dans `allowBuilds` (`pnpm-workspace.yaml`) peuvent en exécuter (aujourd'hui : `esbuild`). Ajouter un paquet à cette liste se justifie dans la PR.
- Audit des vulnérabilités en CI ; une vulnérabilité critique bloque la fusion.
- Branche `main` protégée : PR, revue et CI verte obligatoires.

## Signaler une faille

Voir `SECURITY.md` à la racine du dépôt.

---
_Dernière révision : 19/12/2026_
