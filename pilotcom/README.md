# PILOT'COM — Assistant de pilotage et de gestion du commandement

**Livrable : `PILOTCOM.html`**. C'est un fichier unique et autonome : double-cliquez dessus pour l'ouvrir dans Edge, Chrome ou Firefox sous Windows. Il ne nécessite ni installation, ni serveur, ni connexion.

## Principes

- **Fonctionnement hors ligne.** La politique de sécurité du fichier (CSP) interdit tout accès réseau : aucune API, aucun CDN, aucune télémétrie.
- **Enregistrement local.**
  - Les données sont enregistrées automatiquement dans le stockage local du navigateur.
  - Une copie automatique dans un fichier est possible sous Chrome et Edge.
  - Des sauvegardes JSON peuvent être exportées et importées, avec un chiffrement facultatif : AES-GCM 256 bits, clé dérivée du mot de passe par PBKDF2-SHA256 (310 000 itérations).
- **Verrouillage d'écran.** Il masque l'affichage mais **ne chiffre pas** les données stockées.
- **Documents générés.** Ce sont des **projets**, jamais présentés comme validés ou signés.
- **Démonstration.** Les données sont entièrement fictives et pseudonymisées.

## Structure des sources

| Élément | Contenu |
|---|---|
| `src/template.html` | Squelette et CSP |
| `src/style.css` | Thèmes clair et sombre, mise en page, impression A4 |
| `src/01-05` | Socle : état, persistance, chiffrement, base de données, interface, moteur d'alertes et d'échéances |
| `src/10-30` | Modules métier, assistant, statistiques, données, paramètres, aide |
| `src/99-main.js` | Démarrage |

Construction :

```
python3 build.py            # produit PILOTCOM.html
```

## Tests

Les tests Playwright avec Chromium couvrent un module chacun, de `t1` à `t11` :

```
node tests/t11-data-settings.js PILOTCOM.html
```
