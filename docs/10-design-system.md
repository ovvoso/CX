# 10 — Design system

<p align="center"><img src="assets/logo/cx-logo.svg" width="96" alt="Logo CX"></p>

Identité validée le 19/12/2026. Les images de ce document sont les **références visuelles** : toute interface doit leur ressembler. Fichiers du logo (SVG) : [`assets/logo/`](assets/logo/). Source des planches : [`assets/design-system/planches.html`](assets/design-system/planches.html).

## Principes

1. **Lisible en plein rush** : gros textes, contrastes forts, peu d'éléments par écran.
2. **Peu de clics** : l'action principale est toujours visible et toujours au même endroit.
3. **Tactile d'abord** : zones de toucher d'au moins **48 px** (56 px pour les boutons de caisse).
4. **Une seule couleur d'action** : l'orange Braise est réservé aux actions principales (Encaisser, Valider).
5. **Accessible** : contraste texte ≥ 4,5:1 ; l'état ne passe jamais par la couleur seule (icône ou texte en plus).

## Logo

![Logo CX : versions, tailles, zone de protection, interdits](assets/design-system/logo.png)

- **Monogramme CX** : le C et le X tracés d'un même trait épais dans un carré arrondi.
- Versions : couleur (fond Braise, trait blanc), sombre (fond Ardoise, X Flamme), monochrome noir (tickets).
- Zone de protection : un quart de la largeur du logo tout autour. Taille minimale : 16 px à l'écran, 8 mm imprimé.
- Interdits : déformer, changer les couleurs hors versions prévues, ajouter des effets (ombre, dégradé).

## Couleurs

![Palette de couleurs](assets/design-system/couleurs.png)

| Jeton | Valeur | Usage |
|---|---|---|
| `brand` (Braise) | `#C2410C` | Action principale, éléments de marque |
| `brand-hover` | `#9A3412` | Survol / appui de l'action principale |
| `brand-bright` (Flamme) | `#F97316` | Accent sur fond sombre uniquement |
| `ink` (Ardoise) | `#1C1917` | Texte principal, fond du mode sombre |
| `ink-muted` (Pierre) | `#57534E` | Texte secondaire |
| `border` (Sable) | `#E7E5E4` | Bordures, séparateurs |
| `surface` | `#FFFFFF` | Cartes, panneaux |
| `background` (Craie) | `#FAFAF9` | Fond de page |
| `success` | `#15803D` | Payé, réussi |
| `warning` | `#B45309` | En préparation, attention |
| `danger` | `#B91C1C` | Annulé, erreur, suppression |
| `info` | `#1D4ED8` | Information |

Texte blanc sur `brand` : contraste ≈ 5,2:1 (conforme).

**Mode sombre** : prévu dès le départ pour l'écran cuisine et les caisses en environnement sombre (jetons inversés, `brand-bright` pour les actions).

## Typographie

![Typographie](assets/design-system/typographie.png)

| Usage | Police | Graisse |
|---|---|---|
| Titres, logo | Space Grotesk | 600–700 |
| Interface, textes | Inter | 400–600 |
| Montants | Inter, chiffres tabulaires (`tabular-nums`) | 600 |

Échelle (px) : 12, 14, 16, 18, 20, 24, 30, 36, 48. Texte courant : 16 px (back-office), 18 px (caisse). Polices embarquées localement (la caisse fonctionne hors ligne).

## Espacements, rayons, ombres

- Espacements : multiples de 4 px (4, 8, 12, 16, 24, 32, 48, 64).
- Rayons : 8 px (champs), 12 px (boutons), 16–20 px (cartes).
- Ombres : très légères, uniquement pour les éléments flottants (menus, fenêtres).

## Composants clés de la caisse

![Composants : boutons, états, catégories, synchronisation, tuiles, pavé de rendu](assets/design-system/composants.png)

- **Tuile produit** : photo, nom (2 lignes max), prix ; appui = ajout immédiat ; produit indisponible grisé et barré.
- **Barre de catégories** : défilement horizontal, catégorie active en Braise.
- **Panier** : à droite (PC) ou en bas (tablette portrait), lignes modifiables, total toujours visible.
- **Bouton Encaisser** : pleine largeur, 56 px, Braise, montant affiché dedans.
- **Pavé de paiement** : boutons de billets courants en GNF pour saisir vite le montant reçu.
- **Indicateur de synchronisation** : discret, en haut.

## Tickets 80 mm

![Ticket client et ticket cuisine](assets/design-system/ticket.png)

Détails d'impression : [08 — Impression et matériel](08-impression-materiel.md).

## Écran de caisse de référence

![Écran de caisse PC](assets/design-system/caisse.png)

Disposition PC : catégories en haut, produits au centre, panier fixe à droite. Sur tablette en portrait, le panier passe en bas.

## Caisse (étape 4)

| Activation de la caisse | Choix de l'employé |
|---|---|
| ![Activation](assets/caisse/activation.png) | ![Employés](assets/caisse/employes.png) |

| Saisie du PIN (pavé tactile ou clavier) | Blocage après 5 PIN ratés |
|---|---|
| ![PIN](assets/caisse/pin.png) | ![PIN bloqué](assets/caisse/pin-bloque.png) |

| Vente : catégories, produits, panier | Options d'un produit |
|---|---|
| ![Panier](assets/caisse/panier.png) | ![Options](assets/caisse/options.png) |

| Espèces : montants en un appui, monnaie à rendre | Mobile money : référence du SMS |
|---|---|
| ![Espèces](assets/caisse/encaissement-especes.png) | ![Mobile money](assets/caisse/encaissement-mobile.png) |

| Vente terminée | Ouverture de la caisse (fond de caisse) |
|---|---|
| ![Vente terminée](assets/caisse/vente-terminee.png) | ![Ouverture](assets/caisse/ouverture.png) |

Mode démo (sans code d'activation ni serveur) : bandeau sombre permanent, menu et employés fictifs avec leurs PIN affichés, bouton « Quitter la démo ».

![Mode démo](assets/caisse/demo-vente.png)

Application installée (Tauri, ici relancée après activation : le jeton est relu dans le coffre du système, la caisse ouvre directement sur le choix de l'employé) :

![Application native](assets/caisse/application-native.png)

## Back-office (étape 3)

| Connexion | Caisses |
|---|---|
| ![Écran de connexion](assets/back-office/connexion.png) | ![Gestion des caisses](assets/back-office/caisses.png) |

| Accueil du restaurant | Code d'activation d'une caisse (montré une seule fois) |
|---|---|
| ![Accueil](assets/back-office/accueil.png) | ![Code d'activation](assets/back-office/caisses-code.png) |

| Menu : catégories et produits | Produit et ses options |
|---|---|
| ![Menu](assets/back-office/menu.png) | ![Édition d'un produit](assets/back-office/menu-produit.png) |

| Personnel (géré par le propriétaire) | Nouveau PIN refusé car trop facile |
|---|---|
| ![Personnel](assets/back-office/personnel.png) | ![Réinitialisation du PIN](assets/back-office/personnel-pin.png) |

| Photo d'un produit (réduite avant l'envoi) | Menu avec photos |
|---|---|
| ![Photo d'un produit](assets/back-office/menu-photo.png) | ![Menu avec photos](assets/back-office/menu-liste-photos.png) |

Rapport du jour (étape 7) : chiffres clés en cartes, puis des tableaux plutôt que des graphiques (peu de lignes, montants à lire exactement).

![Rapport du jour](assets/back-office/rapports.png)

![Réglages du restaurant](assets/back-office/reglages.png)

## Mise en œuvre

- Jetons définis une seule fois dans `packages/ui/src/theme.css` (bloc `@theme` de Tailwind v4) : `bg-brand`, `text-ink-muted`, `border-border`, `font-display`… Ajout de `brand-soft` (`#FFF7ED`), fond très clair de l'élément actif dans la navigation.
- Polices Inter et Space Grotesk embarquées via Fontsource (aucun appel à un service de polices).
- Composants de base dans `@cx/ui` : `Button` (`primary`, `secondary`, `ghost`, `danger` ; tailles `md` 48 px, `sm`, `pos` 56 px), `Input`, `Field` (libellé, aide, erreur annoncée), `Card`, `Badge`, `Alert`, `Logo`.
- Composants shadcn/ui adaptés à ces jetons ; aucune couleur en dur dans les apps.
- Icônes Lucide, trait de 2 px.

---
_Dernière révision : 19/12/2026 (étape 3 : jetons et composants dans `@cx/ui`)_
