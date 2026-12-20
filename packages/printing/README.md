# @cx/printing

Tickets 80 mm, indépendants du matériel (docs/08).

- **Dépend de** : `@cx/contracts`, `@cx/domain` (rien d'autre).
- `customerTicket(...)`, `kitchenTicket(...)` : description neutre du ticket à partir d'une vente.
- `layoutTicket`, `renderText` : lignes de 48 caractères, texte brut pour l'aperçu et les tests.
- `encodeEscPos` : octets ESC/POS (PC850, gras, double taille, coupe, tiroir-caisse).
- Tests : `pnpm --filter @cx/printing test` ; instantanés dans `src/__snapshots__/`.
