"""
Tests for CSS stylesheet injection and config additions.

No Anki runtime needed — uses string-level functions and
AddonConfig.create_test_config().
"""

from src.styles.stylesheet import (
    FC_STYLESHEET,
    STYLESHEET_MARKER,
    STYLESHEET_END_MARKER,
    get_stylesheet_version,
    inject_stylesheet,
    is_stylesheet_injected,
    remove_stylesheet,
)
from src.utils.config import AddonConfig


# ===================================================================
# TestStylesheet — core string functions
# ===================================================================


class TestStylesheet:
    """Tests for FC_STYLESHEET constant and string functions."""

    def test_stylesheet_not_empty(self) -> None:
        """FC_STYLESHEET is a non-empty string."""
        assert isinstance(FC_STYLESHEET, str)
        assert len(FC_STYLESHEET) > 0

    def test_stylesheet_has_version_marker(self) -> None:
        """FC_STYLESHEET contains the version marker."""
        assert "FC-STYLES-v1" in FC_STYLESHEET

    def test_stylesheet_has_all_core_classes(self) -> None:
        """FC_STYLESHEET contains all 18 fc-* selectors."""
        expected = [
            ".fc-front", ".fc-back", ".fc-word", ".fc-reading",
            ".fc-cloze", ".fc-section", ".fc-heading", ".fc-content",
            ".fc-example", ".fc-jp", ".fc-en", ".fc-code",
            ".fc-formula", ".fc-source", ".fc-meta", ".fc-tag",
            ".fc-register",
        ]
        for selector in expected:
            assert selector in FC_STYLESHEET, (
                f"Missing selector: {selector}"
            )

    def test_stylesheet_has_night_mode(self) -> None:
        """FC_STYLESHEET has both .nightMode and .night_mode."""
        assert ".nightMode" in FC_STYLESHEET
        assert ".night_mode" in FC_STYLESHEET

    def test_stylesheet_has_markers(self) -> None:
        """FC_STYLESHEET starts with marker and ends with end marker."""
        assert FC_STYLESHEET.startswith(STYLESHEET_MARKER)
        assert FC_STYLESHEET.endswith(STYLESHEET_END_MARKER)

    def test_get_stylesheet_version(self) -> None:
        """get_stylesheet_version() returns '1'."""
        assert get_stylesheet_version() == "1"


# ===================================================================
# TestInjectRemove — inject/remove functions
# ===================================================================


class TestInjectRemove:
    """Tests for inject_stylesheet and remove_stylesheet."""

    def test_is_stylesheet_injected_false(self) -> None:
        """is_stylesheet_injected returns False for plain CSS."""
        assert is_stylesheet_injected(".card { }") is False

    def test_is_stylesheet_injected_true(self) -> None:
        """is_stylesheet_injected returns True when marker present."""
        css = ".card { }\n" + STYLESHEET_MARKER
        assert is_stylesheet_injected(css) is True

    def test_inject_stylesheet_adds_to_template(self) -> None:
        """inject_stylesheet adds FC_STYLESHEET to CSS string."""
        original = ".card { color: black; }"
        result = inject_stylesheet(original)
        assert original in result
        assert FC_STYLESHEET in result

    def test_inject_stylesheet_idempotent(self) -> None:
        """Injecting twice produces the same result as once."""
        original = ".card { color: black; }"
        once = inject_stylesheet(original)
        twice = inject_stylesheet(once)
        assert once == twice

    def test_inject_stylesheet_preserves_existing(self) -> None:
        """Original CSS is preserved after injection."""
        original = ".card { font-size: 20px; }\n.note { margin: 5px; }"
        result = inject_stylesheet(original)
        assert original.rstrip() in result

    def test_remove_stylesheet(self) -> None:
        """remove_stylesheet strips FC content, keeps surrounding CSS."""
        original = ".card { color: black; }"
        injected = inject_stylesheet(original)
        removed = remove_stylesheet(injected)
        assert STYLESHEET_MARKER not in removed
        assert STYLESHEET_END_MARKER not in removed
        assert ".card { color: black; }" in removed

    def test_inject_remove_roundtrip(self) -> None:
        """inject then remove produces the original CSS exactly."""
        original = ".card { color: black; }"
        result = remove_stylesheet(inject_stylesheet(original))
        assert result == original

    def test_remove_then_reinject(self) -> None:
        """inject -> remove -> inject produces same as single inject."""
        original = ".card { color: black; }"
        once = inject_stylesheet(original)
        roundtrip = inject_stylesheet(
            remove_stylesheet(once)
        )
        assert roundtrip == once

    def test_remove_noop_when_not_present(self) -> None:
        """remove_stylesheet returns unchanged if no marker present."""
        original = ".card { color: black; }"
        assert remove_stylesheet(original) == original

    def test_inject_empty_css(self) -> None:
        """inject_stylesheet works on empty string."""
        result = inject_stylesheet("")
        assert FC_STYLESHEET in result

    def test_inject_remove_roundtrip_empty(self) -> None:
        """inject then remove on empty string produces empty string."""
        result = remove_stylesheet(inject_stylesheet(""))
        assert result == ""


# ===================================================================
# TestStylesConfig — config getters/setters
# ===================================================================


class TestStylesConfig:
    """Tests for styled_note_types and auto_prompt_styles config."""

    def test_config_styled_note_types_default(self) -> None:
        """get_styled_note_types() returns [] by default."""
        config = AddonConfig.create_test_config()
        assert config.get_styled_note_types() == []

    def test_config_auto_prompt_styles_default(self) -> None:
        """get_auto_prompt_styles() returns True by default."""
        config = AddonConfig.create_test_config()
        assert config.get_auto_prompt_styles() is True

    def test_config_add_styled_note_type(self) -> None:
        """add_styled_note_type appends name, no duplicates."""
        config = AddonConfig.create_test_config()
        config.add_styled_note_type("Basic")
        config.add_styled_note_type("Basic")
        config.add_styled_note_type("Cloze")
        result = config.get_styled_note_types()
        assert result == ["Basic", "Cloze"]

    def test_config_set_styled_note_types(self) -> None:
        """Full list set/get round-trip works."""
        config = AddonConfig.create_test_config()
        config.set_styled_note_types(["Basic", "Cloze", "Custom"])
        assert config.get_styled_note_types() == [
            "Basic", "Cloze", "Custom"
        ]

    def test_config_set_auto_prompt_styles(self) -> None:
        """set_auto_prompt_styles persists the value."""
        config = AddonConfig.create_test_config()
        config.set_auto_prompt_styles(False)
        assert config.get_auto_prompt_styles() is False
