"""
Shared dialog utilities for the Flashcard Tools add-on.

Eliminates duplication of combo-box helpers, worker detach logic,
and API error formatting across generate, enhance, login, and
settings dialogs.
"""

from typing import Optional

from aqt.qt import QComboBox, QDialog, QWidget

from ...api.worker import ApiWorker
from ...api.client import (
    ApiError,
    AuthenticationError,
    NetworkError,
)


def set_combo_by_data(combo: QComboBox, value: str) -> None:
    """Set combo box selection by matching item data value."""
    idx = combo.findData(value)
    if idx >= 0:
        combo.setCurrentIndex(idx)


def detach_worker(
    dialog: QDialog,
    worker: Optional[ApiWorker],
) -> None:
    """Detach a running ApiWorker so it outlives a closing dialog.

    Disconnects signals and re-parents the worker to the dialog's
    parent (typically ``mw``) with a ``finished`` → ``deleteLater``
    connection so the thread is cleaned up safely.

    Returns ``None`` — callers should set their ``_worker`` attribute
    to ``None`` after calling this.
    """
    if worker is None:
        return
    worker.interrupt()
    try:
        worker.success.disconnect()
        worker.error.disconnect()
    except (TypeError, RuntimeError):
        pass
    if worker.isRunning():
        worker.finished.connect(worker.deleteLater)
        parent: Optional[QWidget] = dialog.parent()  # type: ignore[assignment]
        worker.setParent(parent)


def format_api_error(
    exc: Exception,
    action: str,
    web_app_url: str = "https://memogenesis.com",
) -> str:
    """Map an API exception to a user-facing error message.

    *action* should be a gerund describing the operation, e.g.
    ``"generating cards"`` or ``"enhancing cards"``.  It is spliced
    into timeout and 402 messages.

    *web_app_url* is the base URL of the web app, used for the
    upgrade link in 402 messages.
    """
    if isinstance(exc, AuthenticationError):
        return "Authentication failed. Please log in again."

    if isinstance(exc, NetworkError):
        msg = str(exc)
        if "timed out" in msg:
            return (
                "Request timed out. The server may be busy.\n"
                "Please try again with fewer items."
            )
        return (
            "Could not connect to server.\n"
            "Please check your internet connection."
        )

    if isinstance(exc, ApiError):
        request_id = getattr(exc, "request_id", "")
        status = getattr(exc, "status_code", 0)
        if status == 402:
            return (
                "Free tier limit reached.\n"
                f"Upgrade at: {web_app_url}/pricing\n"
                f"to continue {action}."
            )
        if status == 400:
            return (
                "Invalid request. Please check your input "
                "and try again."
            )
        if status == 413:
            return (
                "Content is too large. Try selecting less text."
            )
        if status >= 500:
            ref = f"\n(Reference: {request_id})" if request_id else ""
            return f"Server error. Please try again later.{ref}"
        return f"Error: {exc}"

    return f"An unexpected error occurred: {exc}"
