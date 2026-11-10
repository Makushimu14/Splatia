"""Entry point: `uvicorn splatia_cloud.main:app` (needs SPLATIA_API_TOKEN)."""

from splatia_cloud.api.app import create_app
from splatia_cloud.config import Settings

app = create_app(Settings.from_env())
