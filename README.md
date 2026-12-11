# Splatia

Reconstruction 3D par gaussian splatting à partir de photos.

| Composant | Rôle | Techno |
|---|---|---|
| [`mobile/`](mobile) | Gérer ses projets et envoyer les photos | React Native + Expo (TypeScript) |
| [`cloud/`](cloud) | Recevoir les projets, générer le modèle 3D | Python + FastAPI, SQLite, COLMAP + 3DGS |
| [`studio/`](studio) | Visualiser le modèle et s'y déplacer | Electron + Three.js (TypeScript) |
| [`contracts/`](contracts) | Contrat d'API OpenAPI (source de vérité) | OpenAPI 3.1 |

Les décisions d'architecture sont consignées dans [`docs/adr`](docs/adr).
Les nouveautés de chaque version sont dans le [journal des versions](CHANGELOG.md).

## Installer
Chaque [release](https://github.com/Makushimu14/Splatia/releases) fournit :
- **Splatia Studio** pour Windows : `Splatia-Studio-Setup-<version>.exe`. Le programme
  n'est pas signé : Windows SmartScreen demande « Informations complémentaires »
  puis « Exécuter quand même ».
- **Splatia** pour Android : `Splatia-<version>.apk`, à installer en autorisant les
  sources inconnues. Sur iPhone, l'application s'ouvre avec Expo Go (`npx expo start`
  dans `mobile`).
- **Le serveur** se lance depuis les sources : voir « Lancer le serveur » plus bas.

Pour refaire l'installeur du studio : `npm run dist -w @splatia/studio` (résultat dans
`studio\dist`). Les icônes se redessinent avec `tools\make_icons.py`.

Pour refaire l'APK Android (Android Studio requis) :
```powershell
.\tools\build-apk.ps1
```
Résultat : `mobile\dist\Splatia-<version>.apk`. Le script copie le dépôt dans un dossier
court (`D:\sapk` par défaut, à cause de la limite de 260 caractères de Windows) et donne
à Gradle les certificats d'un antivirus qui inspecte le HTTPS. Le premier lancement
télécharge plusieurs Go (environ une heure), les suivants prennent quelques minutes.
L'APK couvre les téléphones ARM 32 et 64 bits ; `-AllArchitectures` ajoute les
émulateurs. Tests du script :
`Invoke-Pester .\tools\tests`.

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

### Lancer le serveur
```powershell
cd cloud
.\start-server.ps1
```
Au premier lancement, le script crée `cloud\.env` à partir de
[`.env.example`](cloud/.env.example) avec un **jeton d'accès généré**, installe le
serveur (Python 3.12 requis), puis affiche l'adresse à saisir dans le téléphone et le
studio (`http://<adresse du PC>:8000`). Windows demande alors d'autoriser le serveur
sur le réseau privé : acceptez, sinon le téléphone ne le joindra pas.

Les réglages se changent dans `cloud\.env`. Avec `SPLATIA_PIPELINE=demo` (par défaut),
chaque génération produit une **pièce de démonstration** (utile pour tester les
applications sans carte graphique).

### Vraie reconstruction (COLMAP + gaussian splatting)
Nécessite une carte NVIDIA, COLMAP (version CUDA) et le code
[graphdeco-inria/gaussian-splatting](https://github.com/graphdeco-inria/gaussian-splatting)
installé dans son propre environnement Python. Avant de lancer le serveur :

| Variable | Rôle | Exemple |
|---|---|---|
| `SPLATIA_PIPELINE` | `demo` (par défaut) ou `gaussian-splatting` | `gaussian-splatting` |
| `SPLATIA_COLMAP` | Programme COLMAP | `D:\outils\colmap\COLMAP.bat` |
| `SPLATIA_GS_REPO` | Dossier du code de l'Inria (contient `train.py`) | `D:\outils\gaussian-splatting` |
| `SPLATIA_GS_PYTHON` | Python de l'environnement où ce code est installé | `C:\...\envs\splatia-gs\python.exe` |
| `SPLATIA_GS_ITERATIONS` | Itérations de la qualité « finale » (30 000 par défaut) ; l'« aperçu rapide » en fait 7 000 au plus | `30000` |

Le serveur refuse de démarrer si un chemin est faux, en disant lequel. Les
fichiers de travail et les journaux (`colmap.log`, `training.log`) sont dans
`data/projects/<projet>/work`.

Le téléphone choisit la qualité à chaque génération : **aperçu rapide** pour vérifier
que les photos suffisent, **meilleure qualité** pour le modèle final.

Prévoir au moins 20 à 30 photos qui se recouvrent largement. Ordre de grandeur
sur une RTX 3080 portable : 40 photos et 3 000 itérations en moins de 2 minutes ;
7 000 itérations donnent déjà un bon modèle, 30 000 le meilleur.
