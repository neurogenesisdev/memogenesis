"""
Tests for shared dialog helper functions.

No Anki runtime needed — format_api_error is a pure function.
Mocks aqt.qt temporarily to import the module, then cleans up.
"""

import sys
from unittest.mock import MagicMock

from src.api.client import ApiError, AuthenticationError, NetworkError

# helpers.py and api/worker.py import from aqt.qt at module level.
# Temporarily mock these so the import succeeds, then remove the
# mock so __init__.py's try/except ImportError path still works.
_aqt_present = "aqt" in sys.modules
_aqt_qt_present = "aqt.qt" in sys.modules

if not _aqt_present:
    sys.modules["aqt"] = MagicMock()
if not _aqt_qt_present:
    sys.modules["aqt.qt"] = MagicMock()

from src.ui.dialogs.helpers import format_api_error  # noqa: E402

if not _aqt_present:
    del sys.modules["aqt"]
if not _aqt_qt_present:
    del sys.modules["aqt.qt"]


# ===================================================================
# TestFormatApiError
# ===================================================================


class TestFormatApiError:
    """Tests for format_api_error() error message mapping."""

    def test_authentication_error(self) -> None:
        """AuthenticationError maps to 'log in again' message."""
        result = format_api_error(
            AuthenticationError("bad"), "generating cards"
        )
        assert "log in again" in result

    def test_network_error_timeout(self) -> None:
        """NetworkError with 'timed out' maps to timeout message."""
        result = format_api_error(
            NetworkError("Request timed out"), "generating cards"
        )
        assert "timed out" in result

    def test_network_error_generic(self) -> None:
        """Generic NetworkError maps to connection message."""
        result = format_api_error(
            NetworkError("DNS fail"), "generating cards"
        )
        assert "connect to server" in result

    def test_api_error_400(self) -> None:
        """400 ApiError maps to 'Invalid request' message."""
        result = format_api_error(
            ApiError("bad", status_code=400), "generating cards"
        )
        assert "Invalid request" in result

    def test_api_error_402(self) -> None:
        """402 ApiError maps to upgrade message with action and URL."""
        result = format_api_error(
            ApiError("limit", status_code=402), "generating cards"
        )
        assert "generating cards" in result
        assert "memogenesis.com/pricing" in result

    def test_api_error_402_custom_url(self) -> None:
        """402 uses custom web_app_url when provided."""
        result = format_api_error(
            ApiError("limit", status_code=402),
            "enhancing cards",
            web_app_url="https://staging.memogenesis.com",
        )
        assert "staging.memogenesis.com/pricing" in result

    def test_api_error_413(self) -> None:
        """413 ApiError maps to 'too large' message."""
        result = format_api_error(
            ApiError("big", status_code=413), "generating cards"
        )
        assert "too large" in result

    def test_api_error_500_with_request_id(self) -> None:
        """500 ApiError includes 'Server error' and request_id."""
        result = format_api_error(
            ApiError("fail", request_id="req-123", status_code=500),
            "generating cards",
        )
        assert "Server error" in result
        assert "req-123" in result

    def test_generic_exception(self) -> None:
        """Non-API exception maps to 'unexpected error' message."""
        result = format_api_error(
            ValueError("oops"), "generating cards"
        )
        assert "unexpected error" in result
