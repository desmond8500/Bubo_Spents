#!/usr/bin/env bash
# Crée la clé de signature Android de Bubo Spents (à faire UNE seule fois, sur votre ordinateur).
# Usage : bash scripts/create-keystore.sh
# Nécessite keytool (fourni avec Java / JDK 17 ou plus).
#
# Ensuite, dans GitHub : Settings > Secrets and variables > Actions > New repository secret
#   ANDROID_KEYSTORE_BASE64   = contenu du fichier bubo-spents-release.jks.base64.txt
#   ANDROID_KEYSTORE_PASSWORD = le mot de passe choisi ci-dessous
#   ANDROID_KEY_ALIAS         = bubo
#
# GARDEZ bubo-spents-release.jks ET son mot de passe en lieu sûr (gestionnaire de mots de passe, clé USB...).
# Si vous les perdez, aucune mise à jour ne pourra plus s'installer par-dessus l'application : il faudra la désinstaller.
# Ne les ajoutez jamais au dépôt Git.
set -euo pipefail

KS=bubo-spents-release.jks
ALIAS=bubo

command -v keytool >/dev/null || { echo "keytool introuvable : installez un JDK (Java 17 ou plus)."; exit 1; }
[ -e "$KS" ] && { echo "$KS existe déjà : on ne l'écrase pas."; exit 1; }

read -r -s -p "Mot de passe de la clé (8 caractères au moins) : " PASS; echo
read -r -s -p "Confirmez : " PASS2; echo
[ "$PASS" = "$PASS2" ] || { echo "Les mots de passe ne sont pas identiques."; exit 1; }
[ ${#PASS} -ge 8 ] || { echo "8 caractères au moins."; exit 1; }

# Même mot de passe pour le fichier et la clé (c'est ce qu'attend le workflow). Valable environ 27 ans.
keytool -genkeypair -keystore "$KS" -storetype JKS -alias "$ALIAS" -keyalg RSA -keysize 4096 -validity 10000 \
  -storepass "$PASS" -keypass "$PASS" -dname "CN=Bubo Spents, O=Bubo, C=SN"

base64 < "$KS" | tr -d '\n' > "$KS.base64.txt"

echo
echo "Clé créée : $KS"
echo "Valeur du secret ANDROID_KEYSTORE_BASE64 : $KS.base64.txt"
echo "Empreinte SHA-256 (pour vérifier une release) :"
keytool -list -v -keystore "$KS" -storepass "$PASS" -alias "$ALIAS" | grep -i "SHA256"
