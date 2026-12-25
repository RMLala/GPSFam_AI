# AGENTS.md — Règles permanentes GPSFamily (AppForge Studio V3.1)

Ce fichier conserve les règles et préférences à appliquer systématiquement sur **toutes nos applications actuelles et futures**.

## 1. Langue et accompagnement
- Toujours répondre en **français**, avec des explications simples, claires et pédagogiques.
- Pour toute action sur GitHub, Firebase ou Google Drive, préciser exactement quel bouton cliquer et quoi vérifier.

## 2. Mode AppForge V3.1 & Compilation Android
- Mode de licence : **`individual`** (`workspaceCollaborationEnabled: false`, `ownerMasterEnabled: false`).
- Essai standard : **7 jours (168 heures)** côté serveur.
- Cible Android : **API29 Release signée uniquement** (`assembleApi29Release`). Ne pas générer d'APK Debug ni API23.
- Secrets de signature Android : utiliser uniquement les 4 secrets GitHub Actions de l'organisation `RMLala` (`KEYSTORE_BASE64`, `KEY_ALIAS`, `KEYSTORE_PASSWORD`, `KEY_PASSWORD`). Ne jamais écrire de secrets, mots de passe, fichiers `.jks`/`.keystore` ou `.env` dans Git ou dans les archives.
- Synchronisation Firebase : la règle V3 « pas d'OAuth Google Drive » concerne uniquement la sauvegarde manuelle Drive dans l'application. **Firebase Auth, Firestore en temps réel et `firestore.rules` restent entièrement actifs et inchangés.**

## 3. Connexion Google native sur Android (règle permanente toutes applications)
Pour **toutes les applications actuelles et futures** utilisant Google Sign-In avec Firebase sur Capacitor Android :
- **Ne jamais bloquer ni désactiver** « Continuer avec Google » sur Android (SMS et e-mail restent uniquement des options secondaires).
- **Ne jamais utiliser `signInWithPopup` ni `signInWithRedirect` dans la WebView Android** (Google bloque ces flux avec `The requested action is invalid`).
- Toujours utiliser un **plugin natif Google Sign-In** (`@codetrix-studio/capacitor-google-auth`), récupérer l’`idToken` natif Google Play Services et ouvrir la session Firebase via `GoogleAuthProvider.credential(idToken)` + `signInWithCredential`.
- Garder `signInWithPopup` (repli `signInWithRedirect`) **uniquement sur Web / PWA**.
- Toujours appeler `GoogleAuth.signOut()` lors de la déconnexion native pour permettre de changer de compte Google.
- Toujours aligner tous les paquets `@capacitor/*` sur la **même version majeure** (ex. `^6.2.0`) et exécuter **`npx cap sync android`** (jamais `cap copy` seul) après ajout/mise à jour de plugin et dans GitHub Actions.
- Configurer l’**ID client OAuth Web** via le secret GitHub Actions `GOOGLE_WEB_CLIENT_ID` (`VITE_GOOGLE_WEB_CLIENT_ID` + `server_client_id` Android) et enregistrer l’**empreinte SHA-1 du keystore de signature Release** dans **Firebase Console** (Paramètres du projet > Application Android `com.<app>.app`).

## 4. Archivage Google Drive via CI (EN STANDBY)
- Fonction mise **en pause (standby)** : désactivée dans GitHub Actions (aucun avertissement affiché pendant les builds).
- Dossier cible conservé pour réactivation future : `https://drive.google.com/drive/folders/1NV35Dbc06Tnbrsw5QUfIAJl995j_vHmX` (sous-dossier `GPSFamily/`).
- Secrets requis uniquement lors de la réactivation : `GOOGLE_DRIVE_CREDENTIALS_JSON` (Workspace) ou `GOOGLE_DRIVE_CLIENT_ID` + `GOOGLE_DRIVE_CLIENT_SECRET` + `GOOGLE_DRIVE_REFRESH_TOKEN` (Gmail personnel).

## 5. Sécurité GitHub
- Privilégier une branche dédiée et une Pull Request (PR) avant fusion vers `main`.
