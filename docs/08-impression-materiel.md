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

## Tests

Gabarits de tickets testés par instantanés (texte) ; test manuel sur au moins deux modèles d'imprimantes courants sur le marché guinéen avant la mise en service pilote.

---
_Dernière révision : 19/12/2026_
