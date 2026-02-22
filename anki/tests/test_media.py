"""
Tests for media download and storage functions.

Uses requests-mock to intercept HTTP calls. No Anki runtime needed.
"""

from unittest.mock import MagicMock

import requests
import requests_mock as rm

from src.api.client import FlashcardApiClient
from src.enhance.media import (
    download_image,
    download_tts,
    generate_filename,
    get_image_extension,
    save_media_file,
)
from tests.helpers import BASE_URL


# ===================================================================
# TestDownloadTts
# ===================================================================


class TestDownloadTts:
    """Tests for download_tts() via client.download()."""

    def test_download_tts_success(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Valid TTS URL returns audio bytes."""
        tts_url = "/assets/tts/abc123def456"
        audio_data = b"\xff\xfb\x90\x00" * 100  # fake MP3 bytes
        with rm.Mocker() as m:
            m.get(
                f"{BASE_URL}{tts_url}",
                content=audio_data,
                status_code=200,
            )
            result = download_tts(api_client_authed, tts_url)
            assert result == audio_data
            # Verify auth header was sent
            assert "Authorization" in m.last_request.headers
            assert m.last_request.headers["Authorization"].startswith(
                "Bearer "
            )

    def test_download_tts_timeout(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Timeout returns None without raising."""
        tts_url = "/assets/tts/timeout123"
        with rm.Mocker() as m:
            m.get(
                f"{BASE_URL}{tts_url}",
                exc=requests.exceptions.Timeout("Read timed out"),
            )
            result = download_tts(api_client_authed, tts_url)
            assert result is None

    def test_download_tts_connection_error(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Connection error returns None without raising."""
        tts_url = "/assets/tts/connfail"
        with rm.Mocker() as m:
            m.get(
                f"{BASE_URL}{tts_url}",
                exc=requests.exceptions.ConnectionError("DNS failed"),
            )
            result = download_tts(api_client_authed, tts_url)
            assert result is None

    def test_download_tts_404(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Non-200 status returns None."""
        tts_url = "/assets/tts/notfound"
        with rm.Mocker() as m:
            m.get(
                f"{BASE_URL}{tts_url}",
                status_code=404,
            )
            result = download_tts(api_client_authed, tts_url)
            assert result is None

    def test_download_tts_empty_url(
        self, api_client_authed: FlashcardApiClient,
    ) -> None:
        """Empty URL returns None immediately."""
        result = download_tts(api_client_authed, "")
        assert result is None


# ===================================================================
# TestDownloadImage
# ===================================================================


class TestDownloadImage:
    """Tests for download_image()."""

    def test_download_image_success(self) -> None:
        """Valid image URL returns image bytes."""
        image_url = "https://images.unsplash.com/photo-123?w=800"
        image_data = b"\x89PNG\r\n" * 50  # fake PNG bytes
        with rm.Mocker() as m:
            m.get(image_url, content=image_data, status_code=200)
            result = download_image(image_url)
            assert result == image_data

    def test_download_image_timeout(self) -> None:
        """Timeout returns None without raising."""
        image_url = "https://images.unsplash.com/timeout"
        with rm.Mocker() as m:
            m.get(
                image_url,
                exc=requests.exceptions.Timeout("Read timed out"),
            )
            result = download_image(image_url)
            assert result is None

    def test_download_image_connection_error(self) -> None:
        """Connection error returns None without raising."""
        image_url = "https://images.unsplash.com/connfail"
        with rm.Mocker() as m:
            m.get(
                image_url,
                exc=requests.exceptions.ConnectionError("DNS failed"),
            )
            result = download_image(image_url)
            assert result is None

    def test_download_image_empty_url(self) -> None:
        """Empty URL returns None immediately."""
        result = download_image("")
        assert result is None

    def test_download_image_server_error(self) -> None:
        """500 status returns None."""
        image_url = "https://images.unsplash.com/error"
        with rm.Mocker() as m:
            m.get(image_url, status_code=500)
            result = download_image(image_url)
            assert result is None


# ===================================================================
# TestGenerateFilename
# ===================================================================


class TestGenerateFilename:
    """Tests for generate_filename()."""

    def test_tts_front_filename(self) -> None:
        """TTS front field generates correct format."""
        result = generate_filename("1001", "front", "mp3")
        assert result == "flashcard-tools-1001-front.mp3"

    def test_tts_back_filename(self) -> None:
        """TTS back field generates correct format."""
        result = generate_filename("1001", "back", "mp3")
        assert result == "flashcard-tools-1001-back.mp3"

    def test_image_filename(self) -> None:
        """Image field generates correct format."""
        result = generate_filename("2002", "image", "jpg")
        assert result == "flashcard-tools-2002-image.jpg"

    def test_image_png_filename(self) -> None:
        """PNG extension preserved."""
        result = generate_filename("3003", "image", "png")
        assert result == "flashcard-tools-3003-image.png"


# ===================================================================
# TestGetImageExtension
# ===================================================================


class TestGetImageExtension:
    """Tests for get_image_extension()."""

    def test_jpg_url(self) -> None:
        """JPG URL returns 'jpg'."""
        url = "https://images.unsplash.com/photo-123.jpg?w=800"
        assert get_image_extension(url) == "jpg"

    def test_png_url(self) -> None:
        """PNG URL returns 'png'."""
        url = "https://example.com/image.png"
        assert get_image_extension(url) == "png"

    def test_no_extension(self) -> None:
        """URL without extension returns 'jpg' default."""
        url = "https://images.unsplash.com/photo-123?w=800"
        assert get_image_extension(url) == "jpg"

    def test_unsupported_extension(self) -> None:
        """Unsupported extension returns 'jpg' default."""
        url = "https://example.com/image.bmp"
        assert get_image_extension(url) == "jpg"

    def test_webp_url(self) -> None:
        """WebP URL returns 'webp'."""
        url = "https://example.com/image.webp"
        assert get_image_extension(url) == "webp"


# ===================================================================
# TestSaveMediaFile
# ===================================================================


class TestSaveMediaFile:
    """Tests for save_media_file()."""

    def test_save_new_file(self) -> None:
        """New file is written via col.media.write_data()."""
        col = MagicMock()
        col.media.have.return_value = False

        result = save_media_file(
            col, b"audio-data", "flashcard-tools-1-front.mp3"
        )

        assert result == "flashcard-tools-1-front.mp3"
        col.media.write_data.assert_called_once_with(
            "flashcard-tools-1-front.mp3", b"audio-data"
        )

    def test_skip_existing_file(self) -> None:
        """Existing file is not overwritten."""
        col = MagicMock()
        col.media.have.return_value = True

        result = save_media_file(
            col, b"audio-data", "flashcard-tools-1-front.mp3"
        )

        assert result == "flashcard-tools-1-front.mp3"
        col.media.write_data.assert_not_called()

    def test_save_failure_returns_none(self) -> None:
        """Exception during save returns None."""
        col = MagicMock()
        col.media.have.return_value = False
        col.media.write_data.side_effect = OSError("disk full")

        result = save_media_file(
            col, b"audio-data", "flashcard-tools-1-front.mp3"
        )

        assert result is None
