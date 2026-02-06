"""
Logging utilities for the Flashcard Tools add-on.

Uses Python's standard logging module. Logs are visible in:
- Anki's debug console (Help > Debug Console)
- Terminal if Anki is run from command line

IMPORTANT: Never log PII (email addresses, tokens, card content).
Log request_ids, operation types, and error codes only.
"""

import logging

_LOGGER_NAME = "flashcard_tools"

logger = logging.getLogger(_LOGGER_NAME)


def setup_logging(debug: bool = False) -> None:
    """Configure logging for the add-on."""
    level = logging.DEBUG if debug else logging.INFO
    logger.setLevel(level)

    if not logger.handlers:
        handler = logging.StreamHandler()
        handler.setLevel(level)
        formatter = logging.Formatter(
            "[%(name)s] %(levelname)s: %(message)s"
        )
        handler.setFormatter(formatter)
        logger.addHandler(handler)


setup_logging(debug=False)
