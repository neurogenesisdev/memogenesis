"""
Card creation processor for the Flashcard Tools add-on.

Creates Anki notes from generated cards. Runs on the main thread
because it touches mw.col.
"""

import hashlib
import html
from typing import Any, List, Optional

from ..api.cards import GeneratedCard
from ..api.generate_with_assets import CardMedia
from ..enhance.media import get_image_extension, save_media_file
from ..utils.logging import logger


def create_notes_in_anki(
    mw: Any,
    cards: List[GeneratedCard],
    deck_id: int,
) -> int:
    """
    Create Anki notes from generated cards.

    Must run on the main thread (accesses mw.col).

    Args:
        mw: Anki main window reference.
        cards: List of GeneratedCard to create.
        deck_id: Target deck ID.

    Returns:
        Number of notes successfully created.
    """
    if not cards:
        return 0

    mw.checkpoint("Generate Cards")
    col = mw.col
    created = 0

    for card in cards:
        notetype = _get_notetype(col, card.card_type)
        if notetype is None:
            logger.warning(
                "Skipping card: notetype not found for type=%s",
                card.card_type,
            )
            continue

        note = col.new_note(notetype)

        if card.card_type == "cloze":
            note["Text"] = card.front
            note["Back Extra"] = card.back
        else:
            note["Front"] = card.front
            note["Back"] = card.back

        note.tags = list(card.tags)

        col.add_note(note, deck_id)
        created += 1

    mw.reset()
    logger.info("Created %d/%d notes in deck %d", created, len(cards), deck_id)
    return created


def create_notes_with_media(
    mw: Any,
    cards: List[GeneratedCard],
    media: List[Optional[CardMedia]],
    deck_id: int,
) -> int:
    """
    Create Anki notes with attached media (TTS/images).

    Must run on the main thread (accesses mw.col).

    Args:
        mw: Anki main window reference.
        cards: List of GeneratedCard to create.
        media: Parallel list of CardMedia (None = no media).
        deck_id: Target deck ID.

    Returns:
        Number of notes successfully created.
    """
    if not cards:
        return 0

    mw.checkpoint("Generate Cards")
    col = mw.col
    created = 0

    for i, card in enumerate(cards):
        notetype = _get_notetype(col, card.card_type)
        if notetype is None:
            logger.warning(
                "Skipping card: notetype not found for type=%s",
                card.card_type,
            )
            continue

        note = col.new_note(notetype)
        card_media = media[i] if i < len(media) else None

        # Content hash for deterministic filenames
        content_hash = hashlib.md5(
            (card.front + card.back).encode()
        ).hexdigest()[:8]

        if card.card_type == "cloze":
            front_val = card.front
            back_val = card.back
            front_field = "Text"
            back_field = "Back Extra"
        else:
            front_val = card.front
            back_val = card.back
            front_field = "Front"
            back_field = "Back"

        # Attach TTS to front
        if card_media and card_media.tts_front_data:
            fn = f"flashcard-tools-{content_hash}-front.mp3"
            saved = save_media_file(col, card_media.tts_front_data, fn)
            if saved:
                front_val += f" [sound:{saved}]"

        # Attach TTS to back
        if card_media and card_media.tts_back_data:
            fn = f"flashcard-tools-{content_hash}-back.mp3"
            saved = save_media_file(col, card_media.tts_back_data, fn)
            if saved:
                back_val += f" [sound:{saved}]"

        # Attach image to back
        if card_media and card_media.image_data and card_media.image_url:
            ext = get_image_extension(card_media.image_url)
            fn = f"flashcard-tools-{content_hash}-image.{ext}"
            saved = save_media_file(col, card_media.image_data, fn)
            if saved:
                back_val += f'<br><br><img src="{saved}">'
                if card_media.image_attribution:
                    escaped = html.escape(card_media.image_attribution)
                    back_val += f"<br><small>{escaped}</small>"

        note[front_field] = front_val
        note[back_field] = back_val
        note.tags = list(card.tags)

        col.add_note(note, deck_id)
        created += 1

    mw.reset()
    logger.info(
        "Created %d/%d notes with media in deck %d",
        created, len(cards), deck_id,
    )
    return created


def _get_notetype(col: Any, card_type: str) -> Any:
    """Get the Anki notetype for a card type string."""
    if card_type == "cloze":
        return col.models.by_name("Cloze")
    return col.models.by_name("Basic")
