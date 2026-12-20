# 08 — Impression et matériel

## Matériel cible du MVP

| Élément | Exigence minimale |
|---|---|
| PC caisse | Windows 10/11 64 bits, 4 Go de RAM, écran tactile conseillé (1366×768 minimum) |
| Tablette | Android 10 ou plus, écran 10 pouces conseillé |
| Imprimante | Thermique 80 mm compatible **ESC/POS**, en USB ou réseau (Ethernet/Wi-Fi) ; Bluetooth pour les tablettes |
| Tiroir-caisse | Branché sur l'imprimante (ouverture par commande ESC/POS) |

## Architecture de l'impression

```mermaid
flowchart LR
  O["Commande payée"] --> L["packages/printing<br/>description neutre du ticket"]
  L --> Q[("File d'impression locale")]
  Q --> D{"Plateforme"}
  D -- Windows --> W["Pilote Tauri<br/>USB ou TCP 9100"]
  D -- Android --> AN["Pilote Tauri<br/>réseau ou Bluetooth"]
  D -- Navigateur --> BR["Impression navigateur<br/>CSS 80 mm"]
  W & AN --> E["Commandes ESC/POS"] --> PR["🖨️ Imprimante"]
  PR -- impulsion --> TI["Tiroir-caisse"]
  PR -. erreur : papier, hors tension .-> Q
```

1. `packages/printing` construit le ticket sous forme d'une **description neutre** (lignes de texte, alignement, gras, taille, séparateurs, logo, QR code), indépendante de l'imprimante.
2. Un **pilote** traduit cette description en commandes ESC/POS et l'envoie :
   - Tauri Windows : USB ou réseau (TCP port 9100).
   - Tauri Android : réseau ou Bluetooth.
   - PWA (secours) : impression navigateur avec une feuille de style 80 mm.
3. Les impressions passent par une **file locale** : si l'imprimante est éteinte ou sans papier, le ticket attend et peut être réimprimé.

## Tickets

- **Ticket client** : logo (monochrome), nom et coordonnées du restaurant, numéro et date, type de commande, lignes (quantité, nom, prix), total, moyen(s) de paiement, montant reçu et rendu, nom du caissier, message de pied de page.
- **Ticket cuisine** : grand numéro de commande, type, heure, lignes avec options en gras, sans prix.
- Largeur : 48 caractères en police A (80 mm). Montants alignés à droite, séparateur de milliers par espace (`25 000 GNF`).
- **Ticket de clôture** (rapport de fin de session) : ouverture et clôture (heure, employé), nombre et total des ventes, premier et dernier numéro de ticket, ventes annulées, total par moyen de paiement, fond de caisse, espèces attendues et comptées, écart avec son motif et le manager qui l'a validé, ligne de signature.
- **Réimpression** possible, marquée « DUPLICATA ».

## Mise en œuvre (`packages/printing`, étape 6)

- **Choix du propriétaire (20/12/2026)** : imprimantes en réseau (TCP 9100) et en USB sur le PC Windows d'abord ; le Bluetooth des tablettes viendra ensuite.
- `customerTicket` et `kitchenTicket` construisent le ticket à partir de la vente (`OrderView`), `closingTicket` à partir de la session clôturée : une suite de blocs (texte, colonnes libellé / montant, séparateur, saut de ligne), plus l'ordre d'ouvrir le tiroir.
- Le tiroir s'ouvre seulement pour un ticket client avec un paiement en espèces, jamais pour un duplicata.
- `layoutTicket` met en lignes de 48 caractères (24 en double taille), en gardant les retraits ; `renderText` donne le ticket en texte brut (tests, aperçu).
- `encodeEscPos` produit les octets ESC/POS : remise à zéro (`ESC @`), page de codes PC850 (`ESC t 2`, lettres accentuées du français), gras (`ESC E`), double taille (`GS !`), coupe partielle (`GS V`), impulsion tiroir (`ESC p`). Les signes absents de PC850 sont remplacés (apostrophe courbe → `'`), sinon `?`.
- Heure imprimée dans le fuseau du restaurant ; montants avec espace simple (`55 000 GNF`).
- Logo : le back-office ne permet pas encore de déposer le logo du restaurant ; en attendant, le nom est imprimé en double taille. Le logo (image en mode raster) viendra avec ce réglage.

### Sur la caisse (`apps/pos/src/lib/printing`, `src-tauri/src/printer.rs`)

- **Branchement**, réglé par un manager (bouton « Imprimante ») et gardé sur la caisse : aucune, réseau (adresse IP et port, 9100 par défaut), USB Windows (imprimante choisie dans la liste de Windows), ou impression du système (fenêtre d'impression habituelle, page 80 mm). Bouton « Ticket d'essai ». Option : ticket cuisine après chaque vente.
- **Pilotes natifs** : réseau = connexion TCP, octets ESC/POS envoyés tels quels (Windows et Android) ; USB = spouleur Windows en type de données `RAW`, sans passer par le pilote graphique de l'imprimante.
- **File d'impression** : table locale `print_jobs`. Une vente payée met en file son ticket client (et son ticket cuisine) avec un identifiant tiré de la vente : un second appel ne l'imprime pas deux fois. Au premier échec (imprimante éteinte, sans papier), le ticket reste en file avec le message d'erreur ; l'en-tête affiche « n tickets à imprimer » avec « Réessayer » et « Retirer ». La file est relancée à l'ouverture de la caisse.
- **Réimpression** : bouton « Réimprimer » en fin de vente, et à tout moment dans « Ventes » (en-tête de la caisse), qui liste les ventes de la session, la plus récente en haut. Le ticket porte « DUPLICATA » et n'ouvre pas le tiroir.
- **Rapport de clôture** : imprimé une fois à la clôture (identifiant tiré de la session), réimprimable en duplicata depuis l'écran de clôture puis depuis « Dernier rapport de clôture » sur l'écran d'ouverture.
- En-tête du ticket : nom, adresse, téléphone et pied de page du restaurant, réglés par le propriétaire dans le back-office (page Réglages) et reçus par `/sync/pull` (docs/07).

| Réglages de l'imprimante | Ticket client (impression du système) |
|---|---|
| ![Réglages](assets/caisse/imprimante.png) | ![Ticket client](assets/caisse/ticket-client.png) |

| Ventes du jour, avec « Réimprimer » |
|---|
| ![Ventes du jour](assets/caisse/ventes-du-jour.png) |

## Tests

Gabarits de tickets testés par instantanés (texte, `packages/printing/src/__snapshots__/`) ; test manuel sur au moins deux modèles d'imprimantes courants sur le marché guinéen avant la mise en service pilote.

---
_Dernière révision : 20/12/2026_
