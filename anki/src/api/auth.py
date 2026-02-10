"""
Authentication module for the Flashcard Tools API.

Provides login, refresh, verify, and logout operations.
All functions that make HTTP requests are blocking and must be
called from background threads.

No singletons — client and config are passed as arguments.
"""

import time
from dataclasses import dataclass
from typing import Any, Dict

from ..utils.config import AddonConfig
from ..utils.logging import logger
from . import endpoints
from .client import (
    AuthenticationError,
    FlashcardApiClient,
    NetworkError,
)


@dataclass
class AuthResult:
    """Result of a successful login or refresh."""
    access_token: str
    refresh_token: str
    expires_at: int
    user_email: str
    user_id: str


@dataclass
class AuthState:
    """Current authentication state."""
    is_authenticated: bool
    user_email: str
    token_expires_at: int


def login(
    client: FlashcardApiClient,
    email: str,
    password: str,
) -> AuthResult:
    """
    Authenticate with email and password.

    Raises:
        AuthenticationError: Invalid credentials (401)
        ApiError: Server error or other HTTP error
        NetworkError: Connection failure
    """
    response: Dict[str, Any] = client.request(
        "POST",
        endpoints.AUTH_LOGIN,
        body={"email": email, "password": password},
        timeout=endpoints.TIMEOUT_AUTH,
        authenticated=False,
        retry_on_401=False,
        inject_product_source=False,
    )

    user = response.get("user", {})
    return AuthResult(
        access_token=str(response.get("access_token", "")),
        refresh_token=str(response.get("refresh_token", "")),
        expires_at=int(time.time()) + int(response.get("expires_in", 0)),
        user_email=str(user.get("email", "")),
        user_id=str(user.get("id", "")),
    )


def logout(config: AddonConfig) -> None:
    """Clear all stored authentication data."""
    config.clear_auth()
    logger.info("User logged out, tokens cleared")


def verify_auth(
    client: FlashcardApiClient,
    config: AddonConfig,
) -> AuthState:
    """
    Check current authentication state.

    1. No stored token → not authenticated
    2. Token expired (60s buffer) → try client.try_refresh()
    3. Token valid locally → GET /auth/me to verify with server

    Network errors are treated as "assume still authenticated"
    to support graceful offline usage.
    """
    token = config.get_auth_token()
    if not token:
        return AuthState(
            is_authenticated=False,
            user_email="",
            token_expires_at=0,
        )

    expires_at = config.get_token_expires_at()

    # Check local expiry with 60-second buffer
    if expires_at > 0 and time.time() > (expires_at - 60):
        if client.try_refresh():
            return AuthState(
                is_authenticated=True,
                user_email=config.get_user_email(),
                token_expires_at=config.get_token_expires_at(),
            )
        else:
            logout(config)
            return AuthState(
                is_authenticated=False,
                user_email="",
                token_expires_at=0,
            )

    # Token looks valid locally — verify with server
    try:
        response = client.request(
            "GET",
            endpoints.AUTH_ME,
            timeout=endpoints.TIMEOUT_AUTH,
            retry_on_401=True,
        )
        return AuthState(
            is_authenticated=True,
            user_email=str(
                response.get("user", {}).get("email", "")
            ),
            token_expires_at=expires_at,
        )
    except AuthenticationError:
        logout(config)
        return AuthState(
            is_authenticated=False,
            user_email="",
            token_expires_at=0,
        )
    except NetworkError:
        # Assume still authenticated if we can't reach the server
        return AuthState(
            is_authenticated=True,
            user_email=config.get_user_email(),
            token_expires_at=expires_at,
        )
