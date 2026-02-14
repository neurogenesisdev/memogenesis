"""
Card generation dialog for the Flashcard Tools add-on.

Modal dialog where users paste content and select generation options.
Uses ApiWorker to call the backend on a background thread.
"""

from typing import Optional

from aqt.qt import (
    QCheckBox,
    QComboBox,
    QDialog,
    QHBoxLayout,
    QLabel,
    QPlainTextEdit,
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
from ...api.worker import ApiWorker
from ...utils.config import AddonConfig
from ...utils.logging import logger


# Domain options: (display name, API value)
_DOMAINS = [
    ("Language Learning", "lang"),
    ("General Knowledge", "general"),
    ("Medical / Health", "med"),
    ("Mathematics", "stem-m"),
    ("Programming / CS", "stem-cs"),
    ("Finance / Business", "fin"),
    ("Legal", "law"),
    ("Arts / Humanities", "arts"),
    ("Skills / Hobbies", "skill"),
    ("Memory Techniques", "mem"),
]

_CARD_STYLES = [
    ("Basic", "basic"),
    ("Cloze", "cloze"),
    ("Mixed", "mixed"),
]

_DIFFICULTIES = [
    ("Beginner", "beginner"),
    ("Intermediate", "intermediate"),
    ("Advanced", "advanced"),
]

_LANG_HOOKS = [
    ("Japanese \u2192 English", "ja"),
    ("Other Language (CEFR)", "default"),
]

_MAX_CONTENT_CHARS = 100_000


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
        self.result: Optional[GenerateWithAssetsResult] = None
        self._assets_requested = False

        self.setWindowTitle("Flashcard Tools - Generate Cards")
        self.setMinimumWidth(self.MIN_WIDTH)
        self.setMinimumHeight(self.MIN_HEIGHT)
        self.setModal(True)

        self._setup_ui()
        self._connect_signals()

    def _setup_ui(self) -> None:
        layout = QVBoxLayout()
        self.setLayout(layout)

        # Title
        title = QLabel("Generate Flashcards")
        title.setStyleSheet("font-size: 16px; font-weight: bold;")
        title.setAlignment(Qt.AlignmentFlag.AlignCenter)
        layout.addWidget(title)

        layout.addSpacing(10)

        # Content input
        content_label = QLabel("Content:")
        layout.addWidget(content_label)
        self._content_input = QPlainTextEdit()
        self._content_input.setPlaceholderText(
            "Paste your study content here..."
        )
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
        for display, value in _DOMAINS:
            self._domain_combo.addItem(display, value)
        self._set_combo_by_data(
            self._domain_combo, self._config.get_default_domain()
        )
        domain_layout.addWidget(self._domain_combo)
        layout.addLayout(domain_layout)

        # Language selector (visible only when domain = "lang")
        self._lang_label = QLabel("Language:")
        self._lang_combo = QComboBox()
        for display, value in _LANG_HOOKS:
            self._lang_combo.addItem(display, value)
        self._set_combo_by_data(
            self._lang_combo, self._config.get_default_lang_hook()
        )
        lang_layout = QHBoxLayout()
        lang_layout.addWidget(self._lang_label)
        lang_layout.addWidget(self._lang_combo)
        layout.addLayout(lang_layout)
        self._update_lang_visibility()

        # Card style selector
        style_layout = QHBoxLayout()
        style_layout.addWidget(QLabel("Card Style:"))
        self._style_combo = QComboBox()
        for display, value in _CARD_STYLES:
            self._style_combo.addItem(display, value)
        self._set_combo_by_data(
            self._style_combo, self._config.get_default_card_style()
        )
        style_layout.addWidget(self._style_combo)
        layout.addLayout(style_layout)

        # Difficulty selector
        diff_layout = QHBoxLayout()
        diff_layout.addWidget(QLabel("Difficulty:"))
        self._difficulty_combo = QComboBox()
        for display, value in _DIFFICULTIES:
            self._difficulty_combo.addItem(display, value)
        self._set_combo_by_data(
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

    def _update_lang_visibility(self) -> None:
        is_lang = self._domain_combo.currentData() == "lang"
        self._lang_label.setVisible(is_lang)
        self._lang_combo.setVisible(is_lang)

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
        options = {
            "max_cards": self._max_cards_spin.value(),
            "card_style": self._style_combo.currentData(),
            "difficulty": self._difficulty_combo.currentData(),
        }

        add_tts = bool(self._tts_cb.isChecked())
        add_images = bool(self._images_cb.isChecked())
        self._assets_requested = add_tts or add_images

        # Derive TTS language from hook_key for lang domain
        tts_language = "en"
        if domain == "lang" and hook_key == "ja":
            tts_language = "ja"

        # Persist checkbox state
        self._config.set_generate_add_tts(add_tts)
        self._config.set_generate_add_images(add_images)

        self._worker = ApiWorker(
            generate_with_assets,
            self._client,
            content,
            domain,
            options,
            hook_key,
            add_tts,
            add_images,
            tts_language,
            parent=self,
        )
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

        if isinstance(exc, AuthenticationError):
            self._show_error(
                "Authentication failed. Please log in again."
            )
        elif isinstance(exc, NetworkError):
            msg = str(exc)
            if "timed out" in msg:
                self._show_error(
                    "Request timed out. The server may be busy.\n"
                    "Please try again with less content or fewer cards."
                )
            else:
                self._show_error(
                    "Could not connect to server.\n"
                    "Please check your internet connection."
                )
        elif isinstance(exc, ApiError):
            request_id = getattr(exc, "request_id", "")
            status = getattr(exc, "status_code", 0)
            if status == 402:
                self._show_error(
                    "Free tier limit reached. "
                    "Please upgrade to continue generating cards."
                )
            elif status >= 500:
                self._show_error(
                    "Server error. Please try again later."
                    + (f"\n(Reference: {request_id})"
                       if request_id else "")
                )
            else:
                self._show_error(f"Error: {exc}")
        else:
            self._show_error(f"An unexpected error occurred: {exc}")
            logger.error("Generate error: %s", exc)

    # ------------------------------------------------------------------
    # Cancel-while-worker guard
    # ------------------------------------------------------------------

    def reject(self) -> None:
        """Override reject to disconnect worker signals before closing."""
        self._detach_worker()
        super().reject()

    def accept(self) -> None:
        """Override accept to detach worker before closing."""
        self._detach_worker()
        super().accept()

    def _detach_worker(self) -> None:
        """Detach a running worker to prevent crash on destruction."""
        if self._worker is None:
            return
        try:
            self._worker.success.disconnect()
            self._worker.error.disconnect()
        except (TypeError, RuntimeError):
            pass
        if self._worker.isRunning():
            # Re-parent to mw so the thread outlives this dialog,
            # then auto-delete once the thread finishes.
            self._worker.finished.connect(self._worker.deleteLater)
            self._worker.setParent(self.parent())
        self._worker = None

    # ------------------------------------------------------------------
    # UI helpers
    # ------------------------------------------------------------------

    def _set_loading(self, loading: bool) -> None:
        self._content_input.setEnabled(not loading)
        self._domain_combo.setEnabled(not loading)
        self._lang_combo.setEnabled(not loading)
        self._style_combo.setEnabled(not loading)
        self._difficulty_combo.setEnabled(not loading)
        self._max_cards_spin.setEnabled(not loading)
        self._tts_cb.setEnabled(not loading)
        self._images_cb.setEnabled(not loading)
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

    @staticmethod
    def _set_combo_by_data(combo: QComboBox, value: str) -> None:
        """Set combo box selection by data value."""
        idx = combo.findData(value)
        if idx >= 0:
            combo.setCurrentIndex(idx)
