# Cuisine 360

Application de cuisine pour iPhone : 307 recettes pour Thermomix TM5, Cookeo, Ninja DoubleStack, yaourtière Seb YG661A00 et machine à pâtes Philips HR2375. Elle s'installe depuis Safari et fonctionne hors ligne.

Deux niveaux d'installation :

| | Sans serveur | Avec base Supabase |
|---|---|---|
| Recettes, frigo, courses, planning, mode cuisine, carnet, PDF, hors ligne | oui | oui |
| Partage entre plusieurs iPhone | non | oui |
| Administration, mise à jour hebdomadaire du catalogue | non | oui |
| Photo des ingrédients, recettes inventées par IA | non | oui, avec une clé Anthropic (payante à l'usage) |

Commence sans serveur : la base peut être ajoutée plus tard sans rien perdre.

## 1. Mettre l'application en ligne (environ 10 minutes)

1. Crée un compte sur [vercel.com](https://vercel.com) avec ton compte GitHub.
2. **Add New > Project**, puis choisis le dépôt `pulse360`.
3. Dans **Root Directory**, clique sur **Edit** et choisis `cuisine-360`. C'est le réglage à ne pas oublier.
4. Clique sur **Deploy**. Vercel donne une adresse en `https://….vercel.app`.
5. Si le code est encore sur une branche de travail : **Settings > Environments > Production > Branch Tracking**, indique le nom de la branche, ou fusionne-la d'abord dans `main`.

## 2. Installer sur l'iPhone

1. Ouvre l'adresse dans **Safari**.
2. Bouton **Partager**, puis **Sur l'écran d'accueil**, puis **Ajouter**.
3. Lance Cuisine 360 depuis son icône une première fois avec du réseau, et attends quelques secondes : l’application et toutes les recettes deviennent disponibles hors ligne. Une photo est gardée hors ligne une fois affichée ; sinon un dessin la remplace.

Fais-le avant de remplir ton frigo : iOS sépare les données de Safari de celles de l'icône.

## 3. Synchronisation, administration et mises à jour (facultatif)

1. Crée un projet sur [supabase.com](https://supabase.com), région Europe. Note le mot de passe de la base.
2. Bouton **Connect**, puis **Transaction pooler** : copie l'adresse `postgresql://…` et remplace `[YOUR-PASSWORD]` par le mot de passe. S'il contient des caractères spéciaux, choisis-en plutôt un en lettres et chiffres.
3. Dans Vercel, **Settings > Environment Variables**, ajoute pour *Production* :

| Variable | Valeur |
|---|---|
| `DATABASE_URL` | l'adresse copiée |
| `FAMILY_PASSWORD` | mot de passe partagé en famille, 8 caractères minimum |
| `ADMIN_PASSWORD` | mot de passe d'administration, différent |
| `SESSION_SECRET` | 32 caractères au hasard |
| `CRON_SECRET` | 32 autres caractères au hasard |
| `ANTHROPIC_API_KEY` | facultatif, pour l'IA ([console Anthropic](https://platform.claude.com)) ; fixe un plafond de dépense |
| `DATABASE_CA_CERT` | recommandé : certificat à télécharger dans Supabase, **Database > Settings > SSL**. Sans lui, la liaison est chiffrée mais l'identité du serveur n'est pas vérifiée |

4. **Deployments > … > Redeploy**. Les tables se créent toutes seules au premier accès.
5. Sur chaque iPhone : **Réglages > Famille et synchronisation**, mot de passe famille.
6. Administration : `https://ton-adresse/admin`.

Les mots de passe et la clé restent sur le serveur. Les tables sont fermées à l'API publique de Supabase. Changer un mot de passe déconnecte tous les appareils.

## Mises à jour

- **Application** : à chaque modification du dépôt, Vercel publie la nouvelle version. L'iPhone affiche « Nouvelle version prête », ou l'applique quand l'application passe en arrière-plan. Jamais en pleine recette.
- **Recettes** : chaque lundi matin, le serveur ajoute 3 recettes (réglable). Avec une clé d'IA elles sont générées selon la saison et vos goûts, sinon elles sortent d'une réserve de 28 recettes. Chaque recette passe un contrôle des réglages et des doublons, puis **attend ta relecture** dans l'administration.

## Sauvegardes

- Sur l'iPhone : **Réglages > Exporter** (favoris, carnet, frigo, courses…). Indispensable de temps en temps si tu n'utilises pas de serveur.
- Sur le serveur : **Administration > Sauvegardes**. Une copie interne est faite à chaque mise à jour, et tu peux télécharger une copie complète.

## Limites à connaître

- **Recettes** : rédigées par IA, réglages contrôlés par programme, pas essayées en cuisine. Le badge « Créée par IA » le rappelle ; coche « Je l'ai testée » après essai.
- **Photos** : 133 recettes sur 307 ont une photo d’illustration du même type de plat, du domaine public ou CC0 (Wikimedia Commons, via le fonds [PD12M](https://huggingface.co/datasets/Spawning/PD12M)). Ce ne sont pas des photos de la recette elle-même. Les autres ont un dessin ; tu peux mettre ta propre photo.
- **Thermomix** : aucun envoi vers le TM5, Vorwerk ne propose pas cet accès. Les recettes officielles s'ouvrent dans Cookidoo.
- **Minuteurs** : ils restent exacts si l'application est fermée, mais iOS ne les laisse sonner que si Cuisine 360 est à l'écran.
- **Ninja** : recettes plafonnées à 200 °C, les documents consultés se contredisant sur le maximum.
- **Yaourtière** : aucune recette pour les programmes « desserts », dont les durées n'ont pas été trouvées. Vérifie les faisselles avec la notice.
- **Allergènes et budget** : calculés à partir des ingrédients et de prix moyens indicatifs. L'étiquette prime.

## Pour un développeur

```bash
npm install
npm run dev            # http://localhost:3000
npm test               # calculs, catalogue, recherche, frigo, courses, menus
npm run build && npm start
BASE=http://localhost:3000 npm run test:e2e     # parcours iPhone (Playwright requis)
BASE=http://localhost:3000 node tests/api.mjs   # serveur, avec une base de TEST vide et les variables ci-dessus
```

- `data/ingredients.txt`, `data/recettes/*.txt` : source du catalogue. `npm run donnees` le reconstruit et refuse toute recette incohérente.
- `data/photos.json` : auteur, licence et source des photos.
- `src/lib` : règles métier. `src/client` : stockage IndexedDB, synchronisation, minuteurs. `src/server` : base, accès, IA, tâche hebdomadaire.
- Les données restent d'abord sur l'appareil ; la synchronisation garde la dernière modification de chaque élément.
