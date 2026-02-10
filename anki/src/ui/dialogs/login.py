"""
Login dialog for the Flashcard Tools add-on.

Modal dialog with email/password fields. Uses ApiWorker to run
authentication on a background thread.
"""

from typing import Optional

from aqt.qt import (
    QDialog,
    QHBoxLayout,
    QLabel,
    QLineEdit,
    QPushButton,
    QVBoxLayout,
    QWidget,
    Qt,
)
from aqt.utils import qconnect, tooltip

from ...api.auth import AuthResult, login
from ...api.client import (
    ApiError,
    AuthenticationError,
    NetworkError,
)
from ...api.worker import ApiWorker
from ...utils.config import AddonConfig
from ...utils.logging import logger


class LoginDialog(QDialog):
    """Modal login dialog for authenticating with the backend."""

    MIN_WIDTH = 400
    MIN_HEIGHT = 250

    def __init__(
        self,
        config: AddonConfig,
        client: object,
        parent: Optional[QWidget] = None,
        on_login_success: Optional[object] = None,
    ) -> None:
        super().__init__(parent)
        self._config = config
        self._client = client
        self._on_login_success_callback = on_login_success
        self._worker: Optional[ApiWorker] = None

        self.setWindowTitle("Flashcard Tools - Login")
        self.setMinimumWidth(self.MIN_WIDTH)
        self.setMinimumHeight(self.MIN_HEIGHT)
        self.setModal(True)

        self._setup_ui()
        self._connect_signals()

    def _setup_ui(self) -> None:
        layout = QVBoxLayout()
        self.setLayout(layout)

        # Title
        title = QLabel("Sign in to Flashcard Tools")
        title.setStyleSheet("font-size: 16px; font-weight: bold;")
        title.setAlignment(Qt.AlignmentFlag.AlignCenter)
        layout.addWidget(title)

        layout.addSpacing(10)

        # Email
        email_label = QLabel("Email:")
        layout.addWidget(email_label)
        self._email_input = QLineEdit()
        self._email_input.setPlaceholderText("your@email.com")
        layout.addWidget(self._email_input)

        layout.addSpacing(5)

        # Password
        password_label = QLabel("Password:")
        layout.addWidget(password_label)
        self._password_input = QLineEdit()
        self._password_input.setEchoMode(QLineEdit.EchoMode.Password)
        self._password_input.setPlaceholderText("Password")
        layout.addWidget(self._password_input)

        layout.addSpacing(5)

        # Error label (hidden by default)
        self._error_label = QLabel("")
        self._error_label.setStyleSheet("color: red;")
        self._error_label.setWordWrap(True)
        self._error_label.hide()
        layout.addWidget(self._error_label)

        layout.addStretch()

        # Buttons
        button_layout = QHBoxLayout()
        self._login_button = QPushButton("Login")
        self._login_button.setDefault(True)
        self._cancel_button = QPushButton("Cancel")
        self._cancel_button.setAutoDefault(False)
        button_layout.addStretch()
        button_layout.addWidget(self._cancel_button)
        button_layout.addWidget(self._login_button)
        layout.addLayout(button_layout)

    def _connect_signals(self) -> None:
        qconnect(self._login_button.clicked, self._on_login_clicked)
        qconnect(self._cancel_button.clicked, self.reject)
        qconnect(
            self._password_input.returnPressed, self._on_login_clicked
        )

    # ------------------------------------------------------------------
    # Login flow
    # ------------------------------------------------------------------

    def _on_login_clicked(self) -> None:
        email = self._email_input.text().strip()
        password = self._password_input.text()

        if not email:
            self._show_error("Please enter your email address.")
            self._email_input.setFocus()
            return
        if not password:
            self._show_error("Please enter your password.")
            self._password_input.setFocus()
            return
        if "@" not in email:
            self._show_error("Please enter a valid email address.")
            self._email_input.setFocus()
            return

        self._set_loading(True)
        self._hide_error()

        self._worker = ApiWorker(
            login, self._client, email, password, parent=self
        )
        self._worker.success.connect(self._handle_login_success)
        self._worker.error.connect(self._handle_login_failure)
        self._worker.start()

    def _handle_login_success(self, result: object) -> None:
        """Called on main thread after successful login."""
        if not self.isVisible():
            return

        auth_result: AuthResult = result  # type: ignore[assignment]
        self._config.set_auth_tokens(
            access_token=auth_result.access_token,
            refresh_token=auth_result.refresh_token,
            expires_at=auth_result.expires_at,
            user_email=auth_result.user_email,
            user_id=auth_result.user_id,
        )
        logger.info("Login successful")

        if self._on_login_success_callback:
            self._on_login_success_callback()  # type: ignore[operator]

        tooltip("Logged in successfully", parent=self.parent())
        self.accept()

    def _handle_login_failure(self, error: object) -> None:
        """Called on main thread after failed login."""
        if not self.isVisible():
            return

        self._set_loading(False)
        exc: Exception = error  # type: ignore[assignment]

        if isinstance(exc, AuthenticationError):
            self._show_error(
                "Invalid email or password. Please try again."
            )
        elif isinstance(exc, NetworkError):
            self._show_error(
                "Could not connect to server.\n"
                "Please check your internet connection."
            )
        elif isinstance(exc, ApiError):
            request_id = getattr(exc, "request_id", "")
            status = getattr(exc, "status_code", 0)
            if status >= 500:
                self._show_error(
                    "Server error. Please try again later."
                    + (f"\n(Reference: {request_id})"
                       if request_id else "")
                )
            else:
                self._show_error(f"Error: {exc}")
        else:
            self._show_error(f"An unexpected error occurred: {exc}")
            logger.error("Login error: %s", exc)

    # ------------------------------------------------------------------
    # Cancel-while-worker guard
    # ------------------------------------------------------------------

    def reject(self) -> None:
        """Override reject to disconnect worker signals before closing."""
        self._detach_worker()
        super().reject()

    def accept(self) -> None:
        """Override accept to detach worker before closing."""
        self._detach_worker()
        super().accept()

    def _detach_worker(self) -> None:
        """Detach a running worker to prevent crash on destruction."""
        if self._worker is None:
            return
        try:
            self._worker.success.disconnect()
            self._worker.error.disconnect()
        except (TypeError, RuntimeError):
            pass
        if self._worker.isRunning():
            self._worker.finished.connect(self._worker.deleteLater)
            self._worker.setParent(self.parent())
        self._worker = None

    # ------------------------------------------------------------------
    # UI helpers
    # ------------------------------------------------------------------

    def _set_loading(self, loading: bool) -> None:
        self._email_input.setEnabled(not loading)
        self._password_input.setEnabled(not loading)
        self._login_button.setEnabled(not loading)
        self._cancel_button.setEnabled(True)
        if loading:
            self._login_button.setText("Signing in...")
        else:
            self._login_button.setText("Login")

    def _show_error(self, message: str) -> None:
        self._error_label.setText(message)
        self._error_label.show()

    def _hide_error(self) -> None:
        self._error_label.hide()
