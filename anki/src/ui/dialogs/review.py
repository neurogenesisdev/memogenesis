"""
Card review dialog for the Flashcard Tools add-on.

Shows generated cards for review/editing before creating Anki notes.
Users can edit front/back/tags, deselect cards, and choose a deck.
"""

from typing import Any, List, Optional

from aqt.qt import (
    QCheckBox,
    QComboBox,
    QDialog,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QPlainTextEdit,
    QPushButton,
    QScrollArea,
    QVBoxLayout,
    QWidget,
    Qt,
)
from aqt.utils import qconnect, tooltip

from ...api.cards import GeneratedCard, GenerateResult
from ...generate.processor import create_notes_in_anki
from ...utils.logging import logger


class _CardWidget(QWidget):
    """Widget for a single card in the review list."""

    def __init__(
        self, card: GeneratedCard, index: int, parent: Optional[QWidget] = None
    ) -> None:
        super().__init__(parent)
        self._card = card

        layout = QVBoxLayout()
        layout.setContentsMargins(5, 5, 5, 10)
        self.setLayout(layout)

        # Header row: checkbox + type label
        header = QHBoxLayout()
        self.checkbox = QCheckBox()
        self.checkbox.setChecked(True)
        header.addWidget(self.checkbox)

        type_label = QLabel(
            f"[{card.card_type.capitalize()}]"
        )
        type_label.setStyleSheet("font-weight: bold; color: #555;")
        header.addWidget(type_label)

        card_label = QLabel(f"Card {index + 1}")
        card_label.setStyleSheet("font-weight: bold;")
        header.addWidget(card_label)
        header.addStretch()
        layout.addLayout(header)

        # Front
        layout.addWidget(QLabel("Front:"))
        self.front_edit = QLineEdit(card.front)
        layout.addWidget(self.front_edit)

        # Back
        layout.addWidget(QLabel("Back:"))
        self.back_edit = QPlainTextEdit(card.back)
        line_height = self.back_edit.fontMetrics().lineSpacing()
        self.back_edit.setFixedHeight(3 * line_height + 10)
        layout.addWidget(self.back_edit)

        # Tags
        layout.addWidget(QLabel("Tags (comma-separated):"))
        self.tags_edit = QLineEdit(", ".join(card.tags))
        layout.addWidget(self.tags_edit)

    def is_checked(self) -> bool:
        return bool(self.checkbox.isChecked())

    def to_card(self) -> GeneratedCard:
        """Build a GeneratedCard from the current widget values."""
        raw_tags = self.tags_edit.text()
        tags = [
            t.strip() for t in raw_tags.split(",") if t.strip()
        ]
        return GeneratedCard(
            front=self.front_edit.text(),
            back=self.back_edit.toPlainText(),
            card_type=self._card.card_type,
            tags=tags,
            notes=self._card.notes,
        )


class ReviewDialog(QDialog):
    """Modal dialog for reviewing and creating generated cards."""

    MIN_WIDTH = 600
    MIN_HEIGHT = 500

    def __init__(
        self,
        result: GenerateResult,
        mw_ref: Any,
        parent: Optional[QWidget] = None,
    ) -> None:
        super().__init__(parent)
        self._result = result
        self._mw = mw_ref
        self._card_widgets: List[_CardWidget] = []
        self._created_cards: List[GeneratedCard] = []

        self.setWindowTitle("Flashcard Tools - Review Cards")
        self.setMinimumWidth(self.MIN_WIDTH)
        self.setMinimumHeight(self.MIN_HEIGHT)
        self.setModal(True)

        self._setup_ui()
        self._connect_signals()

    def _setup_ui(self) -> None:
        layout = QVBoxLayout()
        self.setLayout(layout)

        # Header
        usage = self._result.usage
        if usage.free_remaining is not None:
            remaining_text = f"({usage.free_remaining} free remaining)"
        else:
            remaining_text = "(paid plan)"

        header = QLabel(
            f"Generated {len(self._result.cards)} cards "
            f"{remaining_text}"
        )
        header.setStyleSheet("font-size: 14px; font-weight: bold;")
        header.setAlignment(Qt.AlignmentFlag.AlignCenter)
        layout.addWidget(header)

        # Warnings
        if self._result.warnings:
            warning_text = "\n".join(self._result.warnings)
            warning_label = QLabel(warning_text)
            warning_label.setStyleSheet(
                "background-color: #FFF3CD; color: #856404; "
                "padding: 8px; border-radius: 4px;"
            )
            warning_label.setWordWrap(True)
            layout.addWidget(warning_label)

        layout.addSpacing(5)

        # Select All / Deselect All
        select_layout = QHBoxLayout()
        self._select_all_btn = QPushButton("Select All")
        self._select_all_btn.setAutoDefault(False)
        self._deselect_all_btn = QPushButton("Deselect All")
        self._deselect_all_btn.setAutoDefault(False)
        select_layout.addWidget(self._select_all_btn)
        select_layout.addWidget(self._deselect_all_btn)
        select_layout.addStretch()
        layout.addLayout(select_layout)

        # Scroll area with card widgets
        scroll = QScrollArea()
        scroll.setWidgetResizable(True)
        scroll_content = QWidget()
        self._cards_layout = QVBoxLayout()
        scroll_content.setLayout(self._cards_layout)

        for i, card in enumerate(self._result.cards):
            widget = _CardWidget(card, i)
            self._card_widgets.append(widget)
            self._cards_layout.addWidget(widget)

        self._cards_layout.addStretch()
        scroll.setWidget(scroll_content)
        layout.addWidget(scroll)

        # Deck selector
        deck_layout = QHBoxLayout()
        deck_layout.addWidget(QLabel("Deck:"))
        self._deck_combo = QComboBox()
        self._deck_combo.addItem("-- Select Deck --", None)
        self._populate_decks()
        deck_layout.addWidget(self._deck_combo)
        layout.addLayout(deck_layout)

        layout.addSpacing(5)

        # Buttons
        button_layout = QHBoxLayout()
        self._create_button = QPushButton("Create Cards")
        self._create_button.setDefault(True)
        self._create_button.setEnabled(False)
        self._cancel_button = QPushButton("Cancel")
        self._cancel_button.setAutoDefault(False)
        button_layout.addStretch()
        button_layout.addWidget(self._cancel_button)
        button_layout.addWidget(self._create_button)
        layout.addLayout(button_layout)

    def _connect_signals(self) -> None:
        qconnect(self._create_button.clicked, self._on_create_clicked)
        qconnect(self._cancel_button.clicked, self.reject)
        qconnect(self._select_all_btn.clicked, self._select_all)
        qconnect(self._deselect_all_btn.clicked, self._deselect_all)
        qconnect(
            self._deck_combo.currentIndexChanged,
            self._on_deck_changed,
        )

    # ------------------------------------------------------------------
    # Deck population
    # ------------------------------------------------------------------

    def _populate_decks(self) -> None:
        """Populate deck combo from Anki collection."""
        try:
            decks = self._mw.col.decks.all_names_and_ids()
            sorted_decks = sorted(decks, key=lambda d: d.name)
            for deck in sorted_decks:
                self._deck_combo.addItem(deck.name, deck.id)
        except Exception as exc:
            logger.error("Failed to load decks: %s", exc)

    # ------------------------------------------------------------------
    # Select / Deselect
    # ------------------------------------------------------------------

    def _select_all(self) -> None:
        for widget in self._card_widgets:
            widget.checkbox.setChecked(True)

    def _deselect_all(self) -> None:
        for widget in self._card_widgets:
            widget.checkbox.setChecked(False)

    # ------------------------------------------------------------------
    # Deck change handler
    # ------------------------------------------------------------------

    def _on_deck_changed(self) -> None:
        deck_id = self._deck_combo.currentData()
        self._create_button.setEnabled(deck_id is not None)

    # ------------------------------------------------------------------
    # Create flow
    # ------------------------------------------------------------------

    def _on_create_clicked(self) -> None:
        deck_id = self._deck_combo.currentData()
        if deck_id is None:
            return

        checked_cards = [
            w.to_card() for w in self._card_widgets if w.is_checked()
        ]

        if not checked_cards:
            tooltip("No cards selected.", parent=self)
            return

        deck_name = self._deck_combo.currentText()
        self._created_cards = list(checked_cards)

        count = create_notes_in_anki(self._mw, checked_cards, deck_id)
        tooltip(
            f"Created {count} cards in deck '{deck_name}'",
            parent=self.parent(),
        )
        logger.info(
            "Created %d cards in deck '%s'", count, deck_name
        )
        self.accept()

    def get_created_cards(self) -> List[GeneratedCard]:
        """Return the list of cards that were created."""
        return list(self._created_cards)
