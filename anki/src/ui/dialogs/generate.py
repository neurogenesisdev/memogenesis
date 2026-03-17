"""
Card generation dialog for the Flashcard Tools add-on.

Modal dialog where users paste content and select generation options.
Uses ApiWorker to call the backend on a background thread.
"""

from typing import Any, Dict, List, Optional

from aqt import mw as _mw
from aqt.qt import (
    QCheckBox,
    QComboBox,
    QDialog,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QMessageBox,
    QPlainTextEdit,
    QProgressDialog,
    QPushButton,
    QSpinBox,
    QVBoxLayout,
    QWidget,
    Qt,
)
from aqt.utils import qconnect

from ...api.generate_with_assets import (
    GenerateWithAssetsResult,
    generate_with_assets,
)
from ...api.client import (
    ApiError,
    AuthenticationError,
    FlashcardApiClient,
    NetworkError,
)
from ...api.deck_indexer import DeckIndexer, DeckIndexProgress, DeckIndexResult
from ...api.usage import UsageSummary, fetch_current_usage
from ...api.worker import ApiWorker
from ...utils.config import AddonConfig
from ...utils.logging import logger
from ..constants import (
    CARD_STYLES,
    CONTENT_TYPES,
    DIFFICULTIES,
    DOMAINS,
    LANG_HOOKS,
)
from .helpers import detach_worker, format_api_error, set_combo_by_data

_MAX_CONTENT_CHARS = 100_000

# Map hook_key → TTS language code
_HOOK_TO_TTS: Dict[str, str] = {
    "ja": "ja", "zh": "zh", "ko": "ko",
    "ar": "ar", "ru": "ru", "default": "en",
}


class GenerateDialog(QDialog):
    """Modal dialog for generating flashcards from content."""

    MIN_WIDTH = 500
    MIN_HEIGHT = 450

    def __init__(
        self,
        config: AddonConfig,
        client: FlashcardApiClient,
        parent: Optional[QWidget] = None,
    ) -> None:
        super().__init__(parent)
        self._config = config
        self._client = client
        self._worker: Optional[ApiWorker] = None
        self._indexer: Optional[DeckIndexer] = None
        self._indexing_in_progress = False
        self._index_progress_dialog: Optional[QProgressDialog] = None
        self.result: Optional[GenerateWithAssetsResult] = None
        self._assets_requested = False
        self.max_cards_requested: Optional[int] = None
        self.selected_deck_id: Optional[int] = None

        self.setWindowTitle("Flashcard Tools - Generate Cards")
        self.setMinimumWidth(self.MIN_WIDTH)
        self.setMinimumHeight(self.MIN_HEIGHT)
        self.setModal(True)

        self._setup_ui()
        self._connect_signals()
        self._fetch_usage()

    def _setup_ui(self) -> None:
        layout = QVBoxLayout()
        self.setLayout(layout)

        # Title
        title = QLabel("Generate Flashcards")
        title.setStyleSheet("font-size: 16px; font-weight: bold;")
        title.setAlignment(Qt.AlignmentFlag.AlignCenter)
        layout.addWidget(title)

        # Usage label (populated async on dialog open)
        self._usage_label = QLabel("")
        self._usage_label.setStyleSheet(
            "color: #555; font-size: 11px;"
        )
        self._usage_label.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self._usage_label.hide()
        layout.addWidget(self._usage_label)

        layout.addSpacing(10)

        # Content type selector
        mode_layout = QHBoxLayout()
        mode_layout.addWidget(QLabel("Mode:"))
        self._content_type_combo = QComboBox()
        for display, value in CONTENT_TYPES:
            self._content_type_combo.addItem(display, value)
        set_combo_by_data(
            self._content_type_combo,
            self._config.get_default_content_type(),
        )
        mode_layout.addWidget(self._content_type_combo)
        layout.addLayout(mode_layout)

        # Content input
        content_label = QLabel("Content:")
        layout.addWidget(content_label)
        self._content_input = QPlainTextEdit()
        self._update_content_placeholder()
        self._content_input.setMinimumHeight(120)
        layout.addWidget(self._content_input)

        # Character count
        self._char_count_label = QLabel("0 characters")
        self._char_count_label.setStyleSheet("color: gray; font-size: 11px;")
        layout.addWidget(self._char_count_label)

        layout.addSpacing(5)

        # Domain selector
        domain_layout = QHBoxLayout()
        domain_layout.addWidget(QLabel("Domain:"))
        self._domain_combo = QComboBox()
        for display, value in DOMAINS:
            self._domain_combo.addItem(display, value)
        set_combo_by_data(
            self._domain_combo, self._config.get_default_domain()
        )
        domain_layout.addWidget(self._domain_combo)
        layout.addLayout(domain_layout)

        # Language selector (visible only when domain = "lang")
        self._lang_label = QLabel("Language:")
        self._lang_combo = QComboBox()
        for display, value in LANG_HOOKS:
            self._lang_combo.addItem(display, value)
        set_combo_by_data(
            self._lang_combo, self._config.get_default_lang_hook()
        )
        lang_layout = QHBoxLayout()
        lang_layout.addWidget(self._lang_label)
        lang_layout.addWidget(self._lang_combo)
        layout.addLayout(lang_layout)

        # Source/output language (visible only when domain != "lang")
        self._source_lang_label = QLabel("Source language (e.g. en):")
        self._source_lang_edit = QLineEdit(
            self._config.get_default_source_language()
        )
        self._source_lang_edit.setPlaceholderText("auto-detect")
        source_lang_layout = QHBoxLayout()
        source_lang_layout.addWidget(self._source_lang_label)
        source_lang_layout.addWidget(self._source_lang_edit)
        layout.addLayout(source_lang_layout)

        self._output_lang_label = QLabel("Output language (e.g. es):")
        self._output_lang_edit = QLineEdit(
            self._config.get_default_output_language()
        )
        self._output_lang_edit.setPlaceholderText("same as source")
        output_lang_layout = QHBoxLayout()
        output_lang_layout.addWidget(self._output_lang_label)
        output_lang_layout.addWidget(self._output_lang_edit)
        layout.addLayout(output_lang_layout)

        self._update_lang_visibility()

        # Card style selector
        style_layout = QHBoxLayout()
        style_layout.addWidget(QLabel("Card Style:"))
        self._style_combo = QComboBox()
        for display, value in CARD_STYLES:
            self._style_combo.addItem(display, value)
        set_combo_by_data(
            self._style_combo, self._config.get_default_card_style()
        )
        style_layout.addWidget(self._style_combo)
        layout.addLayout(style_layout)

        # Difficulty selector
        diff_layout = QHBoxLayout()
        diff_layout.addWidget(QLabel("Difficulty:"))
        self._difficulty_combo = QComboBox()
        for display, value in DIFFICULTIES:
            self._difficulty_combo.addItem(display, value)
        set_combo_by_data(
            self._difficulty_combo, self._config.get_default_difficulty()
        )
        diff_layout.addWidget(self._difficulty_combo)
        layout.addLayout(diff_layout)

        # Max cards spinner
        max_layout = QHBoxLayout()
        max_layout.addWidget(QLabel("Max Cards:"))
        self._max_cards_spin = QSpinBox()
        self._max_cards_spin.setRange(1, 50)
        self._max_cards_spin.setValue(self._config.get_default_max_cards())
        max_layout.addWidget(self._max_cards_spin)
        layout.addLayout(max_layout)

        # Asset options
        asset_layout = QHBoxLayout()
        self._tts_cb = QCheckBox("TTS Audio")
        self._tts_cb.setChecked(self._config.get_generate_add_tts())
        asset_layout.addWidget(self._tts_cb)
        self._images_cb = QCheckBox("Images")
        self._images_cb.setChecked(self._config.get_generate_add_images())
        asset_layout.addWidget(self._images_cb)
        asset_layout.addStretch()
        layout.addLayout(asset_layout)

        # Guidance (optional)
        self._guidance_label = QLabel("Guidance (optional):")
        layout.addWidget(self._guidance_label)
        self._guidance_input = QPlainTextEdit()
        self._guidance_input.setPlaceholderText(
            'Describe what to focus on (e.g. "emphasize drug mechanisms")'
        )
        self._guidance_input.setMaximumHeight(60)
        layout.addWidget(self._guidance_input)
        self._guidance_char_label = QLabel("0/500")
        self._guidance_char_label.setStyleSheet(
            "color: gray; font-size: 11px;"
        )
        layout.addWidget(self._guidance_char_label)

        self._update_guidance_visibility()

        layout.addSpacing(5)

        # Deck selector for duplicate detection
        dedup_layout = QHBoxLayout()
        dedup_layout.addWidget(QLabel("Check for duplicates in:"))
        self._dedup_deck_combo = QComboBox()
        self._dedup_deck_combo.addItem("(none)", None)
        self._populate_dedup_decks()
        dedup_layout.addWidget(self._dedup_deck_combo)
        layout.addLayout(dedup_layout)

        layout.addSpacing(5)

        # Error label (hidden by default)
        self._error_label = QLabel("")
        self._error_label.setStyleSheet("color: red;")
        self._error_label.setWordWrap(True)
        self._error_label.hide()
        layout.addWidget(self._error_label)

        layout.addStretch()

        # Buttons
        button_layout = QHBoxLayout()
        self._generate_button = QPushButton("Generate")
        self._generate_button.setDefault(True)
        self._cancel_button = QPushButton("Cancel")
        self._cancel_button.setAutoDefault(False)
        button_layout.addStretch()
        button_layout.addWidget(self._cancel_button)
        button_layout.addWidget(self._generate_button)
        layout.addLayout(button_layout)

    def _connect_signals(self) -> None:
        qconnect(
            self._generate_button.clicked, self._on_generate_clicked
        )
        qconnect(self._cancel_button.clicked, self.reject)
        qconnect(
            self._content_input.textChanged, self._update_char_count
        )
        qconnect(
            self._domain_combo.currentIndexChanged,
            self._update_lang_visibility,
        )
        qconnect(
            self._content_type_combo.currentIndexChanged,
            self._update_content_placeholder,
        )
        qconnect(
            self._content_type_combo.currentIndexChanged,
            self._update_guidance_visibility,
        )
        qconnect(
            self._guidance_input.textChanged,
            self._update_guidance_char_count,
        )

    def _update_lang_visibility(self) -> None:
        is_lang = self._domain_combo.currentData() == "lang"
        self._lang_label.setVisible(is_lang)
        self._lang_combo.setVisible(is_lang)
        # Source/output language fields: visible only for non-lang domains
        self._source_lang_label.setVisible(not is_lang)
        self._source_lang_edit.setVisible(not is_lang)
        self._output_lang_label.setVisible(not is_lang)
        self._output_lang_edit.setVisible(not is_lang)

    def _update_content_placeholder(self) -> None:
        ct = self._content_type_combo.currentData()
        if ct == "prompt":
            self._content_input.setPlaceholderText(
                "Describe what cards you want..."
            )
        else:
            self._content_input.setPlaceholderText(
                "Paste your study content here..."
            )

    def _update_guidance_visibility(self) -> None:
        is_directive = self._content_type_combo.currentData() == "prompt"
        self._guidance_label.setVisible(not is_directive)
        self._guidance_input.setVisible(not is_directive)
        self._guidance_char_label.setVisible(not is_directive)

    def _update_guidance_char_count(self) -> None:
        count = len(self._guidance_input.toPlainText())
        self._guidance_char_label.setText(f"{count}/500")
        if count > 500:
            self._guidance_char_label.setStyleSheet(
                "color: red; font-size: 11px;"
            )
        else:
            self._guidance_char_label.setStyleSheet(
                "color: gray; font-size: 11px;"
            )

    # ------------------------------------------------------------------
    # Deck population for dedup
    # ------------------------------------------------------------------

    def _populate_dedup_decks(self) -> None:
        """Populate dedup deck combo from Anki collection."""
        try:
            if _mw is None or _mw.col is None:
                return
            decks = _mw.col.decks.all_names_and_ids()
            sorted_decks = sorted(decks, key=lambda d: d.name)
            for deck in sorted_decks:
                self._dedup_deck_combo.addItem(deck.name, deck.id)
        except Exception as exc:
            logger.error("Failed to load decks for dedup: %s", exc)

    def _read_deck_fronts(self, deck_id: int) -> List[str]:
        """Read up to 200 card fronts from the specified deck.

        Runs on main thread — fast for <200 notes.
        """
        if _mw is None or _mw.col is None:
            return []
        try:
            deck = _mw.col.decks.get(deck_id)
            if deck is None:
                return []
            deck_name = deck["name"]
            nids = _mw.col.find_notes(f'"deck:{deck_name}"')
            # Sort by note ID descending (most recent first)
            nids = sorted(nids, reverse=True)[:200]
            fronts: List[str] = []
            for nid in nids:
                note = _mw.col.get_note(nid)
                if note.fields:
                    fronts.append(note.fields[0])
            return fronts
        except Exception as exc:
            logger.error("Failed to read deck fronts: %s", exc)
            return []

    # ------------------------------------------------------------------
    # Character count
    # ------------------------------------------------------------------

    def _update_char_count(self) -> None:
        count = len(self._content_input.toPlainText())
        self._char_count_label.setText(f"{count:,} characters")
        if count > _MAX_CONTENT_CHARS:
            self._char_count_label.setStyleSheet(
                "color: red; font-size: 11px;"
            )
        else:
            self._char_count_label.setStyleSheet(
                "color: gray; font-size: 11px;"
            )

    # ------------------------------------------------------------------
    # Generate flow
    # ------------------------------------------------------------------

    def _on_generate_clicked(self) -> None:
        content = self._content_input.toPlainText().strip()

        if not content:
            self._show_error("Please paste some content to generate from.")
            self._content_input.setFocus()
            return
        if len(content) > _MAX_CONTENT_CHARS:
            self._show_error(
                f"Content is too long ({len(content):,} characters). "
                f"Maximum is {_MAX_CONTENT_CHARS:,} characters."
            )
            return

        self._set_loading(True)
        self._hide_error()

        domain = self._domain_combo.currentData()
        hook_key = None
        if domain == "lang":
            hook_key = self._lang_combo.currentData()
        self.max_cards_requested = self._max_cards_spin.value()
        options = {
            "max_cards": self.max_cards_requested,
            "card_style": self._style_combo.currentData(),
            "difficulty": self._difficulty_combo.currentData(),
        }

        add_tts = bool(self._tts_cb.isChecked())
        add_images = bool(self._images_cb.isChecked())
        self._assets_requested = add_tts or add_images

        # Derive TTS language from hook_key for lang domain
        tts_language = "en"
        if domain == "lang" and hook_key:
            tts_language = _HOOK_TO_TTS.get(hook_key, "en")

        # Content type
        content_type = str(
            self._content_type_combo.currentData() or "text"
        )

        # Source/output language (only for non-lang domains)
        source_language: Optional[str] = None
        output_language: Optional[str] = None
        if domain != "lang":
            sl = self._source_lang_edit.text().strip()
            ol = self._output_lang_edit.text().strip()
            if sl:
                source_language = sl
            if ol:
                output_language = ol

        # Read guidance (skip in directive mode)
        user_guidance: Optional[str] = None
        if content_type != "prompt":
            raw_guidance = self._guidance_input.toPlainText().strip()
            if raw_guidance:
                user_guidance = raw_guidance[:500]

        # Read existing card fronts from selected dedup deck
        existing_card_fronts: Optional[List[str]] = None
        dedup_deck_id = self._dedup_deck_combo.currentData()
        if dedup_deck_id is not None:
            existing_card_fronts = self._read_deck_fronts(dedup_deck_id)
            self.selected_deck_id = dedup_deck_id

            # Check if deck needs indexing for semantic dedup
            if not self._indexing_in_progress:
                try:
                    if _mw is not None and _mw.col is not None:
                        deck_obj = _mw.col.decks.get(dedup_deck_id)
                        if deck_obj is not None:
                            deck_name_str: str = deck_obj["name"]
                            nids = _mw.col.find_notes(
                                f'"deck:{deck_name_str}"'
                            )
                            note_count = len(nids)
                        else:
                            note_count = 0
                    else:
                        note_count = 0
                except Exception:
                    note_count = 0

                if note_count > 0 and self._config.needs_reindex(
                    dedup_deck_id, note_count
                ):
                    reply = QMessageBox.question(
                        self,
                        "Index Deck for Deduplication",
                        f"This deck has {note_count:,} cards. "
                        "Indexing enables better duplicate detection "
                        "across all cards.\n\n"
                        "Index now? (This may take a minute for "
                        "large decks.)",
                        QMessageBox.StandardButton.Yes
                        | QMessageBox.StandardButton.No,
                    )
                    if reply == QMessageBox.StandardButton.Yes:
                        self._start_indexing(
                            dedup_deck_id, domain, note_count
                        )
                        return
                    # User declined — fall through with SP1 (200 fronts)

        # Persist checkbox state and content type
        self._config.set_generate_add_tts(add_tts)
        self._config.set_generate_add_images(add_images)
        self._config.set_default_content_type(content_type)

        # Use mutable holder so lambda captures worker reference
        holder: List[Optional[ApiWorker]] = [None]

        def _interruptable_generate(
            c: FlashcardApiClient,
            ct: str,
            d: str,
            o: Dict[str, Any],
            hk: Optional[str],
            at: bool,
            ai: bool,
            tl: str,
            ctype: str,
            sl_arg: Optional[str],
            ol_arg: Optional[str],
        ) -> GenerateWithAssetsResult:
            w = holder[0]
            cb = w.is_interrupted if w else None
            return generate_with_assets(
                c, ct, d, o, hk, at, ai, tl, is_interrupted=cb,
                content_type=ctype,
                source_language=sl_arg,
                output_language=ol_arg,
                user_guidance=user_guidance,
                existing_card_fronts=existing_card_fronts,
            )

        self._worker = ApiWorker(
            _interruptable_generate,
            self._client,
            content,
            domain,
            options,
            hook_key,
            add_tts,
            add_images,
            tts_language,
            content_type,
            source_language,
            output_language,
            parent=self,
        )
        holder[0] = self._worker
        self._worker.success.connect(self._handle_success)
        self._worker.error.connect(self._handle_error)
        self._worker.start()

    def _handle_success(self, result: object) -> None:
        """Called on main thread after successful generation."""
        if not self.isVisible():
            return

        self.result = result  # type: ignore[assignment]
        self.accept()

    def _handle_error(self, error: object) -> None:
        """Called on main thread after failed generation."""
        if not self.isVisible():
            return

        self._set_loading(False)
        exc: Exception = error  # type: ignore[assignment]
        message = format_api_error(
            exc, "generating cards",
            web_app_url=self._config.get_web_app_url(),
        )
        self._show_error(message)
        if not isinstance(exc, (ApiError, NetworkError,
                                AuthenticationError)):
            logger.error("Generate error: %s", exc)

    # ------------------------------------------------------------------
    # Usage fetch (non-blocking, informational)
    # ------------------------------------------------------------------

    def _fetch_usage(self) -> None:
        """Fire a background request to show usage on dialog open."""
        self._usage_worker = ApiWorker(
            fetch_current_usage,
            self._client,
            parent=self,
        )
        self._usage_worker.success.connect(self._handle_usage_success)
        self._usage_worker.error.connect(self._handle_usage_error)
        self._usage_worker.start()

    def _handle_usage_success(self, result: object) -> None:
        if not self.isVisible():
            return
        summary: UsageSummary = result  # type: ignore[assignment]
        tier = summary.tier.capitalize()
        remaining = summary.usage.cards_remaining
        limit = summary.usage.cards_limit
        self._usage_label.setText(
            f"{tier}: {remaining}/{limit} remaining"
        )
        self._usage_label.show()

    def _handle_usage_error(self, error: object) -> None:
        # Non-blocking — just hide the label on failure
        self._usage_label.hide()

    # ------------------------------------------------------------------
    # Deck indexing
    # ------------------------------------------------------------------

    def _start_indexing(
        self, deck_id: int, domain: str, note_count: int
    ) -> None:
        """Start deck indexing with progress dialog."""
        self._indexing_in_progress = True
        self._set_loading(True)
        self._generate_button.setText("Indexing deck...")

        self._index_progress_dialog = QProgressDialog(
            "Preparing to index...", "Cancel", 0, note_count, self
        )
        self._index_progress_dialog.setWindowTitle("Indexing Deck")
        self._index_progress_dialog.setMinimumDuration(0)
        self._index_progress_dialog.setValue(0)
        qconnect(
            self._index_progress_dialog.canceled,
            self._cancel_indexing,
        )

        self._indexer = DeckIndexer(
            self._config,
            self._client,
            deck_id,
            domain,
            parent=self,
        )
        self._indexer.progress.connect(self._on_index_progress)
        self._indexer.finished.connect(self._on_index_finished)
        self._indexer.error.connect(self._on_index_error)
        self._indexer.start()

    def _cancel_indexing(self) -> None:
        """Cancel indexing in progress."""
        if self._indexer is not None:
            self._indexer.cancel()

    def _on_index_progress(self, progress: object) -> None:
        """Update progress dialog during indexing."""
        p: DeckIndexProgress = progress  # type: ignore[assignment]
        if self._index_progress_dialog is not None:
            self._index_progress_dialog.setLabelText(p.message)
            self._index_progress_dialog.setValue(p.current)
            if p.phase == "indexing":
                self._index_progress_dialog.setMaximum(p.total)

    def _on_index_finished(self, result: object) -> None:
        """Handle indexing completion — re-enter generate."""
        r: DeckIndexResult = result  # type: ignore[assignment]
        self._indexing_in_progress = False
        self._indexer = None

        if self._index_progress_dialog is not None:
            self._index_progress_dialog.close()
            self._index_progress_dialog = None

        self._set_loading(False)

        if r.errors and "Cancelled" in r.errors[0]:
            logger.info("Deck indexing cancelled by user")
            return

        logger.info(
            "Deck indexing complete: %d indexed, %d failed, "
            "%d stale deleted",
            r.total_indexed, r.total_failed, r.stale_deleted,
        )

        # Re-enter generate flow (needs_reindex now returns False)
        self._on_generate_clicked()

    def _on_index_error(self, err: object) -> None:
        """Handle indexing error — fall back to SP1."""
        exc: Exception = err  # type: ignore[assignment]
        self._indexing_in_progress = False
        self._indexer = None

        if self._index_progress_dialog is not None:
            self._index_progress_dialog.close()
            self._index_progress_dialog = None

        self._set_loading(False)
        logger.error("Deck indexing failed: %s", exc)
        self._show_error(
            "Deck indexing failed. Generating with basic "
            "duplicate detection instead."
        )
        # Fall back: proceed with SP1 approach
        self._on_generate_clicked()

    # ------------------------------------------------------------------
    # Cancel-while-worker guard
    # ------------------------------------------------------------------

    def reject(self) -> None:
        """Override reject to disconnect worker signals before closing."""
        if self._indexer is not None:
            self._indexer.cancel()
            self._indexer = None
        if self._index_progress_dialog is not None:
            self._index_progress_dialog.close()
            self._index_progress_dialog = None
        self._indexing_in_progress = False
        detach_worker(self, self._worker)
        self._worker = None
        super().reject()

    def accept(self) -> None:
        """Override accept to detach worker before closing."""
        detach_worker(self, self._worker)
        self._worker = None
        super().accept()

    # ------------------------------------------------------------------
    # UI helpers
    # ------------------------------------------------------------------

    def _set_loading(self, loading: bool) -> None:
        self._content_input.setEnabled(not loading)
        self._content_type_combo.setEnabled(not loading)
        self._domain_combo.setEnabled(not loading)
        self._lang_combo.setEnabled(not loading)
        self._source_lang_edit.setEnabled(not loading)
        self._output_lang_edit.setEnabled(not loading)
        self._style_combo.setEnabled(not loading)
        self._difficulty_combo.setEnabled(not loading)
        self._max_cards_spin.setEnabled(not loading)
        self._tts_cb.setEnabled(not loading)
        self._images_cb.setEnabled(not loading)
        self._guidance_input.setEnabled(not loading)
        self._dedup_deck_combo.setEnabled(not loading)
        self._generate_button.setEnabled(not loading)
        self._cancel_button.setEnabled(True)
        if loading:
            if self._assets_requested:
                self._generate_button.setText("Generating & enriching...")
            else:
                self._generate_button.setText("Generating...")
        else:
            self._generate_button.setText("Generate")

    def _show_error(self, message: str) -> None:
        self._error_label.setText(message)
        self._error_label.show()

    def _hide_error(self) -> None:
        self._error_label.hide()
