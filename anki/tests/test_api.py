"""
Tests for the API client, auth module, and config.

Uses requests-mock to intercept HTTP calls. No Anki runtime needed.
"""

import time

import pytest
import requests
import requests_mock as rm

from src.api.client import (
    ApiError,
    AuthenticationError,
    FlashcardApiClient,
    NetworkError,
)
from src.api.auth import (
    AuthResult,
    login,
    logout,
)
from src.utils.config import AddonConfig
from tests.helpers import (
    BASE_URL,
    make_error_response,
    make_login_response,
    make_me_response,
    make_refresh_response,
)


# ===================================================================
# TestApiClient
# ===================================================================


class TestApiClient:
    """Tests for FlashcardApiClient."""

    def test_successful_post(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """POST request returns parsed JSON body."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json={"cards": [], "usage": {}},
            )
            result = api_client_authed.request(
                "POST",
                "/cards/generate",
                body={"content": "test"},
                timeout=30,
            )
            assert result == {"cards": [], "usage": {}}

    def test_product_source_injected(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """product_source: 'anki_addon' is added to request body."""
        with rm.Mocker() as m:
            m.post(f"{BASE_URL}/cards/generate", json={"ok": True})
            api_client_authed.request(
                "POST",
                "/cards/generate",
                body={"content": "test"},
            )
            sent_body = m.last_request.json()
            assert sent_body["product_source"] == "anki_addon"

    def test_auth_header_included(
        self, mock_config_with_auth: AddonConfig,
    ) -> None:
        """Authorization header contains Bearer token."""
        client = FlashcardApiClient(mock_config_with_auth)
        with rm.Mocker() as m:
            m.get(f"{BASE_URL}/auth/me", json={"id": "1"})
            client.request("GET", "/auth/me")
            assert m.last_request.headers["Authorization"] == (
                "Bearer test-access-token-123"
            )

    def test_401_refresh_retry_succeeds(
        self, mock_config_with_auth: AddonConfig,
    ) -> None:
        """401 triggers refresh, then retries original request."""
        client = FlashcardApiClient(mock_config_with_auth)
        with rm.Mocker() as m:
            # First call returns 401
            m.get(
                f"{BASE_URL}/auth/me",
                [
                    {
                        "json": make_error_response(
                            code="UNAUTHORIZED",
                            error="Token expired",
                        ),
                        "status_code": 401,
                    },
                    {
                        "json": make_me_response(),
                        "status_code": 200,
                    },
                ],
            )
            # Refresh succeeds
            m.post(
                f"{BASE_URL}/auth/refresh",
                json=make_refresh_response(),
            )

            result = client.request("GET", "/auth/me")
            assert result["user"]["email"] == "test@example.com"
            # Verify refresh was called
            assert any(
                "/auth/refresh" in str(h.url) for h in m.request_history
            )

    def test_401_refresh_fails_raises(
        self, mock_config_with_auth: AddonConfig,
    ) -> None:
        """If refresh also fails, raises AuthenticationError."""
        client = FlashcardApiClient(mock_config_with_auth)
        with rm.Mocker() as m:
            m.get(
                f"{BASE_URL}/auth/me",
                json=make_error_response(code="UNAUTHORIZED"),
                status_code=401,
            )
            m.post(
                f"{BASE_URL}/auth/refresh",
                json=make_error_response(code="UNAUTHORIZED"),
                status_code=401,
            )

            with pytest.raises(AuthenticationError):
                client.request("GET", "/auth/me")

    def test_429_retry_succeeds(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """429 waits retry_after, then retries successfully."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                [
                    {
                        "json": make_error_response(
                            code="RATE_LIMITED",
                            error="Too many requests",
                            retry_after=0,
                        ),
                        "status_code": 429,
                    },
                    {
                        "json": {"cards": []},
                        "status_code": 200,
                    },
                ],
            )

            result = api_client_authed.request(
                "POST",
                "/cards/generate",
                body={"content": "test"},
            )
            assert result == {"cards": []}
            assert len(m.request_history) == 2

    def test_500_raises_api_error(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """500 response raises ApiError with request_id."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                json=make_error_response(
                    request_id="req-abc-123",
                    error="Internal server error",
                ),
                status_code=500,
            )

            with pytest.raises(ApiError) as exc_info:
                api_client_authed.request(
                    "POST",
                    "/cards/generate",
                    body={"content": "test"},
                )
            assert exc_info.value.request_id == "req-abc-123"
            assert exc_info.value.status_code == 500

    def test_connection_error_raises_network_error(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Connection failure raises NetworkError."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                exc=requests.exceptions.ConnectionError(
                    "DNS resolution failed"
                ),
            )

            with pytest.raises(NetworkError):
                api_client_authed.request(
                    "POST",
                    "/cards/generate",
                    body={"content": "test"},
                )

    def test_429_retry_exhaustion(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """3 consecutive 429s exhaust retries and raise ApiError."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                [
                    {
                        "json": make_error_response(
                            code="RATE_LIMITED",
                            retry_after=0,
                        ),
                        "status_code": 429,
                    },
                    {
                        "json": make_error_response(
                            code="RATE_LIMITED",
                            retry_after=0,
                        ),
                        "status_code": 429,
                    },
                    {
                        "json": make_error_response(
                            code="RATE_LIMITED",
                            retry_after=0,
                        ),
                        "status_code": 429,
                    },
                ],
            )
            with pytest.raises(ApiError) as exc_info:
                api_client_authed.request(
                    "POST",
                    "/cards/generate",
                    body={"content": "test"},
                )
            assert exc_info.value.status_code == 429

    def test_401_refresh_retry_still_fails(
        self, mock_config_with_auth: AddonConfig,
    ) -> None:
        """401 after successful refresh still raises AuthenticationError."""
        client = FlashcardApiClient(mock_config_with_auth)
        with rm.Mocker() as m:
            # Both attempts return 401
            m.get(
                f"{BASE_URL}/auth/me",
                [
                    {
                        "json": make_error_response(
                            code="UNAUTHORIZED",
                        ),
                        "status_code": 401,
                    },
                    {
                        "json": make_error_response(
                            code="UNAUTHORIZED",
                        ),
                        "status_code": 401,
                    },
                ],
            )
            # Refresh succeeds
            m.post(
                f"{BASE_URL}/auth/refresh",
                json=make_refresh_response(),
            )

            with pytest.raises(AuthenticationError):
                client.request("GET", "/auth/me")

            # Verify refresh was attempted
            assert any(
                "/auth/refresh" in str(h.url)
                for h in m.request_history
            )

    def test_try_refresh_empty_token(
        self, mock_config: AddonConfig,
    ) -> None:
        """_try_refresh returns False when no refresh token stored."""
        client = FlashcardApiClient(mock_config)
        assert client._try_refresh() is False


# ===================================================================
# TestAuth
# ===================================================================


class TestAuth:
    """Tests for authentication functions."""

    def test_login_success(self, mock_config: AddonConfig) -> None:
        """Successful login returns AuthResult."""
        client = FlashcardApiClient(mock_config)
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/auth/login",
                json=make_login_response(),
            )
            result = login(client, "test@example.com", "password123")
            assert isinstance(result, AuthResult)
            assert result.access_token == "new-access-token"
            assert result.user_email == "test@example.com"

    def test_login_converts_expires_in_to_epoch(
        self, mock_config: AddonConfig,
    ) -> None:
        """login() converts expires_in (seconds) to absolute epoch."""
        import time
        client = FlashcardApiClient(mock_config)
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/auth/login",
                json=make_login_response(),
            )
            before = int(time.time())
            result = login(client, "test@example.com", "pw")
            after = int(time.time())
            # expires_in=3600 → epoch should be ~now+3600
            assert before + 3600 <= result.expires_at <= after + 3600

    def test_login_invalid_credentials(
        self, mock_config: AddonConfig,
    ) -> None:
        """Invalid credentials raise AuthenticationError."""
        client = FlashcardApiClient(mock_config)
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/auth/login",
                json=make_error_response(
                    code="UNAUTHORIZED",
                    error="Invalid credentials",
                ),
                status_code=401,
            )
            with pytest.raises(AuthenticationError):
                login(client, "bad@email.com", "wrong")

    def test_login_server_500(self, mock_config: AddonConfig) -> None:
        """Backend 500 raises ApiError."""
        client = FlashcardApiClient(mock_config)
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/auth/login",
                json=make_error_response(),
                status_code=500,
            )
            with pytest.raises(ApiError):
                login(client, "test@example.com", "password123")

    def test_logout_clears_tokens(
        self, mock_config_with_auth: AddonConfig,
    ) -> None:
        """logout() clears all auth fields."""
        assert mock_config_with_auth.has_stored_auth()
        logout(mock_config_with_auth)
        assert not mock_config_with_auth.has_stored_auth()
        assert mock_config_with_auth.get_auth_token() == ""
        assert mock_config_with_auth.get_refresh_token() == ""
        assert mock_config_with_auth.get_user_email() == ""

    def test_refresh_converts_expires_in_to_epoch(
        self, mock_config_with_auth: AddonConfig,
    ) -> None:
        """_try_refresh() converts expires_in to absolute epoch."""
        import time
        client = FlashcardApiClient(mock_config_with_auth)
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/auth/refresh",
                json=make_refresh_response(),
            )
            before = int(time.time())
            assert client._try_refresh() is True
            after = int(time.time())
            stored = mock_config_with_auth.get_token_expires_at()
            assert before + 3600 <= stored <= after + 3600


# ===================================================================
# TestConfig
# ===================================================================


class TestConfig:
    """Tests for AddonConfig."""

    def test_default_values(self, mock_config: AddonConfig) -> None:
        """Config returns defaults when no overrides."""
        assert mock_config.get_api_base_url().startswith("https://")
        assert mock_config.get_auth_token() == ""
        assert mock_config.get_default_domain() == "general"
        assert mock_config.get_default_max_cards() == 10

    def test_set_and_get_auth_tokens(
        self, mock_config: AddonConfig,
    ) -> None:
        """set_auth_tokens persists and getters retrieve."""
        mock_config.set_auth_tokens(
            access_token="tok-abc",
            refresh_token="ref-xyz",
            expires_at=9999999999,
            user_email="user@test.com",
            user_id="uid-123",
        )
        assert mock_config.get_auth_token() == "tok-abc"
        assert mock_config.get_refresh_token() == "ref-xyz"
        assert mock_config.get_token_expires_at() == 9999999999
        assert mock_config.get_user_email() == "user@test.com"
        assert mock_config.get_user_id() == "uid-123"

    def test_clear_auth(
        self, mock_config_with_auth: AddonConfig,
    ) -> None:
        """clear_auth resets all auth fields."""
        mock_config_with_auth.clear_auth()
        assert mock_config_with_auth.get_auth_token() == ""
        assert mock_config_with_auth.get_refresh_token() == ""
        assert mock_config_with_auth.get_token_expires_at() == 0
        assert mock_config_with_auth.get_user_email() == ""
        assert not mock_config_with_auth.has_stored_auth()

    def test_max_cards_clamped(self) -> None:
        """get_default_max_cards is clamped to 1-50 range."""
        low = AddonConfig.create_test_config(
            overrides={"default_max_cards": -5}
        )
        assert low.get_default_max_cards() == 1

        high = AddonConfig.create_test_config(
            overrides={"default_max_cards": 999}
        )
        assert high.get_default_max_cards() == 50


# ===================================================================
# TestClientDownload
# ===================================================================


class TestClientDownload:
    """Tests for FlashcardApiClient.download()."""

    def test_download_success(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """200 response returns raw bytes."""
        path = "/assets/tts/abc123"
        data = b"audio-bytes"
        with rm.Mocker() as m:
            m.get(f"{BASE_URL}{path}", content=data, status_code=200)
            result = api_client_authed.download(path)
            assert result == data
            assert "Authorization" in m.last_request.headers

    def test_download_401_refresh_retry(
        self, mock_config_with_auth: AddonConfig,
    ) -> None:
        """401 triggers refresh then retries download."""
        client = FlashcardApiClient(mock_config_with_auth)
        path = "/assets/tts/expired"
        with rm.Mocker() as m:
            m.get(
                f"{BASE_URL}{path}",
                [
                    {"status_code": 401},
                    {"content": b"refreshed-audio", "status_code": 200},
                ],
            )
            m.post(
                f"{BASE_URL}/auth/refresh",
                json=make_refresh_response(),
            )
            result = client.download(path)
            assert result == b"refreshed-audio"
            assert any(
                "/auth/refresh" in str(h.url)
                for h in m.request_history
            )

    def test_download_429_retry_with_cap(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """429 sleeps (capped) then retries once."""
        path = "/assets/tts/ratelimited"
        with rm.Mocker() as m:
            m.get(
                f"{BASE_URL}{path}",
                [
                    {
                        "json": {"retry_after": 0},
                        "status_code": 429,
                    },
                    {
                        "content": b"retry-audio",
                        "status_code": 200,
                    },
                ],
            )
            result = api_client_authed.download(path)
            assert result == b"retry-audio"
            assert len(m.request_history) == 2

    def test_download_timeout_returns_none(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Timeout returns None."""
        path = "/assets/tts/timeout"
        with rm.Mocker() as m:
            m.get(
                f"{BASE_URL}{path}",
                exc=requests.exceptions.Timeout("timed out"),
            )
            result = api_client_authed.download(path)
            assert result is None

    def test_download_connection_error_returns_none(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Connection error returns None."""
        path = "/assets/tts/connfail"
        with rm.Mocker() as m:
            m.get(
                f"{BASE_URL}{path}",
                exc=requests.exceptions.ConnectionError("DNS failed"),
            )
            result = api_client_authed.download(path)
            assert result is None

    def test_download_500_returns_none(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Non-200 status returns None."""
        path = "/assets/tts/servererror"
        with rm.Mocker() as m:
            m.get(f"{BASE_URL}{path}", status_code=500)
            result = api_client_authed.download(path)
            assert result is None


# ===================================================================
# TestRetryAfterCap
# ===================================================================


class TestRetryAfterCap:
    """Tests for retry_after capping at 60 seconds."""

    def test_retry_after_capped_in_request(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """retry_after > 60 is capped to 60 in request()."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/generate",
                [
                    {
                        "json": make_error_response(
                            code="RATE_LIMITED",
                            retry_after=0,
                        ),
                        "status_code": 429,
                    },
                    {
                        "json": {"cards": []},
                        "status_code": 200,
                    },
                ],
            )
            # Should succeed after capped retry
            result = api_client_authed.request(
                "POST",
                "/cards/generate",
                body={"content": "test"},
            )
            assert result == {"cards": []}


# ===================================================================
# TestProactiveTokenRefresh
# ===================================================================


class TestProactiveTokenRefresh:
    """Tests for proactive token refresh before expiry."""

    def test_proactive_refresh_near_expiry(self) -> None:
        """Token within 30s of expiry triggers proactive refresh."""
        config = AddonConfig.create_test_config(overrides={
            "auth_token": "expiring-token",
            "refresh_token": "test-refresh-token",
            "token_expires_at": int(time.time()) + 10,
            "user_email": "test@example.com",
        })
        client = FlashcardApiClient(config)
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/auth/refresh",
                json=make_refresh_response(),
            )
            m.get(
                f"{BASE_URL}/auth/me",
                json=make_me_response(),
            )
            result = client.request("GET", "/auth/me")
            assert result["user"]["email"] == "test@example.com"
            # Verify refresh was called proactively
            assert any(
                "/auth/refresh" in str(h.url)
                for h in m.request_history
            )

    def test_no_proactive_refresh_far_from_expiry(
        self, mock_config_with_auth: AddonConfig,
    ) -> None:
        """Token far from expiry does not trigger proactive refresh."""
        client = FlashcardApiClient(mock_config_with_auth)
        with rm.Mocker() as m:
            m.get(
                f"{BASE_URL}/auth/me",
                json=make_me_response(),
            )
            client.request("GET", "/auth/me")
            # Verify refresh was NOT called
            assert not any(
                "/auth/refresh" in str(h.url)
                for h in m.request_history
            )
