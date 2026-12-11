"""Entry point: `uvicorn splatia_cloud.main:app` (needs SPLATIA_API_TOKEN).

SPLATIA_PIPELINE=gaussian-splatting switches from the demo room to the real reconstruction;
it also needs SPLATIA_COLMAP, SPLATIA_GS_REPO and SPLATIA_GS_PYTHON (see README).
"""

from splatia_cloud.api.app import create_app
from splatia_cloud.config import Settings
from splatia_cloud.pipelines import build_pipeline

settings = Settings.from_env()
app = create_app(settings, build_pipeline(settings))
