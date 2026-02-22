"""
HTTP client for the Flashcard Tools Backend API.

All methods are blocking and intended to be called from background
threads (via ApiWorker). Never call from the main/UI thread.

No module-level singletons — instantiated by the controller.
"""

import time
from typing import Any, Dict, Optional, Tuple

import requests

from ..utils.config import AddonConfig
from ..utils.logging import logger
from . import endpoints


# ---------------------------------------------------------------------------
# Exceptions
# ---------------------------------------------------------------------------

class ApiError(Exception):
    """Base exception for all API errors."""

    def __init__(
        self,
        message: str,
        request_id: str = "",
        status_code: int = 0,
        retry_after: int = 0,
    ) -> None:
        super().__init__(message)
        self.request_id = request_id
        self.status_code = status_code
        self.retry_after = retry_after


class AuthenticationError(ApiError):
    """401 UNAUTHORIZED — triggers token refresh or re-login."""
    pass


class NetworkError(ApiError):
    """Connection, timeout, or DNS failures."""
    pass


# ---------------------------------------------------------------------------
# Client
# ---------------------------------------------------------------------------

_MAX_RATE_LIMIT_RETRIES = 2
_MAX_RETRY_AFTER = 60


class FlashcardApiClient:
    """
    HTTP client wrapper for the Flashcard Tools Backend.

    Handles:
    - Authorization header injection
    - product_source injection into request bodies
    - 401 → token refresh → retry (once)
    - 429 → sleep(retry_after) → retry (up to 2 times)
    - Error mapping to typed exceptions
    """

    def __init__(self, config: AddonConfig) -> None:
        self._config = config
        self._session = requests.Session()

    @property
    def base_url(self) -> str:
        return self._config.get_api_base_url()

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    def request(
        self,
        method: str,
        path: str,
        *,
        body: Optional[Dict[str, Any]] = None,
        timeout: int = endpoints.TIMEOUT_DEFAULT,
        authenticated: bool = True,
        retry_on_401: bool = True,
        inject_product_source: bool = True,
    ) -> Dict[str, Any]:
        """Make an HTTP request to the backend. Returns parsed JSON."""

        if inject_product_source and body is not None:
            body = dict(body)
            body["product_source"] = "anki_addon"

        url = f"{self.base_url}{path}"
        headers = self._build_headers(authenticated)

        # Proactively refresh token if near expiry (within 30s)
        if authenticated:
            expires_at = self._config.get_token_expires_at()
            if expires_at and time.time() > expires_at - 30:
                logger.info("Token near expiry, refreshing proactively")
                if self._try_refresh():
                    headers = self._build_headers(authenticated)

        rate_limit_retries = 0

        while True:
            status_code, response_body = self._do_request(
                method, url, headers, body, timeout
            )

            if 200 <= status_code < 300:
                return response_body

            # 401 → refresh → retry once
            if (status_code == 401
                    and retry_on_401
                    and authenticated):
                logger.info("Got 401, attempting token refresh")
                if self._try_refresh():
                    headers = self._build_headers(authenticated)
                    status_code, response_body = self._do_request(
                        method, url, headers, body, timeout
                    )
                    if 200 <= status_code < 300:
                        return response_body
                # Refresh failed or retry still 401 — fall through

            # 429 → retry with backoff
            if (status_code == 429
                    and rate_limit_retries < _MAX_RATE_LIMIT_RETRIES):
                raw_retry = int(
                    response_body.get("retry_after", 1)
                )
                retry_after = min(raw_retry, _MAX_RETRY_AFTER)
                if raw_retry > _MAX_RETRY_AFTER:
                    logger.warning(
                        "Server retry_after %ds exceeds cap, "
                        "using %ds", raw_retry, _MAX_RETRY_AFTER,
                    )
                logger.info(
                    "Rate limited, retrying after %ds", retry_after
                )
                time.sleep(retry_after)
                rate_limit_retries += 1
                continue

            # Map to exception and raise
            self._raise_for_status(status_code, response_body)

    def download(
        self,
        path: str,
        *,
        timeout: int = endpoints.TIMEOUT_TTS,
    ) -> Optional[bytes]:
        """Download raw bytes from a backend path with auth/retry.

        Provides 401→refresh→retry and 429→sleep(capped)→retry,
        matching the resilience of request() but returning bytes
        instead of parsed JSON.

        Returns raw bytes on success, None on any failure.
        """
        url = f"{self.base_url}{path}"
        token = self._config.get_auth_token()
        headers: Dict[str, str] = {}
        if token:
            headers["Authorization"] = f"Bearer {token}"

        try:
            response = self._session.get(
                url, headers=headers, timeout=timeout,
            )
        except requests.exceptions.RequestException as exc:
            logger.warning("Download failed: %s — %s", path, exc)
            return None

        # 401 → refresh → retry once
        if response.status_code == 401:
            logger.info("Download got 401, attempting token refresh")
            if self._try_refresh():
                new_token = self._config.get_auth_token()
                if new_token:
                    headers["Authorization"] = f"Bearer {new_token}"
                try:
                    response = self._session.get(
                        url, headers=headers, timeout=timeout,
                    )
                except requests.exceptions.RequestException as exc:
                    logger.warning(
                        "Download retry failed: %s — %s", path, exc,
                    )
                    return None

        # 429 → sleep(capped) → retry once
        if response.status_code == 429:
            try:
                body = response.json()
            except ValueError:
                body = {}
            raw_retry = int(body.get("retry_after", 1))
            retry_after = min(raw_retry, _MAX_RETRY_AFTER)
            if raw_retry > _MAX_RETRY_AFTER:
                logger.warning(
                    "Download retry_after %ds exceeds cap, "
                    "using %ds", raw_retry, _MAX_RETRY_AFTER,
                )
            logger.info(
                "Download rate limited, retrying after %ds",
                retry_after,
            )
            time.sleep(retry_after)
            try:
                response = self._session.get(
                    url, headers=headers, timeout=timeout,
                )
            except requests.exceptions.RequestException as exc:
                logger.warning(
                    "Download retry failed: %s — %s", path, exc,
                )
                return None

        if response.status_code == 200:
            return response.content

        logger.warning(
            "Download failed: %d %s", response.status_code, path,
        )
        return None

    def _try_refresh(self) -> bool:
        """
        Attempt to refresh the auth token using the stored refresh token.

        Returns True if successful and config is updated with new tokens.
        Returns False if refresh fails for any reason.
        """
        refresh_token = self._config.get_refresh_token()
        if not refresh_token:
            return False

        try:
            url = f"{self.base_url}{endpoints.AUTH_REFRESH}"
            headers = {"Content-Type": "application/json"}
            status_code, response_body = self._do_request(
                "POST",
                url,
                headers,
                {"refresh_token": refresh_token},
                endpoints.TIMEOUT_AUTH,
            )

            if 200 <= status_code < 300:
                self._config.set_auth_tokens(
                    access_token=str(response_body.get(
                        "access_token", ""
                    )),
                    refresh_token=str(response_body.get(
                        "refresh_token", ""
                    )),
                    expires_at=int(time.time()) + int(
                        response_body.get("expires_in", 0)
                    ),
                )
                logger.info("Token refresh successful")
                return True

            logger.info(
                "Token refresh failed with status %d", status_code
            )
            return False

        except NetworkError:
            logger.info("Token refresh failed: network error")
            return False

    # ------------------------------------------------------------------
    # Internal helpers
    # ------------------------------------------------------------------

    def _build_headers(self, authenticated: bool) -> Dict[str, str]:
        headers: Dict[str, str] = {
            "Content-Type": "application/json",
        }
        if authenticated:
            token = self._config.get_auth_token()
            if token:
                headers["Authorization"] = f"Bearer {token}"
        return headers

    def _do_request(
        self,
        method: str,
        url: str,
        headers: Dict[str, str],
        body: Optional[Dict[str, Any]],
        timeout: int,
    ) -> Tuple[int, Dict[str, Any]]:
        """Execute HTTP request. Returns (status_code, parsed_body)."""
        try:
            response = self._session.request(
                method=method,
                url=url,
                headers=headers,
                json=body,
                timeout=timeout,
            )
            try:
                response_body: Dict[str, Any] = response.json()
            except ValueError:
                response_body = {
                    "error": response.text[:500],
                    "request_id": "",
                }
            return response.status_code, response_body

        except requests.exceptions.Timeout:
            logger.error("Request timed out: %s %s", method, url)
            raise NetworkError("Request timed out")
        except requests.exceptions.ConnectionError as exc:
            logger.error(
                "Connection error: %s %s — %s", method, url, exc
            )
            raise NetworkError("Could not connect to server")
        except requests.exceptions.RequestException as exc:
            logger.error("Request error: %s %s — %s", method, url, exc)
            raise NetworkError(f"Network error: {exc}")

    def _raise_for_status(
        self,
        status_code: int,
        response_body: Dict[str, Any],
    ) -> None:
        """Map HTTP error to typed exception. Always raises."""
        request_id = str(response_body.get("request_id", ""))
        error_msg = str(response_body.get("error", "Unknown error"))
        retry_after = min(
            int(response_body.get("retry_after", 0)),
            _MAX_RETRY_AFTER,
        )

        if status_code == 401:
            raise AuthenticationError(
                error_msg, request_id, status_code
            )

        raise ApiError(
            error_msg, request_id, status_code, retry_after
        )
