"""
Deck indexer orchestrator for the Flashcard Tools add-on.

Coordinates three phases:
  1. Chunked main-thread reads (100 notes per chunk via QTimer)
  2. Sequential batched background uploads (500 cards per batch via ApiWorker)
  3. Stale vector cleanup (single background call)

Uses QObject (not QThread) because it coordinates two execution contexts:
main-thread reads (Anki collection) and background-thread uploads (ApiWorker).
"""

import re
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Dict, List, Optional

from aqt import mw as _mw
from aqt.qt import QObject, QTimer, pyqtSignal

from ..utils.config import AddonConfig
from ..utils.logging import logger
from .client import FlashcardApiClient
from .deck_index import (
    IndexBatchResult,
    cleanup_stale_vectors,
    index_deck_batch,
)
from .worker import ApiWorker

_HTML_TAG_RE = re.compile(r"<[^>]*>")
_READ_CHUNK_SIZE = 100
_UPLOAD_BATCH_SIZE = 500


@dataclass
class DeckIndexProgress:
    """Progress info emitted during indexing."""
    phase: str  # "reading", "indexing", "cleanup"
    current: int
    total: int
    message: str = ""


@dataclass
class DeckIndexResult:
    """Final result of deck indexing."""
    total_read: int
    total_indexed: int
    total_failed: int
    stale_deleted: int
    errors: List[str] = field(default_factory=list)


class DeckIndexer(QObject):
    """Orchestrates deck indexing into Vectorize.

    Signals:
        progress(DeckIndexProgress): Emitted during each phase.
        finished(DeckIndexResult): Emitted when complete.
        error(Exception): Emitted on fatal error.
    """

    progress = pyqtSignal(object)
    finished = pyqtSignal(object)
    error = pyqtSignal(object)

    def __init__(
        self,
        config: AddonConfig,
        client: FlashcardApiClient,
        deck_id: int,
        domain: str,
        parent: Optional[QObject] = None,
    ) -> None:
        super().__init__(parent)
        self._config = config
        self._client = client
        self._deck_id = deck_id
        self._domain = domain
        self._cancelled = False

        # State
        self._all_nids: List[int] = []
        self._cards: List[Dict[str, str]] = []
        self._read_offset = 0
        self._batch_index = 0
        self._total_indexed = 0
        self._total_failed = 0
        self._errors: List[str] = []
        self._worker: Optional[ApiWorker] = None

    def cancel(self) -> None:
        """Request cancellation. Thread-safe."""
        self._cancelled = True
        if self._worker is not None:
            self._worker.interrupt()

    def start(self) -> None:
        """Begin the indexing process."""
        logger.info(
            "Starting deck index for deck_id=%d, domain=%s",
            self._deck_id, self._domain,
        )
        self._phase1_start_read()

    # ------------------------------------------------------------------
    # Phase 1: Chunked main-thread reads
    # ------------------------------------------------------------------

    def _phase1_start_read(self) -> None:
        """Kick off chunked note reading."""
        if _mw is None or _mw.col is None:
            self.error.emit(RuntimeError("Anki collection not available"))
            return

        try:
            deck = _mw.col.decks.get(self._deck_id)
            if deck is None:
                self.error.emit(
                    RuntimeError(f"Deck {self._deck_id} not found")
                )
                return
            deck_name: str = deck["name"]
            self._all_nids = list(
                _mw.col.find_notes(f'"deck:{deck_name}"')
            )
        except Exception as exc:
            self.error.emit(exc)
            return

        total = len(self._all_nids)
        logger.info("Found %d notes in deck %d", total, self._deck_id)

        if total == 0:
            # Empty deck — skip to cleanup
            self._phase3_cleanup()
            return

        self._read_offset = 0
        self._cards = []
        self.progress.emit(DeckIndexProgress(
            phase="reading", current=0, total=total,
            message=f"Reading {total} notes...",
        ))
        QTimer.singleShot(0, self._phase1_read_chunk)

    def _phase1_read_chunk(self) -> None:
        """Read one chunk of notes on the main thread."""
        if self._cancelled:
            self._emit_cancelled()
            return

        if _mw is None or _mw.col is None:
            self.error.emit(RuntimeError("Anki collection not available"))
            return

        total = len(self._all_nids)
        end = min(self._read_offset + _READ_CHUNK_SIZE, total)
        chunk_nids = self._all_nids[self._read_offset:end]

        try:
            for nid in chunk_nids:
                note = _mw.col.get_note(nid)
                if note.fields:
                    front = _HTML_TAG_RE.sub("", note.fields[0])
                    front = front.strip()
                    if front:
                        self._cards.append({
                            "note_id": str(nid),
                            "front": front,
                        })
        except Exception as exc:
            self.error.emit(exc)
            return

        self._read_offset = end
        self.progress.emit(DeckIndexProgress(
            phase="reading",
            current=self._read_offset,
            total=total,
            message=f"Read {self._read_offset}/{total} notes",
        ))

        if self._read_offset < total:
            QTimer.singleShot(0, self._phase1_read_chunk)
        else:
            logger.info(
                "Read complete: %d cards with content from %d notes",
                len(self._cards), total,
            )
            if len(self._cards) == 0:
                # All notes had empty fronts — skip to cleanup
                self._phase3_cleanup()
            else:
                self._phase2_start_upload()

    # ------------------------------------------------------------------
    # Phase 2: Sequential batched uploads
    # ------------------------------------------------------------------

    def _phase2_start_upload(self) -> None:
        """Start uploading batches sequentially."""
        self._batch_index = 0
        self._total_indexed = 0
        self._total_failed = 0
        self._phase2_upload_next_batch()

    def _phase2_upload_next_batch(self) -> None:
        """Upload the next batch via ApiWorker."""
        if self._cancelled:
            self._emit_cancelled()
            return

        total_cards = len(self._cards)
        start = self._batch_index * _UPLOAD_BATCH_SIZE
        if start >= total_cards:
            # All batches done — proceed to cleanup
            self._phase3_cleanup()
            return

        end = min(start + _UPLOAD_BATCH_SIZE, total_cards)
        batch = self._cards[start:end]
        batch_num = self._batch_index + 1
        total_batches = (
            (total_cards + _UPLOAD_BATCH_SIZE - 1)
            // _UPLOAD_BATCH_SIZE
        )

        self.progress.emit(DeckIndexProgress(
            phase="indexing",
            current=start,
            total=total_cards,
            message=f"Indexing batch {batch_num}/{total_batches}...",
        ))

        self._worker = ApiWorker(
            index_deck_batch,
            self._client,
            batch,
            str(self._deck_id),
            self._domain,
            parent=self,
        )
        self._worker.success.connect(self._on_batch_success)
        self._worker.error.connect(self._on_batch_error)
        self._worker.start()

    def _on_batch_success(self, result: object) -> None:
        """Handle successful batch upload."""
        batch_result: IndexBatchResult = result  # type: ignore[assignment]
        self._total_indexed += batch_result.indexed
        self._total_failed += batch_result.failed
        self._batch_index += 1
        self._worker = None

        # Chain: start next batch
        self._phase2_upload_next_batch()

    def _on_batch_error(self, err: object) -> None:
        """Handle batch upload failure — stop and report partial progress."""
        exc: Exception = err  # type: ignore[assignment]
        self._errors.append(f"Batch {self._batch_index + 1}: {exc}")
        self._worker = None
        logger.error(
            "Deck index batch %d failed: %s",
            self._batch_index + 1, exc,
        )

        # Stop uploading on error — report partial progress
        self._emit_result()

    # ------------------------------------------------------------------
    # Phase 3: Cleanup stale vectors
    # ------------------------------------------------------------------

    def _phase3_cleanup(self) -> None:
        """Clean up stale vectors via single background call."""
        if self._cancelled:
            self._emit_cancelled()
            return

        all_note_ids = [str(nid) for nid in self._all_nids]

        self.progress.emit(DeckIndexProgress(
            phase="cleanup",
            current=0,
            total=1,
            message="Cleaning up stale vectors...",
        ))

        self._worker = ApiWorker(
            cleanup_stale_vectors,
            self._client,
            str(self._deck_id),
            all_note_ids,
            parent=self,
        )
        self._worker.success.connect(self._on_cleanup_success)
        self._worker.error.connect(self._on_cleanup_error)
        self._worker.start()

    def _on_cleanup_success(self, result: object) -> None:
        """Handle successful cleanup."""
        from .deck_index import CleanupResult
        cleanup: CleanupResult = result  # type: ignore[assignment]
        self._worker = None

        # Update config
        now = datetime.now(timezone.utc).isoformat()
        self._config.set_indexed_deck(
            self._deck_id,
            len(self._cards),
            now,
        )

        self.finished.emit(DeckIndexResult(
            total_read=len(self._cards),
            total_indexed=self._total_indexed,
            total_failed=self._total_failed,
            stale_deleted=cleanup.stale_deleted,
            errors=self._errors,
        ))

    def _on_cleanup_error(self, err: object) -> None:
        """Handle cleanup failure — still report success for indexing."""
        exc: Exception = err  # type: ignore[assignment]
        self._errors.append(f"Cleanup: {exc}")
        self._worker = None
        logger.error("Deck index cleanup failed: %s", exc)

        # Still update config (indexing succeeded)
        now = datetime.now(timezone.utc).isoformat()
        self._config.set_indexed_deck(
            self._deck_id,
            len(self._cards),
            now,
        )

        self._emit_result()

    # ------------------------------------------------------------------
    # Helpers
    # ------------------------------------------------------------------

    def _emit_cancelled(self) -> None:
        """Emit result with whatever was completed before cancel."""
        self._worker = None
        self.finished.emit(DeckIndexResult(
            total_read=len(self._cards),
            total_indexed=self._total_indexed,
            total_failed=self._total_failed,
            stale_deleted=0,
            errors=["Cancelled by user"],
        ))

    def _emit_result(self) -> None:
        """Emit final result."""
        self.finished.emit(DeckIndexResult(
            total_read=len(self._cards),
            total_indexed=self._total_indexed,
            total_failed=self._total_failed,
            stale_deleted=0,
            errors=self._errors,
        ))
