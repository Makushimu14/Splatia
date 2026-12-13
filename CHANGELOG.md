# Journal des versions

## 1.1.0 — 2026-12-13

### Splatia Studio
- Au lancement, la liste des projets arrive en une seule requête avec l'état de leur
  dernière génération : plus d'appel par projet, ni de ligne « 404 » dans le journal
  du serveur pour les projets jamais générés.

### Splatia Cloud (serveur)
- Chaque projet renvoyé par l'API contient sa dernière génération (`latestJob`).

### Splatia (téléphone)
- APK pour les téléphones ARM 32 et 64 bits : il s'installe aussi sur les téléphones
  Android 9 dont le système est en 32 bits.

### Outils
- `tools\build-apk.ps1` construit l'APK Android en une commande.

## 1.0.0 — 2026-12-11

Première version publique : photographier un lieu avec le téléphone, le reconstruire
en 3D sur son propre PC et s'y promener dans le studio.

### Splatia (téléphone)
- Projets et photos gardés sur le téléphone, envoyés au serveur dès qu'il est joignable.
- Ajout de photos avec progression, refus des doublons, suppression, position GPS en option.
- Miniatures fabriquées par le serveur, état de chaque photo (envoyée, en attente, en échec).
- Choix de la qualité à chaque génération : aperçu rapide ou meilleure qualité.
- Suivi de la génération en cours.
- Thèmes clair et sombre, en français et en anglais selon la langue du téléphone.
- APK Android (`Splatia-1.0.0.apk`, téléphones ARM 32 et 64 bits, Android 7 et plus) ;
  sur iPhone, l'application s'ouvre avec Expo Go.

### Splatia Studio (Windows)
- Liste des projets du serveur, avec la génération en cours et sa progression.
- Vue 3D où l'on se déplace comme dans un jeu, ouverture d'un fichier PLY local.
- Réglages et jeton d'accès chiffrés par Windows.
- Thèmes clair et sombre, en français et en anglais, sans barre de menus.
- Installeur Windows (`Splatia-Studio-Setup-1.0.0.exe`, non signé).

### Splatia Cloud (serveur)
- Reconstruction réelle : COLMAP puis entraînement gaussian splatting (carte NVIDIA),
  ou pièce de démonstration sans carte graphique.
- File de tâches persistante, envois de photos rejouables sans doublon.
- Messages d'erreur dans la langue de l'application, avec la cause compréhensible
  (par exemple : photos qui ne se recouvrent pas assez).
- Script de lancement `start-server.ps1` : installation au premier lancement,
  jeton d'accès généré, adresse à saisir affichée.
