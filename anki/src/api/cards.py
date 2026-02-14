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
    free_remaining: Optional[int]
    cost_cents: int


@dataclass
class GenerateResult:
    """Full result from POST /cards/generate."""
    request_id: str
    cards: List[GeneratedCard]
    usage: UsageInfo
    warnings: List[str] = field(default_factory=list)


def generate_cards(
    client: FlashcardApiClient,
    content: str,
    domain: str,
    options: Dict[str, Any],
    hook_key: Optional[str] = None,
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
        "content_type": "text",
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
    free_remaining = raw_usage.get("free_remaining")
    usage = UsageInfo(
        cards_generated=int(raw_usage.get("cards_generated", 0)),
        free_remaining=(
            int(free_remaining) if free_remaining is not None else None
        ),
        cost_cents=int(raw_usage.get("cost_cents", 0)),
    )

    logger.info(
        "Generated %d cards (domain=%s)", len(cards), domain
    )

    return GenerateResult(
        request_id=str(response.get("request_id", "")),
        cards=cards,
        usage=usage,
        warnings=list(response.get("warnings", [])),
    )
