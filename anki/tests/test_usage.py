"""
Tests for the usage API module.

Uses requests-mock to intercept HTTP calls. No Anki runtime needed.
"""

import pytest
import requests
import requests_mock as rm

from src.api.client import (
    ApiError,
    AuthenticationError,
    FlashcardApiClient,
    NetworkError,
)
from src.api.usage import (
    UsageCounters,
    UsagePeriod,
    UsageSummary,
    fetch_current_usage,
)
from tests.helpers import BASE_URL, make_error_response


def _make_usage_response(
    tier: str = "free",
    status: str = "active",
    cards_generated: int = 8,
    cards_limit: int = 50,
    cards_remaining: int = 42,
    overage_cards: int = 0,
    overage_cost_cents: int = 0,
) -> dict:
    return {
        "request_id": "req-usage-001",
        "tier": tier,
        "status": status,
        "period": {
            "start": "2026-03-01T00:00:00Z",
            "end": "2026-04-01T00:00:00Z",
        },
        "usage": {
            "cards_generated": cards_generated,
            "cards_limit": cards_limit,
            "cards_remaining": cards_remaining,
            "overage_cards": overage_cards,
            "overage_cost_cents": overage_cost_cents,
        },
    }


class TestFetchCurrentUsage:
    """Tests for fetch_current_usage()."""

    def test_success_free_tier(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Parses free tier usage response correctly."""
        with rm.Mocker() as m:
            m.get(
                f"{BASE_URL}/usage/current",
                json=_make_usage_response(),
            )
            result = fetch_current_usage(api_client_authed)
            assert isinstance(result, UsageSummary)
            assert result.tier == "free"
            assert result.status == "active"
            assert result.usage.cards_generated == 8
            assert result.usage.cards_limit == 50
            assert result.usage.cards_remaining == 42
            assert result.period.start == "2026-03-01T00:00:00Z"
            assert result.request_id == "req-usage-001"

    def test_success_plus_tier(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Parses plus tier with overage."""
        with rm.Mocker() as m:
            m.get(
                f"{BASE_URL}/usage/current",
                json=_make_usage_response(
                    tier="plus",
                    cards_generated=510,
                    cards_limit=500,
                    cards_remaining=0,
                    overage_cards=10,
                    overage_cost_cents=50,
                ),
            )
            result = fetch_current_usage(api_client_authed)
            assert result.tier == "plus"
            assert result.usage.overage_cards == 10
            assert result.usage.overage_cost_cents == 50
            assert result.usage.cards_remaining == 0

    def test_401_raises_auth_error(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """401 raises AuthenticationError."""
        with rm.Mocker() as m:
            m.get(
                f"{BASE_URL}/usage/current",
                json=make_error_response(code="UNAUTHORIZED"),
                status_code=401,
            )
            m.post(
                f"{BASE_URL}/auth/refresh",
                json=make_error_response(code="UNAUTHORIZED"),
                status_code=401,
            )
            with pytest.raises(AuthenticationError):
                fetch_current_usage(api_client_authed)

    def test_network_error(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Connection failure raises NetworkError."""
        with rm.Mocker() as m:
            m.get(
                f"{BASE_URL}/usage/current",
                exc=requests.exceptions.ConnectionError(
                    "DNS resolution failed"
                ),
            )
            with pytest.raises(NetworkError):
                fetch_current_usage(api_client_authed)
