"""Shared test constants and response factories."""


BASE_URL = (
    "https://flashcard-backend-staging.luiswgordon.workers.dev"
)


def make_login_response(
    email: str = "test@example.com",
    user_id: str = "user-uuid-789",
) -> dict:
    return {
        "access_token": "new-access-token",
        "refresh_token": "new-refresh-token",
        "expires_in": 3600,
        "user": {"id": user_id, "email": email},
    }


def make_refresh_response() -> dict:
    return {
        "access_token": "refreshed-access-token",
        "refresh_token": "refreshed-refresh-token",
        "expires_in": 3600,
    }


def make_error_response(
    code: str = "INTERNAL_ERROR",
    error: str = "Something went wrong",
    request_id: str = "req-test-123",
    retry_after: int = 0,
) -> dict:
    resp: dict = {
        "request_id": request_id,
        "error": error,
        "code": code,
    }
    if retry_after:
        resp["retry_after"] = retry_after
    return resp


def make_me_response(
    email: str = "test@example.com",
    user_id: str = "user-uuid-789",
) -> dict:
    return {"user": {"id": user_id, "email": email}}


def make_enhance_response(
    enhanced_cards: list = None,  # type: ignore[assignment]
    usage: dict = None,  # type: ignore[assignment]
) -> dict:
    if enhanced_cards is None:
        enhanced_cards = [
            {
                "id": "1001",
                "front": "What is the powerhouse of the cell?",
                "back": (
                    "The mitochondria is the powerhouse of the cell."
                    " It produces ATP through cellular respiration."
                ),
                "tags": [
                    "biology", "cell-biology", "organelles",
                    "ai-enhanced",
                ],
                "notes": (
                    "Mnemonic: Mighty Mitochondria Makes energy."
                ),
                "tts_front_url": None,
                "tts_back_url": None,
                "tts_answer_url": None,
                "tts_example_url": None,
                "image_url": None,
                "image_attribution": None,
                "skipped_enhancements": [],
            },
        ]
    if usage is None:
        usage = {
            "cards_enhanced": len(enhanced_cards),
            "tts_characters": 0,
            "cost_cents": 5,
        }

    return {
        "request_id": "req-enhance-test-001",
        "enhanced_cards": enhanced_cards,
        "failed_cards": [],
        "usage": usage,
    }


def make_enhance_asset_response(
    cards: list = None,  # type: ignore[assignment]
    usage: dict = None,  # type: ignore[assignment]
) -> dict:
    """Factory for asset-only enhance responses (TTS + images)."""
    if cards is None:
        cards = [
            {
                "id": "gen-0",
                "front": "What is the powerhouse of the cell?",
                "back": "The mitochondria is the powerhouse of the cell.",
                "tags": ["biology", "cell-biology"],
                "notes": "Key organelle for ATP production.",
                "tts_front_url": "/assets/tts/cache-front-0",
                "tts_back_url": "/assets/tts/cache-back-0",
                "tts_answer_url": None,
                "tts_example_url": None,
                "image_url": "https://images.unsplash.com/photo-cell",
                "image_attribution": "Photo by Test on Unsplash",
                "skipped_enhancements": [],
            },
        ]
    if usage is None:
        usage = {
            "cards_enhanced": len(cards),
            "tts_characters": 100,
            "cost_cents": 5,
        }

    return {
        "request_id": "req-enhance-asset-001",
        "enhanced_cards": cards,
        "usage": usage,
    }


def make_generate_response(
    cards: list = None,  # type: ignore[assignment]
    usage: dict = None,  # type: ignore[assignment]
    warnings: list = None,  # type: ignore[assignment]
) -> dict:
    if cards is None:
        cards = [
            {
                "front": "What is the powerhouse of the cell?",
                "back": "The mitochondria is the powerhouse of the cell.",
                "card_type": "basic",
                "tags": ["biology", "cell-biology"],
                "notes": "Key organelle for ATP production.",
            },
            {
                "front": "The {{c1::mitochondria}} is responsible"
                         " for producing ATP in the cell.",
                "back": "",
                "card_type": "cloze",
                "tags": ["biology", "cell-biology"],
                "notes": "ATP = adenosine triphosphate.",
            },
        ]
    if usage is None:
        usage = {
            "cards_generated": len(cards),
            "free_remaining": 48,
            "cost_cents": 0,
        }
    if warnings is None:
        warnings = []

    return {
        "request_id": "req-gen-test-001",
        "cards": cards,
        "usage": usage,
        "warnings": warnings,
    }
