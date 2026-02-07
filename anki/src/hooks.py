"""
Anki hook registrations for the Flashcard Tools add-on.

Provides setup_menu() for module-load time (disabled items)
and enable_hooks() for after profile loads (enables items).
"""

from typing import Optional

from aqt import gui_hooks, mw
from aqt.qt import QAction, QMenu
from aqt.utils import qconnect, tooltip

from .api.client import FlashcardApiClient
from .utils.config import AddonConfig
from .utils.logging import logger


# Module-level references to menu actions (prevent GC, allow updates)
_menu: Optional[QMenu] = None
_login_action: Optional[QAction] = None
_logout_action: Optional[QAction] = None
_generate_action: Optional[QAction] = None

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


def enable_hooks(config: AddonConfig, client: FlashcardApiClient) -> None:
    """
    Enable menu items and register lifecycle hooks.
    Called after profile_did_open with the controller's instances.
    """
    global _config, _client
    _config = config
    _client = client

    # Wire up menu actions
    if _login_action is not None:
        qconnect(_login_action.triggered, _on_login)

    if _logout_action is not None:
        qconnect(_logout_action.triggered, _on_logout)

    if _generate_action is not None:
        qconnect(_generate_action.triggered, _on_generate)

    # Register cleanup hook
    gui_hooks.profile_will_close.append(_on_profile_close)

    _update_menu_state()
    logger.info("Flashcard Tools hooks enabled")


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
            parent=mw,
        )
        mw._flashcard_review_dialog = review  # type: ignore[attr-defined]
        review.exec()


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
    """Cleanup when profile closes."""
    global _config, _client, _generate_action
    _config = None
    _client = None
    _generate_action = None
    logger.info("Profile closing, Flashcard Tools cleaned up")
