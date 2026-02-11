"""
Settings dialog for the Flashcard Tools add-on.

Allows users to configure generation defaults, enhancement defaults,
and API settings. Accessible from the Flashcard Tools menu.
"""

from typing import Dict, Optional

from aqt.qt import (
    QCheckBox,
    QComboBox,
    QDialog,
    QGroupBox,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QPushButton,
    QSpinBox,
    QVBoxLayout,
    QWidget,
)
from aqt.utils import qconnect

from ...utils.config import AddonConfig


# Shared option lists — must match generate.py and enhance.py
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


class SettingsDialog(QDialog):
    """Settings dialog for configuring add-on defaults."""

    MIN_WIDTH = 450
    MIN_HEIGHT = 500

    def __init__(
        self,
        config: AddonConfig,
        parent: Optional[QWidget] = None,
    ) -> None:
        super().__init__(parent)
        self._config = config

        self.setWindowTitle("Flashcard Tools - Settings")
        self.setMinimumWidth(self.MIN_WIDTH)
        self.setMinimumHeight(self.MIN_HEIGHT)
        self.setModal(True)

        self._setup_ui()
        self._load_from_config()
        self._connect_signals()

    def _setup_ui(self) -> None:
        layout = QVBoxLayout()
        self.setLayout(layout)

        # --- Generation Defaults ---
        gen_group = QGroupBox("Generation Defaults")
        gen_layout = QVBoxLayout()
        gen_group.setLayout(gen_layout)

        # Domain
        row = QHBoxLayout()
        row.addWidget(QLabel("Default domain:"))
        self._domain_combo = QComboBox()
        for display, value in _DOMAINS:
            self._domain_combo.addItem(display, value)
        row.addWidget(self._domain_combo)
        gen_layout.addLayout(row)

        # Card style
        row = QHBoxLayout()
        row.addWidget(QLabel("Card style:"))
        self._style_combo = QComboBox()
        for display, value in _CARD_STYLES:
            self._style_combo.addItem(display, value)
        row.addWidget(self._style_combo)
        gen_layout.addLayout(row)

        # Difficulty
        row = QHBoxLayout()
        row.addWidget(QLabel("Difficulty:"))
        self._difficulty_combo = QComboBox()
        for display, value in _DIFFICULTIES:
            self._difficulty_combo.addItem(display, value)
        row.addWidget(self._difficulty_combo)
        gen_layout.addLayout(row)

        # Max cards
        row = QHBoxLayout()
        row.addWidget(QLabel("Max cards:"))
        self._max_cards_spin = QSpinBox()
        self._max_cards_spin.setRange(1, 50)
        row.addWidget(self._max_cards_spin)
        gen_layout.addLayout(row)

        layout.addWidget(gen_group)

        # --- Enhancement Defaults ---
        enh_group = QGroupBox("Enhancement Defaults")
        enh_layout = QVBoxLayout()
        enh_group.setLayout(enh_layout)

        self._context_cb = QCheckBox("Add context and mnemonics")
        enh_layout.addWidget(self._context_cb)

        self._tags_cb = QCheckBox("Smart tagging")
        enh_layout.addWidget(self._tags_cb)

        self._formatting_cb = QCheckBox("Fix formatting")
        enh_layout.addWidget(self._formatting_cb)

        self._tts_cb = QCheckBox("Add TTS audio")
        enh_layout.addWidget(self._tts_cb)

        self._images_cb = QCheckBox("Add images")
        enh_layout.addWidget(self._images_cb)

        # Batch size
        row = QHBoxLayout()
        row.addWidget(QLabel("Enhance batch size:"))
        self._batch_spin = QSpinBox()
        self._batch_spin.setRange(1, 50)
        row.addWidget(self._batch_spin)
        enh_layout.addLayout(row)

        layout.addWidget(enh_group)

        # --- API ---
        api_group = QGroupBox("API")
        api_layout = QVBoxLayout()
        api_group.setLayout(api_layout)

        row = QHBoxLayout()
        row.addWidget(QLabel("API URL:"))
        self._api_url_edit = QLineEdit()
        row.addWidget(self._api_url_edit)
        api_layout.addLayout(row)

        self._auth_label = QLabel("")
        self._auth_label.setStyleSheet("color: #555;")
        api_layout.addWidget(self._auth_label)

        layout.addWidget(api_group)

        layout.addStretch()

        # --- Buttons ---
        button_layout = QHBoxLayout()
        self._restore_button = QPushButton("Restore Defaults")
        self._cancel_button = QPushButton("Cancel")
        self._cancel_button.setAutoDefault(False)
        self._save_button = QPushButton("Save")
        self._save_button.setDefault(True)
        button_layout.addWidget(self._restore_button)
        button_layout.addStretch()
        button_layout.addWidget(self._cancel_button)
        button_layout.addWidget(self._save_button)
        layout.addLayout(button_layout)

    def _connect_signals(self) -> None:
        qconnect(self._save_button.clicked, self._on_save)
        qconnect(self._cancel_button.clicked, self.reject)
        qconnect(self._restore_button.clicked, self._on_restore)

    # ------------------------------------------------------------------
    # Load / Save
    # ------------------------------------------------------------------

    def _load_from_config(self) -> None:
        """Populate all widgets from current config values."""
        _set_combo_by_data(
            self._domain_combo, self._config.get_default_domain()
        )
        _set_combo_by_data(
            self._style_combo, self._config.get_default_card_style()
        )
        _set_combo_by_data(
            self._difficulty_combo, self._config.get_default_difficulty()
        )
        self._max_cards_spin.setValue(
            self._config.get_default_max_cards()
        )

        defaults = self._config.get_default_enhancements()
        self._context_cb.setChecked(
            bool(defaults.get("add_context", True))
        )
        self._tags_cb.setChecked(
            bool(defaults.get("add_tags", True))
        )
        self._formatting_cb.setChecked(
            bool(defaults.get("fix_formatting", True))
        )
        self._tts_cb.setChecked(
            bool(defaults.get("add_tts", False))
        )
        self._images_cb.setChecked(
            bool(defaults.get("add_images", False))
        )
        self._batch_spin.setValue(
            self._config.get_enhance_batch_size()
        )

        self._api_url_edit.setText(self._config.get_api_base_url())

        email = self._config.get_user_email()
        if email:
            self._auth_label.setText(f"Logged in as {email}")
        else:
            self._auth_label.setText("Not logged in")

    def _on_save(self) -> None:
        """Write all widget values to config and close."""
        self._config.set_default_domain(
            str(self._domain_combo.currentData())
        )
        self._config.set_default_card_style(
            str(self._style_combo.currentData())
        )
        self._config.set_default_difficulty(
            str(self._difficulty_combo.currentData())
        )
        self._config.set_default_max_cards(
            self._max_cards_spin.value()
        )

        self._config.set_default_enhancements(
            self._gather_enhancements()
        )
        self._config.set_enhance_batch_size(
            self._batch_spin.value()
        )

        self._config.set_api_base_url(self._api_url_edit.text())

        self.accept()

    def _on_restore(self) -> None:
        """Reset all widgets to built-in defaults."""
        defaults = self._config.get_defaults()

        _set_combo_by_data(
            self._domain_combo,
            str(defaults.get("default_domain", "general")),
        )
        _set_combo_by_data(
            self._style_combo,
            str(defaults.get("default_card_style", "mixed")),
        )
        _set_combo_by_data(
            self._difficulty_combo,
            str(defaults.get("default_difficulty", "intermediate")),
        )
        self._max_cards_spin.setValue(
            int(defaults.get("default_max_cards", 10))
        )

        enh = defaults.get("default_enhancements", {})
        enh_dict: Dict[str, bool] = (
            enh if isinstance(enh, dict) else {}
        )
        self._context_cb.setChecked(
            bool(enh_dict.get("add_context", True))
        )
        self._tags_cb.setChecked(
            bool(enh_dict.get("add_tags", True))
        )
        self._formatting_cb.setChecked(
            bool(enh_dict.get("fix_formatting", True))
        )
        self._tts_cb.setChecked(
            bool(enh_dict.get("add_tts", False))
        )
        self._images_cb.setChecked(
            bool(enh_dict.get("add_images", False))
        )
        self._batch_spin.setValue(
            int(defaults.get("enhance_batch_size", 10))
        )

        self._api_url_edit.setText(
            str(defaults.get(
                "api_base_url",
                "https://flashcard-backend-staging"
                ".luiswgordon.workers.dev",
            ))
        )

    def _gather_enhancements(self) -> Dict[str, bool]:
        return {
            "add_context": bool(self._context_cb.isChecked()),
            "add_tags": bool(self._tags_cb.isChecked()),
            "fix_formatting": bool(self._formatting_cb.isChecked()),
            "add_tts": bool(self._tts_cb.isChecked()),
            "add_images": bool(self._images_cb.isChecked()),
        }


def _set_combo_by_data(combo: QComboBox, value: str) -> None:
    """Set combo box selection by data value."""
    idx = combo.findData(value)
    if idx >= 0:
        combo.setCurrentIndex(idx)
