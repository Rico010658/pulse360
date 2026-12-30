# NUTRI 360

Application de suivi nutritionnel pour iPhone, en français. Elle s'installe depuis Safari, fonctionne hors ligne et garde les données chiffrées sur l'appareil. React, TypeScript, Vite, IndexedDB ; hébergement gratuit sur GitHub Pages.

Les calculs sont des estimations d'hygiène de vie, jamais une prescription médicale. Les enfants du foyer n'ont ni calories affichées ni objectif de poids.

## Publier sur GitHub Pages

Le code source est dans `nutri-360/`. La version compilée est dans `nutri360/`, à la racine du dépôt.

1. Fusionne la branche dans `main`. Pages sert déjà ce dépôt depuis `main` : il n'y a rien d'autre à régler.
2. Deux minutes plus tard, l'application est à l'adresse `https://<compte>.github.io/<dépôt>/nutri360/`.
3. Après une modification : `npm run publier`, puis commit et push. L'application propose elle-même la mise à jour.

Pour un autre dépôt : **Settings**, **Pages**, **Deploy from a branch**, branche `main`, dossier `/ (root)`.

## Installer sur l'iPhone

1. Ouvre l'adresse dans **Safari** (iOS 16.4 ou plus récent).
2. Touche **Partager**, puis **Sur l'écran d'accueil**, puis **Ajouter**.
3. Ouvre NUTRI 360 **depuis l'icône** avant de saisir tes données : l'application installée et l'onglet Safari ont des stockages séparés.
4. Laisse-la ouverte une minute avec du réseau : photos et lecteur de codes-barres se téléchargent pour l'usage hors ligne.
5. Fais une sauvegarde régulière : **Réglages**, **Sauvegarde et export**. Supprimer l'icône supprime les données.

## Garmin et Apple Santé

Voir [docs/synchronisation.md](docs/synchronisation.md) : clé Garmin, relais, raccourci iOS, version native, et disponibilité réelle de chaque donnée.

## Travailler sur le code

Node 22 ou plus récent.

```bash
cd nutri-360
npm ci
npm run dev        # développement
npm test           # calculs, imports, chiffrement
npm run build
npm run test:e2e   # parcours complet, avec Playwright installé (npm install --no-save playwright)
npm run publier    # compile et copie dans ../nutri360
npm run ios        # compile et met à jour le projet Xcode
```

Pour ajouter une fonctionnalité, un aliment ou une recette : [docs/developper.md](docs/developper.md).

## Arborescence

```
nutri360/                 version compilée servie par GitHub Pages (ne pas modifier à la main)
nutri-360/
  data/                   aliments, recettes, conversions cru/cuit, prix indicatifs
  scripts/                construction des données, publication
  src/lib/                calculs purs : besoins, tendance, menus, coach, fusion des sources
  src/client/             coffre chiffré, magasin de données, Open Food Facts, IA, scan
  src/sync/               Garmin, Apple Santé, imports de fichiers
  src/ui/                 écrans, composants, graphiques, styles
  src/sw.js               fonctionnement hors ligne et mises à jour
  relais/                 relais personnel Garmin (Cloudflare Worker)
  ios/                    projet Xcode (Capacitor et HealthKit)
  tests/                  tests unitaires et parcours navigateur
  docs/                   guides
.github/workflows/nutri360.yml   tests Chromium et WebKit, compilation iOS
```

## Confidentialité

- Données chiffrées en AES-GCM dans IndexedDB. Sans code, la clé reste sur l'appareil : elle protège une copie des fichiers, pas un iPhone déverrouillé. Avec un code (**Réglages**, **Code et confidentialité**), la clé est protégée par ce code. **Un code oublié est irrécupérable** : garde une sauvegarde.
- Aucun compte, aucune mesure d'audience, aucune clé dans le code public.
- Sorties réseau, toutes à ta demande : Open Food Facts reçoit le mot ou le code-barres cherché ; Garmin, après accord ; l'IA d'Anthropic, facultative, avec ta propre clé et uniquement ce que tu coches.

## Limites connues

- Aliments : 310 des 367 valeurs viennent de la table [Ciqual](https://ciqual.anses.fr) de l'Anses (codes dans `data/ciqual.txt`) ; les 57 autres sont des moyennes. L'étiquette du produit fait foi. Prix indicatifs.
- La réponse de Garmin et la lecture HealthKit n'ont pas été vérifiées avec un vrai compte ni un vrai iPhone.
- iOS n'autorise aucune synchronisation quand l'application est fermée.
