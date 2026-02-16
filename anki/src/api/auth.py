"""
Authentication module for the Flashcard Tools API.

Provides login and logout operations.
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
from .client import FlashcardApiClient


@dataclass
class AuthResult:
    """Result of a successful login or refresh."""
    access_token: str
    refresh_token: str
    expires_at: int
    user_email: str
    user_id: str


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
