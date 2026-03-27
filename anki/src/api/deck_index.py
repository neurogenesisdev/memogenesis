"""
Deck indexing API functions for the Flashcard Tools add-on.

Provides index_deck_batch() and cleanup_stale_vectors() which call
POST /cards/deck-index. Blocking functions — must be called from a
background thread (via ApiWorker).
"""

from dataclasses import dataclass
from typing import Any, Dict, List

from ..utils.logging import logger
from . import endpoints
from .client import FlashcardApiClient


@dataclass
class IndexBatchResult:
    """Result from a single index batch."""
    request_id: str
    indexed: int
    failed: int


@dataclass
class CleanupResult:
    """Result from stale vector cleanup."""
    request_id: str
    stale_deleted: int


def index_deck_batch(
    client: FlashcardApiClient,
    cards: List[Dict[str, str]],
    deck_id: str,
    domain: str,
) -> IndexBatchResult:
    """Index a batch of deck cards (max 500). Blocking.

    Args:
        client: Authenticated API client.
        cards: List of {note_id, front} dicts.
        deck_id: Anki deck ID as string.
        domain: Card domain (e.g. "general", "lang").

    Returns:
        IndexBatchResult with indexed/failed counts.
    """
    body: Dict[str, Any] = {
        "action": "index",
        "deck_id": deck_id,
        "cards": cards,
        "domain": domain,
    }

    response: Dict[str, Any] = client.request(
        "POST",
        endpoints.CARDS_DECK_INDEX,
        body=body,
        timeout=endpoints.TIMEOUT_DECK_INDEX,
    )

    logger.info(
        "Indexed batch: %d indexed, %d failed (deck=%s)",
        response.get("indexed", 0),
        response.get("failed", 0),
        deck_id,
    )

    return IndexBatchResult(
        request_id=str(response.get("request_id", "")),
        indexed=int(response.get("indexed", 0)),
        failed=int(response.get("failed", 0)),
    )


def cleanup_stale_vectors(
    client: FlashcardApiClient,
    deck_id: str,
    all_note_ids: List[str],
) -> CleanupResult:
    """Delete stale vectors for notes no longer in deck. Blocking.

    Args:
        client: Authenticated API client.
        deck_id: Anki deck ID as string.
        all_note_ids: Current note IDs in deck. Empty = delete all.

    Returns:
        CleanupResult with stale_deleted count.
    """
    body: Dict[str, Any] = {
        "action": "cleanup",
        "deck_id": deck_id,
        "all_note_ids": all_note_ids,
    }

    response: Dict[str, Any] = client.request(
        "POST",
        endpoints.CARDS_DECK_INDEX,
        body=body,
        timeout=endpoints.TIMEOUT_DECK_INDEX,
    )

    deleted = int(response.get("stale_deleted", 0))
    logger.info(
        "Cleanup: %d stale vectors deleted (deck=%s)",
        deleted, deck_id,
    )

    return CleanupResult(
        request_id=str(response.get("request_id", "")),
        stale_deleted=deleted,
    )
