"""Messages shown to the user (on the phone and in the studio), in every language.

A message is kept as a key and its values, and only written out in words when it is sent,
in the language the app asked for: a stored job error can be read in French or in English.
"""

from __future__ import annotations

import json
from collections.abc import Mapping
from dataclasses import dataclass, field
from typing import Literal

Locale = Literal["en", "fr"]
SUPPORTED_LOCALES: tuple[Locale, ...] = ("en", "fr")

NBSP = " "  # French typography: a no-break space before ":" and ";"

_TEXTS: dict[Locale, dict[str, str]] = {
    "en": {
        "raw": "{text}",
        "invalid_token": "invalid or missing token",
        "coordinates_together": "latitude and longitude must be provided together",
        "unsupported_photo": "only .jpg, .jpeg and .png photos are supported",
        "empty_photo": "photo is empty",
        "project_not_found": "project {project_id} not found",
        "photo_not_found": "photo {photo_id} not found",
        "photo_file_missing": "photo file is missing on the server",
        "no_thumbnail": "no thumbnail for photo {photo_id}",
        "model_not_ready": "model not generated yet",
        "job_in_progress": "a job is already in progress for this project",
        "too_few_photos": "at least {count} photos are required",
        "no_job": "no job for project {project_id}",
        "invalid_client_id": "clientId must be 1 to 64 letters, digits, '-' or '_'",
        "latitude_range": "latitude must be between -90 and 90",
        "longitude_range": "longitude must be between -180 and 180",
        "empty_project_name": "project name must not be empty",
        "project_name_too_long": "project name is longer than {max}",
        "colmap_failed": "COLMAP {command} failed (exit code {code}); details in {log}",
        "colmap_mapper_failed": "COLMAP mapper failed; details in {log}",
        "too_few_placed": (
            "COLMAP could only place {placed} of {total} photos: take more photos with plenty"
            " of overlap (each part of the scene seen from several angles)."
        ),
        "training_failed": "Training failed (exit code {code}); details in {log}",
        "gpu_out_of_memory": (
            "The graphics card ran out of memory during training: try with fewer photos or the"
            " quick preview; details in {log}"
        ),
        "training_no_model": "Training ended without a model; details in {log}",
        "generation_failed": "Generation failed: {detail}",
    },
    "fr": {
        "raw": "{text}",
        "invalid_token": "jeton d’accès absent ou invalide",
        "coordinates_together": "la latitude et la longitude doivent être fournies ensemble",
        "unsupported_photo": "seules les photos .jpg, .jpeg et .png sont acceptées",
        "empty_photo": "la photo est vide",
        "project_not_found": "projet {project_id} introuvable",
        "photo_not_found": "photo {photo_id} introuvable",
        "photo_file_missing": "le fichier de la photo manque sur le serveur",
        "no_thumbnail": "pas de miniature pour la photo {photo_id}",
        "model_not_ready": "le modèle n’est pas encore généré",
        "job_in_progress": "une génération est déjà en cours pour ce projet",
        "too_few_photos": "il faut au moins {count} photos",
        "no_job": "aucune génération pour le projet {project_id}",
        "invalid_client_id": (
            "clientId doit contenir de 1 à 64 lettres, chiffres,"
            f" «{NBSP}-{NBSP}» ou «{NBSP}_{NBSP}»"
        ),
        "latitude_range": "la latitude doit être comprise entre -90 et 90",
        "longitude_range": "la longitude doit être comprise entre -180 et 180",
        "empty_project_name": "le nom du projet ne doit pas être vide",
        "project_name_too_long": "le nom du projet dépasse {max} caractères",
        "colmap_failed": (
            f"COLMAP {{command}} a échoué (code de sortie {{code}}){NBSP}; détails dans {{log}}"
        ),
        "colmap_mapper_failed": f"COLMAP mapper a échoué{NBSP}; détails dans {{log}}",
        "too_few_placed": (
            f"COLMAP n’a pu placer que {{placed}} photo(s) sur {{total}}{NBSP}: prenez plus de"
            " photos qui se recouvrent largement (chaque partie de la scène vue sous plusieurs"
            " angles)."
        ),
        "training_failed": (
            f"L’entraînement a échoué (code de sortie {{code}}){NBSP}; détails dans {{log}}"
        ),
        "gpu_out_of_memory": (
            f"La carte graphique a manqué de mémoire pendant l’entraînement{NBSP}: essayez avec"
            f" moins de photos ou l’aperçu rapide{NBSP}; détails dans {{log}}"
        ),
        "training_no_model": (
            f"L’entraînement s’est terminé sans modèle{NBSP}; détails dans {{log}}"
        ),
        "generation_failed": f"La génération a échoué{NBSP}: {{detail}}",
    },
}


@dataclass(frozen=True)
class Message:
    """What to tell the user, before it is put into words."""

    key: str
    params: Mapping[str, str | int] = field(default_factory=dict)

    def render(self, locale: Locale = "en") -> str:
        template = _TEXTS[locale].get(self.key) or _TEXTS["en"][self.key]
        return template.format(**self.params)

    def to_stored(self) -> str:
        return json.dumps({"key": self.key, "params": dict(self.params)}, ensure_ascii=False)

    @classmethod
    def from_stored(cls, text: str) -> Message:
        """Reads `to_stored`; a plain text (stored by an older server) is kept as it is."""
        try:
            data = json.loads(text)
            key, params = data["key"], data["params"]
            if isinstance(key, str) and key in _TEXTS["en"] and isinstance(params, dict):
                return cls(key, params)
        except (ValueError, TypeError, KeyError):
            pass
        return cls("raw", {"text": text})


def message(key: str, **params: str | int) -> Message:
    if key not in _TEXTS["en"]:
        raise KeyError(f"unknown message: {key}")
    return Message(key, params)


class ExplainedError(Exception):
    """An error with a message for the user; `str()` gives it in English (for the logs)."""

    def __init__(self, key: str, **params: str | int) -> None:
        self.message = message(key, **params)
        super().__init__(self.message.render())


def pick_locale(accept_language: str | None) -> Locale:
    """The language to answer in, from an Accept-Language header; English by default."""
    ranked: list[tuple[float, int, str]] = []
    for index, part in enumerate((accept_language or "").split(",")):
        tag, _, weight = part.strip().partition(";q=")
        try:
            quality = float(weight) if weight else 1.0
        except ValueError:
            continue
        language = tag.strip().lower().replace("_", "-").split("-")[0]
        if quality > 0:
            ranked.append((-quality, index, language))
    for _, _, language in sorted(ranked):
        for locale in SUPPORTED_LOCALES:
            if language == locale:
                return locale
    return "en"
