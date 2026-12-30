"""Pure utility functions for the review dialog. No Qt dependencies."""

from typing import List, Optional


def build_header_text(
    cards_count: int,
    max_cards_requested: Optional[int],
    rejected_count: int,
    unsuitable_count: int,
    cards_remaining: Optional[int],
) -> str:
    """Build the review dialog header string. Pure function for testability."""
    # Primary line: "Generated X of Y" with shortfall explanation
    if (
        max_cards_requested is not None
        and cards_count < max_cards_requested
    ):
        if rejected_count > 0:
            primary = (
                f"Generated {cards_count} of {max_cards_requested} "
                f"({rejected_count} filtered by quality checks)"
            )
        else:
            primary = (
                f"Generated {cards_count} of "
                f"{max_cards_requested} cards"
            )
    elif max_cards_requested is not None:
        primary = (
            f"Generated {cards_count} of "
            f"{max_cards_requested} cards"
        )
    else:
        primary = f"Generated {cards_count} cards"

    # Suffix: unsuitable count + remaining
    extras: List[str] = []
    if unsuitable_count > 0:
        extras.append(f"{unsuitable_count} unsuitable")
    if cards_remaining is not None:
        extras.append(f"{cards_remaining} remaining")

    suffix = f"({', '.join(extras)})" if extras else ""
    return f"{primary} {suffix}".strip()
