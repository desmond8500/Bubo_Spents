# Bubo Spents

<img src="public/logo.svg" alt="" width="72" align="right">

Application mobile et web de gestion des dépenses d'un foyer, construite avec **Ionic 8**, **Vue 3** et **Capacitor 7**.
Elle fonctionne hors ligne et se synchronise avec l'API Laravel [Bubo_Server](https://github.com/desmond8500/Bubo_Server).

**[Télécharger la dernière version Android](https://github.com/desmond8500/Bubo_Spents/releases/latest)** ·
**[Documentation complète](docs/README.md)**

## Fonctionnalités

- **Dépenses** générales (du foyer, liées au catalogue) et personnelles, mois par mois, déplaçables de l'une à l'autre
- **Budget commun** : crédits, report d'un mois sur l'autre, remise à 0 chaque année, solde en temps réel
- **Charges mensuelles** (loyer, abonnements…) : rappel de ce qui reste à payer chaque mois, paiement transformé en dépense
- **Événements** (mariage, baptême, voyage…) : dépenses prévues et payées, budget, participations reçues en argent ou en nature, partage avec un autre utilisateur
- **Revenus**, **emprunts et prêts** à plusieurs personnes avec remboursements en plusieurs fois
- **Catalogue** d'articles, catégories, marques et fournisseurs, avec fusion des doublons
- **Achats à faire** : liste de courses commune, rangée par fournisseur, qui devient dépense une fois achetée
- **Cuisine** : recettes et idées de repas du jour
- **Statistiques** par catégorie, par mois et par année
- **Comptes et rôles** (administrateur, membre, lecteur), journal d'activité, mot de passe oublié par e-mail
- **Verrouillage** par empreinte ou visage, import CSV, interface adaptée au téléphone, à la tablette et à l'ordinateur

## Démarrage rapide

```bash
npm install
npm run dev        # application web sur http://localhost:5173
npm run apk        # APK Android de debug (JDK 21 et SDK Android requis)
```

## Documentation

| | |
| --- | --- |
| [Guide d'utilisation](docs/guide-utilisateur.md) | Chaque écran, les gestes, les rôles |
| [Installation](docs/installation.md) | APK Android, version web, iPhone, problèmes d'installation |
| [Architecture](docs/architecture.md) | Code, modèle de données, synchronisation, droits, sécurité, API |
| [Développement et publication](docs/developpement.md) | Compiler, publier une release, signer l'APK, import CSV, ajouter une fonctionnalité |
| [Extension Firefox](extension-firefox/README.md) | Importer des articles depuis le site d'une boutique (Auchan Sénégal…) |

Avancement : [todo.md](todo.md).
