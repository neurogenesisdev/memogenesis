"""
Flashcard Tools — Anki Add-on
AI-powered card generation and enhancement.

Entry point: keep minimal, delegate to hooks.py.
"""

try:
    from aqt import gui_hooks, mw
except ImportError:
    # Running outside Anki (tests, linting, type-checking).
    # All testable logic lives in src/ with no aqt dependency.
    pass
else:
    from .src.api.client import FlashcardApiClient
    from .src.hooks import enable_hooks, setup_menu
    from .src.utils.config import AddonConfig
    from .src.utils.logging import logger

    # Create menu at module load (items are disabled until profile loads)
    setup_menu()

    def _initialize() -> None:
        """
        Initialize the add-on after a profile loads.

        Creates the controller (config + client) and enables hooks.
        Duplicate-profile guard prevents double-registration.
        """
        if hasattr(mw, "_flashcard"):
            return

        config = AddonConfig(__name__, mw.addonManager)
        client = FlashcardApiClient(config)

        # Store controller on mw to prevent GC and provide access
        mw._flashcard = (config, client)  # type: ignore[attr-defined]

        enable_hooks(config, client)
        logger.info("Flashcard Tools initialized")

    gui_hooks.profile_did_open.append(_initialize)
