"""
Enhancement processor for the Flashcard Tools add-on.

Applies enhancement results to existing Anki notes.
Reads note fields for building API payloads.
Saves pre-downloaded TTS audio and images to Anki media.
Runs on the main thread because it touches mw.col.
"""

import html
from typing import Any, Callable, Dict, List, Optional, Tuple

from ..api.client import FlashcardApiClient
from ..api.enhance import (
    EnhanceResult, EnhancedCard, FailedCard, enhance_cards,
)
from ..utils.html_sections import find_section_end
from ..utils.logging import logger
from ..utils.sanitize import sanitize_card_html
from .media import (
    DownloadedEnhanceMedia,
    download_enhance_media,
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
        card_type = "cloze" if front_name == "Text" else "basic"

        cards.append({
            "id": str(nid),
            "front": note[front_name] if front_name else "",
            "back": note[back_name] if back_name else "",
            "existing_tags": list(note.tags),
            "existing_notes": "",
            "card_type": card_type,
        })

    return cards


def _find_section_end(field_html: str, section_class: str) -> int:
    """Find the index AFTER the closing </div> of an fc-section.

    Delegates to shared find_section_end() utility.
    Returns -1 if section not found.
    """
    return find_section_end(field_html, section_class, from_end=False)


def _make_audio_div(filename: str) -> str:
    """Build an <audio controls> div for a TTS file."""
    return (
        f'<div class="fc-audio">'
        f'<audio controls src="{filename}"></audio>'
        f'</div>'
    )


def _apply_tts_at_end(
    note: Any,
    field_name: str,
    tts_data: Optional[bytes],
    card_id: str,
    label: str,
    col: Any,
) -> bool:
    """Save pre-downloaded TTS and append <audio controls> at end of field.

    Returns True if the field was modified.
    """
    if not tts_data or not field_name:
        return False

    filename = generate_filename(card_id, label, "mp3")

    # Skip if already present
    if f'src="{filename}"' in note[field_name]:
        return False

    saved = save_media_file(col, tts_data, filename)
    if saved is None:
        return False

    note[field_name] = note[field_name] + _make_audio_div(saved)
    return True


def _apply_tts_after_section(
    note: Any,
    field_name: str,
    tts_data: Optional[bytes],
    card_id: str,
    label: str,
    section_class: str,
    col: Any,
) -> bool:
    """Save pre-downloaded TTS and insert <audio controls> after fc-section.

    Falls back to appending at end if section not found.
    Returns True if the field was modified.
    """
    if not tts_data or not field_name:
        return False

    filename = generate_filename(card_id, label, "mp3")

    # Skip if already present
    if f'src="{filename}"' in note[field_name]:
        return False

    saved = save_media_file(col, tts_data, filename)
    if saved is None:
        return False

    audio_html = _make_audio_div(saved)
    field_html = note[field_name]
    insert_pos = _find_section_end(field_html, section_class)

    if insert_pos == -1:
        note[field_name] = field_html + audio_html
    else:
        note[field_name] = (
            field_html[:insert_pos] + audio_html + field_html[insert_pos:]
        )
    return True


def _apply_image_to_field(
    note: Any,
    field_name: str,
    image_data: Optional[bytes],
    image_url: str,
    image_attribution: str,
    card_id: str,
    col: Any,
) -> bool:
    """
    Save pre-downloaded image and add <img> HTML to a note field.

    Returns True if the field was modified.
    """
    if not image_data or not image_url or not field_name:
        return False

    ext = get_image_extension(image_url)
    filename = generate_filename(card_id, "image", ext)
    img_tag = f'<img src="{filename}">'

    # Skip if already present
    if img_tag in note[field_name]:
        return False

    saved = save_media_file(col, image_data, filename)
    if saved is None:
        return False

    img_html = f"<br><br>{img_tag}"
    if image_attribution:
        escaped_attr = html.escape(image_attribution)
        img_html += (
            f'<br><small>{escaped_attr}</small>'
        )
    note[field_name] = note[field_name] + img_html
    return True


def enhance_and_download(
    client: FlashcardApiClient,
    cards: List[Dict[str, Any]],
    enhancements: Dict[str, Any],
    domain: str = "general",
    is_interrupted: Optional[Callable[[], bool]] = None,
) -> Tuple[EnhanceResult, Dict[str, DownloadedEnhanceMedia]]:
    """
    Enhance cards then download all referenced media.

    Runs entirely on a background thread. Chains enhance_cards()
    with download_enhance_media().

    Args:
        client: Authenticated API client.
        cards: Card dicts for the enhance API.
        enhancements: Enhancement flags dict.
        domain: Domain hint.
        is_interrupted: Optional callback to check for cancellation.

    Returns:
        Tuple of (EnhanceResult, media dict).
    """
    result = enhance_cards(client, cards, enhancements, domain)
    media = download_enhance_media(
        client, result, is_interrupted=is_interrupted,
    )
    return (result, media)


def apply_enhancements(
    mw: Any,
    result: EnhanceResult,
    note_ids: List[int],
    media: Optional[Dict[str, DownloadedEnhanceMedia]] = None,
) -> Tuple[int, int, List[FailedCard]]:
    """
    Apply enhancement results to existing Anki notes.

    Must run on the main thread (accesses mw.col).
    Only counts a card as "enhanced" if something actually changed.

    Args:
        mw: Anki main window reference.
        result: EnhanceResult from the API.
        note_ids: Original note IDs that were enhanced.
        media: Pre-downloaded media dict from download_enhance_media().
               Optional — if None, media enhancements are skipped.

    Returns:
        Tuple of (enhanced_count, skipped_count, failed_cards).
    """
    if not result.enhanced_cards and not result.failed_cards:
        return (0, 0, list(result.failed_cards))

    mw.checkpoint("Enhance Cards")
    col = mw.col
    enhanced_count = 0
    skipped_count = 0
    total = len(note_ids)

    if total > 5:
        mw.progress.start(  # type: ignore[union-attr]
            max=total, immediate=True,
        )

    # Build lookup from card ID to enhanced card
    enhanced_by_id: Dict[str, EnhancedCard] = {
        ec.id: ec for ec in result.enhanced_cards
    }

    for i, nid in enumerate(note_ids):
        if total > 5:
            mw.progress.update(  # type: ignore[union-attr]
                value=i,
                label=f"Applying enhancement {i + 1}/{total}...",
            )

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
            sanitized_front = sanitize_card_html(enhanced_card.front)
            if note[front_field] != sanitized_front:
                note[front_field] = sanitized_front
                changed = True

        if back_field and enhanced_card.back:
            sanitized_back = sanitize_card_html(enhanced_card.back)
            if note[back_field] != sanitized_back:
                note[back_field] = sanitized_back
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

        # Apply pre-downloaded TTS audio
        card_media = media.get(card_id) if media else None
        if card_media is not None:
            # Front TTS (at end of front field)
            if _apply_tts_at_end(
                note, front_field, card_media.tts_front_data,
                card_id, "front", col,
            ):
                changed = True

            # Answer TTS (after fc-meaning section in back field)
            if _apply_tts_after_section(
                note, back_field, card_media.tts_answer_data,
                card_id, "answer", "meaning", col,
            ):
                changed = True

            # Example TTS (after fc-example section in back field)
            if _apply_tts_after_section(
                note, back_field, card_media.tts_example_data,
                card_id, "example", "example", col,
            ):
                changed = True

        # Apply pre-downloaded image
        if card_media is not None:
            if _apply_image_to_field(
                note, back_field, card_media.image_data,
                card_media.image_url, card_media.image_attribution,
                card_id, col,
            ):
                changed = True

        if changed:
            try:
                col.update_note(note)
                enhanced_count += 1
            except Exception as exc:
                logger.warning(
                    "Failed to update note %s: %s", card_id, exc,
                )
                skipped_count += 1
        else:
            skipped_count += 1

    if total > 5:
        mw.progress.finish()  # type: ignore[union-attr]

    mw.reset()
    logger.info(
        "Applied enhancements: %d enhanced, %d unchanged, %d failed",
        enhanced_count, skipped_count, len(result.failed_cards),
    )

    return (enhanced_count, skipped_count, list(result.failed_cards))
