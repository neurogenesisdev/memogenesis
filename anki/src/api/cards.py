"""
Card generation API functions for the Flashcard Tools add-on.

Provides generate_cards() which calls POST /cards/generate.
Blocking function — must be called from a background thread.
"""

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

from ..utils.logging import logger
from . import endpoints
from .client import FlashcardApiClient


@dataclass
class GeneratedCard:
    """A single card returned by the generation endpoint."""
    front: str
    back: str
    card_type: str
    tags: List[str]
    notes: str


@dataclass
class UsageInfo:
    """Usage information from a generation response."""
    cards_generated: int
    cards_remaining: Optional[int]
    cost_cents: int
    cards_rejected: int = 0


@dataclass
class GenerateResult:
    """Full result from POST /cards/generate."""
    request_id: str
    cards: List[GeneratedCard]
    usage: UsageInfo
    warnings: List[str] = field(default_factory=list)
    rejected: List["RejectedCard"] = field(default_factory=list)
    unsuitable_content: List["UnsuitableContent"] = field(
        default_factory=list
    )


@dataclass
class RejectedCard:
    """A card rejected by the backend during validation."""
    card_front: str
    card_back: str
    card_type: str
    errors: List[str]


@dataclass
class UnsuitableContent:
    """Content flagged as unsuitable for card generation."""
    content: str
    reason: str
    explanation: str


def generate_cards(
    client: FlashcardApiClient,
    content: str,
    domain: str,
    options: Dict[str, Any],
    hook_key: Optional[str] = None,
    content_type: str = "text",
    source_language: Optional[str] = None,
    output_language: Optional[str] = None,
    user_guidance: Optional[str] = None,
    existing_card_fronts: Optional[List[str]] = None,
) -> GenerateResult:
    """
    Generate flashcards from content via the backend API.

    Args:
        client: Authenticated API client.
        content: Raw text content to generate cards from.
        domain: Domain hint (e.g. "general", "med", "stem-cs").
        options: Dict with max_cards, card_style, difficulty.

    Returns:
        GenerateResult with cards, usage info, and warnings.

    Raises:
        AuthenticationError: 401 (after refresh attempt)
        ApiError: Server error, usage exceeded (402), etc.
        NetworkError: Connection failure
    """
    body: Dict[str, Any] = {
        "content": content,
        "content_type": content_type,
        "domain": domain,
        "options": {
            "max_cards": options.get("max_cards", 10),
            "card_style": options.get("card_style", "mixed"),
            "difficulty": options.get("difficulty", "intermediate"),
            "include_context": True,
        },
    }
    if hook_key is not None:
        body["hook_key"] = hook_key
    if source_language:
        body["source_language"] = source_language
    if output_language:
        body["output_language"] = output_language
    if user_guidance:
        body["user_guidance"] = user_guidance
    if existing_card_fronts:
        body["existing_card_fronts"] = existing_card_fronts

    response: Dict[str, Any] = client.request(
        "POST",
        endpoints.CARDS_GENERATE,
        body=body,
        timeout=endpoints.TIMEOUT_GENERATE,
    )

    raw_cards = response.get("cards", [])
    cards: List[GeneratedCard] = []
    for raw in raw_cards:
        cards.append(GeneratedCard(
            front=str(raw.get("front", "")),
            back=str(raw.get("back", "")),
            card_type=str(raw.get("card_type", "basic")),
            tags=list(raw.get("tags", [])),
            notes=str(raw.get("notes", "")),
        ))

    raw_usage = response.get("usage", {})
    cards_remaining_raw = raw_usage.get("cards_remaining")
    usage = UsageInfo(
        cards_generated=int(raw_usage.get("cards_generated", 0)),
        cards_remaining=(
            int(cards_remaining_raw)
            if cards_remaining_raw is not None else None
        ),
        cost_cents=int(raw_usage.get("cost_cents", 0)),
        cards_rejected=int(raw_usage.get("cards_rejected", 0)),
    )

    # Parse rejected cards (nested { card: {...}, errors: [] } shape)
    raw_rejected = response.get("rejected", [])
    rejected: List[RejectedCard] = []
    for r in raw_rejected:
        card_obj = r.get("card", {})
        rejected.append(RejectedCard(
            card_front=str(card_obj.get("front", "")),
            card_back=str(card_obj.get("back", "")),
            card_type=str(card_obj.get("card_type", "basic")),
            errors=list(r.get("errors", [])),
        ))

    # Parse unsuitable content
    unsuitable: List[UnsuitableContent] = [
        UnsuitableContent(
            content=str(u.get("content", "")),
            reason=str(u.get("reason", "")),
            explanation=str(u.get("explanation", "")),
        )
        for u in response.get("unsuitable_content", [])
    ]

    logger.info(
        "Generated %d cards (domain=%s, rejected=%d, unsuitable=%d)",
        len(cards), domain, len(rejected), len(unsuitable),
    )

    return GenerateResult(
        request_id=str(response.get("request_id", "")),
        cards=cards,
        usage=usage,
        warnings=list(response.get("warnings", [])),
        rejected=rejected,
        unsuitable_content=unsuitable,
    )
