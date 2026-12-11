from pathlib import Path

import pytest

from splatia_cloud.adapters.fake_pipeline import FakePipeline
from splatia_cloud.adapters.reconstruction.pipeline import GaussianSplattingPipeline
from splatia_cloud.config import Settings
from splatia_cloud.pipelines import build_pipeline


@pytest.fixture
def tools(tmp_path: Path) -> dict[str, str]:
    colmap = tmp_path / "colmap" / "COLMAP.bat"
    repo = tmp_path / "gaussian-splatting"
    python = tmp_path / "env" / "python.exe"
    for file in (colmap, repo / "train.py", python):
        file.parent.mkdir(parents=True, exist_ok=True)
        file.write_text("")
    return {
        "SPLATIA_API_TOKEN": "t",
        "SPLATIA_PIPELINE": "gaussian-splatting",
        "SPLATIA_COLMAP": str(colmap),
        "SPLATIA_GS_REPO": str(repo),
        "SPLATIA_GS_PYTHON": str(python),
    }


def test_the_demo_room_is_the_default() -> None:
    settings = Settings.from_env({"SPLATIA_API_TOKEN": "t"})
    assert settings.pipeline == "demo"
    assert settings.gaussian_splatting is None
    assert isinstance(build_pipeline(settings), FakePipeline)


def test_the_token_is_mandatory() -> None:
    with pytest.raises(RuntimeError, match="SPLATIA_API_TOKEN"):
        Settings.from_env({"SPLATIA_API_TOKEN": "  "})


def test_the_real_pipeline_reads_its_tools(tools: dict[str, str]) -> None:
    settings = Settings.from_env({**tools, "SPLATIA_GS_ITERATIONS": "7000"})
    assert settings.gaussian_splatting is not None
    assert settings.gaussian_splatting.iterations == 7000
    assert settings.gaussian_splatting.repository == Path(tools["SPLATIA_GS_REPO"])
    assert isinstance(build_pipeline(settings), GaussianSplattingPipeline)


def test_iterations_default_to_the_inria_value(tools: dict[str, str]) -> None:
    settings = Settings.from_env(tools)
    assert settings.gaussian_splatting is not None
    assert settings.gaussian_splatting.iterations == 30000


def test_an_unknown_pipeline_is_refused() -> None:
    with pytest.raises(RuntimeError, match="must be one of: demo, gaussian-splatting"):
        Settings.from_env({"SPLATIA_API_TOKEN": "t", "SPLATIA_PIPELINE": "magic"})


def test_missing_tool_settings_are_listed(tools: dict[str, str]) -> None:
    del tools["SPLATIA_COLMAP"]
    tools["SPLATIA_GS_PYTHON"] = " "
    with pytest.raises(RuntimeError, match="needs: SPLATIA_COLMAP, SPLATIA_GS_PYTHON"):
        Settings.from_env(tools)


def test_wrong_paths_are_refused_at_startup(tools: dict[str, str], tmp_path: Path) -> None:
    tools["SPLATIA_GS_REPO"] = str(tmp_path / "nowhere")
    tools["SPLATIA_COLMAP"] = str(tmp_path / "missing.bat")
    with pytest.raises(RuntimeError) as error:
        Settings.from_env(tools)
    assert "SPLATIA_COLMAP: no file at" in str(error.value)
    assert "SPLATIA_GS_REPO: no train.py in" in str(error.value)


@pytest.mark.parametrize("value", ["abc", "0", "-5"])
def test_iterations_must_be_a_positive_number(tools: dict[str, str], value: str) -> None:
    with pytest.raises(RuntimeError, match="SPLATIA_GS_ITERATIONS"):
        Settings.from_env({**tools, "SPLATIA_GS_ITERATIONS": value})


def test_a_relative_data_folder_becomes_absolute(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.chdir(tmp_path)
    settings = Settings.from_env({"SPLATIA_API_TOKEN": "t"})
    assert settings.data_dir == tmp_path / "data"
    assert settings.data_dir.is_absolute()
