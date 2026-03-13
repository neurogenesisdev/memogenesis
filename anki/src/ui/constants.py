"""
Shared option constants for Flashcard Tools UI.

Single source of truth for domain, card style, difficulty, and language
hook options used across generate, enhance, and settings dialogs.
"""

from typing import List, Set, Tuple

# Domain options: (display name, API value)
DOMAINS: List[Tuple[str, str]] = [
    ("Language Learning", "lang"),
    ("General Knowledge", "general"),
    ("Medical / Health", "med"),
    ("Mathematics", "stem-m"),
    ("Programming / CS", "stem-cs"),
    ("Finance / Business", "fin"),
    ("Legal", "law"),
    ("Arts / Humanities", "arts"),
    ("Skills / Hobbies", "skill"),
    ("Memory Techniques", "mem"),
]

CARD_STYLES: List[Tuple[str, str]] = [
    ("Basic", "basic"),
    ("Cloze", "cloze"),
    ("Mixed", "mixed"),
]

DIFFICULTIES: List[Tuple[str, str]] = [
    ("Beginner", "beginner"),
    ("Intermediate", "intermediate"),
    ("Advanced", "advanced"),
]

LANG_HOOKS: List[Tuple[str, str]] = [
    ("Japanese", "ja"),
    ("Chinese", "zh"),
    ("Korean", "ko"),
    ("Arabic", "ar"),
    ("Russian", "ru"),
    ("Other Language (CEFR)", "default"),
]

# Content type options: (display name, API value)
CONTENT_TYPES: List[Tuple[str, str]] = [
    ("Source Material", "text"),
    ("Directive / Prompt", "prompt"),
]
CONTENT_TYPE_VALUES: Set[str] = {v for _, v in CONTENT_TYPES}

# Derived sets for validation (used by config.py)
DOMAIN_VALUES: Set[str] = {v for _, v in DOMAINS}
CARD_STYLE_VALUES: Set[str] = {v for _, v in CARD_STYLES}
DIFFICULTY_VALUES: Set[str] = {v for _, v in DIFFICULTIES}
LANG_HOOK_VALUES: Set[str] = {v for _, v in LANG_HOOKS}
