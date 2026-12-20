# Installation

[← Sommaire](README.md)

## Android (APK)

1. Sur le téléphone, ouvrir la page [Releases](https://github.com/desmond8500/Bubo_Spents/releases) et télécharger le
   dernier fichier `bubo-spents-vX.Y.Z.apk`.
2. L'ouvrir. Android demande d'autoriser l'application qui l'ouvre (Chrome, Fichiers…) à **installer des applications
   inconnues** : l'autoriser, revenir en arrière, puis « Installer ».
3. Si Play Protect avertit que l'application est inconnue : « Plus de détails » > « Installer quand même ».

Android 6 ou plus récent est nécessaire.

### Mettre à jour

Télécharger et installer le nouvel APK de la même façon. La page de chaque release indique sa **signature** :

- **« votre clé »** : la mise à jour s'installe par-dessus l'ancienne version, les données restent ;
- **« clé temporaire »** : il faut d'abord **synchroniser**, puis **désinstaller** l'ancienne version, puis installer la
  nouvelle. Sinon Android refuse avec « Application non installée ». Pour en finir avec ce cas, voir
  [Signer l'APK](developpement.md#signer-lapk).

### Si l'installation échoue

| Message | Cause | Que faire |
| --- | --- | --- |
| « Application non installée », « Le package est en conflit avec un package existant » | Une version signée avec une autre clé est déjà installée | Synchroniser, désinstaller Bubo Spents, réinstaller. Vérifier qu'elle n'est pas restée dans un autre profil : Paramètres > Applications > Bubo Spents > ⋮ > « Désinstaller pour tous les utilisateurs » (profil professionnel, Dossier sécurisé Samsung) |
| « Bloquée par Play Protect » | Application hors Play Store | « Plus de détails » > « Installer quand même » |
| « Votre téléphone n'est pas autorisé à installer des applications inconnues » | Autorisation manquante | Autoriser l'application qui ouvre l'APK (Chrome, Fichiers…) dans ses réglages |
| « Une version plus récente est déjà installée » | L'APK est plus ancien que la version installée | Télécharger la dernière release |
| « Le package semble non valide » | Téléchargement incomplet | Télécharger le fichier de nouveau |

Avant de désinstaller, **synchronisez** : ce qui n'a pas encore été envoyé au serveur serait perdu.

## Version web

L'application tourne aussi dans un navigateur, sur ordinateur, tablette ou téléphone, à l'adresse où elle est déployée.
Elle s'**installe** comme une application (menu du navigateur > « Installer l'application », ou sur iPhone : Partager >
« Sur l'écran d'accueil ») et fonctionne hors ligne. Sur un PC Windows, le verrouillage utilise **Windows Hello**
(empreinte ou visage enregistrés dans Windows, code PIN en secours) : Paramètres > « Verrouillage biométrique ». Il faut
avoir configuré Windows Hello (Paramètres Windows > Comptes > Options de connexion) et ouvrir l'application en https.
Sur Mac, c'est Touch ID. Détails pour iPhone et iPad : [ci-dessous](#iphone-et-ipad-pwa).

## iPhone et iPad (PWA)

Il n'y a pas d'application iPhone publiée sur l'App Store : sur iPhone et iPad, on installe la **version web**, qui se
comporte comme une application (icône, plein écran, écran de démarrage, ouverture hors ligne).

1. Ouvrir l'adresse de l'application dans **Safari** (iOS 16.4 ou plus récent : Chrome, Edge ou Firefox conviennent aussi).
2. Toucher **Partager** (sur iOS 26 : **···** puis Partager).
3. Choisir **« Sur l'écran d'accueil »**, puis **Ajouter**.
4. Ouvrir désormais Bubo **depuis l'icône de l'écran d'accueil**.

Un message rappelle ces étapes au premier passage dans Safari ; il disparaît une fois fermé.

**Pourquoi installer plutôt que garder un onglet ?** Dans un onglet de Safari, iOS peut effacer les données locales
(dépenses pas encore synchronisées, copies de sauvegarde) après 7 jours sans visite. L'application installée a son propre
stockage, qui n'est pas effacé de cette façon. Synchronisez tout de même régulièrement.

Bon à savoir :

- les données de l'onglet Safari et celles de l'application installée sont **séparées** : synchroniser dans Safari avant
  d'installer, puis se connecter dans l'application ;
- **Exporter une sauvegarde** ouvre la feuille de partage d'iOS : choisir « Enregistrer dans Fichiers » (ou Mail, AirDrop…) ;
- les mises à jour s'installent seules à l'ouverture, comme sur les autres navigateurs ;
- le **verrouillage par Face ID** n'existe que dans l'application Android pour l'instant (pas dans une PWA).

Une vraie application iPhone sans App Store serait possible avec un identifiant Apple et un outil d'installation
(SideStore, AltStore…), mais elle devrait être renouvelée tous les 7 jours avec un compte gratuit.

## Serveur

L'application se connecte par défaut à `https://buboserver.yonkou.info/api`. Pour utiliser un autre serveur
[Bubo_Server](https://github.com/desmond8500/Bubo_Server), changer l'adresse dans Paramètres > Serveur, puis
« Tester la connexion ».
