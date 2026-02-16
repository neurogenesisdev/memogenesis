"""
Card enhancement API functions for the Flashcard Tools add-on.

Provides enhance_cards() which calls POST /cards/enhance.
Blocking function — must be called from a background thread.
"""

from dataclasses import dataclass
from typing import Any, Dict, List, Optional

from ..utils.logging import logger
from . import endpoints
from .client import FlashcardApiClient


@dataclass
class EnhancedCard:
    """A single card returned by the enhancement endpoint."""
    id: str
    front: str
    back: str
    tags: List[str]
    notes: str
    tts_front_url: Optional[str]
    tts_back_url: Optional[str]
    tts_answer_url: Optional[str]
    tts_example_url: Optional[str]
    image_url: Optional[str]
    image_attribution: Optional[str]
    skipped_enhancements: List[Dict[str, str]]


@dataclass
class EnhanceUsageInfo:
    """Usage information from an enhancement response."""
    cards_enhanced: int
    tts_characters: int
    cost_cents: int


@dataclass
class FailedCard:
    """A card that the backend failed to enhance."""
    id: str
    error: str


@dataclass
class EnhanceResult:
    """Full result from POST /cards/enhance."""
    request_id: str
    enhanced_cards: List[EnhancedCard]
    failed_cards: List[FailedCard]
    usage: EnhanceUsageInfo


def enhance_cards(
    client: FlashcardApiClient,
    cards: List[Dict[str, Any]],
    enhancements: Dict[str, Any],
    domain: str = "general",
) -> EnhanceResult:
    """
    Enhance existing cards via the backend API.

    Args:
        client: Authenticated API client.
        cards: List of card dicts with id, front, back,
               existing_tags, existing_notes.
        enhancements: Dict of enhancement flags
                      (add_context, add_tags, etc.).

    Returns:
        EnhanceResult with enhanced cards and usage info.

    Raises:
        AuthenticationError: 401 (after refresh attempt)
        ApiError: Server error, usage exceeded (402), etc.
        NetworkError: Connection failure
    """
    body: Dict[str, Any] = {
        "cards": cards,
        "enhancements": enhancements,
        "domain": domain,
    }

    response: Dict[str, Any] = client.request(
        "POST",
        endpoints.CARDS_ENHANCE,
        body=body,
        timeout=endpoints.TIMEOUT_ENHANCE,
    )

    raw_cards = response.get("enhanced_cards", [])
    enhanced: List[EnhancedCard] = []
    for raw in raw_cards:
        enhanced.append(EnhancedCard(
            id=str(raw.get("id", "")),
            front=str(raw.get("front", "")),
            back=str(raw.get("back", "")),
            tags=list(raw.get("tags", [])),
            notes=str(raw.get("notes", "")),
            tts_front_url=raw.get("tts_front_url") or None,
            tts_back_url=raw.get("tts_back_url") or None,
            tts_answer_url=raw.get("tts_answer_url") or None,
            tts_example_url=raw.get("tts_example_url") or None,
            image_url=raw.get("image_url") or None,
            image_attribution=raw.get("image_attribution") or None,
            skipped_enhancements=list(
                raw.get("skipped_enhancements", [])
            ),
        ))

    raw_failed = response.get("failed_cards", [])
    failed: List[FailedCard] = []
    for raw in raw_failed:
        failed.append(FailedCard(
            id=str(raw.get("id", "")),
            error=str(raw.get("error", "Unknown error")),
        ))

    raw_usage = response.get("usage", {})
    usage = EnhanceUsageInfo(
        cards_enhanced=int(raw_usage.get("cards_enhanced", 0)),
        tts_characters=int(raw_usage.get("tts_characters", 0)),
        cost_cents=int(raw_usage.get("cost_cents", 0)),
    )

    logger.info(
        "Enhanced %d cards, %d failed", len(enhanced), len(failed)
    )

    return EnhanceResult(
        request_id=str(response.get("request_id", "")),
        enhanced_cards=enhanced,
        failed_cards=failed,
        usage=usage,
    )
