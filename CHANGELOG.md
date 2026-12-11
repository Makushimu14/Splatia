# Journal des versions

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
