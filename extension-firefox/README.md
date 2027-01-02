# Extension Firefox : importer des articles

Lit les produits affichés sur le site d'une boutique (Auchan Sénégal, et la plupart des autres boutiques en ligne) et les ajoute au catalogue commun de Bubo Spents.

## Utilisation

1. Ouvrir un rayon ou une fiche sur [auchan.sn](https://www.auchan.sn), puis cliquer sur l'icône Bubo Spents : un panneau s'ouvre à côté de la page.
2. Se connecter avec son compte Bubo Spents. L'adresse du serveur se change sous « Serveur ».
3. Cocher les articles, corriger au besoin le nom ou le prix, choisir la catégorie et le fournisseur, puis « Importer ».

La sélection est conservée quand on change de page ou de rayon. Un article déjà au catalogue n'est pas ajouté deux fois : si son prix a changé, l'import le met à jour. Seuls son auteur et les administrateurs peuvent modifier ce prix.

L'extension ne lit que la page affichée : elle ne parcourt pas le site toute seule. Sur une autre boutique qu'Auchan, cliquer sur l'icône pour lui donner accès à la page.

## Installation

- **Pour essayer** (jusqu'à la fermeture de Firefox) : `about:debugging#/runtime/this-firefox` → « Charger un module complémentaire temporaire » → choisir le fichier `.zip`, ou `manifest.json` de ce dossier.
- **Durablement** : Firefox exige une extension signée par Mozilla. Créer une clé d'API sur <https://addons.mozilla.org/developers/addon/api/key/>, l'enregistrer dans les secrets GitHub `AMO_JWT_ISSUER` et `AMO_JWT_SECRET` du dépôt, puis lancer le workflow « Extension Firefox ». La release contient alors un fichier `.xpi` à ouvrir dans Firefox.

Firefox 140 ou plus récent, sur ordinateur.

## Nouvelle version

Augmenter `version` dans `manifest.json`, puis lancer le workflow. `npm run build:firefox` crée le paquet dans `dist-firefox/`.
