"""
Configuration management for the Flashcard Tools add-on.

Wraps Anki's add-on config system (getConfig/writeConfig) with
type-safe accessors. No module-level singletons — instances are
created by the controller and passed as constructor args.

In tests, use AddonConfig.create_test_config() to avoid Anki deps.
"""

import re
import threading
import time
from typing import Any, Dict, List, Optional

from ..ui.constants import (
    CARD_STYLE_VALUES,
    CONTENT_TYPE_VALUES,
    DIFFICULTY_VALUES,
    DOMAIN_VALUES,
    LANG_HOOK_VALUES,
)
from .logging import logger


_DEFAULTS: Dict[str, Any] = {
    "api_base_url": (
        "https://flashcard-backend-staging.luiswgordon.workers.dev"
    ),
    "auth_token": "",
    "refresh_token": "",
    "token_expires_at": 0,
    "user_email": "",
    "user_id": "",
    "default_enhancements": {
        "add_context": True,
        "add_tags": True,
        "fix_formatting": True,
        "add_tts": False,
        "add_images": False,
    },
    "default_domain": "general",
    "default_card_style": "mixed",
    "default_difficulty": "intermediate",
    "default_lang_hook": "ja",
    "default_max_cards": 10,
    "generate_add_tts": False,
    "generate_add_images": False,
    "default_content_type": "text",
    "default_source_language": "",
    "default_output_language": "",
    "web_app_url": "https://memogenesis.com",
    # Deferred feature — not yet wired to any production code path
    "auto_enhance_on_review": False,
    "enhance_batch_size": 10,
    "styled_note_types": [],
    "auto_prompt_styles": True,
    "indexed_decks": {},
}


_BCP47_RE = re.compile(r"^[a-zA-Z]{2,3}(-[a-zA-Z0-9]{1,8})*$")


def _is_valid_bcp47(value: str) -> bool:
    """Check if value is a valid BCP-47 language tag (simplified)."""
    if not value:
        return True  # empty = auto-detect
    return bool(_BCP47_RE.match(value))


class AddonConfig:
    """Type-safe wrapper around Anki's add-on configuration."""

    def __init__(
        self,
        addon_name: str,
        addon_manager: Optional[Any] = None,
    ) -> None:
        self._addon_name = addon_name
        self._addon_manager = addon_manager
        self._test_config: Optional[Dict[str, Any]] = None
        self._lock = threading.Lock()

    @classmethod
    def create_test_config(
        cls, overrides: Optional[Dict[str, Any]] = None
    ) -> "AddonConfig":
        """Create a config instance for testing (no Anki dependency)."""
        instance = cls(addon_name="test", addon_manager=None)
        config: Dict[str, Any] = {}
        for k, v in _DEFAULTS.items():
            if isinstance(v, dict):
                config[k] = dict(v)
            else:
                config[k] = v
        if overrides:
            config.update(overrides)
        instance._test_config = config
        return instance

    def _read(self) -> Dict[str, Any]:
        with self._lock:
            if self._test_config is not None:
                return dict(self._test_config)
            if self._addon_manager is None:
                return {k: (dict(v) if isinstance(v, dict) else v)
                        for k, v in _DEFAULTS.items()}
            config = self._addon_manager.getConfig(self._addon_name)
            if config is None:
                return {k: (dict(v) if isinstance(v, dict) else v)
                        for k, v in _DEFAULTS.items()}
            return dict(config)

    def _write(self, config: Dict[str, Any]) -> None:
        with self._lock:
            if self._test_config is not None:
                self._test_config = config
                return
            if self._addon_manager is not None:
                self._addon_manager.writeConfig(
                    self._addon_name, config
                )

    def _get(self, key: str, default: Any = None) -> Any:
        config = self._read()
        result = config.get(key)
        if result is None:
            return default if default is not None else _DEFAULTS.get(key)
        return result

    def _set(self, key: str, value: Any) -> None:
        config = self._read()
        config[key] = value
        self._write(config)

    # --- Auth accessors ---

    def get_api_base_url(self) -> str:
        return str(self._get("api_base_url", _DEFAULTS["api_base_url"]))

    def get_auth_token(self) -> str:
        return str(self._get("auth_token", ""))

    def get_refresh_token(self) -> str:
        return str(self._get("refresh_token", ""))

    def get_token_expires_at(self) -> int:
        val = self._get("token_expires_at", 0)
        return int(val) if val else 0

    def get_user_email(self) -> str:
        return str(self._get("user_email", ""))

    def get_user_id(self) -> str:
        return str(self._get("user_id", ""))

    def set_auth_tokens(
        self,
        access_token: str,
        refresh_token: str,
        expires_at: int,
        user_email: str = "",
        user_id: str = "",
    ) -> None:
        """Persist authentication tokens after login or refresh."""
        config = self._read()
        config["auth_token"] = access_token
        config["refresh_token"] = refresh_token
        config["token_expires_at"] = expires_at
        if user_email:
            config["user_email"] = user_email
        if user_id:
            config["user_id"] = user_id
        self._write(config)
        logger.info("Auth tokens updated")

    def clear_auth(self) -> None:
        """Clear all authentication data."""
        config = self._read()
        config["auth_token"] = ""
        config["refresh_token"] = ""
        config["token_expires_at"] = 0
        config["user_email"] = ""
        config["user_id"] = ""
        self._write(config)

    def has_stored_auth(self) -> bool:
        token = self.get_auth_token()
        if not token:
            return False
        expires_at = self.get_token_expires_at()
        if expires_at and time.time() > expires_at:
            return False
        return True

    # --- Enhancement defaults ---

    def get_default_enhancements(self) -> Dict[str, bool]:
        val = self._get(
            "default_enhancements", _DEFAULTS["default_enhancements"]
        )
        if isinstance(val, dict):
            return {k: bool(v) for k, v in val.items()}
        default = _DEFAULTS["default_enhancements"]
        assert isinstance(default, dict)
        return {k: bool(v) for k, v in default.items()}

    def get_default_domain(self) -> str:
        return str(self._get("default_domain", "general"))

    def get_default_card_style(self) -> str:
        return str(self._get("default_card_style", "mixed"))

    def get_default_difficulty(self) -> str:
        return str(self._get("default_difficulty", "intermediate"))

    def get_default_max_cards(self) -> int:
        val = self._get("default_max_cards", 10)
        return max(1, min(50, int(val)))

    def get_enhance_batch_size(self) -> int:
        val = self._get("enhance_batch_size", 10)
        return max(1, min(100, int(val)))

    # --- Setters for settings dialog ---

    def set_api_base_url(self, value: str) -> None:
        url = value.strip().rstrip("/")
        if not url.startswith("https://") and not url.startswith(
            "http://localhost"
        ):
            logger.warning(
                "Rejected non-HTTPS API URL: %s", url
            )
            return
        self._set("api_base_url", url)

    def set_default_domain(self, value: str) -> None:
        if value in DOMAIN_VALUES:
            self._set("default_domain", value)

    def set_default_card_style(self, value: str) -> None:
        if value in CARD_STYLE_VALUES:
            self._set("default_card_style", value)

    def set_default_difficulty(self, value: str) -> None:
        if value in DIFFICULTY_VALUES:
            self._set("default_difficulty", value)

    def get_default_lang_hook(self) -> str:
        return str(self._get("default_lang_hook", "ja"))

    def set_default_lang_hook(self, value: str) -> None:
        if value in LANG_HOOK_VALUES:
            self._set("default_lang_hook", value)

    def get_generate_add_tts(self) -> bool:
        return bool(self._get("generate_add_tts", False))

    def set_generate_add_tts(self, value: bool) -> None:
        self._set("generate_add_tts", bool(value))

    def get_generate_add_images(self) -> bool:
        return bool(self._get("generate_add_images", False))

    def set_generate_add_images(self, value: bool) -> None:
        self._set("generate_add_images", bool(value))

    def get_default_content_type(self) -> str:
        return str(self._get("default_content_type", "text"))

    def set_default_content_type(self, value: str) -> None:
        if value in CONTENT_TYPE_VALUES:
            self._set("default_content_type", value)

    def get_default_source_language(self) -> str:
        return str(self._get("default_source_language", ""))

    def set_default_source_language(self, value: str) -> bool:
        cleaned = str(value).strip()
        if not _is_valid_bcp47(cleaned):
            return False
        self._set("default_source_language", cleaned)
        return True

    def get_default_output_language(self) -> str:
        return str(self._get("default_output_language", ""))

    def set_default_output_language(self, value: str) -> bool:
        cleaned = str(value).strip()
        if not _is_valid_bcp47(cleaned):
            return False
        self._set("default_output_language", cleaned)
        return True

    def get_web_app_url(self) -> str:
        return str(self._get(
            "web_app_url", "https://memogenesis.com"
        ))

    def set_web_app_url(self, value: str) -> None:
        url = value.strip().rstrip("/")
        if url.startswith("https://") or url.startswith(
            "http://localhost"
        ):
            self._set("web_app_url", url)

    def set_default_max_cards(self, value: int) -> None:
        self._set("default_max_cards", max(1, min(50, int(value))))

    def set_default_enhancements(self, value: Dict[str, bool]) -> None:
        self._set("default_enhancements", {
            k: bool(v) for k, v in value.items()
        })

    def set_enhance_batch_size(self, value: int) -> None:
        self._set("enhance_batch_size", max(1, min(100, int(value))))

    # --- Styles config ---

    def get_styled_note_types(self) -> List[str]:
        val = self._get("styled_note_types", [])
        if isinstance(val, list):
            return list(val)
        return []

    def set_styled_note_types(self, value: List[str]) -> None:
        self._set("styled_note_types", list(value))

    def add_styled_note_type(self, name: str) -> None:
        current = self.get_styled_note_types()
        if name not in current:
            current.append(name)
            self.set_styled_note_types(current)

    def get_auto_prompt_styles(self) -> bool:
        val = self._get("auto_prompt_styles", True)
        return bool(val)

    def set_auto_prompt_styles(self, value: bool) -> None:
        self._set("auto_prompt_styles", bool(value))

    # --- Deck indexing config ---

    def get_indexed_decks(self) -> Dict[str, Dict[str, Any]]:
        val = self._get("indexed_decks", {})
        if isinstance(val, dict):
            return dict(val)
        return {}

    def get_indexed_deck(
        self, deck_id: int
    ) -> Optional[Dict[str, Any]]:
        decks = self.get_indexed_decks()
        return decks.get(str(deck_id))

    def set_indexed_deck(
        self, deck_id: int, card_count: int, last_indexed: str
    ) -> None:
        decks = self.get_indexed_decks()
        decks[str(deck_id)] = {
            "card_count": card_count,
            "last_indexed": last_indexed,
        }
        self._set("indexed_decks", decks)

    def needs_reindex(
        self, deck_id: int, current_count: int
    ) -> bool:
        """Check if a deck needs re-indexing.

        Returns True if: never indexed, count changed, or last
        indexed >24h ago.
        """
        info = self.get_indexed_deck(deck_id)
        if info is None:
            return True
        if info.get("card_count") != current_count:
            return True
        last = info.get("last_indexed", "")
        if not last:
            return True
        try:
            from datetime import datetime, timezone
            indexed_at = datetime.fromisoformat(last)
            if indexed_at.tzinfo is None:
                indexed_at = indexed_at.replace(
                    tzinfo=timezone.utc
                )
            now = datetime.now(timezone.utc)
            return (now - indexed_at).total_seconds() > 86400
        except (ValueError, TypeError):
            return True

    def get_defaults(self) -> Dict[str, Any]:
        """Return a copy of the built-in defaults."""
        result: Dict[str, Any] = {}
        for k, v in _DEFAULTS.items():
            if isinstance(v, dict):
                result[k] = dict(v)
            else:
                result[k] = v
        return result
