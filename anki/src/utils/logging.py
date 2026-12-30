"""
Logging utilities for the Flashcard Tools add-on.

Uses Python's standard logging module. Anki already installs its own
handlers on the root logger, so we only set the level here — no custom
StreamHandler. Adding a StreamHandler to stderr can trigger Anki's
error dialog because Anki 25.x treats stderr output as errors.

IMPORTANT: Never log PII (email addresses, tokens, card content).
Log request_ids, operation types, and error codes only.
"""

import logging

_LOGGER_NAME = "flashcard_tools"

logger = logging.getLogger(_LOGGER_NAME)
logger.setLevel(logging.INFO)
