"""
Anki hook registrations for the Flashcard Tools add-on.

Provides setup_menu() for module-load time (disabled items)
and enable_hooks() for after profile loads (enables items).
"""

from typing import Any, List, Optional, Set

from aqt import gui_hooks, mw
from aqt.qt import QAction, QMenu
from aqt.utils import askUser, qconnect, tooltip

from .api.client import FlashcardApiClient
from .styles.stylesheet import (
    inject_into_notetype,
    is_stylesheet_injected,
)
from .utils.config import AddonConfig
from .utils.logging import logger
from .utils.sync_guard import set_sync_in_progress


# Module-level references to menu actions (prevent GC, allow updates)
_menu: Optional[QMenu] = None
_login_action: Optional[QAction] = None
_logout_action: Optional[QAction] = None
_generate_action: Optional[QAction] = None
_styles_action: Optional[QAction] = None
_settings_action: Optional[QAction] = None

# Controller reference captured by enable_hooks
_config: Optional[AddonConfig] = None
_client: Optional[FlashcardApiClient] = None


def setup_menu() -> None:
    """
    Create disabled menu items under Tools. Called at module load.

    Menu items are disabled until enable_hooks() is called after
    profile_did_open.
    """
    global _menu, _login_action, _logout_action, _generate_action
    global _styles_action, _settings_action

    _menu = QMenu("Flashcard Tools", mw)
    mw.form.menuTools.addMenu(_menu)

    _login_action = QAction("Login...", mw)
    _login_action.setEnabled(False)
    _menu.addAction(_login_action)

    _logout_action = QAction("Logout", mw)
    _logout_action.setEnabled(False)
    _logout_action.setVisible(False)
    _menu.addAction(_logout_action)

    _menu.addSeparator()

    _generate_action = QAction("Generate Cards...", mw)
    _generate_action.setEnabled(False)
    _menu.addAction(_generate_action)

    _styles_action = QAction("Install Card Styles...", mw)
    _styles_action.setEnabled(False)
    _menu.addAction(_styles_action)

    _menu.addSeparator()

    _settings_action = QAction("Settings...", mw)
    _settings_action.setEnabled(False)
    _menu.addAction(_settings_action)


def _sync_start() -> None:
    set_sync_in_progress(True)


def _sync_finish() -> None:
    set_sync_in_progress(False)


def enable_hooks(config: AddonConfig, client: FlashcardApiClient) -> None:
    """
    Enable menu items and register lifecycle hooks.
    Called after profile_did_open with the controller's instances.

    Idempotent — safe to call on profile switch. Removes stale hooks
    before re-registering to prevent accumulation.
    """
    global _config, _client
    _config = config
    _client = client

    # Remove any stale hooks from a previous profile session
    _remove_hooks()

    # Wire up menu actions
    if _login_action is not None:
        qconnect(_login_action.triggered, _on_login)

    if _logout_action is not None:
        qconnect(_logout_action.triggered, _on_logout)

    if _generate_action is not None:
        qconnect(_generate_action.triggered, _on_generate)

    if _styles_action is not None:
        _styles_action.setEnabled(True)
        qconnect(_styles_action.triggered, _on_install_styles)

    if _settings_action is not None:
        _settings_action.setEnabled(True)
        qconnect(_settings_action.triggered, _on_settings)

    # Register lifecycle and browser hooks
    gui_hooks.profile_will_close.append(_on_profile_close)
    gui_hooks.browser_will_show_context_menu.append(
        _on_browser_context_menu
    )
    gui_hooks.browser_menus_did_init.append(_on_browser_menus_init)

    # Sync guard — prevent API calls during Anki sync
    gui_hooks.sync_will_start.append(_sync_start)
    gui_hooks.sync_did_finish.append(_sync_finish)

    _update_menu_state()
    logger.info("Flashcard Tools hooks enabled")


def _remove_hooks() -> None:
    """Remove all hooks registered by enable_hooks().

    Called during profile close to prevent accumulation on profile switch.
    Uses try/except on each removal — safe if hook was never registered.
    """
    for hook, callback in [
        (gui_hooks.profile_will_close, _on_profile_close),
        (gui_hooks.browser_will_show_context_menu,
         _on_browser_context_menu),
        (gui_hooks.browser_menus_did_init, _on_browser_menus_init),
        (gui_hooks.sync_will_start, _sync_start),
        (gui_hooks.sync_did_finish, _sync_finish),
    ]:
        try:
            hook.remove(callback)
        except ValueError:
            pass


# ------------------------------------------------------------------
# Menu callbacks
# ------------------------------------------------------------------

def _on_login() -> None:
    """Show the login dialog."""
    if _config is None or _client is None:
        return

    from .ui.dialogs.login import LoginDialog

    dialog = LoginDialog(
        config=_config,
        client=_client,
        parent=mw,
        on_login_success=_update_menu_state,
    )
    # Store reference on mw to prevent GC
    mw._flashcard_login_dialog = dialog  # type: ignore[attr-defined]
    dialog.open()


def _on_logout() -> None:
    """Log out and clear stored credentials."""
    if _config is None:
        return

    from .api.auth import logout
    logout(_config)
    _update_menu_state()
    tooltip("Logged out of Flashcard Tools", parent=mw)


def _on_generate() -> None:
    """Show the generate cards dialog, then the review dialog."""
    if _config is None or _client is None:
        return

    if not _config.has_stored_auth():
        tooltip("Please log in first", parent=mw)
        return

    from .ui.dialogs.generate import GenerateDialog

    dialog = GenerateDialog(
        config=_config,
        client=_client,
        parent=mw,
    )
    # Store reference on mw to prevent GC
    mw._flashcard_generate_dialog = dialog  # type: ignore[attr-defined]

    if dialog.exec() and dialog.result is not None:
        from .ui.dialogs.review import ReviewDialog

        review = ReviewDialog(
            result=dialog.result,
            mw_ref=mw,
            max_cards_requested=dialog.max_cards_requested,
            default_deck_id=dialog.selected_deck_id,
            parent=mw,
        )
        mw._flashcard_review_dialog = review  # type: ignore[attr-defined]
        if review.exec():
            created = review.get_created_cards()
            card_types: Set[str] = {c.card_type for c in created}
            notetype_names: List[str] = []
            if any(ct == "cloze" for ct in card_types):
                notetype_names.append("Cloze")
            if any(ct != "cloze" for ct in card_types):
                notetype_names.append("Basic")
            if notetype_names:
                _check_and_prompt_styles(notetype_names)


def _on_settings() -> None:
    """Show the settings dialog."""
    if _config is None:
        return

    from .ui.dialogs.settings import SettingsDialog

    dialog = SettingsDialog(
        config=_config,
        parent=mw,
    )
    mw._flashcard_settings_dialog = dialog  # type: ignore[attr-defined]
    dialog.exec()


# ------------------------------------------------------------------
# Browser integration — context menu + keyboard shortcut
# ------------------------------------------------------------------

def _on_browser_context_menu(browser: Any, menu: Any) -> None:
    """Add 'Enhance with AI' to the browser right-click menu."""
    if not _config or not _config.has_stored_auth():
        return

    selected = browser.selected_notes()
    if not selected:
        return

    action = menu.addAction("Enhance with AI")
    qconnect(
        action.triggered,
        lambda: _on_enhance_from_browser(browser),
    )


def _on_browser_menus_init(browser: Any) -> None:
    """Add 'Enhance with AI' action to the browser Edit menu."""
    action = QAction("Enhance with AI", browser)
    action.setShortcut("Ctrl+Shift+E")
    qconnect(
        action.triggered,
        lambda: _on_enhance_from_browser(browser),
    )
    browser.form.menuEdit.addSeparator()
    browser.form.menuEdit.addAction(action)


def _on_enhance_from_browser(browser: Any) -> None:
    """Show the enhance dialog for selected cards in the browser."""
    if _config is None or _client is None:
        return

    if not _config.has_stored_auth():
        tooltip("Please log in first", parent=browser)
        return

    selected = list(browser.selected_notes())
    if not selected:
        tooltip("No cards selected", parent=browser)
        return

    from .ui.dialogs.enhance import EnhanceDialog

    dialog = EnhanceDialog(
        config=_config,
        client=_client,
        note_ids=selected,
        mw_ref=mw,
        parent=browser,
    )
    mw._flashcard_enhance_dialog = dialog  # type: ignore[attr-defined]

    if dialog.exec() and dialog.result is not None:
        from .enhance.processor import apply_enhancements

        enhance_result, downloaded_media = dialog.result
        enhanced, unchanged, failed = apply_enhancements(
            mw, enhance_result, selected, downloaded_media
        )

        if enhanced == 0 and unchanged > 0 and not failed:
            msg = (
                f"No changes applied to "
                f"{unchanged} card{'s' if unchanged != 1 else ''}."
                f"\nTry a different domain or enhancement options."
            )
        else:
            msg = (
                f"Enhanced {enhanced} "
                f"card{'s' if enhanced != 1 else ''}"
            )
            if unchanged:
                msg += f" ({unchanged} unchanged)"
            if failed:
                reasons = ", ".join(
                    f"'{fc.id}' \u2014 {fc.error}" for fc in failed
                )
                msg += (
                    f". {len(failed)} failed: {reasons}"
                )
        tooltip(msg, parent=browser)

        if enhanced > 0:
            names = _get_notetype_names_for_notes(
                mw.col, selected
            )
            if names:
                _check_and_prompt_styles(names)


# ------------------------------------------------------------------
# Styles helpers
# ------------------------------------------------------------------

def _on_install_styles() -> None:
    """Show the styles management dialog."""
    if _config is None:
        return

    from .ui.dialogs.styles import StylesDialog

    dialog = StylesDialog(
        config=_config,
        mw_ref=mw,
        parent=mw,
    )
    mw._flashcard_styles_dialog = dialog  # type: ignore[attr-defined]
    dialog.exec()


def _check_and_prompt_styles(notetype_names: List[str]) -> None:
    """Prompt user to install FC styles on note types if needed."""
    if _config is None:
        return
    if not _config.get_auto_prompt_styles():
        return

    col = mw.col
    needs_styling: List[str] = []

    for name in notetype_names:
        if name in _config.get_styled_note_types():
            continue
        model = col.models.by_name(name)
        if model is None:
            continue
        if is_stylesheet_injected(model["css"]):
            continue
        needs_styling.append(name)

    if not needs_styling:
        return

    names_str = ", ".join(needs_styling)
    if askUser(
        "Your cards use styled formatting. Add Flashcard "
        f"Tools styles to {names_str}?\n\n"
        "(You can customize later in Anki's card template "
        "editor)",
        parent=mw,
    ):
        for name in needs_styling:
            inject_into_notetype(col, name)
            _config.add_styled_note_type(name)
        tooltip(
            f"Styles added to {names_str}", parent=mw
        )


def _get_notetype_names_for_notes(
    col: Any, note_ids: List[Any], limit: int = 10
) -> List[str]:
    """Get unique note type names for a list of note IDs."""
    names: Set[str] = set()
    for nid in note_ids:
        try:
            note = col.get_note(nid)
            nt_name = note.note_type()["name"]
            names.add(nt_name)
            if len(names) >= limit:
                break
        except Exception:
            continue
    return list(names)


# ------------------------------------------------------------------
# Menu state management
# ------------------------------------------------------------------

def _update_menu_state() -> None:
    """Update menu items based on auth state."""
    if _config is None:
        return

    is_logged_in = _config.has_stored_auth()

    if _login_action is not None:
        if is_logged_in:
            email = _config.get_user_email()
            _login_action.setText(f"Logged in as {email}")
            _login_action.setEnabled(False)
        else:
            _login_action.setText("Login...")
            _login_action.setEnabled(True)

    if _logout_action is not None:
        _logout_action.setEnabled(is_logged_in)
        _logout_action.setVisible(is_logged_in)

    if _generate_action is not None:
        _generate_action.setEnabled(is_logged_in)


def _on_profile_close() -> None:
    """Cleanup when profile closes.

    Removes hooks to prevent accumulation on profile switch,
    and deletes mw._flashcard so _initialize() re-runs cleanly.
    """
    global _config, _client
    _config = None
    _client = None

    # Remove hooks so they don't accumulate on profile switch
    _remove_hooks()

    # Allow re-initialization on next profile_did_open
    if hasattr(mw, "_flashcard"):
        del mw._flashcard  # type: ignore[attr-defined]

    # Disable menu items until next profile loads
    if _login_action is not None:
        _login_action.setEnabled(False)
        _login_action.setText("Login...")
    if _logout_action is not None:
        _logout_action.setEnabled(False)
        _logout_action.setVisible(False)
    if _generate_action is not None:
        _generate_action.setEnabled(False)
    if _styles_action is not None:
        _styles_action.setEnabled(False)
    if _settings_action is not None:
        _settings_action.setEnabled(False)

    logger.info("Profile closing, Flashcard Tools cleaned up")
