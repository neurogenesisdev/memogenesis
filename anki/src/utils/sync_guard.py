"""
Sync-in-progress flag for the Flashcard Tools add-on.

Prevents API calls while Anki is syncing. The flag is set by
hooks.py via gui_hooks.sync_will_start / sync_did_finish,
and checked by worker.py before executing API calls.

Separate module to avoid circular imports between hooks.py
and worker.py.
"""

_sync_in_progress = False


def is_sync_in_progress() -> bool:
    """Return True if Anki is currently syncing."""
    return _sync_in_progress


def set_sync_in_progress(value: bool) -> None:
    """Set the sync-in-progress flag."""
    global _sync_in_progress
    _sync_in_progress = value
