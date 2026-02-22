"""
Tests for card enhancement API, dataclasses, and processor helpers.

Uses requests-mock to intercept HTTP calls. No Anki runtime needed.
"""

from unittest.mock import MagicMock, patch

import pytest
import requests
import requests_mock as rm

from src.api.enhance import (
    EnhancedCard,
    EnhanceResult,
    EnhanceUsageInfo,
    FailedCard,
    enhance_cards,
)
from src.api.client import (
    ApiError,
    AuthenticationError,
    FlashcardApiClient,
    NetworkError,
)
from src.enhance.processor import (
    MAX_BATCH_SIZE,
    build_cards_payload,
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
            tts_answer_url=None,
            tts_example_url=None,
            image_url="https://example.com/img.jpg",
            image_attribution="Photo by Test",
            skipped_enhancements=[],
        )
        assert card.id == "123"
        assert card.front == "What is X?"
        assert card.tags == ["science", "ai-enhanced"]
        assert card.notes == "Mnemonic: X marks the spot."
        assert card.tts_front_url is not None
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
                "1", "Q1", "A1", [], "",
                None, None, None, None, None, [],
            ),
            EnhancedCard(
                "2", "Q2", "A2", [], "",
                None, None, None, None, None, [],
            ),
        ]
        result = EnhanceResult(
            request_id="req-456",
            enhanced_cards=cards,
            failed_cards=[],
            usage=EnhanceUsageInfo(2, 0, 5),
        )
        assert len(result.enhanced_cards) == 2
        assert result.request_id == "req-456"

    def test_enhanced_card_null_url_fields(self) -> None:
        """None values for TTS/image URLs stay as None."""
        raw = {
            "id": "1",
            "front": "Q?",
            "back": "A.",
            "tags": [],
            "notes": "",
            "tts_front_url": None,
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
            tts_front_url=raw.get("tts_front_url") or None,
            tts_answer_url=raw.get("tts_answer_url") or None,
            tts_example_url=raw.get("tts_example_url") or None,
            image_url=raw.get("image_url") or None,
            image_attribution=raw.get("image_attribution") or None,
            skipped_enhancements=list(
                raw.get("skipped_enhancements", [])
            ),
        )
        assert card.tts_front_url is None
        assert card.image_url is None


# ===================================================================
# TestFailedCards — parsing and surfacing backend failures
# ===================================================================


class TestFailedCards:
    """Tests for failed_cards parsing and processor integration."""

    def test_empty_failed_cards(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """No failed_cards in response yields empty list."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/enhance",
                json=make_enhance_response(),
            )
            result = enhance_cards(
                api_client_authed,
                [{"id": "1", "front": "Q?", "back": "A.",
                  "existing_tags": [], "existing_notes": ""}],
                {"add_context": True, "add_tags": False,
                 "fix_formatting": False, "add_tts": False,
                 "add_images": False},
            )
            assert result.failed_cards == []

    def test_one_failed_card_parsed(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Single failed card is parsed with id and error."""
        resp = make_enhance_response()
        resp["failed_cards"] = [
            {"id": "2002", "error": "Content too short"},
        ]
        with rm.Mocker() as m:
            m.post(f"{BASE_URL}/cards/enhance", json=resp)
            result = enhance_cards(
                api_client_authed,
                [{"id": "2002", "front": "Q?", "back": "A.",
                  "existing_tags": [], "existing_notes": ""}],
                {"add_context": True, "add_tags": False,
                 "fix_formatting": False, "add_tts": False,
                 "add_images": False},
            )
            assert len(result.failed_cards) == 1
            assert result.failed_cards[0].id == "2002"
            assert result.failed_cards[0].error == "Content too short"

    def test_mixed_enhanced_and_failed(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Mix of enhanced + failed cards parsed correctly."""
        resp = make_enhance_response(enhanced_cards=[
            {
                "id": "1001", "front": "Q?", "back": "A.",
                "tags": ["t1"], "notes": "",
                "tts_front_url": None,
                "image_url": None, "image_attribution": None,
                "skipped_enhancements": [],
            },
        ])
        resp["failed_cards"] = [
            {"id": "1002", "error": "timeout"},
            {"id": "1003", "error": "invalid content"},
        ]
        with rm.Mocker() as m:
            m.post(f"{BASE_URL}/cards/enhance", json=resp)
            result = enhance_cards(
                api_client_authed,
                [{"id": "1001", "front": "Q1?", "back": "A1.",
                  "existing_tags": [], "existing_notes": ""},
                 {"id": "1002", "front": "Q2?", "back": "A2.",
                  "existing_tags": [], "existing_notes": ""},
                 {"id": "1003", "front": "Q3?", "back": "A3.",
                  "existing_tags": [], "existing_notes": ""}],
                {"add_context": True, "add_tags": False,
                 "fix_formatting": False, "add_tts": False,
                 "add_images": False},
            )
            assert len(result.enhanced_cards) == 1
            assert len(result.failed_cards) == 2
            assert result.failed_cards[0].id == "1002"
            assert result.failed_cards[1].error == "invalid content"

    def test_processor_returns_failed_cards(self) -> None:
        """apply_enhancements returns failed_cards from result."""
        from src.enhance.processor import apply_enhancements

        mock_mw = MagicMock()
        mock_note = MagicMock()
        mock_note.keys.return_value = ["Front", "Back"]
        mock_note.__getitem__ = lambda self, k: "content"
        mock_note.__setitem__ = MagicMock()
        mock_note.tags = []
        mock_mw.col.get_note.return_value = mock_note

        card = EnhancedCard(
            id="1001", front="Q?", back="A.",
            tags=[], notes="", tts_front_url=None,
            tts_answer_url=None,
            tts_example_url=None, image_url=None,
            image_attribution=None, skipped_enhancements=[],
        )
        failed = [
            FailedCard(id="1002", error="timeout"),
        ]
        result = EnhanceResult(
            request_id="req-test",
            enhanced_cards=[card],
            failed_cards=failed,
            usage=EnhanceUsageInfo(1, 0, 0),
        )

        enhanced, skipped, failed_out = apply_enhancements(
            mock_mw, result, [1001, 1002]
        )
        assert len(failed_out) == 1
        assert failed_out[0].id == "1002"
        assert failed_out[0].error == "timeout"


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

    def test_build_payload_basic_includes_card_type(self) -> None:
        """build_cards_payload sets card_type='basic' for Basic notes."""
        mock_mw = MagicMock()
        mock_note = MagicMock()
        mock_note.keys.return_value = ["Front", "Back"]
        mock_note.__getitem__ = lambda self, k: "content"
        mock_note.tags = ["test"]
        mock_mw.col.get_note.return_value = mock_note

        result = build_cards_payload(mock_mw, [1001])
        assert len(result) == 1
        assert result[0]["card_type"] == "basic"

    def test_build_payload_cloze_includes_card_type(self) -> None:
        """build_cards_payload sets card_type='cloze' for Cloze notes."""
        mock_mw = MagicMock()
        mock_note = MagicMock()
        mock_note.keys.return_value = ["Text", "Back Extra"]
        mock_note.__getitem__ = lambda self, k: "content"
        mock_note.tags = ["test"]
        mock_mw.col.get_note.return_value = mock_note

        result = build_cards_payload(mock_mw, [2001])
        assert len(result) == 1
        assert result[0]["card_type"] == "cloze"


# ===================================================================
# TestSecurityHardening — html escaping and batch guard
# ===================================================================


class TestSecurityHardening:
    """Tests for security hardening in the enhancement processor."""

    def test_context_notes_html_escaped(self) -> None:
        """Context notes with HTML entities are escaped."""
        from src.enhance.processor import apply_enhancements
        from src.api.enhance import EnhancedCard, EnhanceResult
        from src.api.enhance import EnhanceUsageInfo

        mock_mw = MagicMock()
        mock_note = MagicMock()
        mock_note.keys.return_value = ["Front", "Back"]
        mock_note.__getitem__ = lambda self, k: {
            "Front": "What is XSS?",
            "Back": "It is a vulnerability.",
        }[k]
        mock_note.__setitem__ = MagicMock()
        mock_note.tags = ["security"]
        mock_mw.col.get_note.return_value = mock_note

        malicious_notes = '<script>alert("xss")</script>'
        card = EnhancedCard(
            id="1001",
            front="What is XSS?",
            back="It is a vulnerability.",
            tags=["security"],
            notes=malicious_notes,
            tts_front_url=None,
            tts_answer_url=None,
            tts_example_url=None,
            image_url=None,
            image_attribution=None,
            skipped_enhancements=[],
        )
        result = EnhanceResult(
            request_id="req-sec-001",
            enhanced_cards=[card],
            failed_cards=[],
            usage=EnhanceUsageInfo(1, 0, 0),
        )

        apply_enhancements(mock_mw, result, [1001])

        # Check that setitem was called and content is escaped
        calls = mock_note.__setitem__.call_args_list
        back_calls = [c for c in calls if c[0][0] == "Back"]
        assert len(back_calls) > 0
        written_back = back_calls[-1][0][1]
        assert "<script>" not in written_back
        assert "&lt;script&gt;" in written_back

    def test_image_attribution_html_escaped(self) -> None:
        """Image attribution with HTML is escaped."""
        from src.enhance.processor import _apply_image_to_field

        mock_note = MagicMock()
        mock_note.__getitem__ = lambda self, k: ""
        mock_note.__setitem__ = MagicMock()

        mock_col = MagicMock()
        mock_col.media.have.return_value = False
        mock_col.media.write_data.return_value = None

        malicious_attr = 'Photo <img src=x onerror=alert(1)>'

        changed = _apply_image_to_field(
            mock_note, "Back",
            b"\x89PNG\r\n" * 10,
            "https://images.unsplash.com/photo-test",
            malicious_attr,
            "2001", mock_col,
        )

        assert changed is True
        calls = mock_note.__setitem__.call_args_list
        written = calls[-1][0][1]
        # The <img> tag in attribution is escaped, neutralizing XSS
        assert "<img src=x" not in written
        assert "&lt;img src=x" in written

    def test_batch_size_guard_truncates(self) -> None:
        """build_cards_payload truncates to MAX_BATCH_SIZE."""
        mock_mw = MagicMock()
        mock_note = MagicMock()
        mock_note.keys.return_value = ["Front", "Back"]
        mock_note.__getitem__ = lambda self, k: "content"
        mock_note.tags = []
        mock_mw.col.get_note.return_value = mock_note

        # Generate more IDs than MAX_BATCH_SIZE
        note_ids = list(range(1, MAX_BATCH_SIZE + 20))
        result = build_cards_payload(mock_mw, note_ids)
        assert len(result) == MAX_BATCH_SIZE


# ===================================================================
# TestApplyTtsAtEnd — _apply_tts_at_end()
# ===================================================================


class TestApplyTtsAtEnd:
    """Tests for _apply_tts_at_end() TTS save and injection."""

    @patch("src.enhance.processor.save_media_file")
    @patch("src.enhance.processor.generate_filename")
    def test_success(
        self,
        mock_fn: MagicMock,
        mock_save: MagicMock,
    ) -> None:
        """Pre-downloaded TTS bytes saved and <audio controls> appended."""
        from src.enhance.processor import _apply_tts_at_end

        mock_fn.return_value = "flashcard-tools-1001-front.mp3"
        mock_save.return_value = "flashcard-tools-1001-front.mp3"

        mock_note = MagicMock()
        mock_note.__getitem__ = MagicMock(
            return_value="existing content"
        )
        mock_note.__setitem__ = MagicMock()
        mock_col = MagicMock()

        result = _apply_tts_at_end(
            mock_note, "Front",
            b"mp3-bytes", "1001", "front",
            mock_col,
        )

        assert result is True
        mock_note.__setitem__.assert_called_once()
        written = mock_note.__setitem__.call_args[0][1]
        assert "<audio controls" in written
        assert 'src="flashcard-tools-1001-front.mp3"' in written

    def test_none_data_returns_false(self) -> None:
        """None TTS data returns False without saving."""
        from src.enhance.processor import _apply_tts_at_end

        mock_note = MagicMock()
        result = _apply_tts_at_end(
            mock_note, "Front",
            None, "1001", "front",
            MagicMock(),
        )
        assert result is False

    @patch("src.enhance.processor.generate_filename")
    def test_already_present_skips(
        self, mock_fn: MagicMock,
    ) -> None:
        """Audio tag already in field returns False."""
        from src.enhance.processor import _apply_tts_at_end

        mock_fn.return_value = "flashcard-tools-1001-front.mp3"
        mock_note = MagicMock()
        mock_note.__getitem__ = MagicMock(
            return_value=(
                'content <audio controls'
                ' src="flashcard-tools-1001-front.mp3"></audio>'
            )
        )

        result = _apply_tts_at_end(
            mock_note, "Front",
            b"mp3-bytes", "1001", "front",
            MagicMock(),
        )
        assert result is False

    @patch("src.enhance.processor.save_media_file")
    @patch("src.enhance.processor.generate_filename")
    def test_save_failure_returns_false(
        self,
        mock_fn: MagicMock,
        mock_save: MagicMock,
    ) -> None:
        """Failed media save returns False."""
        from src.enhance.processor import _apply_tts_at_end

        mock_fn.return_value = "flashcard-tools-1001-front.mp3"
        mock_save.return_value = None

        mock_note = MagicMock()
        mock_note.__getitem__ = MagicMock(return_value="content")
        mock_note.__setitem__ = MagicMock()

        result = _apply_tts_at_end(
            mock_note, "Front",
            b"mp3-bytes", "1001", "front",
            MagicMock(),
        )
        assert result is False
        mock_note.__setitem__.assert_not_called()


# ===================================================================
# TestApplyEnhancements — core flow
# ===================================================================


class TestApplyEnhancements:
    """Tests for apply_enhancements() core text/tag logic."""

    @patch("src.enhance.processor._apply_image_to_field",
           return_value=False)
    def test_front_back_updated(
        self, _mock_img: MagicMock,
    ) -> None:
        """Enhanced front/back values are written to note fields."""
        from src.enhance.processor import apply_enhancements

        mock_mw = MagicMock()
        mock_note = MagicMock()
        mock_note.keys.return_value = ["Front", "Back"]
        mock_note.__getitem__ = MagicMock(
            side_effect=lambda k: {
                "Front": "Old Q?",
                "Back": "Old A.",
            }[k]
        )
        mock_note.__setitem__ = MagicMock()
        mock_note.tags = []
        mock_mw.col.get_note.return_value = mock_note

        card = EnhancedCard(
            id="1001", front="New Q?", back="New A.",
            tags=[], notes="", tts_front_url=None,
            tts_answer_url=None,
            tts_example_url=None, image_url=None,
            image_attribution=None, skipped_enhancements=[],
        )
        result = EnhanceResult(
            request_id="req-test",
            enhanced_cards=[card],
            failed_cards=[],
            usage=EnhanceUsageInfo(1, 0, 0),
        )

        enhanced, skipped, failed = apply_enhancements(
            mock_mw, result, [1001],
        )
        assert enhanced == 1
        assert skipped == 0
        assert failed == []
        mock_note.__setitem__.assert_any_call("Front", "New Q?")
        mock_note.__setitem__.assert_any_call("Back", "New A.")
        mock_mw.col.update_note.assert_called_once()

    @patch("src.enhance.processor._apply_image_to_field",
           return_value=False)
    def test_tags_merged_deduplicated(
        self, _mock_img: MagicMock,
    ) -> None:
        """Tags from card are merged with existing, deduplicated."""
        from src.enhance.processor import apply_enhancements

        mock_mw = MagicMock()
        mock_note = MagicMock()
        mock_note.keys.return_value = ["Front", "Back"]
        mock_note.__getitem__ = MagicMock(
            side_effect=lambda k: {
                "Front": "Q?",
                "Back": "A.",
            }[k]
        )
        mock_note.__setitem__ = MagicMock()
        mock_note.tags = ["a"]
        mock_mw.col.get_note.return_value = mock_note

        card = EnhancedCard(
            id="1001", front="Q?", back="A.",
            tags=["a", "b"], notes="",
            tts_front_url=None,
            tts_answer_url=None, tts_example_url=None,
            image_url=None, image_attribution=None,
            skipped_enhancements=[],
        )
        result = EnhanceResult(
            request_id="req-test",
            enhanced_cards=[card],
            failed_cards=[],
            usage=EnhanceUsageInfo(1, 0, 0),
        )

        enhanced, skipped, failed = apply_enhancements(
            mock_mw, result, [1001],
        )
        assert enhanced == 1
        assert mock_note.tags == ["a", "b"]

    @patch("src.enhance.processor._apply_image_to_field",
           return_value=False)
    def test_context_notes_appended(
        self, _mock_img: MagicMock,
    ) -> None:
        """Context notes are HTML-escaped and appended to back."""
        from src.enhance.processor import apply_enhancements

        mock_mw = MagicMock()
        mock_note = MagicMock()
        mock_note.keys.return_value = ["Front", "Back"]
        mock_note.__getitem__ = MagicMock(
            side_effect=lambda k: {
                "Front": "Q?",
                "Back": "Original back.",
            }[k]
        )
        mock_note.__setitem__ = MagicMock()
        mock_note.tags = []
        mock_mw.col.get_note.return_value = mock_note

        card = EnhancedCard(
            id="1001", front="Q?", back="Original back.",
            tags=[], notes="helpful context",
            tts_front_url=None,
            tts_answer_url=None, tts_example_url=None,
            image_url=None, image_attribution=None,
            skipped_enhancements=[],
        )
        result = EnhanceResult(
            request_id="req-test",
            enhanced_cards=[card],
            failed_cards=[],
            usage=EnhanceUsageInfo(1, 0, 0),
        )

        apply_enhancements(mock_mw, result, [1001])

        back_calls = [
            c for c in mock_note.__setitem__.call_args_list
            if c[0][0] == "Back"
        ]
        assert len(back_calls) > 0
        written = back_calls[-1][0][1]
        assert "<br><br><i>helpful context</i>" in written

    @patch("src.enhance.processor._apply_image_to_field",
           return_value=False)
    def test_note_load_failure_skipped(
        self, _mock_img: MagicMock,
    ) -> None:
        """Exception loading note increments skipped count."""
        from src.enhance.processor import apply_enhancements

        mock_mw = MagicMock()
        mock_mw.col.get_note.side_effect = Exception("not found")

        card = EnhancedCard(
            id="1001", front="Q?", back="A.",
            tags=[], notes="", tts_front_url=None,
            tts_answer_url=None,
            tts_example_url=None, image_url=None,
            image_attribution=None, skipped_enhancements=[],
        )
        result = EnhanceResult(
            request_id="req-test",
            enhanced_cards=[card],
            failed_cards=[],
            usage=EnhanceUsageInfo(1, 0, 0),
        )

        enhanced, skipped, failed = apply_enhancements(
            mock_mw, result, [1001],
        )
        assert enhanced == 0
        assert skipped == 1
        assert failed == []


# ===================================================================
# TestEnhanceAndDownload — orchestration function
# ===================================================================


class TestEnhanceAndDownload:
    """Tests for enhance_and_download() background thread orchestration."""

    def test_returns_tuple(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """enhance_and_download returns (EnhanceResult, media dict)."""
        from src.enhance.processor import enhance_and_download

        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/enhance",
                json=make_enhance_response(),
            )
            result, media = enhance_and_download(
                api_client_authed,
                [{"id": "1001", "front": "Q?", "back": "A.",
                  "existing_tags": [], "existing_notes": ""}],
                {"add_context": True, "add_tags": False,
                 "fix_formatting": False, "add_tts": False,
                 "add_images": False},
            )

            assert isinstance(result, EnhanceResult)
            assert isinstance(media, dict)
            assert len(result.enhanced_cards) == 1


# ===================================================================
# TestDownloadEnhanceMedia — media download orchestration
# ===================================================================


class TestDownloadEnhanceMedia:
    """Tests for download_enhance_media() background download."""

    def test_downloads_tts_and_image(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Downloads TTS and image bytes for enhanced cards."""
        from src.enhance.media import (
            DownloadedEnhanceMedia, download_enhance_media,
        )

        card = EnhancedCard(
            id="1001", front="Q?", back="A.",
            tags=[], notes="",
            tts_front_url="/assets/tts/front-abc",
            tts_answer_url=None,
            tts_example_url=None,
            image_url="https://images.unsplash.com/photo-test",
            image_attribution="Photo by Test",
            skipped_enhancements=[],
        )
        result = EnhanceResult(
            request_id="req-test",
            enhanced_cards=[card],
            failed_cards=[],
            usage=EnhanceUsageInfo(1, 100, 5),
        )

        with rm.Mocker() as m:
            m.get(
                f"{BASE_URL}/assets/tts/front-abc",
                content=b"tts-front-bytes",
            )
            m.get(
                "https://images.unsplash.com/photo-test",
                content=b"image-bytes",
            )

            media_map = download_enhance_media(
                api_client_authed, result,
            )

        assert "1001" in media_map
        media = media_map["1001"]
        assert isinstance(media, DownloadedEnhanceMedia)
        assert media.tts_front_data == b"tts-front-bytes"
        assert media.image_data == b"image-bytes"
        assert media.image_attribution == "Photo by Test"

    def test_empty_enhanced_cards(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """No enhanced cards → empty media dict."""
        from src.enhance.media import download_enhance_media

        result = EnhanceResult(
            request_id="req-test",
            enhanced_cards=[],
            failed_cards=[],
            usage=EnhanceUsageInfo(0, 0, 0),
        )

        media_map = download_enhance_media(api_client_authed, result)
        assert media_map == {}

    def test_no_urls_no_media_entry(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Card with no media URLs → not in media dict."""
        from src.enhance.media import download_enhance_media

        card = EnhancedCard(
            id="1001", front="Q?", back="A.",
            tags=[], notes="",
            tts_front_url=None,
            tts_answer_url=None,
            tts_example_url=None,
            image_url=None,
            image_attribution=None,
            skipped_enhancements=[],
        )
        result = EnhanceResult(
            request_id="req-test",
            enhanced_cards=[card],
            failed_cards=[],
            usage=EnhanceUsageInfo(1, 0, 0),
        )

        media_map = download_enhance_media(api_client_authed, result)
        assert "1001" not in media_map
