"""Messages for the user in the app's language (Accept-Language), stored as keys."""

from __future__ import annotations

import sqlite3
import string
from contextlib import closing
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from splatia_cloud.adapters.reconstruction.colmap import ReconstructionError
from splatia_cloud.domain.messages import _TEXTS, Message, message, pick_locale

NBSP = "\u00a0"
FR = {"Accept-Language": "fr-FR,fr;q=0.9,en;q=0.8"}


@pytest.mark.parametrize(
    ("header", "expected"),
    [
        (None, "en"),
        ("", "en"),
        ("fr-FR,fr;q=0.9,en;q=0.8", "fr"),
        ("fr", "fr"),
        ("de-DE,fr;q=0.5", "fr"),
        ("en;q=0.4,fr;q=0.9", "fr"),
        ("fr;q=0,en", "en"),
        ("de, ja", "en"),
        ("fr_CA", "fr"),
        ("fr;q=abc,en", "en"),
    ],
)
def test_picks_the_language_of_the_request(header: str | None, expected: str) -> None:
    assert pick_locale(header) == expected


def test_every_message_exists_in_french_with_the_same_values() -> None:
    assert _TEXTS["fr"].keys() == _TEXTS["en"].keys()
    for key, english in _TEXTS["en"].items():
        french = _TEXTS["fr"][key]
        assert sorted(_fields(french)) == sorted(_fields(english)), key
        if key != "raw":
            assert french != english, key


def _fields(template: str) -> list[str]:
    return [name for _, name, _, _ in string.Formatter().parse(template) if name]


def test_an_error_reads_in_english_for_the_logs() -> None:
    error = ReconstructionError("too_few_placed", placed=0, total=12)
    assert str(error).startswith("COLMAP could only place 0 of 12 photos")
    assert error.message.render("fr").startswith(
        f"COLMAP n’a pu placer que 0 photo(s) sur 12{NBSP}: prenez plus de photos"
    )


def test_an_unknown_key_is_a_programming_error() -> None:
    with pytest.raises(KeyError):
        message("no_such_message")


def test_stored_messages_come_back_and_old_texts_stay_as_they_are() -> None:
    stored = message("training_failed", code=1, log="C:\\work\\training.log")
    assert Message.from_stored(stored.to_stored()) == stored
    old = Message.from_stored("Training failed (exit code 1); details in x")
    assert old.render("fr") == "Training failed (exit code 1); details in x"
    assert Message.from_stored('{"key": "gone_key", "params": {}}').key == "raw"


def test_api_errors_follow_the_asked_language(client: TestClient) -> None:
    missing = "/projects/nope/job"
    assert client.get(missing).json()["detail"] == "no job for project nope"
    french = client.get(missing, headers=FR).json()["detail"]
    assert french == "aucune génération pour le projet nope"
    created = client.post("/projects", json={"name": "P"}).json()
    no_photos = client.post(f"/projects/{created['id']}/job", headers=FR)
    assert no_photos.status_code == 409
    assert no_photos.json()["detail"].startswith("il faut au moins")


def test_a_wrong_token_is_explained_in_french(client: TestClient) -> None:
    response = client.get("/projects", headers={**FR, "Authorization": "Bearer wrong-token"})
    assert response.status_code == 401
    assert response.json()["detail"] == "jeton d’accès absent ou invalide"


def test_a_failed_generation_reads_in_both_languages(client: TestClient, tmp_path: Path) -> None:
    created = client.post("/projects", json={"name": "P"}).json()
    project_id = created["id"]
    with closing(sqlite3.connect(tmp_path / "data" / "splatia.db")) as db, db:
        db.execute(
            "INSERT INTO jobs (id, project_id, status, progress, error, seq, quality)"
            " VALUES ('j1', ?, 'failed', 0.2, ?, 1, 'fast')",
            (project_id, message("gpu_out_of_memory", log="training.log").to_stored()),
        )
    english = client.get(f"/projects/{project_id}/job").json()["error"]
    french = client.get(f"/projects/{project_id}/job", headers=FR).json()["error"]
    assert english.startswith("The graphics card ran out of memory")
    assert french.startswith("La carte graphique a manqué de mémoire")
    listed = client.get("/projects", headers=FR).json()[0]["latestJob"]["error"]
    assert listed == french
