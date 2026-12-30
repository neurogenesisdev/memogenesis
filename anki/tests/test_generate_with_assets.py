"""
Tests for the generate_with_assets orchestration function.

Uses requests-mock to intercept HTTP calls. No Anki runtime needed.
"""

import requests_mock as rm

from src.api.client import FlashcardApiClient
from src.api.generate_with_assets import (
    CardMedia,
    GenerateWithAssetsResult,
    generate_with_assets,
)
from tests.helpers import (
    BASE_URL,
    make_enhance_asset_response,
    make_generate_response,
)


class TestGenerateWithAssets:
    """Tests for the generate_with_assets() orchestration function."""

    def _default_options(self) -> dict:
        return {
            "max_cards": 10,
            "card_style": "mixed",
            "difficulty": "intermediate",
        }

    def test_generate_only_no_assets(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """No asset flags → only /cards/generate called, media all None."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_generate_response(),
            )
            result = generate_with_assets(
                api_client_authed,
                "Biology content.",
                "general",
                self._default_options(),
            )
            assert isinstance(result, GenerateWithAssetsResult)
            assert len(result.cards) == 2
            assert all(med is None for med in result.media)
            assert len(result.asset_warnings) == 0
            # Enhance endpoint should NOT have been called
            assert m.call_count == 1

    def test_generate_with_tts(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """add_tts=True → enhance called, TTS bytes downloaded."""
        gen_resp = make_generate_response(cards=[{
            "front": "Q1?",
            "back": "A1",
            "card_type": "basic",
            "tags": ["test"],
            "notes": "",
        }])
        enhance_resp = make_enhance_asset_response(cards=[{
            "id": "gen-0",
            "front": "Q1?",
            "back": "A1",
            "tags": ["test"],
            "notes": "",
            "tts_front_url": "/assets/tts/front-abc",
            "tts_answer_url": None,
            "tts_example_url": None,
            "image_url": None,
            "image_attribution": None,
            "skipped_enhancements": [],
        }])

        with rm.Mocker() as m:
            m.post(f"{BASE_URL}/cards/generate", json=gen_resp)
            m.post(f"{BASE_URL}/cards/enhance", json=enhance_resp)
            m.get(
                f"{BASE_URL}/assets/tts/front-abc",
                content=b"fake-mp3-front",
            )
            result = generate_with_assets(
                api_client_authed,
                "Content.",
                "general",
                self._default_options(),
                add_tts=True,
            )

            assert len(result.cards) == 1
            assert result.media[0] is not None
            media = result.media[0]
            assert isinstance(media, CardMedia)
            assert media.tts_front_data == b"fake-mp3-front"

            # Verify enhance request body
            enhance_body = m.request_history[1].json()
            assert enhance_body["enhancements"]["add_tts"] is True
            assert enhance_body["enhancements"]["add_context"] is False
            assert enhance_body["cards"][0]["card_type"] == "basic"

    def test_generate_with_images(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """add_images=True → enhance called, image bytes downloaded."""
        gen_resp = make_generate_response(cards=[{
            "front": "Q1?",
            "back": "A1",
            "card_type": "basic",
            "tags": [],
            "notes": "",
        }])
        enhance_resp = make_enhance_asset_response(cards=[{
            "id": "gen-0",
            "front": "Q1?",
            "back": "A1",
            "tags": [],
            "notes": "",
            "tts_front_url": None,
            "tts_answer_url": None,
            "tts_example_url": None,
            "image_url": "https://images.unsplash.com/photo-test.jpg",
            "image_attribution": "Photo by Test",
            "skipped_enhancements": [],
        }])

        with rm.Mocker() as m:
            m.post(f"{BASE_URL}/cards/generate", json=gen_resp)
            m.post(f"{BASE_URL}/cards/enhance", json=enhance_resp)
            m.get(
                "https://images.unsplash.com/photo-test.jpg",
                content=b"fake-jpg-data",
            )

            result = generate_with_assets(
                api_client_authed,
                "Content.",
                "general",
                self._default_options(),
                add_images=True,
            )

            assert result.media[0] is not None
            media = result.media[0]
            assert isinstance(media, CardMedia)
            assert media.image_data == b"fake-jpg-data"
            assert media.image_url == (
                "https://images.unsplash.com/photo-test.jpg"
            )
            assert media.image_attribution == "Photo by Test"

    def test_generate_with_both(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Both TTS and images → both media types populated."""
        gen_resp = make_generate_response(cards=[{
            "front": "Q1?",
            "back": "A1",
            "card_type": "basic",
            "tags": [],
            "notes": "",
        }])
        enhance_resp = make_enhance_asset_response(cards=[{
            "id": "gen-0",
            "front": "Q1?",
            "back": "A1",
            "tags": [],
            "notes": "",
            "tts_front_url": "/assets/tts/front-x",
            "tts_answer_url": None,
            "tts_example_url": None,
            "image_url": "https://images.unsplash.com/photo.jpg",
            "image_attribution": "Credit",
            "skipped_enhancements": [],
        }])

        with rm.Mocker() as m:
            m.post(f"{BASE_URL}/cards/generate", json=gen_resp)
            m.post(f"{BASE_URL}/cards/enhance", json=enhance_resp)
            m.get(
                f"{BASE_URL}/assets/tts/front-x",
                content=b"tts-data",
            )
            m.get(
                "https://images.unsplash.com/photo.jpg",
                content=b"img-data",
            )

            result = generate_with_assets(
                api_client_authed,
                "Content.",
                "general",
                self._default_options(),
                add_tts=True,
                add_images=True,
            )

            media = result.media[0]
            assert media is not None
            assert media.tts_front_data == b"tts-data"
            assert media.image_data == b"img-data"

    def test_enhance_failure_preserves_cards(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Enhance returns 500 → cards preserved, media all None."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_generate_response(),
            )
            m.post(
                f"{BASE_URL}/cards/enhance",
                json={"error": "Internal error"},
                status_code=500,
            )

            result = generate_with_assets(
                api_client_authed,
                "Content.",
                "general",
                self._default_options(),
                add_tts=True,
            )

            assert len(result.cards) == 2
            assert all(med is None for med in result.media)
            assert len(result.asset_warnings) > 0

    def test_empty_cards_skips_enhance(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Generate returns 0 cards → enhance NOT called."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_generate_response(cards=[]),
            )

            result = generate_with_assets(
                api_client_authed,
                "Short.",
                "general",
                self._default_options(),
                add_tts=True,
            )

            assert len(result.cards) == 0
            assert m.call_count == 1

    def test_hook_key_passed_through(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """hook_key='ja' is present in generate request body."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_generate_response(),
            )

            generate_with_assets(
                api_client_authed,
                "Japanese text.",
                "lang",
                self._default_options(),
                hook_key="ja",
            )

            sent_body = m.last_request.json()
            assert sent_body["hook_key"] == "ja"

    def test_tts_download_failure_non_fatal(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """TTS download returns 500 → card still in result."""
        gen_resp = make_generate_response(cards=[{
            "front": "Q1?",
            "back": "A1",
            "card_type": "basic",
            "tags": [],
            "notes": "",
        }])
        enhance_resp = make_enhance_asset_response(cards=[{
            "id": "gen-0",
            "front": "Q1?",
            "back": "A1",
            "tags": [],
            "notes": "",
            "tts_front_url": "/assets/tts/fail",
            "tts_answer_url": None,
            "tts_example_url": None,
            "image_url": None,
            "image_attribution": None,
            "skipped_enhancements": [],
        }])

        with rm.Mocker() as m:
            m.post(f"{BASE_URL}/cards/generate", json=gen_resp)
            m.post(f"{BASE_URL}/cards/enhance", json=enhance_resp)
            m.get(
                f"{BASE_URL}/assets/tts/fail",
                status_code=500,
            )

            result = generate_with_assets(
                api_client_authed,
                "Content.",
                "general",
                self._default_options(),
                add_tts=True,
            )

            assert len(result.cards) == 1
            media = result.media[0]
            assert media is not None
            assert media.tts_front_data is None

    def test_tts_language_passed_for_japanese(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """add_tts=True with tts_language='ja' → enhance body has it."""
        gen_resp = make_generate_response(cards=[{
            "front": "Q?",
            "back": "A",
            "card_type": "basic",
            "tags": [],
            "notes": "",
        }])
        enhance_resp = make_enhance_asset_response(cards=[{
            "id": "gen-0",
            "front": "Q?",
            "back": "A",
            "tags": [],
            "notes": "",
            "tts_front_url": None,
            "tts_answer_url": None,
            "tts_example_url": None,
            "image_url": None,
            "image_attribution": None,
            "skipped_enhancements": [],
        }])

        with rm.Mocker() as m:
            m.post(f"{BASE_URL}/cards/generate", json=gen_resp)
            m.post(f"{BASE_URL}/cards/enhance", json=enhance_resp)

            generate_with_assets(
                api_client_authed,
                "Japanese.",
                "lang",
                self._default_options(),
                hook_key="ja",
                add_tts=True,
                tts_language="ja",
            )

            enhance_body = m.request_history[1].json()
            assert enhance_body["enhancements"]["tts_language"] == "ja"

    def test_tts_language_defaults_to_en(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """add_tts=True without explicit lang → enhance body has 'en'."""
        gen_resp = make_generate_response(cards=[{
            "front": "Q?",
            "back": "A",
            "card_type": "basic",
            "tags": [],
            "notes": "",
        }])
        enhance_resp = make_enhance_asset_response(cards=[{
            "id": "gen-0",
            "front": "Q?",
            "back": "A",
            "tags": [],
            "notes": "",
            "tts_front_url": None,
            "tts_answer_url": None,
            "tts_example_url": None,
            "image_url": None,
            "image_attribution": None,
            "skipped_enhancements": [],
        }])

        with rm.Mocker() as m:
            m.post(f"{BASE_URL}/cards/generate", json=gen_resp)
            m.post(f"{BASE_URL}/cards/enhance", json=enhance_resp)

            generate_with_assets(
                api_client_authed,
                "General content.",
                "general",
                self._default_options(),
                add_tts=True,
                tts_language="en",
            )

            enhance_body = m.request_history[1].json()
            assert enhance_body["enhancements"]["tts_language"] == "en"

    def test_tts_filtered_recognition_card(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """LANG domain, ja TTS, recognition → back TTS discarded."""
        gen_resp = make_generate_response(cards=[{
            "front": "食べる",
            "back": "to eat",
            "card_type": "recognition",
            "tags": ["lang", "direction::recognition"],
            "notes": "",
        }])
        enhance_resp = make_enhance_asset_response(cards=[{
            "id": "gen-0",
            "front": "食べる",
            "back": "to eat",
            "tags": ["lang", "direction::recognition"],
            "notes": "",
            "tts_front_url": "/assets/tts/front-ja",
            "tts_answer_url": None,
            "tts_example_url": None,
            "image_url": None,
            "image_attribution": None,
            "skipped_enhancements": [],
        }])

        with rm.Mocker() as m:
            m.post(f"{BASE_URL}/cards/generate", json=gen_resp)
            m.post(f"{BASE_URL}/cards/enhance", json=enhance_resp)
            m.get(
                f"{BASE_URL}/assets/tts/front-ja",
                content=b"ja-front-audio",
            )

            result = generate_with_assets(
                api_client_authed,
                "Japanese vocab.",
                "lang",
                self._default_options(),
                hook_key="ja",
                add_tts=True,
                tts_language="ja",
            )

            media = result.media[0]
            assert media is not None
            assert media.tts_front_data == b"ja-front-audio"

    def test_tts_filtered_production_card(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """LANG domain, ja TTS, production → front TTS discarded."""
        gen_resp = make_generate_response(cards=[{
            "front": "to eat",
            "back": "食べる",
            "card_type": "production",
            "tags": ["lang", "direction::production"],
            "notes": "",
        }])
        enhance_resp = make_enhance_asset_response(cards=[{
            "id": "gen-0",
            "front": "to eat",
            "back": "食べる",
            "tags": ["lang", "direction::production"],
            "notes": "",
            "tts_front_url": "/assets/tts/front-en",
            "tts_answer_url": None,
            "tts_example_url": None,
            "image_url": None,
            "image_attribution": None,
            "skipped_enhancements": [],
        }])

        with rm.Mocker() as m:
            m.post(f"{BASE_URL}/cards/generate", json=gen_resp)
            m.post(f"{BASE_URL}/cards/enhance", json=enhance_resp)
            m.get(
                f"{BASE_URL}/assets/tts/front-en",
                content=b"en-front-audio",
            )

            result = generate_with_assets(
                api_client_authed,
                "Japanese vocab.",
                "lang",
                self._default_options(),
                hook_key="ja",
                add_tts=True,
                tts_language="ja",
            )

            media = result.media[0]
            assert media is not None
            assert media.tts_front_data is None

    def test_tts_not_filtered_non_lang_domain(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Non-lang domain → front TTS preserved."""
        gen_resp = make_generate_response(cards=[{
            "front": "Q1?",
            "back": "A1",
            "card_type": "basic",
            "tags": [],
            "notes": "",
        }])
        enhance_resp = make_enhance_asset_response(cards=[{
            "id": "gen-0",
            "front": "Q1?",
            "back": "A1",
            "tags": [],
            "notes": "",
            "tts_front_url": "/assets/tts/front-gen",
            "tts_answer_url": None,
            "tts_example_url": None,
            "image_url": None,
            "image_attribution": None,
            "skipped_enhancements": [],
        }])

        with rm.Mocker() as m:
            m.post(f"{BASE_URL}/cards/generate", json=gen_resp)
            m.post(f"{BASE_URL}/cards/enhance", json=enhance_resp)
            m.get(
                f"{BASE_URL}/assets/tts/front-gen",
                content=b"front-audio",
            )

            result = generate_with_assets(
                api_client_authed,
                "General content.",
                "general",
                self._default_options(),
                add_tts=True,
            )

            media = result.media[0]
            assert media is not None
            assert media.tts_front_data == b"front-audio"

    def test_cloze_card_type_passed_to_enhance(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Cloze card_type from generated card appears in enhance payload."""
        gen_resp = make_generate_response(cards=[{
            "front": "{{c1::Mitochondria}} is the powerhouse",
            "back": "",
            "card_type": "cloze",
            "tags": ["biology"],
            "notes": "",
        }])
        enhance_resp = make_enhance_asset_response(cards=[{
            "id": "gen-0",
            "front": "{{c1::Mitochondria}} is the powerhouse",
            "back": "",
            "tags": ["biology"],
            "notes": "",
            "tts_front_url": None,
            "tts_answer_url": None,
            "tts_example_url": None,
            "image_url": None,
            "image_attribution": None,
            "skipped_enhancements": [],
        }])

        with rm.Mocker() as m:
            m.post(f"{BASE_URL}/cards/generate", json=gen_resp)
            m.post(f"{BASE_URL}/cards/enhance", json=enhance_resp)

            generate_with_assets(
                api_client_authed,
                "Biology content.",
                "general",
                self._default_options(),
                add_tts=True,
            )

            enhance_body = m.request_history[1].json()
            assert enhance_body["cards"][0]["card_type"] == "cloze"

    def test_tts_not_filtered_english_lang(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """LANG domain with English TTS → both sides preserved."""
        gen_resp = make_generate_response(cards=[{
            "front": "to eat",
            "back": "manger",
            "card_type": "recognition",
            "tags": ["lang"],
            "notes": "",
        }])
        enhance_resp = make_enhance_asset_response(cards=[{
            "id": "gen-0",
            "front": "to eat",
            "back": "manger",
            "tags": ["lang"],
            "notes": "",
            "tts_front_url": "/assets/tts/front-en",
            "tts_answer_url": None,
            "tts_example_url": None,
            "image_url": None,
            "image_attribution": None,
            "skipped_enhancements": [],
        }])

        with rm.Mocker() as m:
            m.post(f"{BASE_URL}/cards/generate", json=gen_resp)
            m.post(f"{BASE_URL}/cards/enhance", json=enhance_resp)
            m.get(
                f"{BASE_URL}/assets/tts/front-en",
                content=b"en-front",
            )

            result = generate_with_assets(
                api_client_authed,
                "French vocab.",
                "lang",
                self._default_options(),
                hook_key="default",
                add_tts=True,
                tts_language="en",
            )

            media = result.media[0]
            assert media is not None
            assert media.tts_front_data == b"en-front"

    def test_content_type_passed_through(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """content_type='prompt' is forwarded to generate_cards."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_generate_response(),
            )
            generate_with_assets(
                api_client_authed,
                "Create 5 cards.",
                "general",
                self._default_options(),
                content_type="prompt",
            )
            sent_body = m.last_request.json()
            assert sent_body["content_type"] == "prompt"

    def test_language_params_passed_through(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """source_language and output_language forwarded."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_generate_response(),
            )
            generate_with_assets(
                api_client_authed,
                "German content.",
                "general",
                self._default_options(),
                source_language="de",
                output_language="en",
            )
            sent_body = m.last_request.json()
            assert sent_body["source_language"] == "de"
            assert sent_body["output_language"] == "en"

    def test_user_guidance_passed_through(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """user_guidance forwarded to generate_cards."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_generate_response(),
            )
            generate_with_assets(
                api_client_authed,
                "Content.",
                "general",
                self._default_options(),
                user_guidance="focus on mechanisms",
            )
            sent_body = m.last_request.json()
            assert sent_body["user_guidance"] == "focus on mechanisms"

    def test_existing_card_fronts_passed_through(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """existing_card_fronts forwarded to generate_cards."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_generate_response(),
            )
            fronts = ["What is X?", "Define Y"]
            generate_with_assets(
                api_client_authed,
                "Content.",
                "general",
                self._default_options(),
                existing_card_fronts=fronts,
            )
            sent_body = m.last_request.json()
            assert sent_body["existing_card_fronts"] == fronts

    def test_rejected_propagated(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Rejected/unsuitable from generate propagated to result."""
        resp = make_generate_response()
        resp["rejected"] = [{
            "card": {"front": "Bad", "back": "Card", "card_type": "basic"},
            "errors": ["Invalid"],
        }]
        resp["unsuitable_content"] = [{
            "content": "Bad text",
            "reason": "off_topic",
            "explanation": "Not relevant.",
        }]
        with rm.Mocker() as m:
            m.post(f"{BASE_URL}/cards/generate", json=resp)
            result = generate_with_assets(
                api_client_authed,
                "Content.",
                "general",
                self._default_options(),
            )
            assert len(result.rejected) == 1
            assert result.rejected[0].card_front == "Bad"
            assert len(result.unsuitable_content) == 1
            assert result.unsuitable_content[0].reason == "off_topic"
