"""
Card styles dialog for the Flashcard Tools add-on.

Allows users to select which note types receive FC card styles.
"""

from typing import Any, Dict, List, Optional

from aqt.qt import (
    QCheckBox,
    QDialog,
    QHBoxLayout,
    QLabel,
    QPlainTextEdit,
    QPushButton,
    QScrollArea,
    QVBoxLayout,
    QWidget,
)
from aqt.utils import qconnect, tooltip

from ...styles.stylesheet import (
    FC_STYLESHEET,
    inject_into_notetype,
    is_stylesheet_injected,
    remove_from_notetype,
)
from ...utils.config import AddonConfig
from ...utils.logging import logger


class StylesDialog(QDialog):
    """Modal dialog for managing FC card styles on note types."""

    MIN_WIDTH = 420
    MIN_HEIGHT = 300

    def __init__(
        self,
        config: AddonConfig,
        mw_ref: Any,
        parent: Optional[QWidget] = None,
    ) -> None:
        super().__init__(parent)
        self._config = config
        self._mw = mw_ref
        self._checkboxes: Dict[str, QCheckBox] = {}
        self._initial_state: Dict[str, bool] = {}

        self.setWindowTitle("Install Card Styles")
        self.setMinimumWidth(self.MIN_WIDTH)
        self.setMinimumHeight(self.MIN_HEIGHT)
        self.setModal(True)

        self.setStyleSheet("""
            QCheckBox {
                font-size: 13px;
                spacing: 8px;
                padding: 4px 0;
                min-height: 24px;
            }
            QCheckBox::indicator {
                width: 16px;
                height: 16px;
            }
        """)

        self._setup_ui()
        self._connect_signals()

    def _setup_ui(self) -> None:
        layout = QVBoxLayout()
        self.setLayout(layout)

        header = QLabel("Select note types to style:")
        header.setStyleSheet("font-weight: bold;")
        layout.addWidget(header)

        # Note type checkboxes in a scroll area
        scroll = QScrollArea()
        scroll.setWidgetResizable(True)
        scroll_content = QWidget()
        self._checkboxes_layout = QVBoxLayout()
        self._checkboxes_layout.addStretch()
        scroll_content.setLayout(self._checkboxes_layout)
        scroll.setWidget(scroll_content)
        self._populate_notetypes()
        layout.addWidget(scroll)

        # Buttons
        button_layout = QHBoxLayout()

        self._preview_btn = QPushButton("Preview CSS")
        self._preview_btn.setAutoDefault(False)
        button_layout.addWidget(self._preview_btn)

        button_layout.addStretch()

        self._cancel_btn = QPushButton("Cancel")
        self._cancel_btn.setAutoDefault(False)
        button_layout.addWidget(self._cancel_btn)

        self._apply_btn = QPushButton("Apply")
        self._apply_btn.setDefault(True)
        button_layout.addWidget(self._apply_btn)

        layout.addLayout(button_layout)

    def _connect_signals(self) -> None:
        qconnect(self._apply_btn.clicked, self._on_apply)
        qconnect(self._cancel_btn.clicked, self.reject)
        qconnect(self._preview_btn.clicked, self._on_preview)

    def _populate_notetypes(self) -> None:
        """Populate checkboxes from Anki's note types."""
        try:
            col = self._mw.col
            models = col.models.all()
            for model in sorted(models, key=lambda m: m["name"]):
                name = model["name"]
                has_styles = is_stylesheet_injected(model["css"])
                self._initial_state[name] = has_styles

                cb = QCheckBox(name)
                cb.setChecked(has_styles)
                if has_styles:
                    cb.setText(f"{name}  [styled]")
                self._checkboxes[name] = cb
                self._checkboxes_layout.addWidget(cb)
        except Exception as exc:
            logger.error("Failed to load note types: %s", exc)

    def _on_apply(self) -> None:
        """Apply style changes: inject newly-checked, remove unchecked."""
        col = self._mw.col
        injected: List[str] = []
        removed: List[str] = []

        try:
            self._mw.checkpoint("Apply Card Styles")

            for name, cb in self._checkboxes.items():
                was_styled = self._initial_state.get(name, False)
                now_checked = bool(cb.isChecked())

                if now_checked and not was_styled:
                    if inject_into_notetype(col, name):
                        injected.append(name)
                        self._config.add_styled_note_type(name)
                elif not now_checked and was_styled:
                    if remove_from_notetype(col, name):
                        removed.append(name)

            # Update config to match current state
            styled = [
                n for n, cb in self._checkboxes.items()
                if bool(cb.isChecked())
            ]
            self._config.set_styled_note_types(styled)
        except Exception as exc:
            logger.error("Failed to apply styles: %s", exc)
            tooltip(
                "Failed to apply styles. Please try again.",
                parent=self.parent(),
            )
            return

        # Build feedback message
        parts: List[str] = []
        if injected:
            parts.append(f"Styled: {', '.join(injected)}")
        if removed:
            parts.append(f"Removed: {', '.join(removed)}")
        if parts:
            tooltip("; ".join(parts), parent=self.parent())
            logger.info("Styles applied: %s", "; ".join(parts))
        else:
            tooltip("No changes made", parent=self.parent())

        self.accept()

    def _on_preview(self) -> None:
        """Show the FC stylesheet in a read-only text view."""
        preview = QDialog(self)
        preview.setWindowTitle("FC Stylesheet Preview")
        preview.setMinimumWidth(500)
        preview.setMinimumHeight(400)

        layout = QVBoxLayout()
        preview.setLayout(layout)

        text = QPlainTextEdit()
        text.setPlainText(FC_STYLESHEET)
        text.setReadOnly(True)
        layout.addWidget(text)

        close_btn = QPushButton("Close")
        qconnect(close_btn.clicked, preview.accept)
        layout.addWidget(close_btn)

        preview.exec()
