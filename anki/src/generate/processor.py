"""
Card creation processor for the Flashcard Tools add-on.

Creates Anki notes from generated cards. Runs on the main thread
because it touches mw.col.
"""

from typing import Any, List

from ..api.cards import GeneratedCard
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


def _get_notetype(col: Any, card_type: str) -> Any:
    """Get the Anki notetype for a card type string."""
    if card_type == "cloze":
        return col.models.by_name("Cloze")
    return col.models.by_name("Basic")
