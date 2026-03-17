"""
Tests for deck indexing API client, config accessors, and needs_reindex logic.

Uses requests-mock for HTTP interception. No Anki runtime needed.
"""

import time
from datetime import datetime, timedelta, timezone

import pytest
import requests_mock as rm

from src.api.client import ApiError, FlashcardApiClient
from src.api.deck_index import (
    CleanupResult,
    IndexBatchResult,
    cleanup_stale_vectors,
    index_deck_batch,
)
from src.utils.config import AddonConfig
from tests.helpers import BASE_URL, make_error_response


# ==================================================================
# index_deck_batch
# ==================================================================

class TestIndexDeckBatch:
    """Tests for index_deck_batch()."""

    def test_successful_index(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Returns IndexBatchResult on success."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/deck-index",
                json={
                    "request_id": "req-123",
                    "indexed": 3,
                    "failed": 0,
                },
            )
            result = index_deck_batch(
                api_client_authed,
                [
                    {"note_id": "100", "front": "Q1"},
                    {"note_id": "101", "front": "Q2"},
                    {"note_id": "102", "front": "Q3"},
                ],
                deck_id="12345",
                domain="general",
            )
            assert isinstance(result, IndexBatchResult)
            assert result.indexed == 3
            assert result.failed == 0
            assert result.request_id == "req-123"

    def test_request_body_structure(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Request body has correct structure."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/deck-index",
                json={"request_id": "r", "indexed": 1, "failed": 0},
            )
            index_deck_batch(
                api_client_authed,
                [{"note_id": "100", "front": "Q1"}],
                deck_id="12345",
                domain="lang",
            )
            body = m.last_request.json()
            assert body["action"] == "index"
            assert body["deck_id"] == "12345"
            assert body["domain"] == "lang"
            assert body["product_source"] == "anki_addon"
            assert len(body["cards"]) == 1
            assert body["cards"][0]["note_id"] == "100"

    def test_partial_failure(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Handles partial indexing failure."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/deck-index",
                json={
                    "request_id": "r",
                    "indexed": 2,
                    "failed": 1,
                },
            )
            result = index_deck_batch(
                api_client_authed,
                [{"note_id": "1", "front": "Q"}],
                deck_id="1",
                domain="general",
            )
            assert result.indexed == 2
            assert result.failed == 1

    def test_401_raises_auth_error(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """401 response raises ApiError."""
        with rm.Mocker() as m:
            # Auth refresh also fails
            m.post(
                f"{BASE_URL}/auth/refresh",
                json=make_error_response("UNAUTHORIZED"),
                status_code=401,
            )
            m.post(
                f"{BASE_URL}/cards/deck-index",
                json=make_error_response("UNAUTHORIZED"),
                status_code=401,
            )
            with pytest.raises(ApiError):
                index_deck_batch(
                    api_client_authed,
                    [{"note_id": "1", "front": "Q"}],
                    deck_id="1",
                    domain="general",
                )

    def test_500_raises_api_error(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """500 response raises ApiError."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/deck-index",
                json=make_error_response("INTERNAL_ERROR"),
                status_code=500,
            )
            with pytest.raises(ApiError):
                index_deck_batch(
                    api_client_authed,
                    [{"note_id": "1", "front": "Q"}],
                    deck_id="1",
                    domain="general",
                )


# ==================================================================
# cleanup_stale_vectors
# ==================================================================

class TestCleanupStaleVectors:
    """Tests for cleanup_stale_vectors()."""

    def test_successful_cleanup(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Returns CleanupResult on success."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/deck-index",
                json={
                    "request_id": "req-456",
                    "stale_deleted": 5,
                },
            )
            result = cleanup_stale_vectors(
                api_client_authed,
                deck_id="12345",
                all_note_ids=["100", "101"],
            )
            assert isinstance(result, CleanupResult)
            assert result.stale_deleted == 5
            assert result.request_id == "req-456"

    def test_request_body_structure(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Request body has cleanup action."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/deck-index",
                json={"request_id": "r", "stale_deleted": 0},
            )
            cleanup_stale_vectors(
                api_client_authed,
                deck_id="999",
                all_note_ids=["1", "2", "3"],
            )
            body = m.last_request.json()
            assert body["action"] == "cleanup"
            assert body["deck_id"] == "999"
            assert body["all_note_ids"] == ["1", "2", "3"]
            assert body["product_source"] == "anki_addon"

    def test_empty_note_ids(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Empty all_note_ids means delete all vectors for deck."""
        with rm.Mocker() as m:
            m.post(
                f"{BASE_URL}/cards/deck-index",
                json={"request_id": "r", "stale_deleted": 100},
            )
            result = cleanup_stale_vectors(
                api_client_authed,
                deck_id="1",
                all_note_ids=[],
            )
            assert result.stale_deleted == 100
            body = m.last_request.json()
            assert body["all_note_ids"] == []


# ==================================================================
# Config: needs_reindex
# ==================================================================

class TestNeedsReindex:
    """Tests for config.needs_reindex() logic."""

    def test_never_indexed(self, mock_config: AddonConfig) -> None:
        """Returns True when deck was never indexed."""
        assert mock_config.needs_reindex(12345, 100) is True

    def test_count_changed(self, mock_config: AddonConfig) -> None:
        """Returns True when card count changed."""
        now = datetime.now(timezone.utc).isoformat()
        mock_config.set_indexed_deck(12345, 100, now)
        assert mock_config.needs_reindex(12345, 150) is True

    def test_time_expired(self, mock_config: AddonConfig) -> None:
        """Returns True when last indexed >24h ago."""
        old = (
            datetime.now(timezone.utc) - timedelta(hours=25)
        ).isoformat()
        mock_config.set_indexed_deck(12345, 100, old)
        assert mock_config.needs_reindex(12345, 100) is True

    def test_fresh_and_same_count(
        self, mock_config: AddonConfig,
    ) -> None:
        """Returns False when recently indexed with same count."""
        now = datetime.now(timezone.utc).isoformat()
        mock_config.set_indexed_deck(12345, 100, now)
        assert mock_config.needs_reindex(12345, 100) is False

    def test_different_deck_ids_independent(
        self, mock_config: AddonConfig,
    ) -> None:
        """Different deck IDs tracked independently."""
        now = datetime.now(timezone.utc).isoformat()
        mock_config.set_indexed_deck(111, 50, now)
        # Deck 222 never indexed
        assert mock_config.needs_reindex(111, 50) is False
        assert mock_config.needs_reindex(222, 50) is True


# ==================================================================
# Config: indexed_decks accessors
# ==================================================================

class TestIndexedDecksConfig:
    """Tests for indexed_decks config accessors."""

    def test_default_empty(self, mock_config: AddonConfig) -> None:
        """Default indexed_decks is empty dict."""
        assert mock_config.get_indexed_decks() == {}

    def test_set_and_get(self, mock_config: AddonConfig) -> None:
        """Can set and retrieve indexed deck info."""
        mock_config.set_indexed_deck(12345, 500, "2026-03-17T10:00:00+00:00")
        info = mock_config.get_indexed_deck(12345)
        assert info is not None
        assert info["card_count"] == 500
        assert info["last_indexed"] == "2026-03-17T10:00:00+00:00"

    def test_get_nonexistent(self, mock_config: AddonConfig) -> None:
        """Returns None for non-existent deck."""
        assert mock_config.get_indexed_deck(99999) is None

    def test_update_existing(self, mock_config: AddonConfig) -> None:
        """Updating an existing deck overwrites it."""
        mock_config.set_indexed_deck(1, 100, "2026-03-01T00:00:00+00:00")
        mock_config.set_indexed_deck(1, 200, "2026-03-17T00:00:00+00:00")
        info = mock_config.get_indexed_deck(1)
        assert info is not None
        assert info["card_count"] == 200
