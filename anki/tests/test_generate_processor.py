"""
Tests for card creation processor (src/generate/processor.py).

Uses MagicMock for Anki's mw/col objects. No Anki runtime needed.
"""

import hashlib
from unittest.mock import MagicMock, patch

from src.api.cards import GeneratedCard
from src.api.generate_with_assets import CardMedia
from src.generate.processor import (
    _get_notetype,
    create_notes_in_anki,
    create_notes_with_media,
)


def _make_mock_mw() -> MagicMock:
    """Create a mock mw with col, models, and note support."""
    mock_mw = MagicMock()
    mock_col = mock_mw.col
    mock_col.models.by_name.return_value = {"name": "Basic"}
    mock_note = MagicMock()
    mock_note.__setitem__ = MagicMock()
    mock_note.__getitem__ = MagicMock(return_value="")
    mock_note.tags = []
    mock_col.new_note.return_value = mock_note
    return mock_mw


def _make_basic_card(
    front: str = "What is X?",
    back: str = "X is Y.",
) -> GeneratedCard:
    return GeneratedCard(
        front=front,
        back=back,
        card_type="basic",
        tags=["test"],
        notes="Note.",
    )


def _make_cloze_card() -> GeneratedCard:
    return GeneratedCard(
        front="The {{c1::mitochondria}} produces ATP.",
        back="",
        card_type="cloze",
        tags=["biology"],
        notes="",
    )


# ===================================================================
# TestGetNotetype
# ===================================================================


class TestGetNotetype:
    """Tests for _get_notetype() field mapping."""

    def test_basic_type(self) -> None:
        """card_type 'basic' requests 'Basic' notetype."""
        mock_col = MagicMock()
        _get_notetype(mock_col, "basic")
        mock_col.models.by_name.assert_called_with("Basic")

    def test_cloze_type(self) -> None:
        """card_type 'cloze' requests 'Cloze' notetype."""
        mock_col = MagicMock()
        _get_notetype(mock_col, "cloze")
        mock_col.models.by_name.assert_called_with("Cloze")


# ===================================================================
# TestCreateNotesInAnki
# ===================================================================


class TestCreateNotesInAnki:
    """Tests for create_notes_in_anki()."""

    def test_basic_card_creates_note(self) -> None:
        """Basic card sets Front/Back fields and returns 1."""
        mw = _make_mock_mw()
        note = mw.col.new_note.return_value
        card = _make_basic_card()

        result = create_notes_in_anki(mw, [card], deck_id=1)

        assert result == 1
        note.__setitem__.assert_any_call("Front", "What is X?")
        note.__setitem__.assert_any_call("Back", "X is Y.")
        mw.col.add_note.assert_called_once()

    def test_cloze_card_creates_note(self) -> None:
        """Cloze card sets Text/Back Extra fields."""
        mw = _make_mock_mw()
        note = mw.col.new_note.return_value
        card = _make_cloze_card()

        result = create_notes_in_anki(mw, [card], deck_id=1)

        assert result == 1
        note.__setitem__.assert_any_call(
            "Text", "The {{c1::mitochondria}} produces ATP."
        )
        note.__setitem__.assert_any_call("Back Extra", "")

    def test_empty_cards_returns_zero(self) -> None:
        """Empty card list returns 0 without calling checkpoint."""
        mw = _make_mock_mw()

        result = create_notes_in_anki(mw, [], deck_id=1)

        assert result == 0
        mw.checkpoint.assert_not_called()

    def test_notetype_none_skips_card(self) -> None:
        """Card with unknown notetype is skipped."""
        mw = _make_mock_mw()
        mw.col.models.by_name.return_value = None
        card = _make_basic_card()

        result = create_notes_in_anki(mw, [card], deck_id=1)

        assert result == 0
        mw.col.add_note.assert_not_called()

    def test_checkpoint_called(self) -> None:
        """checkpoint('Generate Cards') called before creation."""
        mw = _make_mock_mw()
        card = _make_basic_card()

        create_notes_in_anki(mw, [card], deck_id=1)

        mw.checkpoint.assert_called_once_with("Generate Cards")


# ===================================================================
# TestCreateNotesWithMedia
# ===================================================================


class TestCreateNotesWithMedia:
    """Tests for create_notes_with_media()."""

    @patch("src.generate.processor.save_media_file")
    def test_tts_front_attached(
        self, mock_save: MagicMock,
    ) -> None:
        """TTS front data produces <audio controls> tag in front field."""
        mock_save.return_value = "flashcard-tools-abc-front.mp3"
        mw = _make_mock_mw()
        note = mw.col.new_note.return_value
        card = _make_basic_card()
        media = CardMedia(tts_front_data=b"mp3-bytes")

        result = create_notes_with_media(
            mw, [card], [media], deck_id=1,
        )

        assert result == 1
        # Check that Front field contains <audio controls>
        front_calls = [
            c for c in note.__setitem__.call_args_list
            if c[0][0] == "Front"
        ]
        assert len(front_calls) == 1
        assert "<audio controls" in front_calls[0][0][1]

    @patch("src.generate.processor.save_media_file")
    def test_image_attached_with_attribution(
        self, mock_save: MagicMock,
    ) -> None:
        """Image data produces <img> and escaped attribution in back."""
        mock_save.return_value = "flashcard-tools-abc-image.jpg"
        mw = _make_mock_mw()
        note = mw.col.new_note.return_value
        card = _make_basic_card()
        media = CardMedia(
            image_data=b"png-bytes",
            image_url="https://example.com/photo.jpg",
            image_attribution='<Photo> by "Test"',
        )

        create_notes_with_media(mw, [card], [media], deck_id=1)

        back_calls = [
            c for c in note.__setitem__.call_args_list
            if c[0][0] == "Back"
        ]
        assert len(back_calls) == 1
        written = back_calls[0][0][1]
        assert '<img src="flashcard-tools-abc-image.jpg">' in written
        assert "&lt;Photo&gt;" in written
        assert "&quot;Test&quot;" in written

    @patch("src.generate.processor.save_media_file")
    def test_media_save_failure_still_creates_note(
        self, mock_save: MagicMock,
    ) -> None:
        """When save_media_file returns None, note is still created."""
        mock_save.return_value = None
        mw = _make_mock_mw()
        note = mw.col.new_note.return_value
        card = _make_basic_card()
        media = CardMedia(tts_front_data=b"mp3-bytes")

        result = create_notes_with_media(
            mw, [card], [media], deck_id=1,
        )

        assert result == 1
        mw.col.add_note.assert_called_once()
        # No <audio controls> in field since save failed
        front_calls = [
            c for c in note.__setitem__.call_args_list
            if c[0][0] == "Front"
        ]
        assert "<audio controls" not in front_calls[0][0][1]

    @patch("src.generate.processor.save_media_file")
    def test_content_hash_in_filename(
        self, mock_save: MagicMock,
    ) -> None:
        """Filename passed to save_media_file contains md5 hash."""
        mock_save.return_value = "saved.mp3"
        mw = _make_mock_mw()
        card = _make_basic_card(front="Hello", back="World")
        media = CardMedia(tts_front_data=b"mp3-bytes")

        create_notes_with_media(mw, [card], [media], deck_id=1)

        expected_hash = hashlib.md5(
            b"HelloWorld"
        ).hexdigest()[:8]
        saved_filename = mock_save.call_args[0][2]
        assert expected_hash in saved_filename
