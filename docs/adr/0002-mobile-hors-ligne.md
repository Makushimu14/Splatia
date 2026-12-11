# ADR 0002 — Splatia Mobile fonctionne hors ligne

- Statut : accepté
- Date : 2026-12-11

## Contexte

Les photos se prennent souvent dehors, sans réseau ou loin du serveur (qui tourne à la maison).
L'application doit permettre de créer un projet et d'y ajouter des photos sans connexion,
puis de les envoyer plus tard, sans doublon même si un envoi est coupé au milieu.
L'utilisateur doit aussi voir quelles photos le serveur a déjà, y compris après une réinstallation.

## Décision

1. **Base SQLite sur le téléphone** (`expo-sqlite`), écrite **en SQL direct**, sans ORM.
   Le code d'accès est derrière l'interface `LocalStore` (dans `@splatia/core`) ; l'adaptateur
   `SqliteLocalStore` vit dans `mobile/src/storage`.
2. **Migrations numérotées** : liste ordonnée dans `mobile/src/storage/migrations.ts`, version
   appliquée stockée dans `PRAGMA user_version`, une transaction par migration.
   Une migration publiée n'est jamais modifiée : on en ajoute une nouvelle.
   Le serveur suit la même règle (`cloud/.../sqlite_repositories.py`).
3. **Copie des photos dans l'application** (`Documents/photos`), car le sélecteur d'images
   rend des fichiers dans un cache que le système peut vider. La copie est supprimée dès que
   le serveur a confirmé la réception.
4. **Identifiant choisi par le téléphone** (`localId`) pour chaque projet et chaque photo, envoyé
   au serveur comme `clientId`. Un nouvel envoi du même élément renvoie l'existant (200) au lieu
   d'en créer un second : on peut toujours réessayer sans risque.
5. **Le téléphone fait foi pour ce qui n'est pas encore envoyé, le serveur pour ce qui l'est.**
   `SyncService` (dans `@splatia/core`) envoie les photos en attente une par une, et rapatrie
   ce que le serveur a et que le téléphone n'a pas (rapprochement par `remoteId` puis `clientId`).
6. Les présentateurs (`ProjectsPresenter`, `ProjectPresenter`) lisent la base locale : les écrans
   restent utilisables sans réseau. Le réseau n'est nécessaire que pour envoyer, vérifier le
   serveur et lancer la génération.

## Conséquences

- La logique de synchronisation est testée sans téléphone ni serveur (faux stockage en mémoire
  et faux serveur qui respecte `clientId`).
- Le SQL réel est testé avec le SQLite intégré à Node (`node:sqlite`), derrière la même petite
  interface `SqlDatabase` que remplit `expo-sqlite` sur le téléphone.
- Une photo déjà envoyée n'a plus de copie locale : sa vignette est chargée depuis le serveur,
  en pleine taille. Des miniatures générées par le serveur pourront venir plus tard si la liste
  devient lente.
- Un projet supprimé l'est d'abord sur le serveur ; sans réseau, la suppression d'un projet déjà
  envoyé échoue et rien n'est effacé sur le téléphone.
