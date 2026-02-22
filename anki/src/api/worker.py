"""
Reusable background thread for API calls.

Uses QThread + signals to run blocking API calls off the main thread.
Separated from client.py so tests can import the client without Qt.
"""

from typing import Any, Callable

from aqt.qt import QThread, pyqtSignal

from ..utils.sync_guard import is_sync_in_progress


class ApiWorker(QThread):
    """
    Run a callable on a background thread with result signals.

    Signals:
        success(object): Emitted with the return value on success.
        error(object): Emitted with the Exception on failure.
        finished(): Emitted after success or error.

    Usage:
        worker = ApiWorker(login, client, email, password, parent=self)
        worker.success.connect(on_success)
        worker.error.connect(on_error)
        worker.start()
    """

    success = pyqtSignal(object)
    error = pyqtSignal(object)
    finished = pyqtSignal()

    def __init__(
        self,
        fn: Callable[..., Any],
        *args: Any,
        parent: Any = None,
    ) -> None:
        super().__init__(parent)
        self._fn = fn
        self._args = args

    def run(self) -> None:
        if is_sync_in_progress():
            self.error.emit(
                RuntimeError(
                    "Please wait until sync completes before "
                    "using Flashcard Tools."
                )
            )
            self.finished.emit()
            return
        try:
            result = self._fn(*self._args)
            self.success.emit(result)
        except Exception as exc:
            self.error.emit(exc)
        finally:
            self.finished.emit()
