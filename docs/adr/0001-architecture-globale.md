# ADR 0001 — Architecture globale

Statut : accepté

## Contexte
Trois applications (mobile, cloud, studio), usage personnel, aucun coût financier autorisé,
serveur hébergé sur le PC du développeur (RTX 3080, Windows).

## Décisions
- **Contrat d'abord** : `contracts/openapi.yaml` est la source de vérité de l'API.
- **Cloud** : Python 3.12 + FastAPI, architecture hexagonale (domain / application / adapters).
- **Persistance** : SQLite + système de fichiers, derrière des ports (migration Postgres/S3 possible).
- **File de jobs** : table SQLite + worker local, derrière un port `JobQueue`.
- **Pipeline 3D** : port `ReconstructionPipeline`. Adaptateurs : `FakePipeline` (tests),
  puis `InriaGaussianSplattingPipeline` (sous-processus `train.py`).
- **Mobile** : React Native + Expo, TypeScript strict.
- **Studio** : Electron + Three.js, TypeScript strict.
- **GPS** : optionnel. Absent ou peu fiable → matching COLMAP classique.
- **Lien serveur** : paramètre configurable dans mobile et studio, test via `GET /health`.
- **Authentification** : jeton statique unique (usage personnel), envoyé en `Authorization: Bearer`.

## Conséquences
Les dépendances externes (dépôt Inria, COLMAP) restent hors du dépôt, référencées par configuration.
