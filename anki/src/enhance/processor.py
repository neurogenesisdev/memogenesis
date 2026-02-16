"""
Enhancement processor for the Flashcard Tools add-on.

Applies enhancement results to existing Anki notes.
Reads note fields for building API payloads.
Downloads and integrates TTS audio and images.
Runs on the main thread because it touches mw.col.
"""

import html
from typing import Any, Dict, List, Optional, Tuple

from ..api.client import FlashcardApiClient
from ..api.enhance import EnhanceResult, EnhancedCard, FailedCard
from ..utils.logging import logger
from .media import (
    download_image,
    download_tts,
    generate_filename,
    get_image_extension,
    save_media_file,
)

MAX_BATCH_SIZE = 50


def get_front_field_name(note: Any) -> str:
    """Get the front-facing field name for an Anki note.

    Returns 'Front' for Basic, 'Text' for Cloze, or the first field.
    """
    keys = list(note.keys())
    if "Front" in keys:
        return "Front"
    if "Text" in keys:
        return "Text"
    return keys[0] if keys else ""


def get_back_field_name(note: Any) -> str:
    """Get the back-facing field name for an Anki note.

    Returns 'Back' for Basic, 'Back Extra' for Cloze,
    or the second field.
    """
    keys = list(note.keys())
    if "Back" in keys:
        return "Back"
    if "Back Extra" in keys:
        return "Back Extra"
    return keys[1] if len(keys) > 1 else ""


def build_cards_payload(
    mw: Any,
    note_ids: List[int],
) -> List[Dict[str, Any]]:
    """
    Read Anki notes and build card dicts for the enhance API.

    Must run on the main thread (accesses mw.col).

    Args:
        mw: Anki main window reference.
        note_ids: Note IDs to read.

    Returns:
        List of card dicts with id, front, back, existing_tags,
        existing_notes.
    """
    col = mw.col
    cards: List[Dict[str, Any]] = []

    # Guard: truncate to MAX_BATCH_SIZE
    if len(note_ids) > MAX_BATCH_SIZE:
        logger.warning(
            "Truncating batch from %d to %d notes",
            len(note_ids), MAX_BATCH_SIZE,
        )
        note_ids = note_ids[:MAX_BATCH_SIZE]

    for nid in note_ids:
        try:
            note = col.get_note(nid)
        except Exception:
            logger.warning("Could not load note %d", nid)
            continue

        front_name = get_front_field_name(note)
        back_name = get_back_field_name(note)

        cards.append({
            "id": str(nid),
            "front": note[front_name] if front_name else "",
            "back": note[back_name] if back_name else "",
            "existing_tags": list(note.tags),
            "existing_notes": "",
        })

    return cards


def _apply_tts_to_field(
    note: Any,
    field_name: str,
    tts_url: Optional[str],
    card_id: str,
    field_label: str,
    client: FlashcardApiClient,
    col: Any,
) -> bool:
    """
    Download TTS audio and add [sound:filename] to a note field.

    Returns True if the field was modified.
    """
    if not tts_url or not field_name:
        return False

    filename = generate_filename(card_id, field_label, "mp3")
    sound_tag = f"[sound:{filename}]"

    # Skip if already present
    if sound_tag in note[field_name]:
        return False

    data = download_tts(client, tts_url)
    if data is None:
        return False

    saved = save_media_file(col, data, filename)
    if saved is None:
        return False

    note[field_name] = note[field_name] + sound_tag
    return True


def _apply_image_to_field(
    note: Any,
    field_name: str,
    enhanced_card: EnhancedCard,
    card_id: str,
    col: Any,
) -> bool:
    """
    Download an image and add <img> HTML to a note field.

    Returns True if the field was modified.
    """
    image_url = enhanced_card.image_url
    if not image_url or not field_name:
        return False

    ext = get_image_extension(image_url)
    filename = generate_filename(card_id, "image", ext)
    img_tag = f'<img src="{filename}">'

    # Skip if already present
    if img_tag in note[field_name]:
        return False

    data = download_image(image_url)
    if data is None:
        return False

    saved = save_media_file(col, data, filename)
    if saved is None:
        return False

    img_html = f"<br><br>{img_tag}"
    if enhanced_card.image_attribution:
        escaped_attr = html.escape(enhanced_card.image_attribution)
        img_html += (
            f'<br><small>{escaped_attr}</small>'
        )
    note[field_name] = note[field_name] + img_html
    return True


def apply_enhancements(
    mw: Any,
    result: EnhanceResult,
    note_ids: List[int],
    client: Optional[FlashcardApiClient] = None,
) -> Tuple[int, int, List[FailedCard]]:
    """
    Apply enhancement results to existing Anki notes.

    Must run on the main thread (accesses mw.col).
    Only counts a card as "enhanced" if something actually changed.

    Args:
        mw: Anki main window reference.
        result: EnhanceResult from the API.
        note_ids: Original note IDs that were enhanced.
        client: API client for authenticated TTS downloads.
                Optional for backwards compatibility.

    Returns:
        Tuple of (enhanced_count, skipped_count, failed_cards).
    """
    if not result.enhanced_cards and not result.failed_cards:
        return (0, 0, list(result.failed_cards))

    mw.checkpoint("Enhance Cards")
    col = mw.col
    enhanced_count = 0
    skipped_count = 0

    # Build lookup from card ID to enhanced card
    enhanced_by_id: Dict[str, EnhancedCard] = {
        ec.id: ec for ec in result.enhanced_cards
    }

    for nid in note_ids:
        card_id = str(nid)
        enhanced_card = enhanced_by_id.get(card_id)
        if enhanced_card is None:
            skipped_count += 1
            continue

        try:
            note = col.get_note(nid)
        except Exception:
            logger.warning("Could not load note %d", nid)
            skipped_count += 1
            continue

        front_field = get_front_field_name(note)
        back_field = get_back_field_name(note)
        changed = False

        # Update front/back with enhanced versions (formatting fixes)
        if front_field and enhanced_card.front:
            if note[front_field] != enhanced_card.front:
                note[front_field] = enhanced_card.front
                changed = True

        if back_field and enhanced_card.back:
            if note[back_field] != enhanced_card.back:
                note[back_field] = enhanced_card.back
                changed = True

        # Merge tags (existing + new, deduplicated)
        if enhanced_card.tags:
            existing_tags = set(note.tags)
            new_tags = set(enhanced_card.tags)
            merged = sorted(existing_tags | new_tags)
            if merged != sorted(note.tags):
                note.tags = merged
                changed = True

        # Append context notes to back field
        if enhanced_card.notes and back_field:
            current_back = note[back_field]
            escaped_notes = html.escape(enhanced_card.notes)
            if escaped_notes not in current_back:
                note[back_field] = (
                    current_back
                    + "<br><br><i>"
                    + escaped_notes
                    + "</i>"
                )
                changed = True

        # Download and apply TTS audio
        if client is not None:
            if _apply_tts_to_field(
                note, front_field, enhanced_card.tts_front_url,
                card_id, "front", client, col,
            ):
                changed = True

            if _apply_tts_to_field(
                note, back_field, enhanced_card.tts_back_url,
                card_id, "back", client, col,
            ):
                changed = True

        # Download and apply image
        if _apply_image_to_field(
            note, back_field, enhanced_card, card_id, col,
        ):
            changed = True

        if changed:
            col.update_note(note)
            enhanced_count += 1
        else:
            skipped_count += 1

    mw.reset()
    logger.info(
        "Applied enhancements: %d enhanced, %d unchanged, %d failed",
        enhanced_count, skipped_count, len(result.failed_cards),
    )

    return (enhanced_count, skipped_count, list(result.failed_cards))
