# 07 — Hors ligne et synchronisation

## Objectif

La caisse fonctionne **toute une journée sans internet** et se synchronise dès que la connexion revient, **sans perte ni doublon**.

## Principe : écriture locale + file de mutations

1. Toute action à la caisse (créer une commande, encaisser, clôturer…) est écrite **dans SQLite local**, en **une seule insertion** dans le journal d'actions (`journal`), qui sert à la fois d'enregistrement local et de file d'envoi (`outbox`) : une action ne peut pas être enregistrée sans être envoyable ([ADR 0010](adr/0010-journal-local-unique.md)).
2. Chaque mutation a un **identifiant unique** (UUIDv7) qui sert de clé d'idempotence, un type (`order.created`, `payment.recorded`…), une charge utile validée par Zod (`packages/contracts`) et l'heure locale.
3. Le module `packages/sync` envoie les mutations **dans l'ordre**, par lots, à `POST /sync/push`.
4. Le serveur applique chaque mutation **une seule fois** (il mémorise les identifiants déjà traités) et répond, pour chacune : acceptée, déjà traitée, ou refusée avec un code.
5. La caisse récupère les changements du serveur (menu, prix, personnel…) via `GET /sync/pull?cursor=…`, en ne demandant que ce qui a changé depuis son dernier curseur.

### Comment les données circulent

```mermaid
flowchart TB
  subgraph Caisse["Caisse (apps/pos)"]
    UI["Écran de caisse"] --> DOM["domain<br/>calcule les totaux"]
    DOM --> J[("journal SQLite<br/>une insertion par action<br/>= file d'envoi")]
    J --> SYNC["packages/sync"]
    J --> ETAT["État du jour<br/>recalculé"]
    SYNC -- range menu, prix, personnel --> KV[("key_values")]
  end
  subgraph Serveur["Serveur (apps/api)"]
    PUSH["POST /sync/push"]
    PULL["GET /sync/pull?cursor="]
    IDEM[("processed_mutations<br/>anti-doublon")]
    PG[("PostgreSQL")]
    PUSH --> IDEM
    PUSH --> PG
    PG --> PULL
  end
  SYNC -- "1 · envoie les ventes vers le serveur" --> PUSH
  PULL -- "2 · renvoie menu, prix, personnel vers la caisse" --> SYNC
```

### Une journée avec une coupure

```mermaid
sequenceDiagram
  autonumber
  actor K as Caissier
  participant P as Caisse
  participant Q as Journal SQLite (file d'envoi)
  participant L as key_values (référentiels)
  participant A as API
  participant D as PostgreSQL

  Note over P,A: Internet coupé
  K->>P: vend 2 burgers, paie en espèces
  P->>Q: écrit 2 actions dans le journal (id UUIDv7)
  P-->>K: ticket imprimé, vente terminée
  P--xA: tentative d'envoi échoue, nouvel essai plus tard

  Note over P,A: Internet revenu
  P->>A: POST /sync/push (lot de mutations, dans l'ordre)
  A->>D: mutation déjà traitée ? non → appliquer
  A->>D: enregistrer l'id dans processed_mutations
  A-->>P: accepted ×2
  P->>Q: marque les actions comme envoyées
  P->>A: GET /sync/pull?cursor=…
  A-->>P: nouveaux prix, produits, employés + nouveau curseur
  P->>L: range les nouveaux référentiels
```

### Vie d'une mutation

```mermaid
stateDiagram-v2
  [*] --> pending : action à la caisse
  pending --> sending : réseau disponible
  sending --> acked : accepted / already_processed
  sending --> pending : erreur réseau (nouvel essai, délai croissant)
  sending --> rejected : données refusées par le serveur
  rejected --> [*] : signalée au manager
  acked --> [*] : retirée de l'outbox
```

### Format d'une mutation

```json
{
  "id": "01937b2e-6a1c-7c3e-9f2a-1b2c3d4e5f60",
  "type": "order.created",
  "deviceId": "…",
  "occurredAt": "2026-12-19T14:32:05Z",
  "payload": { "...": "validé par le schéma Zod du type" }
}
```

## Contrat de l'API (étape 5)

Schémas Zod dans `packages/contracts/src/sync.ts`. Les deux routes exigent le jeton d'appareil.

**`POST /v1/sync/push`** : lot de 1 à 100 mutations, dans l'ordre où la caisse les a faites. Types au MVP :

| Type | Contenu | Règle côté serveur |
|---|---|---|
| `cash_session.opened` | id de session, employé, fond de caisse | Mêmes règles qu'en ligne ; l'heure d'ouverture est celle de la caisse |
| `order.created` | commande complète : lignes figées (prix affichés), remise, totaux, **numéro de ticket et date comptable attribués par la caisse** | Calculs vérifiés par `@cx/domain` (`verifyOrderTotals`) ; numéro préfixé par le code de cette caisse et libre ce jour-là ; écart avec le menu actuel tracé (`order.price_drift`), jamais refusé |
| `payment.recorded` | paiement + id de commande | Mêmes règles qu'en ligne (rendu, reste à payer) |
| `order.cancelled` | id de commande, employé, motif | Mêmes règles qu'en ligne |
| `cash_session.closed` | id de session, employé, espèces comptées, motif de l'écart, manager qui valide | Mêmes règles qu'en ligne (aucune vente à encaisser, motif et manager si écart) ; l'heure de clôture est celle de la caisse |

Réponse : pour chaque mutation, `accepted`, `already_processed` (déjà reçue, rien n'est refait) ou `rejected` avec un code (`INCONSISTENT_ORDER`, `INVALID_RECEIPT_NUMBER`, `RECEIPT_NUMBER_TAKEN`, `NOT_FOUND`…). Un refus est mémorisé : un renvoi reçoit le même refus. Une panne du serveur (erreur 5xx) n'est pas mémorisée : la caisse renverra le lot. Chaque action étant idempotente par son propre identifiant, un arrêt du serveur entre l'application et la mémorisation est sans effet.

**`GET /v1/sync/pull?cursor=…`** : menu de la caisse, personnel actif (PIN hachés), en-tête des tickets (`restaurant` : nom, adresse, téléphone, pied de page), fuseau du restaurant, code de la caisse et dernier numéro de ticket du jour (pour reprendre la numérotation après une réinstallation). Le curseur est l'empreinte (SHA-256) du menu, du personnel et de l'en-tête : si la caisse envoie l'empreinte actuelle, `menu`, `staff` et `restaurant` valent `null`.

## Côté caisse (`packages/db-local`, `packages/sync`)

- `createSyncEngine` : `record` écrit une action dans le journal (jamais de réseau) ; `sync` envoie les actions `pending` dans l'ordre, par lots de 100, puis appelle `/sync/pull`. `accepted` et `already_processed` passent l'action à `sent` ; `rejected` la met de côté avec son code ; une réponse manquante la laisse en attente. Un seul échange à la fois.
- Panne de réseau ou de serveur : tout reste en attente, l'essai est compté. Jeton refusé : état `unauthorized`, la boucle s'arrête (caisse révoquée).
- `startSyncLoop` : échange au démarrage puis toutes les 30 s ; hors ligne, nouvel essai après 5 s, 10 s, 20 s… jusqu'à 2 minutes.
- Le curseur de `/sync/pull` et l'heure du dernier échange sont gardés dans `key_values`.

## Dans l'application de caisse (`apps/pos/src/lib/local`)

- **Base** : module SQL de Tauri dans l'application installée ; en mode navigateur (PWA de secours, mode démo, développement), le même SQLite en WebAssembly (sql.js), recopié dans IndexedDB après chaque écriture, avant que la vente ne soit affichée comme enregistrée. Une base par caisse activée.
- **Gestes** (`caisse.ts`) : ouvrir la caisse, vendre, encaisser, annuler, clôturer écrivent chacun une action du journal, l'une après l'autre (deux ventes ne peuvent pas prendre le même numéro). Les règles de `@cx/domain` sont vérifiées avant l'écriture ; refaire un geste avec le même identifiant ne fait rien de plus.
- **État du jour** (`day.ts`) : session ouverte, ventes (payées, en cours, annulées) et espèces attendues sont recalculées à partir du journal à chaque changement. Rien d'autre n'est rangé.
- **Numéro de ticket** : compteur du jour dans `key_values`, jour calculé dans le fuseau du restaurant (reçu par `/sync/pull`, `Africa/Conakry` par défaut). À chaque `/sync/pull`, la caisse garde le plus grand des deux compteurs, le sien et celui du serveur : une caisse réinstallée ne redonne pas un numéro déjà utilisé.
- **Menu, personnel et en-tête des tickets** : rangés dans `key_values` à chaque `/sync/pull` qui en apporte ; la caisse s'en sert hors ligne. Une caisse qui n'a jamais été synchronisée l'affiche et attend le réseau.
- **Envoi** : tout de suite après chaque geste (sans l'attendre), au démarrage, toutes les 30 s, et dès que le navigateur signale le retour du réseau.
- **Actions refusées** : listées à côté de l'indicateur (« n refusées »), avec le numéro de ticket et le motif, pour le manager.
- **Purge du journal** : à l'ouverture de la session suivante, les actions déjà reçues par le serveur sont effacées (`pruneSent`). Celles qui restent à envoyer ou qui ont été refusées sont gardées. Jusque-là, la caisse garde la session clôturée et peut réimprimer son rapport.

## Qui fait foi

| Donnée | Source de vérité | Conflit possible ? |
|---|---|---|
| Commandes, paiements, sessions de caisse | La caisse qui les crée | Non : une seule caisse les écrit |
| Menu, prix, personnel, réglages | Le serveur (back-office) | La caisse ne les modifie pas |

Grâce à ce partage, le MVP **n'a pas de conflit d'écriture concurrente**. Pas de CRDT, pas de fusion complexe.

## Cas particuliers

- **Prix modifié pendant une coupure** : la commande garde le prix affiché à la caisse au moment de la vente (copié dans la ligne). Le serveur accepte et journalise l'écart.
- **Produit supprimé pendant une coupure** : la vente reste valable (nom et prix copiés).
- **Mutation refusée** (données invalides) : elle est mise de côté, signalée au manager dans la caisse et dans le back-office ; elle ne bloque pas les suivantes sauf dépendance directe.
- **Numérotation des tickets** : la caisse numérote elle-même ses tickets (`01-0042` : son code puis le rang du jour) ; le préfixe propre à chaque caisse évite toute collision, et le serveur fait avancer son compteur jusqu'au dernier numéro reçu.
- **Horloge** : l'heure de l'appareil est enregistrée et comparée à celle du serveur ; un décalage important est signalé.

## Ce que voit l'utilisateur

- Un indicateur discret : « En ligne », « Hors ligne », « Synchronisation… (n en attente) ». Un appui relance l'envoi.
- En mode démo, « Simuler une coupure » coupe le serveur imité pour voir la caisse travailler sans lui.

![Caisse hors ligne : la vente continue, 6 actions en attente](assets/caisse/hors-ligne.png)
- Jamais de blocage de la vente à cause du réseau.

## Évolution : plusieurs caisses

Quand un restaurant aura plusieurs postes, une commande pourra être modifiée à deux endroits. On ajoutera alors un contrôle de `version` (rejet si la version a changé) ; ce sera décidé dans un ADR.

## Tests obligatoires

Coupure en pleine vente, double envoi d'une même mutation, reprise après redémarrage, lot partiellement refusé, 1 000 mutations en attente.

---
_Dernière révision : 20/12/2026_
