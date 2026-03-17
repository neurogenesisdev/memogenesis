"""
API endpoint definitions for the Flashcard Tools Backend.

All paths are relative to the base URL configured in config.
"""

# Auth endpoints
AUTH_LOGIN = "/auth/login"
AUTH_REFRESH = "/auth/refresh"
AUTH_ME = "/auth/me"

# Card endpoints (Phase 2+)
CARDS_GENERATE = "/cards/generate"
CARDS_ENHANCE = "/cards/enhance"
CARDS_DECK_INDEX = "/cards/deck-index"

# Usage endpoints
USAGE_CURRENT = "/usage/current"

# Timeout categories (seconds)
TIMEOUT_AUTH = 10
TIMEOUT_GENERATE = 90
TIMEOUT_ENHANCE = 120
TIMEOUT_TTS = 15
TIMEOUT_IMAGE = 10
TIMEOUT_USAGE = 10
TIMEOUT_DECK_INDEX = 120
TIMEOUT_DEFAULT = 10
