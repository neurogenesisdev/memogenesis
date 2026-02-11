"""
Card enhancement dialog for the Flashcard Tools add-on.

Modal dialog where users select enhancement options for existing cards.
Uses ApiWorker to call the backend on a background thread.
"""

from typing import Any, Dict, List, Optional

from aqt.qt import (
    QCheckBox,
    QComboBox,
    QDialog,
    QHBoxLayout,
    QLabel,
    QPushButton,
    QVBoxLayout,
    QWidget,
    Qt,
)
from aqt.utils import qconnect

from ...api.client import (
    ApiError,
    AuthenticationError,
    FlashcardApiClient,
    NetworkError,
)
from ...api.enhance import EnhanceResult, enhance_cards
from ...api.worker import ApiWorker
from ...enhance.processor import build_cards_payload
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


class EnhanceDialog(QDialog):
    """Modal dialog for enhancing existing cards with AI."""

    MIN_WIDTH = 400
    MIN_HEIGHT = 320

    def __init__(
        self,
        config: AddonConfig,
        client: FlashcardApiClient,
        note_ids: List[int],
        mw_ref: Any,
        parent: Optional[QWidget] = None,
    ) -> None:
        super().__init__(parent)
        self._config = config
        self._client = client
        self._note_ids = note_ids
        self._mw = mw_ref
        self._worker: Optional[ApiWorker] = None
        self.result: Optional[EnhanceResult] = None

        self.setWindowTitle("Flashcard Tools - Enhance Cards")
        self.setMinimumWidth(self.MIN_WIDTH)
        self.setMinimumHeight(self.MIN_HEIGHT)
        self.setModal(True)

        self._setup_ui()
        self._connect_signals()

    def _setup_ui(self) -> None:
        layout = QVBoxLayout()
        self.setLayout(layout)

        # Title
        title = QLabel("Enhance Cards with AI")
        title.setStyleSheet("font-size: 16px; font-weight: bold;")
        title.setAlignment(Qt.AlignmentFlag.AlignCenter)
        layout.addWidget(title)

        # Card count
        count = len(self._note_ids)
        count_label = QLabel(
            f"{count} card{'s' if count != 1 else ''} selected"
        )
        count_label.setAlignment(Qt.AlignmentFlag.AlignCenter)
        count_label.setStyleSheet("color: #555;")
        layout.addWidget(count_label)

        layout.addSpacing(10)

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

        layout.addSpacing(5)

        # Enhancement options
        options_label = QLabel("Enhancement Options:")
        options_label.setStyleSheet("font-weight: bold;")
        layout.addWidget(options_label)

        defaults = self._config.get_default_enhancements()

        self._context_cb = QCheckBox("Add context and mnemonics")
        self._context_cb.setChecked(
            bool(defaults.get("add_context", True))
        )
        layout.addWidget(self._context_cb)

        self._tags_cb = QCheckBox("Smart tagging")
        self._tags_cb.setChecked(
            bool(defaults.get("add_tags", True))
        )
        layout.addWidget(self._tags_cb)

        self._formatting_cb = QCheckBox("Fix formatting")
        self._formatting_cb.setChecked(
            bool(defaults.get("fix_formatting", True))
        )
        layout.addWidget(self._formatting_cb)

        self._tts_cb = QCheckBox("Add TTS audio")
        self._tts_cb.setChecked(
            bool(defaults.get("add_tts", False))
        )
        layout.addWidget(self._tts_cb)

        self._images_cb = QCheckBox("Add images")
        self._images_cb.setChecked(
            bool(defaults.get("add_images", False))
        )
        layout.addWidget(self._images_cb)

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
        self._enhance_button = QPushButton("Enhance")
        self._enhance_button.setDefault(True)
        self._cancel_button = QPushButton("Cancel")
        self._cancel_button.setAutoDefault(False)
        button_layout.addStretch()
        button_layout.addWidget(self._cancel_button)
        button_layout.addWidget(self._enhance_button)
        layout.addLayout(button_layout)

    def _connect_signals(self) -> None:
        qconnect(
            self._enhance_button.clicked, self._on_enhance_clicked
        )
        qconnect(self._cancel_button.clicked, self.reject)
        for cb in self._enhancement_checkboxes():
            qconnect(cb.stateChanged, self._update_enhance_button)

    # ------------------------------------------------------------------
    # Enhancement option helpers
    # ------------------------------------------------------------------

    def _enhancement_checkboxes(self) -> List[QCheckBox]:
        return [
            self._context_cb,
            self._tags_cb,
            self._formatting_cb,
            self._tts_cb,
            self._images_cb,
        ]

    def _update_enhance_button(self) -> None:
        """Enable Enhance button only when at least one option checked."""
        any_checked = any(
            bool(cb.isChecked())
            for cb in self._enhancement_checkboxes()
        )
        self._enhance_button.setEnabled(any_checked)

    def _gather_enhancements(self) -> Dict[str, bool]:
        return {
            "add_context": bool(self._context_cb.isChecked()),
            "add_tags": bool(self._tags_cb.isChecked()),
            "fix_formatting": bool(self._formatting_cb.isChecked()),
            "add_tts": bool(self._tts_cb.isChecked()),
            "add_images": bool(self._images_cb.isChecked()),
        }

    # ------------------------------------------------------------------
    # Enhance flow
    # ------------------------------------------------------------------

    def _on_enhance_clicked(self) -> None:
        """Validate options, build payload, start API call."""
        enhancements = self._gather_enhancements()

        if not any(enhancements.values()):
            self._show_error(
                "Please select at least one enhancement option."
            )
            return

        # Build card payload on main thread (reads mw.col)
        cards_payload = build_cards_payload(self._mw, self._note_ids)
        if not cards_payload:
            self._show_error("Could not read selected cards.")
            return

        self._set_loading(True)
        self._hide_error()

        domain = str(self._domain_combo.currentData())

        self._worker = ApiWorker(
            enhance_cards,
            self._client,
            cards_payload,
            enhancements,
            domain,
            parent=self,
        )
        self._worker.success.connect(self._handle_success)
        self._worker.error.connect(self._handle_error)
        self._worker.start()

    def _handle_success(self, result: object) -> None:
        """Called on main thread after successful enhancement."""
        if not self.isVisible():
            return

        self.result = result  # type: ignore[assignment]
        self.accept()

    def _handle_error(self, error: object) -> None:
        """Called on main thread after failed enhancement."""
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
                    "Try enhancing fewer cards at a time."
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
                    "Please upgrade to continue enhancing cards."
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
            logger.error("Enhance error: %s", exc)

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
            self._worker.finished.connect(self._worker.deleteLater)
            self._worker.setParent(self.parent())
        self._worker = None

    # ------------------------------------------------------------------
    # UI helpers
    # ------------------------------------------------------------------

    def _set_loading(self, loading: bool) -> None:
        self._domain_combo.setEnabled(not loading)
        for cb in self._enhancement_checkboxes():
            cb.setEnabled(not loading)
        self._enhance_button.setEnabled(not loading)
        self._cancel_button.setEnabled(True)
        if loading:
            self._enhance_button.setText("Enhancing...")
        else:
            self._enhance_button.setText("Enhance")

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
