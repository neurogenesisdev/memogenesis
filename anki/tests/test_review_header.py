"""
Tests for the review dialog header text builder.

Pure function — no Qt imports, no Anki runtime.
"""

from src.ui.dialogs.review_utils import build_header_text


class TestBuildHeaderText:
    """Tests for build_header_text() pure function."""

    def test_header_x_of_y_with_rejections(self) -> None:
        """Shortfall with rejections shows filtered message."""
        result = build_header_text(
            cards_count=3,
            max_cards_requested=10,
            rejected_count=2,
            unsuitable_count=0,
            cards_remaining=None,
        )
        assert result == (
            "Generated 3 of 10 (2 filtered by quality checks)"
        )

    def test_header_x_of_y_no_rejections(self) -> None:
        """Full count shows 'X of Y cards'."""
        result = build_header_text(
            cards_count=10,
            max_cards_requested=10,
            rejected_count=0,
            unsuitable_count=0,
            cards_remaining=None,
        )
        assert result == "Generated 10 of 10 cards"

    def test_header_no_max_cards(self) -> None:
        """No max_cards_requested shows simple count."""
        result = build_header_text(
            cards_count=5,
            max_cards_requested=None,
            rejected_count=0,
            unsuitable_count=0,
            cards_remaining=None,
        )
        assert result == "Generated 5 cards"

    def test_header_unsuitable_in_suffix(self) -> None:
        """Unsuitable count and remaining appear in suffix."""
        result = build_header_text(
            cards_count=5,
            max_cards_requested=None,
            rejected_count=0,
            unsuitable_count=1,
            cards_remaining=48,
        )
        assert result == "Generated 5 cards (1 unsuitable, 48 remaining)"
