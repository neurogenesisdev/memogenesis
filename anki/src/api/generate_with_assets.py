"""
Orchestration: generate cards then optionally enrich with TTS/images.

Single blocking function that runs on the ApiWorker background thread.
Chains: generate → enhance (asset-only) → download TTS/image bytes.
"""

from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional

from .cards import GeneratedCard, UsageInfo, generate_cards
from .client import FlashcardApiClient
from .enhance import enhance_cards
from ..enhance.media import download_image, download_tts
from ..utils.logging import logger


@dataclass
class CardMedia:
    """Downloaded media assets for a single card."""
    tts_front_data: Optional[bytes] = None
    tts_back_data: Optional[bytes] = None
    tts_answer_data: Optional[bytes] = None
    tts_example_data: Optional[bytes] = None
    image_data: Optional[bytes] = None
    image_url: str = ""
    image_attribution: str = ""


@dataclass
class GenerateWithAssetsResult:
    """Combined result from generation + optional asset enrichment."""
    request_id: str
    cards: List[GeneratedCard]
    media: List[Optional[CardMedia]]
    usage: UsageInfo
    warnings: List[str] = field(default_factory=list)
    asset_warnings: List[str] = field(default_factory=list)


def _filter_tts_by_direction(
    media: CardMedia,
    tags: List[str],
    domain: str,
    tts_language: str,
) -> None:
    """Discard TTS for the non-target-language side (LANG domain only).

    For language cards with non-English TTS, recognition cards (JP front,
    EN back) should only keep front TTS, and production cards (EN front,
    JP back) should drop front TTS. Answer/example TTS are already
    target-language only (filtered by extraction), so they're always kept.
    """
    if domain != "lang" or tts_language == "en":
        return
    is_recognition = "direction::recognition" in tags
    is_production = "direction::production" in tags
    if is_recognition:
        # JP front, EN back: keep front TTS, clear legacy back
        media.tts_back_data = None
    elif is_production:
        # EN front, JP back: drop front TTS (it's English)
        media.tts_front_data = None


def generate_with_assets(
    client: FlashcardApiClient,
    content: str,
    domain: str,
    options: Dict[str, Any],
    hook_key: Optional[str] = None,
    add_tts: bool = False,
    add_images: bool = False,
    tts_language: str = "en",
) -> GenerateWithAssetsResult:
    """
    Generate cards, then optionally enrich with TTS/images.

    Runs entirely on a background thread. Never loses generated
    cards — asset failures are non-fatal.

    Args:
        client: Authenticated API client.
        content: Raw text content.
        domain: Domain hint.
        options: Generation options dict.
        hook_key: Optional hook key for lang domain.
        add_tts: Whether to request TTS audio.
        add_images: Whether to request images.
        tts_language: Language code for TTS (e.g. "en", "ja").

    Returns:
        GenerateWithAssetsResult with cards, media, and warnings.
    """
    gen_result = generate_cards(client, content, domain, options, hook_key)

    empty_media: List[Optional[CardMedia]] = [
        None for _ in gen_result.cards
    ]

    if (not add_tts and not add_images) or not gen_result.cards:
        return GenerateWithAssetsResult(
            request_id=gen_result.request_id,
            cards=gen_result.cards,
            media=empty_media,
            usage=gen_result.usage,
            warnings=gen_result.warnings,
        )

    # Build enhance payload with temp IDs
    cards_payload: List[Dict[str, Any]] = []
    for i, card in enumerate(gen_result.cards):
        cards_payload.append({
            "id": f"gen-{i}",
            "front": card.front,
            "back": card.back,
            "existing_tags": card.tags,
            "existing_notes": card.notes,
            "card_type": card.card_type,
        })

    enhancements: Dict[str, Any] = {
        "add_tts": add_tts,
        "add_images": add_images,
        "add_context": False,
        "add_tags": False,
        "fix_formatting": False,
    }
    if add_tts:
        enhancements["tts_language"] = tts_language

    # Call enhance — failure must NOT lose generated cards
    try:
        enhance_result = enhance_cards(
            client, cards_payload, enhancements, domain
        )
    except Exception as exc:
        logger.warning("Asset enrichment failed: %s", exc)
        return GenerateWithAssetsResult(
            request_id=gen_result.request_id,
            cards=gen_result.cards,
            media=empty_media,
            usage=gen_result.usage,
            warnings=gen_result.warnings,
            asset_warnings=[
                "Could not add TTS/images. Cards were still generated."
            ],
        )

    # Build ID → index map for matching enhanced cards back
    id_to_index: Dict[str, int] = {
        f"gen-{i}": i for i in range(len(gen_result.cards))
    }

    media_list: List[Optional[CardMedia]] = list(empty_media)

    for ecard in enhance_result.enhanced_cards:
        idx = id_to_index.get(ecard.id)
        if idx is None:
            continue

        card_media = CardMedia()

        # Download TTS front
        if ecard.tts_front_url:
            try:
                card_media.tts_front_data = download_tts(
                    client, ecard.tts_front_url
                )
            except Exception as exc:
                logger.warning(
                    "TTS front download failed for gen-%d: %s", idx, exc
                )

        # Download TTS back (legacy, usually null now)
        if ecard.tts_back_url:
            try:
                card_media.tts_back_data = download_tts(
                    client, ecard.tts_back_url
                )
            except Exception as exc:
                logger.warning(
                    "TTS back download failed for gen-%d: %s", idx, exc
                )

        # Download TTS answer
        if ecard.tts_answer_url:
            try:
                card_media.tts_answer_data = download_tts(
                    client, ecard.tts_answer_url
                )
            except Exception as exc:
                logger.warning(
                    "TTS answer download failed for gen-%d: %s", idx, exc
                )

        # Download TTS example
        if ecard.tts_example_url:
            try:
                card_media.tts_example_data = download_tts(
                    client, ecard.tts_example_url
                )
            except Exception as exc:
                logger.warning(
                    "TTS example download failed for gen-%d: %s", idx, exc
                )

        # Download image
        if ecard.image_url:
            card_media.image_url = ecard.image_url or ""
            card_media.image_attribution = ecard.image_attribution or ""
            try:
                card_media.image_data = download_image(ecard.image_url)
            except Exception as exc:
                logger.warning(
                    "Image download failed for gen-%d: %s", idx, exc
                )

        media_list[idx] = card_media

        # Filter TTS to target-language side only
        if add_tts:
            gen_card = gen_result.cards[idx]
            _filter_tts_by_direction(
                card_media, gen_card.tags, domain, tts_language
            )

    logger.info(
        "Generation + assets complete: %d cards, %d with media",
        len(gen_result.cards),
        sum(1 for m in media_list if m is not None),
    )

    return GenerateWithAssetsResult(
        request_id=gen_result.request_id,
        cards=gen_result.cards,
        media=media_list,
        usage=gen_result.usage,
        warnings=gen_result.warnings,
    )
