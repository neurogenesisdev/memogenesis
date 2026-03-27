"""
Usage API functions for the Flashcard Tools add-on.

Provides fetch_current_usage() which calls GET /usage/current.
Blocking function — must be called from a background thread.
"""

from dataclasses import dataclass
from typing import Any, Dict, Optional

from ..utils.logging import logger
from . import endpoints
from .client import FlashcardApiClient


@dataclass
class UsagePeriod:
    """Billing period timestamps."""
    start: str
    end: Optional[str]


@dataclass
class UsageCounters:
    """Card generation counters for the current period."""
    cards_generated: int
    cards_limit: int
    cards_remaining: int
    overage_cards: int
    overage_cost_cents: int


@dataclass
class UsageSummary:
    """Full usage summary from GET /usage/current."""
    request_id: str
    tier: str
    status: str
    period: UsagePeriod
    usage: UsageCounters


def fetch_current_usage(
    client: FlashcardApiClient,
) -> UsageSummary:
    """
    Fetch current billing period usage from the backend.

    Returns:
        UsageSummary with tier, status, period, and counters.

    Raises:
        AuthenticationError: 401 (after refresh attempt)
        ApiError: Server error, etc.
        NetworkError: Connection failure
    """
    response: Dict[str, Any] = client.request(
        "GET",
        endpoints.USAGE_CURRENT,
        timeout=endpoints.TIMEOUT_USAGE,
    )

    raw_period = response.get("period", {})
    period = UsagePeriod(
        start=str(raw_period.get("start", "")),
        end=raw_period.get("end"),
    )

    raw_usage = response.get("usage", {})
    counters = UsageCounters(
        cards_generated=int(raw_usage.get("cards_generated", 0)),
        cards_limit=int(raw_usage.get("cards_limit", 0)),
        cards_remaining=int(raw_usage.get("cards_remaining", 0)),
        overage_cards=int(raw_usage.get("overage_cards", 0)),
        overage_cost_cents=int(raw_usage.get("overage_cost_cents", 0)),
    )

    logger.info(
        "Fetched usage: tier=%s, remaining=%d",
        response.get("tier", "unknown"),
        counters.cards_remaining,
    )

    return UsageSummary(
        request_id=str(response.get("request_id", "")),
        tier=str(response.get("tier", "")),
        status=str(response.get("status", "")),
        period=period,
        usage=counters,
    )
