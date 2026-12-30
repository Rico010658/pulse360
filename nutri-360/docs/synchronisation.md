# Garmin et Apple Santé

## Ce qui est réellement disponible

| Donnée | Garmin (API personnelle) | Apple Santé |
|---|---|---|
| Pas, calories actives et de repos | Oui | Oui |
| Fréquence cardiaque, au repos | Oui | Oui, si une source l'écrit |
| Variabilité cardiaque | Oui | Garmin ne l'y recopie pas |
| Sommeil | Durée et score | Durée et phases, sans score |
| Poids, composition | Poids ; composition avec une balance compatible | Poids, masse grasse |
| Stress, Body Battery, minutes d'intensité | Oui | Non : propres à Garmin |
| VO₂ max | Après une activité qui la calcule | Si une source l'écrit |
| Activités | Oui | Oui |
| Temps de récupération | Champ non documenté des fichiers FIT, sans garantie | Non |
| Hydratation | Si tu la saisis dans Garmin Connect | Si une application l'écrit |

L'écran de synchronisation indique après chaque passage ce qui a été reçu, ce qui est vide et ce qui a échoué. Si une donnée vient des deux côtés, une seule source est retenue par jour ; les séances qui se recouvrent sont fusionnées.

## Quel chemin choisir

| Solution | Coût | Automatique | Données |
|---|---|---|---|
| Garmin par relais, dans l'application web | Gratuit | À l'ouverture | Garmin |
| Fichiers exportés | Gratuit | Non | Selon le fichier |
| Raccourci iOS | Gratuit | Non : un geste | Apple Santé, chiffres du jour |
| Version iOS native | Gratuite 7 jours à la fois, ou 99 € par an | À l'ouverture | Garmin et Apple Santé |

Commence par le relais Garmin : c'est lui qui apporte le plus de données.

## 1. Garmin par relais personnel

Garmin ne documente pas d'accès direct depuis un navigateur. Le relais est un petit programme sur **ton** compte Cloudflare (gratuit) : il garde ta clé Garmin et n'accepte que ton application et ton mot de passe.

1. Dans Garmin Connect sur le web, crée la clé : <https://connect.garmin.com/app/settings/personalApiToken>. Elle ne s'affiche qu'une fois et expire à la date choisie.
2. Crée un compte sur <https://dash.cloudflare.com>.
3. Dans `relais/wrangler.toml`, remplace `ORIGINE` par l'adresse de ton site, sans chemin : `https://<compte>.github.io`.
4. Sur un ordinateur avec Node :

   ```bash
   cd nutri-360/relais
   npx wrangler login
   npx wrangler deploy
   npx wrangler secret put GARMIN_API_KEY   # colle la clé Garmin
   npx wrangler secret put JETON            # mot de passe au hasard, 24 caractères au moins
   ```

5. Dans NUTRI 360 : **Réglages**, **Garmin et Apple Santé**. Saisis l'adresse affichée par `wrangler deploy` et le mot de passe `JETON`, choisis les données, donne ton accord.

N'écris jamais la clé ni le mot de passe dans un fichier du dépôt : il est public. En cas de doute, supprime la clé dans Garmin Connect.

## 2. Fichiers

Même écran, **Choisir un fichier** : activité `.fit`, CSV des activités Garmin Connect, archive d'export Garmin, `export.zip` d'Apple Santé (application Santé, ta photo, **Exporter toutes les données de santé**). L'analyse se fait sur l'iPhone.

## 3. Raccourci iOS

Dans l'application Raccourcis, crée un raccourci. Pour chaque donnée voulue :

1. **Rechercher des échantillons de santé** : type *Pas*, date de début *aujourd'hui*.
2. **Calculer des statistiques** : *Somme* pour les pas, les calories et l'eau ; *Moyenne* pour la fréquence cardiaque et la VFC.

Termine par **Texte**, une ligne par donnée, puis **Copier dans le presse-papiers** :

```
pas;[Date au format aaaa-MM-jj];[Somme des pas]
fc repos;[Date au format aaaa-MM-jj];[Moyenne]
```

Clés acceptées : `pas`, `kcal actives`, `kcal repos`, `fc`, `fc repos`, `vfc`, `sommeil` (minutes), `vo2`, `eau` (ml), `poids`. Dans NUTRI 360 : **Coller les données de l'app Raccourcis**. Toute ligne douteuse est refusée et signalée.

Les intitulés peuvent varier selon la version d'iOS.

## 4. Version iOS native

Il faut un Mac avec Xcode et un compte Apple. Avec un compte gratuit, l'application doit être réinstallée tous les 7 jours.

```bash
cd nutri-360
npm ci
npm run ios
npx cap open ios
```

Dans Xcode : cible **App**, **Signing & Capabilities**, choisis ton équipe, change l'identifiant `fr.nutri360.app` s'il est refusé, vérifie que **HealthKit** apparaît. Branche l'iPhone et lance.

La clé Garmin se colle alors directement dans l'application, sans relais. La version native et la version web ne partagent pas leurs données : passe par une sauvegarde pour les transférer. iOS ne dit jamais si une lecture a été refusée : une donnée vide peut être une autorisation manquante (Réglages iOS, **Santé**, **Accès aux données**).

## Garmin Connect vers Apple Santé

Dans Garmin Connect, active le partage avec Apple Santé. Il est à sens unique et ne couvre pas la VFC, le stress ni la Body Battery.
