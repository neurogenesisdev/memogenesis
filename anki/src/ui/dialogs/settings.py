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
    QFormLayout,
    QFrame,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QPushButton,
    QScrollArea,
    QSpinBox,
    QVBoxLayout,
    QWidget,
)
from aqt.utils import qconnect

from ...utils.config import AddonConfig
from ..constants import (
    CARD_STYLES,
    CONTENT_TYPES,
    DIFFICULTIES,
    DOMAINS,
    LANG_HOOKS,
)
from .helpers import set_combo_by_data


class SettingsDialog(QDialog):
    """Settings dialog for configuring add-on defaults."""

    MIN_WIDTH = 450
    MIN_HEIGHT = 600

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

    @staticmethod
    def _section_header(text: str) -> QLabel:
        """Create a bold section header label."""
        label = QLabel(text)
        label.setStyleSheet(
            "font-weight: bold; font-size: 14px; padding: 2px 0;"
        )
        return label

    @staticmethod
    def _separator() -> QFrame:
        """Create a horizontal separator line."""
        line = QFrame()
        line.setFrameShape(QFrame.Shape.HLine)
        line.setFrameShadow(QFrame.Shadow.Sunken)
        return line

    def _setup_ui(self) -> None:
        layout = QVBoxLayout()
        self.setLayout(layout)

        # --- Scroll area wrapping all sections ---
        scroll = QScrollArea()
        scroll.setWidgetResizable(True)
        scroll_content = QWidget()
        scroll_layout = QVBoxLayout()
        scroll_content.setLayout(scroll_layout)

        # --- Generation Defaults ---
        scroll_layout.addWidget(self._section_header("Generation Defaults"))

        self._domain_combo = QComboBox()
        for display, value in DOMAINS:
            self._domain_combo.addItem(display, value)

        self._style_combo = QComboBox()
        for display, value in CARD_STYLES:
            self._style_combo.addItem(display, value)

        self._difficulty_combo = QComboBox()
        for display, value in DIFFICULTIES:
            self._difficulty_combo.addItem(display, value)

        self._max_cards_spin = QSpinBox()
        self._max_cards_spin.setRange(1, 50)

        self._lang_combo = QComboBox()
        for display, value in LANG_HOOKS:
            self._lang_combo.addItem(display, value)
        self._lang_label_widget = QLabel("Language:")

        self._content_type_combo = QComboBox()
        for display, value in CONTENT_TYPES:
            self._content_type_combo.addItem(display, value)

        self._source_lang_edit = QLineEdit()
        self._source_lang_edit.setPlaceholderText("auto-detect")
        self._output_lang_edit = QLineEdit()
        self._output_lang_edit.setPlaceholderText("same as source")

        gen_form = QFormLayout()
        gen_form.addRow("Default domain:", self._domain_combo)
        gen_form.addRow(self._lang_label_widget, self._lang_combo)
        gen_form.addRow("Default mode:", self._content_type_combo)
        gen_form.addRow("Card style:", self._style_combo)
        gen_form.addRow("Difficulty:", self._difficulty_combo)
        gen_form.addRow("Max cards:", self._max_cards_spin)
        gen_form.addRow("Source language:", self._source_lang_edit)
        gen_form.addRow("Output language:", self._output_lang_edit)
        scroll_layout.addLayout(gen_form)

        scroll_layout.addWidget(self._separator())

        # --- Enhancement Defaults ---
        scroll_layout.addWidget(
            self._section_header("Enhancement Defaults")
        )

        self._context_cb = QCheckBox("Add context and mnemonics")
        scroll_layout.addWidget(self._context_cb)

        self._tags_cb = QCheckBox("Smart tagging")
        scroll_layout.addWidget(self._tags_cb)

        self._formatting_cb = QCheckBox("Fix formatting")
        scroll_layout.addWidget(self._formatting_cb)

        self._tts_cb = QCheckBox("Add TTS audio")
        scroll_layout.addWidget(self._tts_cb)

        self._images_cb = QCheckBox("Add images")
        scroll_layout.addWidget(self._images_cb)

        self._batch_spin = QSpinBox()
        self._batch_spin.setRange(1, 50)

        enh_form = QFormLayout()
        enh_form.addRow("Enhance batch size:", self._batch_spin)
        scroll_layout.addLayout(enh_form)

        scroll_layout.addWidget(self._separator())

        # --- API ---
        scroll_layout.addWidget(self._section_header("API"))

        self._api_url_edit = QLineEdit()

        api_form = QFormLayout()
        api_form.addRow("API URL:", self._api_url_edit)
        scroll_layout.addLayout(api_form)

        self._auth_label = QLabel("")
        self._auth_label.setStyleSheet("color: #555;")
        scroll_layout.addWidget(self._auth_label)

        scroll_layout.addStretch()
        scroll.setWidget(scroll_content)
        layout.addWidget(scroll)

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
        qconnect(
            self._domain_combo.currentIndexChanged,
            self._update_lang_visibility,
        )

    def _update_lang_visibility(self) -> None:
        is_lang = self._domain_combo.currentData() == "lang"
        self._lang_label_widget.setVisible(is_lang)
        self._lang_combo.setVisible(is_lang)

    # ------------------------------------------------------------------
    # Load / Save
    # ------------------------------------------------------------------

    def _load_from_config(self) -> None:
        """Populate all widgets from current config values."""
        set_combo_by_data(
            self._domain_combo, self._config.get_default_domain()
        )
        set_combo_by_data(
            self._lang_combo, self._config.get_default_lang_hook()
        )
        self._update_lang_visibility()
        set_combo_by_data(
            self._content_type_combo,
            self._config.get_default_content_type(),
        )
        set_combo_by_data(
            self._style_combo, self._config.get_default_card_style()
        )
        set_combo_by_data(
            self._difficulty_combo, self._config.get_default_difficulty()
        )
        self._max_cards_spin.setValue(
            self._config.get_default_max_cards()
        )
        self._source_lang_edit.setText(
            self._config.get_default_source_language()
        )
        self._output_lang_edit.setText(
            self._config.get_default_output_language()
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
        # Clear previous validation styles
        self._source_lang_edit.setStyleSheet("")
        self._source_lang_edit.setToolTip("")
        self._output_lang_edit.setStyleSheet("")
        self._output_lang_edit.setToolTip("")

        # Validate BCP-47 language fields before saving
        _bad_lang_style = "border: 1px solid red;"
        _bad_lang_tip = (
            "Enter a valid BCP-47 tag (e.g. en, zh-Hant) "
            "or leave empty."
        )
        has_error = False

        source_ok = self._config.set_default_source_language(
            self._source_lang_edit.text()
        )
        if not source_ok:
            self._source_lang_edit.setStyleSheet(_bad_lang_style)
            self._source_lang_edit.setToolTip(_bad_lang_tip)
            has_error = True

        output_ok = self._config.set_default_output_language(
            self._output_lang_edit.text()
        )
        if not output_ok:
            self._output_lang_edit.setStyleSheet(_bad_lang_style)
            self._output_lang_edit.setToolTip(_bad_lang_tip)
            has_error = True

        if has_error:
            return

        self._config.set_default_domain(
            str(self._domain_combo.currentData())
        )
        self._config.set_default_lang_hook(
            str(self._lang_combo.currentData())
        )
        self._config.set_default_content_type(
            str(self._content_type_combo.currentData())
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

        set_combo_by_data(
            self._domain_combo,
            str(defaults.get("default_domain", "general")),
        )
        set_combo_by_data(
            self._lang_combo,
            str(defaults.get("default_lang_hook", "ja")),
        )
        self._update_lang_visibility()
        set_combo_by_data(
            self._content_type_combo,
            str(defaults.get("default_content_type", "text")),
        )
        set_combo_by_data(
            self._style_combo,
            str(defaults.get("default_card_style", "mixed")),
        )
        set_combo_by_data(
            self._difficulty_combo,
            str(defaults.get("default_difficulty", "intermediate")),
        )
        self._max_cards_spin.setValue(
            int(defaults.get("default_max_cards", 10))
        )
        self._source_lang_edit.setText(
            str(defaults.get("default_source_language", ""))
        )
        self._output_lang_edit.setText(
            str(defaults.get("default_output_language", ""))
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
