"""
CSS stylesheet for Flashcard Tools card styling.

Provides the FC stylesheet and functions to inject/remove it from
Anki note type CSS fields. Uses CSS comment markers for detection.
"""

from typing import Any, List


STYLESHEET_VERSION = "1"
STYLESHEET_MARKER = "/* FC-STYLES-v1 */"
STYLESHEET_END_MARKER = "/* END-FC-STYLES */"

FC_STYLESHEET = """\
/* FC-STYLES-v1 */

/* --- Flashcard Tools Card Styles --- */

:root {
  --fc-border: #e0e0e0;
  --fc-heading-color: #666;
  --fc-muted: #555;
  --fc-tag-bg: #e8e8e8;
  --fc-example-bg: #f8f8f8;
}

.nightMode, .night_mode {
  --fc-border: #444;
  --fc-heading-color: #aaa;
  --fc-muted: #999;
  --fc-tag-bg: #333;
  --fc-example-bg: #2a2a2a;
}

/* Containers */
.fc-front, .fc-back {
  max-width: 40em;
  margin: 0 auto;
}

/* Front card */
.fc-word {
  font-size: 1.8em;
  text-align: center;
  margin: 0.5em 0;
}

.fc-reading {
  font-size: 1.1em;
  text-align: center;
  color: var(--fc-muted);
}

.fc-cloze {
  font-size: 1.4em;
  text-align: center;
  margin: 0.5em 0;
}

/* Back card sections */
.fc-section {
  border-bottom: 1px solid var(--fc-border);
  padding: 0.6em 0;
  margin-bottom: 0.4em;
}

.fc-section:last-child {
  border-bottom: none;
}

.fc-heading {
  font-variant: small-caps;
  font-weight: 600;
  color: var(--fc-heading-color);
  font-size: 0.85em;
}

.fc-content {
  line-height: 1.5;
}

/* Domain-specific sections */
.fc-example {
  background: var(--fc-example-bg);
  border-left: 3px solid var(--fc-border);
  padding: 0.5em 0.8em;
  border-radius: 3px;
}

.fc-jp {
  font-size: 1.1em;
  margin-bottom: 0.3em;
}

.fc-en {
  color: var(--fc-muted);
  font-size: 0.95em;
}

.fc-code pre {
  font-family: monospace;
  background: var(--fc-example-bg);
  padding: 0.8em;
  border-radius: 4px;
  overflow-x: auto;
}

.fc-formula {
  padding: 0.8em 0;
  text-align: center;
}

.fc-source {
  font-size: 0.8em;
  color: var(--fc-muted);
}

/* Meta and tags */
.fc-meta {
  padding-top: 0.5em;
}

.fc-tag {
  display: inline-block;
  background: var(--fc-tag-bg);
  color: var(--fc-muted);
  padding: 0.15em 0.5em;
  border-radius: 0.8em;
  font-size: 0.75em;
  margin: 0.15em;
}

.fc-register {
  font-style: italic;
  color: var(--fc-muted);
  font-size: 0.85em;
}

/* Audio play buttons */
.fc-audio {
  margin: 8px 0 4px;
}
.fc-audio audio {
  width: 100%;
  max-width: 300px;
  height: 32px;
}

/* END-FC-STYLES */"""


def get_stylesheet_version() -> str:
    """Return the current stylesheet version string."""
    return STYLESHEET_VERSION


def is_stylesheet_injected(css: str) -> bool:
    """Check if a CSS string contains the FC stylesheet marker."""
    return STYLESHEET_MARKER in css


def inject_stylesheet(css: str) -> str:
    """Add FC stylesheet to a CSS string.

    Idempotent — returns unchanged if already present.
    """
    if is_stylesheet_injected(css):
        return css
    return css.rstrip() + "\n\n" + FC_STYLESHEET


def remove_stylesheet(css: str) -> str:
    """Remove FC stylesheet from a CSS string.

    Returns unchanged if not present. Strips everything from
    STYLESHEET_MARKER through STYLESHEET_END_MARKER inclusive,
    plus surrounding blank lines, so inject/remove round-trips
    produce the original CSS exactly (no whitespace drift).
    """
    if not is_stylesheet_injected(css):
        return css
    start = css.index(STYLESHEET_MARKER)
    end_idx = css.index(STYLESHEET_END_MARKER) + len(STYLESHEET_END_MARKER)
    before = css[:start].rstrip("\n")
    after = css[end_idx:].lstrip("\n")
    if before and after:
        return before + "\n" + after
    return before + after


# ------------------------------------------------------------------
# Collection-level helpers
# ------------------------------------------------------------------

def inject_into_notetype(col: Any, model_name: str) -> bool:
    """Inject FC stylesheet into a note type's CSS field.

    IMPORTANT: This modifies a note type. Callers MUST obtain user
    confirmation (askUser / dialog) before calling this function.
    Returns True if CSS was modified, False if already present
    or not found.
    """
    model = col.models.by_name(model_name)
    if model is None:
        return False
    if is_stylesheet_injected(model["css"]):
        return False
    model["css"] = inject_stylesheet(model["css"])
    col.models.save(model)
    return True


def remove_from_notetype(col: Any, model_name: str) -> bool:
    """Remove FC stylesheet from a note type's CSS field.

    IMPORTANT: This modifies a note type. Callers MUST obtain user
    confirmation before calling this function.
    Returns True if CSS was modified, False if not present
    or not found.
    """
    model = col.models.by_name(model_name)
    if model is None:
        return False
    if not is_stylesheet_injected(model["css"]):
        return False
    model["css"] = remove_stylesheet(model["css"])
    col.models.save(model)
    return True


def get_styled_notetypes(col: Any) -> List[str]:
    """Return names of note types that have FC styles injected."""
    return [
        m["name"] for m in col.models.all()
        if is_stylesheet_injected(m["css"])
    ]
