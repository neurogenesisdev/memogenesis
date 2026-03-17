"""
Tests for config setters and settings dialog helpers.

No Anki runtime needed — uses AddonConfig.create_test_config().
"""

import time

from src.utils.config import AddonConfig


# ===================================================================
# TestConfigSetters
# ===================================================================


class TestConfigSetters:
    """Tests for AddonConfig setter methods."""

    def test_set_default_domain_valid(self) -> None:
        """Valid domain value is persisted."""
        config = AddonConfig.create_test_config()
        config.set_default_domain("lang")
        assert config.get_default_domain() == "lang"

    def test_set_default_domain_invalid(self) -> None:
        """Invalid domain value is rejected; original value kept."""
        config = AddonConfig.create_test_config()
        original = config.get_default_domain()
        config.set_default_domain("bogus")
        assert config.get_default_domain() == original

    def test_set_default_card_style_valid(self) -> None:
        """Valid card style is persisted."""
        config = AddonConfig.create_test_config()
        config.set_default_card_style("cloze")
        assert config.get_default_card_style() == "cloze"

    def test_set_default_card_style_invalid(self) -> None:
        """Invalid card style is rejected."""
        config = AddonConfig.create_test_config()
        original = config.get_default_card_style()
        config.set_default_card_style("invalid")
        assert config.get_default_card_style() == original

    def test_set_default_difficulty_valid(self) -> None:
        """Valid difficulty is persisted."""
        config = AddonConfig.create_test_config()
        config.set_default_difficulty("advanced")
        assert config.get_default_difficulty() == "advanced"

    def test_set_default_difficulty_invalid(self) -> None:
        """Invalid difficulty is rejected."""
        config = AddonConfig.create_test_config()
        original = config.get_default_difficulty()
        config.set_default_difficulty("expert")
        assert config.get_default_difficulty() == original

    def test_set_default_max_cards_in_range(self) -> None:
        """Max cards within range is persisted."""
        config = AddonConfig.create_test_config()
        config.set_default_max_cards(25)
        assert config.get_default_max_cards() == 25

    def test_set_default_max_cards_clamped_low(self) -> None:
        """Max cards below 1 is clamped to 1."""
        config = AddonConfig.create_test_config()
        config.set_default_max_cards(0)
        assert config.get_default_max_cards() == 1

    def test_set_default_max_cards_clamped_high(self) -> None:
        """Max cards above 50 is clamped to 50."""
        config = AddonConfig.create_test_config()
        config.set_default_max_cards(100)
        assert config.get_default_max_cards() == 50

    def test_set_default_enhancements(self) -> None:
        """Enhancement defaults are persisted."""
        config = AddonConfig.create_test_config()
        new_enhancements = {
            "add_context": False,
            "add_tags": True,
            "fix_formatting": False,
            "add_tts": True,
            "add_images": True,
        }
        config.set_default_enhancements(new_enhancements)
        result = config.get_default_enhancements()
        assert result["add_context"] is False
        assert result["add_tags"] is True
        assert result["fix_formatting"] is False
        assert result["add_tts"] is True
        assert result["add_images"] is True

    def test_set_enhance_batch_size_in_range(self) -> None:
        """Batch size within range is persisted."""
        config = AddonConfig.create_test_config()
        config.set_enhance_batch_size(20)
        assert config.get_enhance_batch_size() == 20

    def test_set_enhance_batch_size_clamped(self) -> None:
        """Batch size above 100 is clamped to 100."""
        config = AddonConfig.create_test_config()
        config.set_enhance_batch_size(200)
        assert config.get_enhance_batch_size() == 100

    def test_set_api_base_url(self) -> None:
        """API URL is stored with trailing slash stripped."""
        config = AddonConfig.create_test_config()
        config.set_api_base_url("https://example.com/api/")
        assert config.get_api_base_url() == "https://example.com/api"

    def test_set_api_base_url_strips_whitespace(self) -> None:
        """API URL whitespace is trimmed."""
        config = AddonConfig.create_test_config()
        config.set_api_base_url("  https://example.com  ")
        assert config.get_api_base_url() == "https://example.com"

    def test_get_defaults_returns_copy(self) -> None:
        """get_defaults() returns a fresh copy, not a reference."""
        config = AddonConfig.create_test_config()
        d1 = config.get_defaults()
        d2 = config.get_defaults()
        d1["default_domain"] = "changed"
        assert d2["default_domain"] != "changed"

    def test_default_lang_hook_persisted(self) -> None:
        """Valid lang hook value is persisted."""
        config = AddonConfig.create_test_config()
        config.set_default_lang_hook("default")
        assert config.get_default_lang_hook() == "default"

    def test_default_lang_hook_rejects_invalid(self) -> None:
        """Invalid lang hook value is rejected; stays 'ja'."""
        config = AddonConfig.create_test_config()
        config.set_default_lang_hook("nonexistent")
        assert config.get_default_lang_hook() == "ja"

    def test_generate_add_tts_default(self) -> None:
        """Default generate_add_tts is False."""
        config = AddonConfig.create_test_config()
        assert config.get_generate_add_tts() is False

    def test_generate_add_tts_persisted(self) -> None:
        """Set True, read True."""
        config = AddonConfig.create_test_config()
        config.set_generate_add_tts(True)
        assert config.get_generate_add_tts() is True

    def test_generate_add_images_default(self) -> None:
        """Default generate_add_images is False."""
        config = AddonConfig.create_test_config()
        assert config.get_generate_add_images() is False

    def test_generate_add_images_persisted(self) -> None:
        """Set True, read True."""
        config = AddonConfig.create_test_config()
        config.set_generate_add_images(True)
        assert config.get_generate_add_images() is True

    def test_get_defaults_has_all_keys(self) -> None:
        """get_defaults() includes all expected config keys."""
        config = AddonConfig.create_test_config()
        defaults = config.get_defaults()
        expected_keys = {
            "api_base_url", "auth_token", "refresh_token",
            "token_expires_at", "user_email", "user_id",
            "default_enhancements", "default_domain",
            "default_lang_hook", "default_card_style",
            "default_difficulty", "default_max_cards",
            "default_content_type", "default_source_language",
            "default_output_language", "web_app_url",
            "generate_add_tts", "generate_add_images",
            "auto_enhance_on_review", "enhance_batch_size",
            "styled_note_types", "auto_prompt_styles",
            "indexed_decks",
        }
        assert expected_keys == set(defaults.keys())

    def test_has_stored_auth_expired_token(self) -> None:
        """has_stored_auth() returns False when token is expired."""
        config = AddonConfig.create_test_config(overrides={
            "auth_token": "expired-token",
            "token_expires_at": int(time.time()) - 100,
        })
        assert config.has_stored_auth() is False

    def test_has_stored_auth_valid_token(self) -> None:
        """has_stored_auth() returns True when token is valid."""
        config = AddonConfig.create_test_config(overrides={
            "auth_token": "valid-token",
            "token_expires_at": int(time.time()) + 3600,
        })
        assert config.has_stored_auth() is True

    def test_has_stored_auth_no_expiry_still_valid(self) -> None:
        """has_stored_auth() returns True with token but no expiry."""
        config = AddonConfig.create_test_config(overrides={
            "auth_token": "legacy-token",
            "token_expires_at": 0,
        })
        assert config.has_stored_auth() is True

    # --- Content type ---

    def test_default_content_type(self) -> None:
        """Default content_type is 'text'."""
        config = AddonConfig.create_test_config()
        assert config.get_default_content_type() == "text"

    def test_set_content_type_valid(self) -> None:
        """Valid content_type is persisted."""
        config = AddonConfig.create_test_config()
        config.set_default_content_type("prompt")
        assert config.get_default_content_type() == "prompt"

    def test_set_content_type_invalid(self) -> None:
        """Invalid content_type is rejected."""
        config = AddonConfig.create_test_config()
        config.set_default_content_type("bogus")
        assert config.get_default_content_type() == "text"

    # --- Source/output language ---

    def test_default_source_language_empty(self) -> None:
        """Default source_language is empty string."""
        config = AddonConfig.create_test_config()
        assert config.get_default_source_language() == ""

    def test_set_source_language(self) -> None:
        """Source language is persisted."""
        config = AddonConfig.create_test_config()
        config.set_default_source_language("en")
        assert config.get_default_source_language() == "en"

    def test_set_source_language_strips_whitespace(self) -> None:
        """Source language whitespace is trimmed."""
        config = AddonConfig.create_test_config()
        config.set_default_source_language("  de  ")
        assert config.get_default_source_language() == "de"

    def test_default_output_language_empty(self) -> None:
        """Default output_language is empty string."""
        config = AddonConfig.create_test_config()
        assert config.get_default_output_language() == ""

    def test_set_output_language(self) -> None:
        """Output language is persisted."""
        config = AddonConfig.create_test_config()
        config.set_default_output_language("es")
        assert config.get_default_output_language() == "es"

    # --- Web app URL ---

    def test_default_web_app_url(self) -> None:
        """Default web_app_url is memogenesis.com."""
        config = AddonConfig.create_test_config()
        assert config.get_web_app_url() == "https://memogenesis.com"

    def test_set_web_app_url(self) -> None:
        """Web app URL is persisted."""
        config = AddonConfig.create_test_config()
        config.set_web_app_url("https://staging.memogenesis.com")
        assert config.get_web_app_url() == (
            "https://staging.memogenesis.com"
        )

    # --- Lang hooks validation with new hooks ---

    def test_set_lang_hook_zh(self) -> None:
        """Chinese hook 'zh' is valid and persisted."""
        config = AddonConfig.create_test_config()
        config.set_default_lang_hook("zh")
        assert config.get_default_lang_hook() == "zh"

    def test_set_lang_hook_ko(self) -> None:
        """Korean hook 'ko' is valid and persisted."""
        config = AddonConfig.create_test_config()
        config.set_default_lang_hook("ko")
        assert config.get_default_lang_hook() == "ko"

    def test_set_lang_hook_ar(self) -> None:
        """Arabic hook 'ar' is valid and persisted."""
        config = AddonConfig.create_test_config()
        config.set_default_lang_hook("ar")
        assert config.get_default_lang_hook() == "ar"

    def test_set_lang_hook_ru(self) -> None:
        """Russian hook 'ru' is valid and persisted."""
        config = AddonConfig.create_test_config()
        config.set_default_lang_hook("ru")
        assert config.get_default_lang_hook() == "ru"

    def test_get_defaults_has_new_keys(self) -> None:
        """get_defaults() includes new config keys."""
        config = AddonConfig.create_test_config()
        defaults = config.get_defaults()
        assert "default_content_type" in defaults
        assert "default_source_language" in defaults
        assert "default_output_language" in defaults
        assert "web_app_url" in defaults

    # --- BCP-47 validation ---

    def test_set_source_language_valid_simple(self) -> None:
        """Simple BCP-47 tag returns True."""
        config = AddonConfig.create_test_config()
        assert config.set_default_source_language("en") is True
        assert config.get_default_source_language() == "en"

    def test_set_source_language_valid_subtag(self) -> None:
        """BCP-47 tag with subtag returns True."""
        config = AddonConfig.create_test_config()
        assert config.set_default_source_language("zh-Hant") is True
        assert config.get_default_source_language() == "zh-Hant"

    def test_set_source_language_empty_valid(self) -> None:
        """Empty string (auto-detect) returns True."""
        config = AddonConfig.create_test_config()
        assert config.set_default_source_language("") is True
        assert config.get_default_source_language() == ""

    def test_set_source_language_numeric_invalid(self) -> None:
        """Numeric-only string returns False."""
        config = AddonConfig.create_test_config()
        assert config.set_default_source_language("123") is False

    def test_set_source_language_too_short_invalid(self) -> None:
        """Single character returns False."""
        config = AddonConfig.create_test_config()
        assert config.set_default_source_language("a") is False

    def test_set_output_language_valid_simple(self) -> None:
        """Simple BCP-47 tag returns True."""
        config = AddonConfig.create_test_config()
        assert config.set_default_output_language("es") is True
        assert config.get_default_output_language() == "es"

    def test_set_output_language_valid_subtag(self) -> None:
        """BCP-47 tag with subtag returns True."""
        config = AddonConfig.create_test_config()
        assert config.set_default_output_language("zh-Hant") is True
        assert config.get_default_output_language() == "zh-Hant"

    def test_set_output_language_empty_valid(self) -> None:
        """Empty string (same as source) returns True."""
        config = AddonConfig.create_test_config()
        assert config.set_default_output_language("") is True

    def test_set_output_language_numeric_invalid(self) -> None:
        """Numeric-only string returns False."""
        config = AddonConfig.create_test_config()
        assert config.set_default_output_language("123") is False

    def test_set_output_language_too_short_invalid(self) -> None:
        """Single character returns False."""
        config = AddonConfig.create_test_config()
        assert config.set_default_output_language("a") is False
