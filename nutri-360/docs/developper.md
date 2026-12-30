# Ajouter des fonctionnalités

## Repères

- Un calcul va dans `src/lib/`, sans accès à l'écran ni aux données enregistrées, avec un test dans `tests/noyau.test.ts`.
- Une nouvelle sorte de donnée : déclare son type dans `src/lib/types.ts`, puis sa collection dans `src/client/store.ts`. Le chiffrement, la sauvegarde et la restauration suivent.
- Un écran : crée le composant dans `src/ui/`, puis ajoute son adresse dans `src/ui/main.tsx`. Les données viennent de `useDonnees()` et `useEtat()`.
- Les champs, feuilles, puces et messages existants sont dans `src/ui/base.tsx`, les graphiques dans `src/ui/graphes.tsx`, les couleurs en tête de `src/ui/style.css`.

## Ajouter un aliment ou une recette

- Aliment : `data/aliments.txt` et `data/nutrition.txt`. Valeurs officielles : `data/ciqual.txt`, prioritaire. Coefficients cru/cuit : `data/conversions.txt`. Suis le format des lignes voisines.
- Petit-déjeuner ou collation : `data/idees.txt`.
- Recette complète : elle s'écrit dans `cuisine-360/data`, puis `npm run importer`.

`npm run donnees` régénère les fichiers et s'arrête sur une référence inconnue.

## Ajouter une source de santé

1. Écris la lecture dans `src/sync/` ; elle renvoie une `Recolte` (journées, mesures, activités).
2. Déclare dans `src/sync/moteur.ts` (`DISPO`) ce que la source fournit vraiment.
3. Passe par `enregistrer` : identifiants stables, filtrage selon l'accord, pas de doublon.
4. N'affiche jamais une réussite sans réponse réelle. Un test vérifie cette règle.

## Règles à conserver

- Aucune clé ni donnée personnelle dans le dépôt.
- Aucun envoi de donnée de santé sans accord explicite. Tout nouveau domaine doit être annoncé dans **Code et confidentialité**.
- Garde-fous de `src/lib/besoins.ts` : jamais sous le métabolisme de base, écart plafonné, variation de 100 kcal par semaine au plus.
- Aucune donnée calorique pour les enfants.

## Avant de publier

```bash
npm test && npm run publier && DOSSIER=../../nutri360/ npm run test:e2e
```
