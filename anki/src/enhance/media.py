"""
Media download and storage for the Flashcard Tools add-on.

Downloads TTS audio and images from enhancement responses,
saves them to Anki's media folder, and returns filenames for
field injection.

All functions are blocking — called from the main thread after
the API worker finishes.
"""

import os
from typing import Any, Optional

import requests

from ..api.client import FlashcardApiClient
from ..api.endpoints import TIMEOUT_IMAGE, TIMEOUT_TTS
from ..utils.logging import logger


def download_tts(
    client: FlashcardApiClient,
    tts_url: str,
) -> Optional[bytes]:
    """
    Download TTS audio from the backend.

    Args:
        client: Authenticated API client (provides base_url + token).
        tts_url: Relative URL like "/assets/tts/{cacheKey}".

    Returns:
        Raw MP3 bytes on success, None on failure.
    """
    if not tts_url:
        return None

    full_url = f"{client.base_url}{tts_url}"
    token = client._config.get_auth_token()
    headers = {}
    if token:
        headers["Authorization"] = f"Bearer {token}"

    try:
        response = client._session.get(
            full_url,
            headers=headers,
            timeout=TIMEOUT_TTS,
        )
        if response.status_code == 200:
            return response.content
        logger.warning(
            "TTS download failed: %d %s", response.status_code, tts_url
        )
        return None
    except requests.exceptions.Timeout:
        logger.warning("TTS download timed out: %s", tts_url)
        return None
    except requests.exceptions.ConnectionError:
        logger.warning("TTS download connection error: %s", tts_url)
        return None
    except requests.exceptions.RequestException as exc:
        logger.warning("TTS download error: %s — %s", tts_url, exc)
        return None


def download_image(image_url: str) -> Optional[bytes]:
    """
    Download an image from a direct URL (e.g. Unsplash).

    Args:
        image_url: Full image URL. No auth required.

    Returns:
        Raw image bytes on success, None on failure.
    """
    if not image_url:
        return None

    try:
        response = requests.get(image_url, timeout=TIMEOUT_IMAGE)
        if response.status_code == 200:
            return response.content
        logger.warning(
            "Image download failed: %d %s",
            response.status_code, image_url,
        )
        return None
    except requests.exceptions.Timeout:
        logger.warning("Image download timed out: %s", image_url)
        return None
    except requests.exceptions.ConnectionError:
        logger.warning("Image download connection error: %s", image_url)
        return None
    except requests.exceptions.RequestException as exc:
        logger.warning("Image download error: %s — %s", image_url, exc)
        return None


def generate_filename(
    card_id: str,
    field: str,
    extension: str,
) -> str:
    """
    Generate a deterministic filename for a media file.

    Format: flashcard-tools-{card_id}-{field}.{extension}

    Args:
        card_id: Card/note ID string.
        field: "front", "back", or "image".
        extension: File extension without dot (e.g. "mp3", "jpg").

    Returns:
        Filename string.
    """
    return f"flashcard-tools-{card_id}-{field}.{extension}"


def get_image_extension(image_url: str) -> str:
    """
    Infer image extension from URL path.

    Returns "jpg" as default if extension cannot be determined.
    """
    path = image_url.split("?")[0]
    _, ext = os.path.splitext(path)
    ext = ext.lower().lstrip(".")
    if ext in ("jpg", "jpeg", "png", "gif", "webp", "svg"):
        return ext
    return "jpg"


def save_media_file(
    col: Any,
    data: bytes,
    filename: str,
) -> Optional[str]:
    """
    Save media data to Anki's media folder.

    Uses col.media.write_data() which is Anki's official API.
    Skips if a file with the same name already exists.

    Args:
        col: Anki collection reference.
        data: Raw file bytes.
        filename: Target filename.

    Returns:
        The filename written, or None if skipped/failed.
    """
    try:
        if col.media.have(filename):
            logger.info("Media file already exists, skipping: %s", filename)
            return filename
        col.media.write_data(filename, data)
        logger.info("Saved media file: %s", filename)
        return filename
    except Exception as exc:
        logger.warning("Failed to save media file %s: %s", filename, exc)
        return None
