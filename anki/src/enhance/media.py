"""
Media download and storage for the Flashcard Tools add-on.

Downloads TTS audio and images from enhancement responses,
saves them to Anki's media folder, and returns filenames for
field injection.

download_tts/download_image are blocking — called from background threads.
save_media_file is fast (local disk) — called from the main thread.
"""

import os
from dataclasses import dataclass
from typing import Any, Callable, Dict, Optional

import requests

from ..api.client import FlashcardApiClient
from ..api.enhance import EnhanceResult
from ..api.endpoints import TIMEOUT_IMAGE, TIMEOUT_TTS
from ..utils.logging import logger


@dataclass
class DownloadedEnhanceMedia:
    """Pre-downloaded media for a single enhanced card."""
    tts_front_data: Optional[bytes] = None
    tts_answer_data: Optional[bytes] = None
    tts_example_data: Optional[bytes] = None
    image_data: Optional[bytes] = None
    image_url: str = ""
    image_attribution: str = ""


def download_tts(
    client: FlashcardApiClient,
    tts_url: str,
) -> Optional[bytes]:
    """
    Download TTS audio from the backend.

    Delegates to client.download() for auth refresh and retry logic.

    Args:
        client: Authenticated API client.
        tts_url: Relative URL like "/assets/tts/{cacheKey}".

    Returns:
        Raw MP3 bytes on success, None on failure.
    """
    if not tts_url:
        return None
    return client.download(tts_url, timeout=TIMEOUT_TTS)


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


def download_enhance_media(
    client: FlashcardApiClient,
    result: EnhanceResult,
    is_interrupted: Optional[Callable[[], bool]] = None,
) -> Dict[str, DownloadedEnhanceMedia]:
    """Download all media referenced in enhancement results.

    Runs on background thread. All downloads are non-fatal —
    failures are logged and that media slot is left as None.

    Args:
        client: Authenticated API client.
        result: EnhanceResult with enhanced cards containing URLs.
        is_interrupted: Optional callback to check for cancellation.

    Returns:
        Dict mapping card ID to DownloadedEnhanceMedia.
    """
    media_map: Dict[str, DownloadedEnhanceMedia] = {}

    for ecard in result.enhanced_cards:
        # Check for cancellation between card downloads
        if is_interrupted is not None and is_interrupted():
            logger.info("Enhance media download interrupted by user")
            break

        media = DownloadedEnhanceMedia()
        has_any = False

        if ecard.tts_front_url:
            media.tts_front_data = download_tts(client, ecard.tts_front_url)
            has_any = True

        if ecard.tts_answer_url:
            media.tts_answer_data = download_tts(client, ecard.tts_answer_url)
            has_any = True

        if ecard.tts_example_url:
            media.tts_example_data = download_tts(
                client, ecard.tts_example_url
            )
            has_any = True

        if ecard.image_url:
            media.image_data = download_image(ecard.image_url)
            media.image_url = ecard.image_url
            media.image_attribution = ecard.image_attribution or ""
            has_any = True

        if has_any:
            media_map[ecard.id] = media

    logger.info(
        "Downloaded enhance media for %d/%d cards",
        len(media_map), len(result.enhanced_cards),
    )
    return media_map
