# Architecture

[← Sommaire](README.md)

## Vue d'ensemble

```
┌──────────────────────────── Appareil ────────────────────────────┐        ┌──────── Bubo_Server ────────┐
│  Vue 3 + Ionic 8 (écrans)                                        │        │  Laravel + Sanctum           │
│        │                                                         │  HTTPS │                              │
│  services/store.ts ── état réactif ── Capacitor Preferences      │ ─────► │  POST /api/sync              │
│  (données locales, lignes "synced: false" en attente)            │ ◄───── │  (upsert par uuid, droits,   │
│                                                                  │        │   journal) + base SQL        │
│  Android : Capacitor 7 (WebView) · Web : PWA (service worker)    │        │                              │
└──────────────────────────────────────────────────────────────────┘        └──────────────────────────────┘
```

| Couche | Technologie |
| --- | --- |
| Interface | Vue 3 (Composition API, `<script setup>`), Ionic 8, ionicons, TypeScript |
| Build | Vite 5, vue-tsc |
| Mobile | Capacitor 7 (Android) ; plugins `@capacitor/preferences`, `@capacitor/app`, `@aparajita/capacitor-biometric-auth` |
| Web | PWA : `public/manifest.webmanifest`, service worker `public/sw.js` (jamais dans l'application Android, jamais pour l'API) |
| Réseau | axios (`services/api.ts`), jeton Bearer Sanctum |
| Serveur | [Bubo_Server](https://github.com/desmond8500/Bubo_Server) (Laravel, PHP 8.4) |

## Organisation du code

```
src/
├── main.ts, App.vue          Démarrage : réglages, session, données locales, verrouillage, montage
├── router/index.ts           Routes (onglets, pages d'entités génériques, pages publiques)
├── theme/variables.css       Couleurs, adaptation téléphone / tablette / ordinateur
├── views/                    Écrans
│   ├── EntityPage.vue        Liste générique d'une entité (recherche, mois, actions, fusion…)
│   ├── SummaryPage.vue       Résumé du mois et budget        StatsPage.vue      Statistiques
│   ├── SearchPage.vue        Recherche dans toutes les données (services/search.ts)
│   ├── MorePage.vue          « Plus » : rubriques sans onglet sur téléphone
│   ├── CatalogPage.vue       Accueil du catalogue            ShoppingPage.vue   Achats à faire
│   ├── MenuPage.vue          Cuisine : menu du jour           SettingsPage.vue   Paramètres
│   ├── LoginPage.vue, ForgotPasswordPage.vue                 Connexion, mot de passe oublié
│   └── ImportPage.vue, UsersPage.vue, JournalPage.vue        Import CSV, rôles, journal (admin)
├── components/
│   ├── EntityForm.vue        Formulaire générique, construit à partir de la définition de l'entité
│   ├── RefPicker.vue         Choix d'un élément lié avec recherche et création rapide
│   ├── LoanView.vue, EventView.vue, RecipeView.vue   Fiches détaillées (emprunt, événement, recette)
│   ├── MergeModal.vue        Fusion des doublons          ImagePicker.vue   Photos
│   └── AppLock.vue           Écran de verrouillage biométrique
└── services/
    ├── entities.ts           Définition de toutes les entités (champs, libellés, partage) : le cœur du modèle
    ├── store.ts              État local, persistance, ajout / modification / suppression, synchronisation
    ├── api.ts, auth.ts, session.ts, settings.ts, permissions.ts
    ├── budget.ts, loans.ts, events.ts, shopping.ts, transfer.ts, menu.ts, stats.ts, merge.ts
    └── csv.ts, importer.ts, importPlan.ts, importExpenses.ts, image.ts, biometric.ts, updates.ts
```

### Entités génériques

Chaque type de donnée est décrit une seule fois dans `services/entities.ts` : ses champs (type, obligatoire, section,
condition d'affichage…), son libellé, son sous-titre, son montant, s'il est **commun** (`shared`) ou **collaboratif**
(`collaborative`). `EntityPage.vue` et `EntityForm.vue` s'en servent pour afficher la liste et le formulaire. Les écrans
particuliers (Résumé, fiches, Achats, Cuisine) s'appuient sur les mêmes données.

## Modèle de données

Toutes les lignes ont un `uuid` (créé sur l'appareil), `updated_at`, et côté serveur `user_id` et la suppression douce.
Les liens entre tables passent par les `uuid` (`article_uuid`, `evenement_uuid`…), ce qui permet de tout créer hors ligne.

| Entité | Portée | Champs principaux |
| --- | --- | --- |
| `budgets` | Commune | `montant`, `description`, `date` (crédits du budget) |
| `categories` | Commune | `nom`, `description` |
| `marques`, `fournisseurs` | Commune | `nom`, `description`, `logo` |
| `articles` | Commune | `nom`, `prix`, `categorie_uuid`, `unite`, `poids`, `marque_uuid`, `fournisseur_uuid`, `images`, `reference`, `description`, `caracteristiques` |
| `depenses` | Commune | `article_uuid`, `categorie_uuid`, `quantite`, `montant`, `mode_paiement`, `date` |
| `recettes` | Commune | `nom`, `moments`, `type_plat`, `personnes`, `duree`, `difficulte`, `ingredients`, `etapes`, `images`, `description` |
| `achats` | Commune, collaborative | `article_uuid` ou `designation`, `quantite`, `montant_estime`, `fournisseur_uuid`, `urgent`, `fait`, `fait_le`, `note` |
| `depenses_personnelles` | Privée | `designation`, `categorie_uuid`, `quantite`, `montant`, `mode_paiement`, `date` |
| `charges` | Privée | `article_uuid`, `designation`, `categorie_uuid`, `quantite`, `montant`, `destination` (personnelle / generale), `mode_paiement`, `date_debut`, `date_fin`, `note` |
| `revenus` | Privée | `montant`, `description`, `mode_paiement`, `date` |
| `emprunts` | Privée | `sens` (emprunt / prêt), `montant`, `description`, `parts` (personne et montant), `mode_paiement`, `date` |
| `personnes` | Privée | `nom`, `telephone`, `note` |
| `remboursements` | Privée | `emprunt_uuid`, `personne_uuid`, `montant`, `date`, `note` |
| `evenements` | Privée, partageable | `nom`, `type`, `date`, `date_fin`, `lieu`, `budget`, `description` |
| `depenses_evenements` | Suit l'événement | `evenement_uuid`, `designation`, `categorie_uuid`, `montant_prevu`, `effectuee`, `montant`, `date`, `mode_paiement`, `note` |
| `participations_evenements` | Suit l'événement | `evenement_uuid`, `personne_uuid`, `nature` (argent / nature), `montant`, `description`, `mode_paiement`, `date`, `note` |
| `taches_evenements` | Suit l'événement | `evenement_uuid`, `liste`, `titre`, `faite`, `echeance`, `note` |

**Plafonds** (`services/caps.ts`) : `categories.plafond` comparé aux dépenses générales du mois ; alerte à la saisie, rien n'est bloqué.

**Rappels** (`services/reminders.ts`) : notifications locales recalculées à chaque changement des données ou des réglages ; aucun
appel au serveur. L'échéance d'un emprunt est le champ `emprunts.echeance`.

Payer une charge crée une dépense (`depenses` ou `depenses_personnelles`) qui porte `charge_uuid` : la charge est payée pour un
mois quand une dépense de ce mois y est liée (`charges.ts`).

Les totaux (budget du mois, reste à rembourser, reste à payer d'un événement, dons…) ne sont pas stockés : ils sont
calculés sur l'appareil (`budget.ts`, `loans.ts`, `events.ts`, `shopping.ts`).

## Synchronisation hors ligne

1. **Écriture locale** : `add`, `update`, `remove` (`store.ts`) modifient l'état, marquent la ligne `synced: false`
   (une suppression devient `deleted: true`) et l'enregistrent dans Capacitor Preferences (clé `bubo_spents_<entité>`).
2. **Envoi** : `sync()` envoie à `POST /api/sync` toutes les lignes en attente, groupées par entité.
3. **Serveur** : pour chaque ligne, il vérifie les droits, crée ou met à jour par `uuid` (ou supprime), journalise, puis
   renvoie **l'état complet** : les données communes de tous et les données privées de l'utilisateur, plus `moi`
   (rôle à jour) et `refuses` (écritures refusées, par entité).
4. **Remplacement** : l'appareil remplace ses données par la réponse. Une entité que le serveur ne connaît pas encore
   (migration pas lancée) est gardée telle quelle en local.

La synchronisation part avec le bouton ↻, en tirant une liste, et automatiquement toutes les 8 h tant que l'application
est ouverte (vérification toutes les 15 min). En cas de modifications concurrentes, la dernière envoyée l'emporte.

## Droits

Appliqués deux fois : sur l'appareil pour l'affichage (`services/permissions.ts`), et sur le serveur qui fait foi
(`SyncController::peutEcrire`).

- **Données privées** : seul leur propriétaire les lit et les écrit.
- **Événements partagés** (`services/sharing.ts`) : le propriétaire accorde `lecture` ou `modification` à un autre compte. Le
  serveur renvoie alors l'événement et son contenu à cette personne, avec `droit`, `proprietaire` et, pour le propriétaire
  seulement, `partages`. Seul le propriétaire supprime l'événement. Une participation saisie par un autre porte
  `personne_nom`, car les personnes restent privées.
- **Données communes** : tout le monde lit ; un lecteur n'écrit pas ; un membre crée et modifie ses lignes ; un
  administrateur modifie tout.
- **Données collaboratives** (`achats`) : tout membre modifie toutes les lignes ; un lecteur lit seulement.

## Sécurité

- **Authentification** : Laravel Sanctum. Le jeton est gardé dans Capacitor Preferences ; une réponse 401 renvoie à
  l'écran de connexion sans effacer les données locales.
- **Mot de passe oublié** : code à 6 chiffres envoyé par e-mail, stocké haché, valable 15 minutes, annulé après 5 erreurs ;
  la réponse ne révèle pas si le compte existe. Un administrateur peut aussi générer un mot de passe temporaire.
  Changer son mot de passe ferme les autres sessions.
- **Verrouillage biométrique** (`services/biometric.ts`, `components/AppLock.vue`) : empreinte, visage ou code du
  téléphone, à l'ouverture et après 30 s en arrière-plan. Application installée uniquement.
- **Limites de débit** : connexion, inscription et réinitialisation limitées côté serveur.
- **Journal** : connexions, changements de rôle et de mot de passe, écritures. Le contenu des données privées n'y figure pas.

## API du serveur

Résumé ; le détail est dans le [README de Bubo_Server](https://github.com/desmond8500/Bubo_Server#readme).

| Méthode et chemin | Accès | Rôle |
| --- | --- | --- |
| `POST /api/register`, `POST /api/login` | Public | Créer un compte, se connecter (renvoie `token` et `user`) |
| `POST /api/forgot-password`, `POST /api/reset-password` | Public | Code par e-mail, puis nouveau mot de passe |
| `GET /api/me`, `POST /api/logout`, `POST /api/password` | Connecté | Profil, déconnexion, changer le mot de passe |
| `POST /api/sync` | Connecté | Synchronisation (voir plus haut) |
| `GET /api/utilisateurs` | Connecté | Comptes avec qui partager (nom seulement, sans e-mail) |
| `POST /api/evenements/{uuid}/partages` | Propriétaire | Partager un événement (`user_id` ou `email`, `droit`) ou changer un droit |
| `DELETE /api/evenements/{uuid}/partages/{id}` | Propriétaire, ou soi-même | Retirer un accès, quitter un événement |
| `GET /api/{entité}` | Connecté | Lecture d'une table |
| `GET /api/export/{marques\|fournisseurs\|articles}?format=csv\|json` | Connecté | Export du catalogue |
| `GET /api/users`, `PATCH /api/users/{id}`, `POST /api/users/{id}/password` | Admin | Utilisateurs, rôles, mot de passe temporaire |
| `GET /api/journal` | Admin | Journal d'activité |
