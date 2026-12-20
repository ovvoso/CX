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
- **Réimpression** possible, marquée « DUPLICATA ».

## Mise en œuvre (`packages/printing`, étape 6)

- **Choix du propriétaire (20/12/2026)** : imprimantes en réseau (TCP 9100) et en USB sur le PC Windows d'abord ; le Bluetooth des tablettes viendra ensuite.
- `customerTicket` et `kitchenTicket` construisent le ticket à partir de la vente (`OrderView`) : une suite de blocs (texte, colonnes libellé / montant, séparateur, saut de ligne), plus l'ordre d'ouvrir le tiroir.
- Le tiroir s'ouvre seulement pour un ticket client avec un paiement en espèces, jamais pour un duplicata.
- `layoutTicket` met en lignes de 48 caractères (24 en double taille), en gardant les retraits ; `renderText` donne le ticket en texte brut (tests, aperçu).
- `encodeEscPos` produit les octets ESC/POS : remise à zéro (`ESC @`), page de codes PC850 (`ESC t 2`, lettres accentuées du français), gras (`ESC E`), double taille (`GS !`), coupe partielle (`GS V`), impulsion tiroir (`ESC p`). Les signes absents de PC850 sont remplacés (apostrophe courbe → `'`), sinon `?`.
- Heure imprimée dans le fuseau du restaurant ; montants avec espace simple (`55 000 GNF`).
- Le logo imprimé (image en mode raster) arrive avec les pilotes.

## Tests

Gabarits de tickets testés par instantanés (texte, `packages/printing/src/__snapshots__/`) ; test manuel sur au moins deux modèles d'imprimantes courants sur le marché guinéen avant la mise en service pilote.

---
_Dernière révision : 20/12/2026_
