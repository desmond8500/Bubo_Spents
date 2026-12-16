# Bubo Spents

Application mobile et web (Ionic 8 + Vue 3) de suivi des dépenses quotidiennes.
Les données sont enregistrées localement (Capacitor Preferences) puis synchronisées avec l'API Laravel
du repo [Bubo_Server](https://github.com/desmond8500/Bubo_Server).

## Démarrage

```bash
npm install
cp .env.example .env   # optionnel : VITE_API_URL pour viser un autre serveur (par défaut https://buboserver.yonkou.info/api)
npm run dev
```

## Build Android en une commande

Android Studio n'est pas nécessaire. Il faut :

- un **JDK 21** (la commande `java` dans le PATH) ;
- le **SDK Android**, dont les [outils en ligne de commande](https://developer.android.com/studio#command-line-tools-only) suffisent,
  avec la variable `ANDROID_HOME` qui pointe vers son dossier.

```bash
# une seule fois, avec les outils en ligne de commande installés
sdkmanager --sdk_root="$ANDROID_HOME" "platform-tools" "platforms;android-35" "build-tools;35.0.0"
sdkmanager --sdk_root="$ANDROID_HOME" --licenses
```

Si Gradle réclame une autre version de plateforme, installez celle qu'il indique avec `sdkmanager`.

```bash
npm run apk       # installe si besoin, build, crée le projet Android, produit l'APK de debug
npm run android   # même préparation, puis ouvre le projet dans Android Studio
```

L'APK est écrit dans `android/app/build/outputs/apk/debug/app-debug.apk` (le dossier `android/` est généré
localement et ignoré par git). Autres scripts : `npm run build` (vérification des types + build web),
`npm run build:web` (build web seul), `npm run typecheck`.

## Logo, icône et splash screen

Le logo (hibou indigo et ambre, une pièce sur le ventre) est dans `public/logo.svg` (web, écran de connexion,
favicon). L'icône et les écrans de démarrage sont dans `assets/` :

| Fichier | Rôle |
| --- | --- |
| `icon-only.png` | icône plein cadre (1024 px) |
| `icon-foreground.png`, `icon-background.png` | icône adaptative Android (le hibou reste dans la zone sûre) |
| `splash.png`, `splash-dark.png` | écran de démarrage clair et sombre (2732 px) |

`npm run apk` les convertit automatiquement aux tailles Android (`npm run assets` pour le faire seul).
Les sources vectorielles sont dans `assets/svg/`.

## Emprunts et prêts à plusieurs personnes

- Un emprunt a un **sens** : « On me prête » (je dois) ou « Je prête » (on me doit).
- Il peut concerner **plusieurs personnes** : une part chacune ; le montant total est la somme des parts.
  Les personnes se gèrent depuis l'icône en haut de la page Emprunts (ou se créent depuis le formulaire).
- Les **remboursements se font en plusieurs fois** : la fiche de l'emprunt montre pour chaque personne sa part,
  ce qui est remboursé et le reste, avec un bouton « Rembourser » (ou « Reçu » pour un prêt) prérempli du reste.
  « Tout rembourser » enregistre un versement du reste pour chaque personne ; un glissement « Soldé » fait de même.
- En tête de liste : « Je dois » et « On me doit » ; « Par personne » donne le solde de chacun (toucher une personne
  filtre la liste). Un ancien emprunt coché « Remboursé » sans versement reste considéré comme remboursé.
- Côté serveur : `php artisan migrate` (tables `personnes`, `remboursements`, colonnes `emprunts.sens` et `parts`).

## Mot de passe oublié

- Écran de connexion > **Mot de passe oublié ?** : saisir son e-mail, recevoir un code à 6 chiffres (valable 15 minutes),
  puis choisir un nouveau mot de passe. La session s'ouvre directement et les autres appareils sont déconnectés.
- Sans e-mail (serveur d'envoi pas configuré, adresse inaccessible) : Paramètres > Utilisateurs et rôles > icône **clé** ;
  l'administrateur obtient un mot de passe temporaire à transmettre (affiché une seule fois).
- Paramètres > **Changer le mot de passe** : mot de passe actuel puis nouveau (à faire après un mot de passe temporaire).

## Verrouillage par empreinte ou visage

Paramètres > Sécurité > **Verrouiller avec l'empreinte** (ou « le visage », « Face ID » selon l'appareil), dans l'application
installée uniquement (pas sur le web) :

- l'activer (comme le désactiver) demande d'abord une identification réussie ;
- l'application se verrouille à l'ouverture et au retour après plus de 30 secondes ailleurs ; un écran masque alors les données
  et la demande s'affiche d'elle-même (bouton « Déverrouiller » pour recommencer) ;
- le code, le schéma ou le mot de passe du téléphone restent acceptés en secours (capteur sale, visage non reconnu…) ;
- sans empreinte, visage ni code enregistré sur le téléphone, le réglage est grisé.

Plugin : `@aparajita/capacitor-biometric-auth` (le droit `USE_BIOMETRIC` est ajouté par le plugin à la compilation Android).
Pour une future version iPhone, ajouter `NSFaceIDUsageDescription` dans `ios/App/App/Info.plist`.

## Achats à faire

Catalogue > **Achats à faire** (raccourci dans le Résumé dès qu'il reste quelque chose à acheter) : la liste de courses
commune au foyer.

- **Ajout rapide** en haut : « 2 savons », « riz x3 »… Un article du catalogue au même nom est repris avec son fournisseur
  et son prix ; le bouton + ouvre le formulaire complet (article ou texte libre, quantité, prix estimé, fournisseur, urgent, note).
- **Par fournisseur** (par défaut) : un groupe par fournisseur avec le nombre d'articles et le total estimé, « Sans fournisseur »
  à la fin ; **Liste** : tout ensemble. Dans chaque groupe, les urgents d'abord. Le choix est retenu sur l'appareil.
- **Je suis chez…** : n'affiche que ce qu'il faut acheter chez un fournisseur ; les ajouts rapides lui sont alors rattachés.
- **Cocher** un article le passe dans « Achetés » (annulable) et propose de l'enregistrer **en dépense** : générale s'il vient
  du catalogue, perso sinon, avec quantité, montant et date préremplis. « Retirer de la liste » efface les achetés (annulable).
- Liste partagée et **collaborative** : tout membre peut ajouter, cocher ou modifier n'importe quel achat ; un lecteur la consulte.

## Déplacer une dépense

Une dépense peut passer des **générales** aux **perso** ou à un **événement**, et inversement : glisser la ligne
(ou bouton « … » à la souris) > **Déplacer**, puis choisir la destination. Dans la fiche d'un événement, le même geste
sur une dépense l'envoie vers les générales, les perso ou un autre événement. « Annuler » remet tout comme avant.

- Vers les générales, il faut un article du catalogue : celui du même nom est repris, sinon il est créé
  (prix = montant ÷ quantité ; un lecteur ne peut pas envoyer vers les générales).
- Vers un événement, la dépense arrive payée, avec le même montant prévu ; une quantité différente de 1 est notée
  dans la désignation (« Tissu wax (x2) ») et reprise si la dépense en ressort.
- Une dépense d'événement seulement prévue ne peut aller que vers un autre événement.
- Une dépense générale saisie par quelqu'un d'autre ne peut être déplacée que par un administrateur.

## Événements : dépenses prévues et payées

Dépenses > **Événements** sert à préparer un mariage, un baptême, un anniversaire, un voyage… :

- Un événement a un nom, un type, une date (et une date de fin), un lieu et, s'il le faut, un **budget prévu** (enveloppe).
- Sa fiche liste ses dépenses en deux groupes : **À payer** (montant prévu) et **Payées** (montant réel, date, mode de paiement).
  Le bouton « Payé » d'une dépense prévue la passe en payée au montant prévu, daté du jour (annulable) ;
  sans estimation, le formulaire s'ouvre pour saisir le montant. Glisser une dépense payée permet de la repasser en prévision.
- En tête de fiche : **Prévu**, **Payé** et **Reste à payer**, la marge ou le dépassement par rapport au budget
  (coût estimé = payé + reste à payer), et l'écart entre payé et prévu sur les dépenses déjà réglées.
- La liste des événements affiche ce qui est payé et ce qui reste à payer, au total et par événement.
- **Participations** : l'onglet « Participations » de la fiche note les dons reçus, en argent (montant, mode de paiement)
  ou en nature (description et valeur estimée), avec la personne qui donne (choisie ou créée dans la liste des personnes) et la date.
  La fiche affiche les dons reçus et ce qui reste à votre charge (coût estimé − dons en argent ; un excédent s'affiche comme tel).
  Les dons en nature sont montrés à part et ne réduisent pas le reste à charge.
- Dupliquer un événement reprend ses dépenses comme prévisions (rien n'est marqué payé) ; le supprimer supprime aussi ses dépenses et ses participations
  (« Annuler » les rétablit).
- Données privées : chacun ne voit que ses événements. Elles ne comptent pas dans le résumé du mois ni dans le budget commun.
- Côté serveur : `php artisan migrate` (tables `evenements`, `depenses_evenements` et `participations_evenements`).

## Cuisine : recettes et menu du jour

L'onglet **Cuisine** propose chaque jour un petit-déjeuner, un déjeuner, un dîner et un menu de fête
(entrée, plat, dessert, boisson selon les recettes disponibles). Les propositions changent chaque jour, restent
les mêmes toute la journée, ne se répètent pas dans la journée et évitent celle de la veille au même repas.
Le bouton « mélanger » d'un repas passe à une autre idée ; les flèches permettent de préparer les jours suivants.

Une recette (donnée commune, synchronisée) indique pour quels repas elle convient, son type de plat, le nombre de
personnes, la durée, la difficulté, les ingrédients et les étapes (une ligne chacun) et des photos. Sa fiche
permet de cocher les ingrédients et recalcule les quantités en tête de ligne selon le nombre de personnes.
Côté serveur, il faut lancer `php artisan migrate` (table `recettes`).

## Doublons et articles mal nommés

- **Mal nommé, sans doublon** : ouvrez l'article (ou la marque, le fournisseur) et corrigez le nom. Les dépenses
  pointent vers l'article par son `uuid`, elles affichent donc le nouveau nom sans autre manipulation.
- **Doublons** : dans Catalogue > Articles, Marques ou Fournisseurs, le bouton de fusion en haut liste les
  doublons probables (même nom sans tenir compte des accents, de la casse, de la ponctuation, du pluriel,
  de « (copie) », ou à une faute de frappe près). On peut aussi glisser une ligne puis « Fusionner », ou chercher
  à la main les éléments à réunir.
  On choisit l'élément conservé (le plus utilisé est proposé) et le nom final. Les dépenses (pour les articles)
  ou les articles (pour les marques et fournisseurs) sont rattachés à l'élément conservé, ses champs vides sont
  complétés par ceux des doublons, puis les doublons sont supprimés. Tout part au serveur à la synchronisation.
- La fusion n'est permise que si l'on peut modifier toutes les lignes concernées : en pratique un administrateur,
  ou un membre sur ses propres lignes.

## Synchronisation

Chaque ligne créée hors ligne reçoit un `uuid` et `synced: false`. Le bouton de synchronisation envoie
les lignes en attente à `POST /api/sync`, puis remplace les données locales par celles du serveur.

Voir [todo.md](todo.md) pour l'avancement.

Une synchronisation automatique part toutes les 8 h tant que l'application est ouverte (désactivable dans Paramètres). Application fermée, elle ne peut pas tourner : le rattrapage se fait à l'ouverture suivante.

## Budget

Le budget est commun. N'importe qui peut le créditer (Résumé > Budget). Solde du mois = report du mois précédent + crédits − dépenses **générales** de tous les utilisateurs. Les dépenses personnelles n'y entrent pas.

## Application web (PWA)

`npm run build` produit une PWA installable (manifest, icônes, service worker `public/sw.js`). Le service worker n'est enregistré que sur le web, jamais dans l'application Android. Les appels à l'API ne sont jamais mis en cache.

## Importer des données (CSV)

**Dépenses** : colonnes `date` (AAAA-MM-JJ ou JJ/MM/AAAA), `designation`, `boutique`, `prix`, `quantite`, `montant`, `categorie` (les autres colonnes, comme `auteur`, sont ignorées). Une ligne = un achat ajouté aux dépenses générales du compte connecté. Les articles, boutiques (fournisseurs) et catégories inconnus sont créés ; le prix de l'article est celui du dernier achat. Un achat déjà présent (même article, date, quantité, montant) est ignoré : on peut relancer le même fichier sans doublon.

Paramètres > Importer. Fichier CSV avec ligne d'en-tête, séparateur `;`, `,` ou tabulation, UTF-8 ou Windows-1252 ; 2 Mo et 2000 lignes maximum.

| Type | Colonnes |
| --- | --- |
| Marques, fournisseurs | `nom`, `description`, `logo` (adresse http/https) |
| Articles | `nom`, `prix`, `reference`, `unite` (piece, kg, g, l, ml, m, paquet, carton, sac, boite), `poids`, `description`, `caracteristiques`, `categorie`, `marque`, `fournisseur`, `images` (adresses http/https séparées par `\|`, 5 maximum) |

Les lignes déjà présentes (même nom, ou même nom + marque + fournisseur pour un article) sont ignorées : réimporter un fichier ne crée pas de doublons. Les marques, fournisseurs et catégories inconnus cités par des articles sont créés. Les lignes invalides sont refusées avec leur numéro de ligne. L'export correspondant est fourni par l'API serveur (`/api/export/{marques|fournisseurs|articles}?format=csv|json`).

## Statistiques

Résumé > icône graphique : total, nombre, moyenne, répartition par catégorie et plus gros postes, par mois ou par année (barres mois par mois), pour les dépenses générales (tous) ou personnelles (les vôtres).

## Dépense personnelle depuis un article

À la création, « Choisir un article existant » préremplit la désignation, la catégorie de l'article et le montant (prix × quantité).

## Confort d'utilisation

- Les choix des listes déroulantes sont triés par ordre alphabétique (accents et casse ignorés) ; les longues listes s'ouvrent en plein écran.
- Les listes de dépenses, revenus et emprunts montrent les plus récents d'abord ; le catalogue est classé par nom.
- Supprimer une ligne affiche « Annuler » pendant 4 secondes au lieu d'une confirmation.
- Tirer une liste vers le bas la synchronise. Le bouton « Enregistrer » reste visible en bas des formulaires.

## Dépenses par mois

Les listes de dépenses (générales et personnelles) affichent un mois à la fois, avec le nombre de dépenses et le total du mois ; les flèches changent de mois. La recherche porte sur tous les mois.

## Recherche d'un article et affichage progressif

Les champs « Article », « Catégorie », « Marque »… ouvrent une liste avec recherche (accents et casse ignorés, nom et détail). Les longues listes, dans ces fenêtres comme dans les écrans de l'application, ne dessinent que 40 lignes à la fois et chargent la suite en défilant.

## Publier un APK sur GitHub

Créer un tag lance la compilation sur GitHub (onglet Actions) et publie `bubo-spents-vX.Y.Z.apk` dans « Releases » :

```bash
git tag v0.1.0 && git push origin v0.1.0
```

Sans clé enregistrée, l'APK est signé avec une clé temporaire : il s'installe, mais il faut désinstaller l'ancienne version avant d'installer la suivante. Pour que les mises à jour s'installent par-dessus, créez une clé une seule fois et ajoutez-la aux secrets du dépôt (Settings > Secrets and variables > Actions) :

```bash
keytool -genkeypair -keystore bubo.jks -alias bubo -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 bubo.jks     # valeur de ANDROID_KEYSTORE_BASE64
```

Secrets attendus : `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD` (le même mot de passe pour le fichier et la clé) et `ANDROID_KEY_ALIAS` (`bubo`). Gardez `bubo.jks` en lieu sûr : le perdre empêche toute mise à jour.

## Téléphone, tablette et ordinateur

L'interface s'adapte à la largeur de l'écran (règles dans `src/theme/variables.css`) :

- **Téléphone** (moins de 768 px) : onglets en bas ; sur les très petits écrans (380 px et moins), les onglets sont resserrés.
  Le bouton « + » ne masque plus la dernière ligne des listes.
- **Tablette** (768 px et plus) : le contenu est centré dans une colonne de 880 px (1200 px pour Résumé, Cuisine
  et Statistiques), les formulaires s'ouvrent dans une fenêtre plus grande, les repas du jour s'affichent sur deux colonnes.
- **Ordinateur** (992 px et plus) : les onglets passent dans un rail vertical à gauche ; le Résumé place le bandeau
  et le budget à gauche, les détails à droite ; les Statistiques mettent catégories et plus gros postes côte à côte.
- **Souris** : chaque ligne de liste a un bouton « … » qui ouvre ses actions (dupliquer, fusionner, supprimer, et
  « Remboursé » pour les emprunts) sans avoir à glisser.
- **Zoom** : la version web autorise le zoom (accessibilité) ; l'application Android garde la WebView sans zoom
  (réglage par défaut de Capacitor).
