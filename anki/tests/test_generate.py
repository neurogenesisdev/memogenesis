"""
Tests for card generation API and dataclasses.

Uses requests-mock to intercept HTTP calls. No Anki runtime needed.
"""

import pytest
import requests
import requests_mock as rm

from src.api.cards import (
    GeneratedCard,
    GenerateResult,
    UsageInfo,
    generate_cards,
)
from src.api.client import (
    ApiError,
    AuthenticationError,
    FlashcardApiClient,
    NetworkError,
)
from tests.helpers import (
    BASE_URL,
    make_error_response,
    make_generate_response,
)


# ===================================================================
# TestGenerateCards — API function tests
# ===================================================================


class TestGenerateCards:
    """Tests for the generate_cards() API function."""

    def _default_options(self) -> dict:
        return {
            "max_cards": 10,
            "card_style": "mixed",
            "difficulty": "intermediate",
        }

    def test_generate_cards_success(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Valid response returns GenerateResult with correct card count."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_generate_response(),
            )
            result = generate_cards(
                api_client_authed,
                "Biology content about cells.",
                "general",
                self._default_options(),
            )
            assert isinstance(result, GenerateResult)
            assert len(result.cards) == 2
            assert result.cards[0].front == (
                "What is the powerhouse of the cell?"
            )
            assert result.cards[1].card_type == "cloze"
            assert result.usage.cards_generated == 2
            assert result.request_id == "req-gen-test-001"

    def test_generate_cards_empty_cards(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Zero cards returned — no error, empty list."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_generate_response(cards=[]),
            )
            result = generate_cards(
                api_client_authed,
                "Very short text.",
                "general",
                self._default_options(),
            )
            assert len(result.cards) == 0
            assert result.usage.cards_generated == 0

    def test_generate_cards_with_warnings(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Warnings list is populated from response."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_generate_response(
                    warnings=["Content truncated from 150KB to 100KB"],
                ),
            )
            result = generate_cards(
                api_client_authed,
                "Long content.",
                "general",
                self._default_options(),
            )
            assert len(result.warnings) == 1
            assert "truncated" in result.warnings[0]

    def test_generate_cards_usage_exceeded(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """402 USAGE_EXCEEDED raises ApiError."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_error_response(
                    code="USAGE_EXCEEDED",
                    error="Free tier exhausted",
                ),
                status_code=402,
            )
            with pytest.raises(ApiError) as exc_info:
                generate_cards(
                    api_client_authed,
                    "Content.",
                    "general",
                    self._default_options(),
                )
            assert exc_info.value.status_code == 402

    def test_generate_cards_unauthorized(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """401 raises AuthenticationError."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_error_response(
                    code="UNAUTHORIZED",
                    error="Token expired",
                ),
                status_code=401,
            )
            # Also mock refresh to fail
            m.post(
                f"{BASE_URL}/auth/refresh",
                json=make_error_response(code="UNAUTHORIZED"),
                status_code=401,
            )
            with pytest.raises(AuthenticationError):
                generate_cards(
                    api_client_authed,
                    "Content.",
                    "general",
                    self._default_options(),
                )

    def test_generate_cards_network_error(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """ConnectionError raises NetworkError."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                exc=requests.exceptions.ConnectionError(
                    "DNS resolution failed"
                ),
            )
            with pytest.raises(NetworkError):
                generate_cards(
                    api_client_authed,
                    "Content.",
                    "general",
                    self._default_options(),
                )

    def test_generate_cards_product_source_injected(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """product_source: 'anki_addon' is present in request body."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_generate_response(),
            )
            generate_cards(
                api_client_authed,
                "Content.",
                "general",
                self._default_options(),
            )
            sent_body = m.last_request.json()
            assert sent_body["product_source"] == "anki_addon"

    def test_generate_cards_options_passed(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Domain and options are present in request body."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_generate_response(),
            )
            generate_cards(
                api_client_authed,
                "Some biology text.",
                "med",
                {
                    "max_cards": 20,
                    "card_style": "cloze",
                    "difficulty": "advanced",
                },
            )
            sent_body = m.last_request.json()
            assert sent_body["domain"] == "med"
            assert sent_body["content_type"] == "text"
            assert sent_body["options"]["max_cards"] == 20
            assert sent_body["options"]["card_style"] == "cloze"
            assert sent_body["options"]["difficulty"] == "advanced"
            assert sent_body["options"]["include_context"] is True

    def test_generate_cards_hook_key_sent(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """hook_key='ja' is included at top level of request body."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_generate_response(),
            )
            generate_cards(
                api_client_authed,
                "Japanese vocabulary.",
                "lang",
                self._default_options(),
                hook_key="ja",
            )
            sent_body = m.last_request.json()
            assert sent_body["hook_key"] == "ja"
            assert sent_body["domain"] == "lang"

    def test_generate_cards_hook_key_omitted_when_none(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """hook_key is absent from request body when None (default)."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_generate_response(),
            )
            generate_cards(
                api_client_authed,
                "General content.",
                "general",
                self._default_options(),
            )
            sent_body = m.last_request.json()
            assert "hook_key" not in sent_body

    def test_generate_cards_default_hook_key(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """hook_key='default' is included for CEFR languages."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_generate_response(),
            )
            generate_cards(
                api_client_authed,
                "Hindi vocabulary.",
                "lang",
                self._default_options(),
                hook_key="default",
            )
            sent_body = m.last_request.json()
            assert sent_body["hook_key"] == "default"


# ===================================================================
# TestGenerateDataclasses — no HTTP
# ===================================================================


class TestGenerateDataclasses:
    """Tests for generation dataclasses."""

    def test_generated_card_fields(self) -> None:
        """GeneratedCard has all expected fields populated."""
        card = GeneratedCard(
            front="What is X?",
            back="X is Y.",
            card_type="basic",
            tags=["science", "physics"],
            notes="Fundamental concept.",
        )
        assert card.front == "What is X?"
        assert card.back == "X is Y."
        assert card.card_type == "basic"
        assert card.tags == ["science", "physics"]
        assert card.notes == "Fundamental concept."

    def test_usage_info_free_remaining_none(self) -> None:
        """Paid user has free_remaining=None."""
        usage = UsageInfo(
            cards_generated=5,
            free_remaining=None,
            cost_cents=10,
        )
        assert usage.free_remaining is None
        assert usage.cards_generated == 5
        assert usage.cost_cents == 10

    def test_generate_result_card_count(self) -> None:
        """GenerateResult.cards length matches expected count."""
        cards = [
            GeneratedCard("Q1?", "A1", "basic", [], ""),
            GeneratedCard("Q2?", "A2", "basic", [], ""),
            GeneratedCard("Q3?", "A3", "cloze", [], ""),
        ]
        result = GenerateResult(
            request_id="req-123",
            cards=cards,
            usage=UsageInfo(3, 47, 0),
        )
        assert len(result.cards) == 3
        assert result.request_id == "req-123"
