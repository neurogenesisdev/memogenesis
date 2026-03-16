"""
Card review dialog for the Flashcard Tools add-on.

Shows generated cards for review/editing before creating Anki notes.
Users can edit front/back/tags, deselect cards, and choose a deck.
Optionally shows TTS play buttons and image thumbnails when media
is available from the generation pipeline.
"""

import html
import os
import tempfile
from typing import Any, List, Optional

from aqt.qt import (
    QCheckBox,
    QComboBox,
    QDialog,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QPixmap,
    QPlainTextEdit,
    QPushButton,
    QScrollArea,
    QVBoxLayout,
    QWidget,
    Qt,
)
from aqt.utils import qconnect, tooltip

from ...api.cards import GeneratedCard
from ...api.generate_with_assets import CardMedia, GenerateWithAssetsResult
from ...generate.processor import create_notes_in_anki, create_notes_with_media
from ...utils.logging import logger
from .review_utils import build_header_text


# Try to import multimedia support — not available on all platforms
try:
    from PyQt6.QtMultimedia import QMediaPlayer, QAudioOutput
    _HAS_MEDIA_PLAYER = True
except ImportError:
    _HAS_MEDIA_PLAYER = False


class _TtsPlayButton(QPushButton):
    """Small play/stop button for TTS audio preview."""

    def __init__(
        self,
        audio_data: bytes,
        label: str = "Front",
        parent: Optional[QWidget] = None,
    ) -> None:
        super().__init__(label, parent)
        self._audio_data = audio_data
        self._default_label = label
        self._playing = False
        self._player: Optional[Any] = None
        self._audio_output: Optional[Any] = None
        self._temp_path: Optional[str] = None
        self.setMinimumWidth(60)
        self.setAutoDefault(False)
        self.setStyleSheet("font-size: 11px;")
        qconnect(self.clicked, self._toggle)
        self.destroyed.connect(self._cleanup_temp)

    def _toggle(self) -> None:
        if self._playing:
            self._stop()
        else:
            self._play()

    def _play(self) -> None:
        if not _HAS_MEDIA_PLAYER:
            return
        try:
            from PyQt6.QtCore import QUrl
            self._cleanup_temp()
            tmp = tempfile.NamedTemporaryFile(
                suffix=".mp3", delete=False
            )
            try:
                tmp.write(self._audio_data)
            finally:
                tmp.close()
            self._temp_path = tmp.name

            self._audio_output = QAudioOutput()
            self._player = QMediaPlayer()
            self._player.setAudioOutput(self._audio_output)
            self._player.setSource(QUrl.fromLocalFile(self._temp_path))
            self._player.mediaStatusChanged.connect(
                self._on_status_changed
            )
            self._player.play()
            self._playing = True
            self.setText("Stop")
        except Exception as exc:
            logger.warning("TTS playback failed: %s", exc)

    def _stop(self) -> None:
        if self._player is not None:
            try:
                self._player.stop()
            except Exception:
                pass
        self._playing = False
        self.setText(self._default_label)
        self._cleanup_temp()

    def _cleanup_temp(self) -> None:
        if self._temp_path:
            try:
                os.unlink(self._temp_path)
            except OSError:
                pass
            self._temp_path = None

    def _on_status_changed(self, status: Any) -> None:
        if _HAS_MEDIA_PLAYER:
            if status == QMediaPlayer.MediaStatus.EndOfMedia:
                self._playing = False
                self.setText(self._default_label)


class _CardWidget(QWidget):
    """Widget for a single card in the review list."""

    def __init__(
        self,
        card: GeneratedCard,
        index: int,
        media: Optional[CardMedia] = None,
        parent: Optional[QWidget] = None,
    ) -> None:
        super().__init__(parent)
        self._card = card

        logger.debug(
            "Card %d media: tts_front=%s, image=%s",
            index,
            bool(media and media.tts_front_data),
            bool(media and media.image_data),
        )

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

        # Front field + optional TTS button
        layout.addWidget(QLabel("Front:"))
        front_row = QHBoxLayout()
        self.front_edit = QLineEdit(card.front)
        front_row.addWidget(self.front_edit)
        if media and media.tts_front_data:
            if _HAS_MEDIA_PLAYER:
                btn = _TtsPlayButton(media.tts_front_data, "Front")
                front_row.addWidget(btn)
            else:
                lbl = QLabel("\U0001f50a")
                lbl.setToolTip("TTS audio attached")
                lbl.setStyleSheet("font-size: 14px;")
                front_row.addWidget(lbl)
        layout.addLayout(front_row)

        # Back field + optional TTS button
        layout.addWidget(QLabel("Back:"))
        self.back_edit = QPlainTextEdit(card.back)
        line_height = self.back_edit.fontMetrics().lineSpacing()
        self.back_edit.setFixedHeight(3 * line_height + 10)
        back_row = QHBoxLayout()
        back_row.addWidget(self.back_edit)
        layout.addLayout(back_row)

        # Image thumbnail
        if media and media.image_data:
            pixmap = QPixmap()
            pixmap.loadFromData(media.image_data)
            if not pixmap.isNull():
                scaled = pixmap.scaledToWidth(
                    200, Qt.TransformationMode.SmoothTransformation
                )
                image_label = QLabel()
                image_label.setPixmap(scaled)
                layout.addWidget(image_label)
                if media.image_attribution:
                    attr_label = QLabel(
                        html.escape(media.image_attribution)
                    )
                    attr_label.setStyleSheet(
                        "color: #888; font-size: 10px;"
                    )
                    attr_label.setWordWrap(True)
                    layout.addWidget(attr_label)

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
        result: GenerateWithAssetsResult,
        mw_ref: Any,
        max_cards_requested: Optional[int] = None,
        default_deck_id: Optional[int] = None,
        parent: Optional[QWidget] = None,
    ) -> None:
        super().__init__(parent)
        self._result = result
        self._mw = mw_ref
        self._max_cards_requested = max_cards_requested
        self._default_deck_id = default_deck_id
        self._card_widgets: List[_CardWidget] = []
        self._created_cards: List[GeneratedCard] = []

        logger.debug("ReviewDialog: _HAS_MEDIA_PLAYER=%s", _HAS_MEDIA_PLAYER)

        self.setWindowTitle("Flashcard Tools - Review Cards")
        self.setMinimumWidth(self.MIN_WIDTH)
        self.setMinimumHeight(self.MIN_HEIGHT)
        self.setModal(True)

        self._setup_ui()
        self._connect_signals()

    def _setup_ui(self) -> None:
        layout = QVBoxLayout()
        self.setLayout(layout)

        # Header — "Generated X of Y" with shortfall explanation
        header_text = build_header_text(
            cards_count=len(self._result.cards),
            max_cards_requested=self._max_cards_requested,
            rejected_count=len(self._result.rejected),
            unsuitable_count=len(self._result.unsuitable_content),
            cards_remaining=self._result.usage.cards_remaining,
        )
        header = QLabel(header_text)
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

        # Asset warnings
        if self._result.asset_warnings:
            asset_text = "\n".join(self._result.asset_warnings)
            asset_label = QLabel(asset_text)
            asset_label.setStyleSheet(
                "background-color: #FFF3CD; color: #856404; "
                "padding: 8px; border-radius: 4px;"
            )
            asset_label.setWordWrap(True)
            layout.addWidget(asset_label)

        # Unsuitable content section
        if self._result.unsuitable_content:
            unsuitable_lines: List[str] = []
            for u in self._result.unsuitable_content:
                unsuitable_lines.append(
                    f"<b>{html.escape(u.reason)}</b>: "
                    f"{html.escape(u.explanation)}"
                )
                if u.content:
                    unsuitable_lines.append(
                        f"&nbsp;&nbsp;Content: "
                        f"<i>{html.escape(u.content[:200])}</i>"
                    )
            unsuitable_label = QLabel("<br>".join(unsuitable_lines))
            unsuitable_label.setStyleSheet(
                "background-color: #FFEEBA; color: #856404; "
                "padding: 8px; border-radius: 4px;"
            )
            unsuitable_label.setWordWrap(True)
            unsuitable_label.setTextFormat(
                Qt.TextFormat.RichText
            )
            layout.addWidget(unsuitable_label)

        # Rejected cards section
        if self._result.rejected:
            rejected_lines: List[str] = []
            for r in self._result.rejected:
                front_preview = html.escape(r.card_front[:100])
                errors_str = ", ".join(
                    html.escape(e) for e in r.errors
                )
                rejected_lines.append(
                    f"<b>{front_preview}</b>: {errors_str}"
                )
            rejected_label = QLabel(
                "<b>Rejected cards:</b><br>"
                + "<br>".join(rejected_lines)
            )
            rejected_label.setStyleSheet(
                "background-color: #F8D7DA; color: #721C24; "
                "padding: 8px; border-radius: 4px;"
            )
            rejected_label.setWordWrap(True)
            rejected_label.setTextFormat(
                Qt.TextFormat.RichText
            )
            layout.addWidget(rejected_label)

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
            card_media = (
                self._result.media[i]
                if i < len(self._result.media) else None
            )
            widget = _CardWidget(card, i, media=card_media)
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
        # Pre-select deck from generate dialog's dedup selection
        if self._default_deck_id is not None:
            for i in range(self._deck_combo.count()):
                if self._deck_combo.itemData(i) == self._default_deck_id:
                    self._deck_combo.setCurrentIndex(i)
                    break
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

        # Build list of (card, media) tuples for checked cards
        checked: List[tuple] = []
        for i, w in enumerate(self._card_widgets):
            if w.is_checked():
                card_media = (
                    self._result.media[i]
                    if i < len(self._result.media) else None
                )
                checked.append((w.to_card(), card_media))

        if not checked:
            tooltip("No cards selected.", parent=self)
            return

        checked_cards = [c for c, _ in checked]
        checked_media = [m for _, m in checked]
        deck_name = self._deck_combo.currentText()
        self._created_cards = list(checked_cards)

        has_media = any(m is not None for m in checked_media)
        if has_media:
            count = create_notes_with_media(
                self._mw, checked_cards, checked_media, deck_id
            )
        else:
            count = create_notes_in_anki(
                self._mw, checked_cards, deck_id
            )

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
