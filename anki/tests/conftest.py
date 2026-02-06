"""
Shared test fixtures for the Flashcard Tools add-on.

Provides mock config and client fixtures that eliminate all
Anki runtime dependencies.
"""

import time

import pytest

from src.utils.config import AddonConfig
from src.api.client import FlashcardApiClient


@pytest.fixture
def mock_config() -> AddonConfig:
    """Config with default values, no auth."""
    return AddonConfig.create_test_config()


@pytest.fixture
def mock_config_with_auth() -> AddonConfig:
    """Config with pre-populated auth tokens (valid for 1 hour)."""
    return AddonConfig.create_test_config(overrides={
        "auth_token": "test-access-token-123",
        "refresh_token": "test-refresh-token-456",
        "token_expires_at": int(time.time()) + 3600,
        "user_email": "test@example.com",
        "user_id": "user-uuid-789",
    })


@pytest.fixture
def mock_config_expired_token() -> AddonConfig:
    """Config with an expired token but valid refresh token."""
    return AddonConfig.create_test_config(overrides={
        "auth_token": "expired-token",
        "refresh_token": "valid-refresh-token",
        "token_expires_at": int(time.time()) - 3600,
        "user_email": "test@example.com",
        "user_id": "user-uuid-789",
    })


@pytest.fixture
def api_client(mock_config: AddonConfig) -> FlashcardApiClient:
    """API client with default config (no auth)."""
    return FlashcardApiClient(mock_config)


@pytest.fixture
def api_client_authed(
    mock_config_with_auth: AddonConfig,
) -> FlashcardApiClient:
    """API client with valid auth tokens."""
    return FlashcardApiClient(mock_config_with_auth)
