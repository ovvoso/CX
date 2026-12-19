# 0008 — Better Auth + PIN sur la caisse

- **Statut** : accepté
- **Date** : 19/12/2026

## Contexte
Les comptes doivent rester chez nous (auto-hébergé). À la caisse, les employés changent souvent et doivent se connecter en une seconde, même hors ligne.

## Décision
Better Auth pour les comptes web (e-mail + mot de passe, 2FA). Sur la caisse : appareil enregistré par un manager, puis connexion des employés par code PIN haché, vérifiable hors ligne.

## Alternatives écartées
- Clerk : service externe payant, données d'identité hors de chez nous.
- Auth.js : moins complet pour les rôles et organisations.

## Conséquences
Moins de dépendance externe. Il faut gérer soigneusement le hachage des PIN, le verrouillage et la révocation des appareils.
