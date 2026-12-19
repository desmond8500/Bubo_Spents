# Développement et publication

[← Sommaire](README.md)

## Lancer le projet

Prérequis : Node.js 22 et npm.

```bash
npm install
cp .env.example .env   # facultatif : VITE_API_URL pour viser un autre serveur
npm run dev            # http://localhost:5173
```

Sans `VITE_API_URL`, l'application utilise `https://buboserver.yonkou.info/api`. Pour un serveur local :
`VITE_API_URL=http://localhost:8000/api` (voir [Bubo_Server](https://github.com/desmond8500/Bubo_Server) pour le lancer).

| Commande | Effet |
| --- | --- |
| `npm run dev` | Serveur de développement |
| `npm run typecheck` | Vérification des types (vue-tsc) |
| `npm run build` | Vérification des types puis build web dans `dist/` (PWA) |
| `npm run build:web` | Build web seul |
| `npm run preview` | Sert `dist/` localement |
| `npm run apk` | Build web, projet Android, APK de debug |
| `npm run android` | Même préparation, puis ouvre Android Studio |
| `npm run assets` | Régénère icônes et écrans de démarrage Android depuis `assets/` |
| `npm run assets:ios` | Régénère les écrans de démarrage de la PWA iPhone / iPad (`public/splash/`, balises dans `index.html`) |

## Compiler l'APK sur son ordinateur

Android Studio n'est pas nécessaire. Il faut un **JDK 21** (`java` dans le PATH) et le **SDK Android** (les
[outils en ligne de commande](https://developer.android.com/studio#command-line-tools-only) suffisent), avec
`ANDROID_HOME` qui pointe vers son dossier :

```bash
# une seule fois
sdkmanager --sdk_root="$ANDROID_HOME" "platform-tools" "platforms;android-35" "build-tools;35.0.0"
sdkmanager --sdk_root="$ANDROID_HOME" --licenses

npm run apk
```

L'APK de debug est écrit dans `android/app/build/outputs/apk/debug/app-debug.apk`. Le dossier `android/` est généré par
`scripts/build-android.mjs` et ignoré par Git : les plugins Capacitor (biométrie, etc.) y sont ajoutés automatiquement.

Pour une future version iPhone (Capacitor iOS), ajouter `NSFaceIDUsageDescription` dans `ios/App/App/Info.plist`
pour le verrouillage par Face ID.

## Publier une version

Chaque changement livré passe la version de `package.json` (`npm version X.Y.Z --no-git-tag-version`), est poussé sur
`main`, puis publié comme release :

- **Depuis GitHub** : onglet Actions > **Release APK** > « Run workflow » > branche `main`, tag `vX.Y.Z` ;
- **ou en ligne de commande** : `git tag vX.Y.Z && git push origin vX.Y.Z`.

Le workflow `.github/workflows/release-apk.yml` installe les dépendances (`npm ci`), vérifie les types, compile, génère le
projet Android, fixe `versionName` (la version) et `versionCode` (numéro d'exécution du workflow, toujours croissant),
signe l'APK et publie `bubo-spents-vX.Y.Z.apk` sur la page [Releases](https://github.com/desmond8500/Bubo_Spents/releases).

`package-lock.json` doit rester à jour (`npm install` après tout changement de dépendance), sinon `npm ci` échoue.

### Signer l'APK

Sans clé enregistrée, l'APK est signé avec une **clé temporaire différente à chaque compilation** : il faut alors
désinstaller l'ancienne version avant chaque mise à jour, et la compilation affiche un avertissement. Pour signer
toujours avec la même clé, **une seule fois** :

1. Sur votre ordinateur (JDK 17 ou plus) : `bash scripts/create-keystore.sh`. Le script demande un mot de passe et produit
   `bubo-spents-release.jks` et `bubo-spents-release.jks.base64.txt` (ignorés par Git).
2. Sur GitHub : Settings > Secrets and variables > Actions > **New repository secret** :
   - `ANDROID_KEYSTORE_BASE64` : le contenu de `bubo-spents-release.jks.base64.txt` ;
   - `ANDROID_KEYSTORE_PASSWORD` : le mot de passe choisi ;
   - `ANDROID_KEY_ALIAS` : `bubo`.
3. Publier une release : sa page indique « Signature : votre clé ».
4. Sur chaque téléphone, une dernière fois : synchroniser, désinstaller, installer la nouvelle version.

Gardez le fichier `.jks` et son mot de passe en lieu sûr (gestionnaire de mots de passe, copie hors de l'ordinateur) :
les perdre empêche toute mise à jour par-dessus l'application. Ne les ajoutez jamais au dépôt.

## Logo, icône et écran de démarrage

Le logo est dans `public/logo.svg` (web, connexion, favicon). L'icône et les écrans de démarrage sont dans `assets/` :

| Fichier | Rôle |
| --- | --- |
| `icon-only.png` | Icône plein cadre (1024 px) |
| `icon-foreground.png`, `icon-background.png` | Icône adaptative Android |
| `splash.png`, `splash-dark.png` | Écran de démarrage clair et sombre (2732 px) |

Les sources vectorielles sont dans `assets/svg/`. `npm run apk` convertit le tout aux tailles Android ;
`npm run assets:ios` en tire les écrans de démarrage iPhone / iPad de la PWA.

## Importer des données (CSV)

Paramètres > Importer. Fichier CSV avec ligne d'en-tête, séparateur `;`, `,` ou tabulation, UTF-8 ou Windows-1252 ;
2 Mo et 2 000 lignes au plus. Réimporter le même fichier ne crée pas de doublons. Les lignes invalides sont refusées
avec leur numéro.

| Type | Colonnes |
| --- | --- |
| Dépenses | `date` (AAAA-MM-JJ ou JJ/MM/AAAA), `designation`, `boutique`, `prix`, `quantite`, `montant`, `categorie`. Une ligne = une dépense générale du compte connecté ; articles, boutiques (fournisseurs) et catégories inconnus sont créés |
| Marques, fournisseurs | `nom`, `description`, `logo` (adresse http/https) |
| Articles | `nom`, `prix`, `reference`, `unite` (piece, kg, g, l, ml, m, paquet, carton, sac, boite), `poids`, `description`, `caracteristiques`, `categorie`, `marque`, `fournisseur`, `images` (adresses séparées par `\|`, 5 au plus) |

L'export correspondant : `GET /api/export/{marques|fournisseurs|articles}?format=csv|json`.

## Adaptation aux écrans

Règles dans `src/theme/variables.css` :

- **Téléphone** (< 768 px) : onglets en bas, resserrés sous 380 px.
- **Tablette** (≥ 768 px) : contenu centré (880 px, 1200 px pour Résumé, Cuisine, Statistiques), formulaires en fenêtre.
- **Ordinateur** (≥ 992 px) : onglets dans un rail à gauche, mises en page sur deux colonnes.
- **Souris** : bouton « … » sur chaque ligne pour les actions sans glisser.

## Ajouter une fonctionnalité de données

Pour une nouvelle table synchronisée (exemple récent : `achats`) :

**Application**
1. `src/services/entities.ts` : ajouter la clé à `EntityKey` et la définition (champs, libellé, `shared` / `collaborative`).
2. `src/services/store.ts` : ajouter la clé (tableau vide) dans `state`.
3. Écran : une route `entityRoute(...)` dans `src/router/index.ts` suffit pour une liste simple ; sinon une page dédiée.
4. Logique de calcul dans un service dédié, comportements de formulaire dans `EntityForm.vue` si besoin.

**Serveur** ([Bubo_Server](https://github.com/desmond8500/Bubo_Server))
1. Migration (`uuid` unique, `user_id`, horodatage, suppression douce) et modèle (`$fillable`, `$casts`, `HasAuteur` si
   commune).
2. `SyncController` : ajouter à `MODELS`, à `SHARED` / `COLLABORATIVE` si besoin, et les règles de validation.
3. Tests dans `tests/Feature/Api/`, puis `php artisan migrate` au déploiement.

Tant que la migration n'est pas lancée, l'application garde les lignes de la nouvelle table sur l'appareil.

**Avant de livrer** : `npm run typecheck`, `npm run build`, mettre à jour cette documentation et `todo.md`, passer la
version, publier la release.
