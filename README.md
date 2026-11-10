# Splatia

Reconstruction 3D par gaussian splatting à partir de photos.

| Composant | Rôle | Techno |
|---|---|---|
| [`mobile/`](mobile) | Gérer ses projets et envoyer les photos | React Native + Expo (TypeScript) |
| [`cloud/`](cloud) | Recevoir les projets, générer le modèle 3D | Python + FastAPI, SQLite, COLMAP + 3DGS |
| [`studio/`](studio) | Visualiser le modèle et s'y déplacer | Electron + Three.js (TypeScript) |
| [`contracts/`](contracts) | Contrat d'API OpenAPI (source de vérité) | OpenAPI 3.1 |

Les décisions d'architecture sont consignées dans [`docs/adr`](docs/adr).

## Principes
- Coût de développement nul : outils et services gratuits uniquement.
- Le GPS des photos est un **indice optionnel**, jamais obligatoire.
- L'adresse du serveur est un **paramètre** des applications mobile et studio.
- Code en anglais, tests unitaires, architecture en couches.

## Démarrage rapide (cloud)
```bash
cd cloud
py -3.12 -m venv .venv
.venv\Scripts\activate
pip install -e ".[dev]"
pytest
```
