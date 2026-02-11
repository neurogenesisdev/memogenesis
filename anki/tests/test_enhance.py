"""
Tests for card enhancement API, dataclasses, and processor helpers.

Uses requests-mock to intercept HTTP calls. No Anki runtime needed.
"""

import pytest
import requests
import requests_mock as rm

from src.api.enhance import (
    EnhancedCard,
    EnhanceResult,
    EnhanceUsageInfo,
    enhance_cards,
)
from src.api.client import (
    ApiError,
    AuthenticationError,
    FlashcardApiClient,
    NetworkError,
)
from src.enhance.processor import (
    get_front_field_name,
    get_back_field_name,
)
from tests.helpers import (
    BASE_URL,
    make_enhance_response,
    make_error_response,
)


# ===================================================================
# TestEnhanceCards — API function tests
# ===================================================================


class TestEnhanceCards:
    """Tests for the enhance_cards() API function."""

    def _default_cards(self) -> list:
        return [
            {
                "id": "1001",
                "front": "What is X?",
                "back": "X is Y.",
                "existing_tags": ["science"],
                "existing_notes": "",
            },
        ]

    def _default_enhancements(self) -> dict:
        return {
            "add_context": True,
            "add_tags": True,
            "fix_formatting": False,
            "add_tts": False,
            "add_images": False,
        }

    def test_enhance_cards_success(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Valid response returns EnhanceResult with enhanced cards."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/enhance",
                json=make_enhance_response(),
            )
            result = enhance_cards(
                api_client_authed,
                self._default_cards(),
                self._default_enhancements(),
            )
            assert isinstance(result, EnhanceResult)
            assert len(result.enhanced_cards) == 1
            assert result.enhanced_cards[0].id == "1001"
            assert "ai-enhanced" in result.enhanced_cards[0].tags
            assert result.usage.cards_enhanced == 1
            assert result.request_id == "req-enhance-test-001"

    def test_enhance_cards_empty_response(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Zero enhanced cards returned — no error, empty list."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/enhance",
                json=make_enhance_response(enhanced_cards=[]),
            )
            result = enhance_cards(
                api_client_authed,
                self._default_cards(),
                self._default_enhancements(),
            )
            assert len(result.enhanced_cards) == 0
            assert result.usage.cards_enhanced == 0

    def test_enhance_cards_multiple_cards(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Multiple enhanced cards parsed correctly."""
        cards_resp = [
            {
                "id": "1001",
                "front": "Q1?",
                "back": "A1.",
                "tags": ["t1"],
                "notes": "Context 1.",
                "tts_front_url": None,
                "tts_back_url": None,
                "image_url": None,
                "image_attribution": None,
                "skipped_enhancements": [],
            },
            {
                "id": "1002",
                "front": "Q2?",
                "back": "A2.",
                "tags": ["t2"],
                "notes": "Context 2.",
                "tts_front_url": None,
                "tts_back_url": None,
                "image_url": None,
                "image_attribution": None,
                "skipped_enhancements": [],
            },
        ]
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/enhance",
                json=make_enhance_response(enhanced_cards=cards_resp),
            )
            result = enhance_cards(
                api_client_authed,
                self._default_cards(),
                self._default_enhancements(),
            )
            assert len(result.enhanced_cards) == 2
            assert result.enhanced_cards[0].id == "1001"
            assert result.enhanced_cards[1].id == "1002"

    def test_enhance_cards_product_source_injected(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """product_source: 'anki_addon' is present in request body."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/enhance",
                json=make_enhance_response(),
            )
            enhance_cards(
                api_client_authed,
                self._default_cards(),
                self._default_enhancements(),
            )
            sent_body = m.last_request.json()
            assert sent_body["product_source"] == "anki_addon"

    def test_enhance_cards_enhancements_passed(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Enhancement flags are present in request body."""
        enhancements = {
            "add_context": True,
            "add_tags": False,
            "fix_formatting": True,
            "add_tts": False,
            "add_images": True,
        }
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/enhance",
                json=make_enhance_response(),
            )
            enhance_cards(
                api_client_authed,
                self._default_cards(),
                enhancements,
            )
            sent_body = m.last_request.json()
            assert sent_body["enhancements"]["add_context"] is True
            assert sent_body["enhancements"]["add_tags"] is False
            assert sent_body["enhancements"]["fix_formatting"] is True
            assert sent_body["enhancements"]["add_images"] is True

    def test_enhance_cards_cards_payload_passed(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Card data is included in request body."""
        cards = [
            {
                "id": "42",
                "front": "Question?",
                "back": "Answer.",
                "existing_tags": ["math", "algebra"],
                "existing_notes": "",
            },
        ]
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/enhance",
                json=make_enhance_response(),
            )
            enhance_cards(
                api_client_authed,
                cards,
                self._default_enhancements(),
            )
            sent_body = m.last_request.json()
            assert sent_body["cards"][0]["id"] == "42"
            assert sent_body["cards"][0]["front"] == "Question?"
            assert "math" in sent_body["cards"][0]["existing_tags"]

    def test_enhance_cards_usage_exceeded(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """402 USAGE_EXCEEDED raises ApiError."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/enhance",
                json=make_error_response(
                    code="USAGE_EXCEEDED",
                    error="Free tier exhausted",
                ),
                status_code=402,
            )
            with pytest.raises(ApiError) as exc_info:
                enhance_cards(
                    api_client_authed,
                    self._default_cards(),
                    self._default_enhancements(),
                )
            assert exc_info.value.status_code == 402

    def test_enhance_cards_unauthorized(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """401 raises AuthenticationError."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/enhance",
                json=make_error_response(
                    code="UNAUTHORIZED",
                    error="Token expired",
                ),
                status_code=401,
            )
            m.post(
                f"{BASE_URL}/auth/refresh",
                json=make_error_response(code="UNAUTHORIZED"),
                status_code=401,
            )
            with pytest.raises(AuthenticationError):
                enhance_cards(
                    api_client_authed,
                    self._default_cards(),
                    self._default_enhancements(),
                )

    def test_enhance_cards_network_error(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """ConnectionError raises NetworkError."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/enhance",
                exc=requests.exceptions.ConnectionError(
                    "DNS resolution failed"
                ),
            )
            with pytest.raises(NetworkError):
                enhance_cards(
                    api_client_authed,
                    self._default_cards(),
                    self._default_enhancements(),
                )

    def test_enhance_cards_timeout(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Timeout raises NetworkError with 'timed out' message."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/enhance",
                exc=requests.exceptions.Timeout("Read timed out"),
            )
            with pytest.raises(NetworkError, match="timed out"):
                enhance_cards(
                    api_client_authed,
                    self._default_cards(),
                    self._default_enhancements(),
                )

    def test_enhance_cards_domain_passed(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Domain field is included in request body."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/enhance",
                json=make_enhance_response(),
            )
            enhance_cards(
                api_client_authed,
                self._default_cards(),
                self._default_enhancements(),
                domain="lang",
            )
            sent_body = m.last_request.json()
            assert sent_body["domain"] == "lang"

    def test_enhance_cards_default_domain(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Default domain is 'general' when not specified."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/enhance",
                json=make_enhance_response(),
            )
            enhance_cards(
                api_client_authed,
                self._default_cards(),
                self._default_enhancements(),
            )
            sent_body = m.last_request.json()
            assert sent_body["domain"] == "general"

    def test_enhanced_card_skipped_enhancements(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """skipped_enhancements list is parsed from response."""
        cards_resp = [
            {
                "id": "1001",
                "front": "Q?",
                "back": "A.",
                "tags": [],
                "notes": "",
                "tts_front_url": None,
                "tts_back_url": None,
                "image_url": None,
                "image_attribution": None,
                "skipped_enhancements": [
                    {
                        "type": "add_context",
                        "reason": "Card is well-formed",
                    },
                ],
            },
        ]
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/enhance",
                json=make_enhance_response(enhanced_cards=cards_resp),
            )
            result = enhance_cards(
                api_client_authed,
                self._default_cards(),
                self._default_enhancements(),
            )
            card = result.enhanced_cards[0]
            assert len(card.skipped_enhancements) == 1
            assert card.skipped_enhancements[0]["type"] == "add_context"
            assert "well-formed" in card.skipped_enhancements[0]["reason"]


# ===================================================================
# TestEnhanceDataclasses — no HTTP
# ===================================================================


class TestEnhanceDataclasses:
    """Tests for enhancement dataclasses."""

    def test_enhanced_card_fields(self) -> None:
        """EnhancedCard has all expected fields populated."""
        card = EnhancedCard(
            id="123",
            front="What is X?",
            back="X is Y.",
            tags=["science", "ai-enhanced"],
            notes="Mnemonic: X marks the spot.",
            tts_front_url="https://example.com/tts/front.mp3",
            tts_back_url="",
            image_url="https://example.com/img.jpg",
            image_attribution="Photo by Test",
            skipped_enhancements=[],
        )
        assert card.id == "123"
        assert card.front == "What is X?"
        assert card.tags == ["science", "ai-enhanced"]
        assert card.notes == "Mnemonic: X marks the spot."
        assert card.tts_front_url.endswith(".mp3")
        assert card.image_attribution == "Photo by Test"

    def test_enhance_usage_info(self) -> None:
        """EnhanceUsageInfo stores all usage fields."""
        usage = EnhanceUsageInfo(
            cards_enhanced=5,
            tts_characters=1200,
            cost_cents=10,
        )
        assert usage.cards_enhanced == 5
        assert usage.tts_characters == 1200
        assert usage.cost_cents == 10

    def test_enhance_result_card_count(self) -> None:
        """EnhanceResult.enhanced_cards length matches expected."""
        cards = [
            EnhancedCard(
                "1", "Q1", "A1", [], "", "", "", "", "", []
            ),
            EnhancedCard(
                "2", "Q2", "A2", [], "", "", "", "", "", []
            ),
        ]
        result = EnhanceResult(
            request_id="req-456",
            enhanced_cards=cards,
            usage=EnhanceUsageInfo(2, 0, 5),
        )
        assert len(result.enhanced_cards) == 2
        assert result.request_id == "req-456"

    def test_enhanced_card_null_url_fields(self) -> None:
        """None values for TTS/image URLs become empty strings."""
        raw = {
            "id": "1",
            "front": "Q?",
            "back": "A.",
            "tags": [],
            "notes": "",
            "tts_front_url": None,
            "tts_back_url": None,
            "image_url": None,
            "image_attribution": None,
            "skipped_enhancements": [],
        }
        card = EnhancedCard(
            id=str(raw.get("id", "")),
            front=str(raw.get("front", "")),
            back=str(raw.get("back", "")),
            tags=list(raw.get("tags", [])),
            notes=str(raw.get("notes", "")),
            tts_front_url=str(raw.get("tts_front_url", "") or ""),
            tts_back_url=str(raw.get("tts_back_url", "") or ""),
            image_url=str(raw.get("image_url", "") or ""),
            image_attribution=str(
                raw.get("image_attribution", "") or ""
            ),
            skipped_enhancements=list(
                raw.get("skipped_enhancements", [])
            ),
        )
        assert card.tts_front_url == ""
        assert card.image_url == ""


# ===================================================================
# TestFieldHelpers — processor field name detection
# ===================================================================


class _MockNote:
    """Minimal mock for Anki note with field names."""

    def __init__(self, field_names: list) -> None:
        self._field_names = field_names

    def keys(self) -> list:
        return list(self._field_names)


class TestFieldHelpers:
    """Tests for get_front_field_name and get_back_field_name."""

    def test_basic_note_front(self) -> None:
        """Basic note returns 'Front'."""
        note = _MockNote(["Front", "Back"])
        assert get_front_field_name(note) == "Front"

    def test_basic_note_back(self) -> None:
        """Basic note returns 'Back'."""
        note = _MockNote(["Front", "Back"])
        assert get_back_field_name(note) == "Back"

    def test_cloze_note_front(self) -> None:
        """Cloze note returns 'Text'."""
        note = _MockNote(["Text", "Back Extra"])
        assert get_front_field_name(note) == "Text"

    def test_cloze_note_back(self) -> None:
        """Cloze note returns 'Back Extra'."""
        note = _MockNote(["Text", "Back Extra"])
        assert get_back_field_name(note) == "Back Extra"

    def test_custom_note_front_fallback(self) -> None:
        """Custom note type returns first field."""
        note = _MockNote(["Question", "Answer", "Hint"])
        assert get_front_field_name(note) == "Question"

    def test_custom_note_back_fallback(self) -> None:
        """Custom note type returns second field."""
        note = _MockNote(["Question", "Answer", "Hint"])
        assert get_back_field_name(note) == "Answer"

    def test_empty_note_front(self) -> None:
        """Note with no fields returns empty string."""
        note = _MockNote([])
        assert get_front_field_name(note) == ""

    def test_empty_note_back(self) -> None:
        """Note with no fields returns empty string."""
        note = _MockNote([])
        assert get_back_field_name(note) == ""

    def test_single_field_back(self) -> None:
        """Note with one field returns empty for back."""
        note = _MockNote(["OnlyField"])
        assert get_back_field_name(note) == ""
