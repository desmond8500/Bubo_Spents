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
« Sur l'écran d'accueil ») et fonctionne hors ligne. Le verrouillage par empreinte ou visage n'existe que dans
l'application Android.

## iPhone

Il n'y a pas d'application iPhone publiée. Sur iPhone, installer la **version web** depuis Safari (Partager > « Sur
l'écran d'accueil »). Une vraie application iPhone sans App Store serait possible avec un identifiant Apple et un outil
d'installation (SideStore, AltStore…), mais elle devrait être renouvelée tous les 7 jours avec un compte gratuit.

## Serveur

L'application se connecte par défaut à `https://buboserver.yonkou.info/api`. Pour utiliser un autre serveur
[Bubo_Server](https://github.com/desmond8500/Bubo_Server), changer l'adresse dans Paramètres > Serveur, puis
« Tester la connexion ».
