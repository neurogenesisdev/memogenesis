"""
Shared HTML section boundary finder for fc-* styled card content.

Used by both generate/processor.py and enhance/processor.py to
locate the end of fc-section divs for TTS audio insertion.
"""


def find_section_end(
    field_html: str,
    section_class: str,
    from_end: bool = False,
) -> int:
    """Find the index AFTER the closing </div> of an fc-section.

    Uses div-depth counting to handle nested divs correctly.

    Args:
        field_html: The HTML string to search.
        section_class: The fc-* class suffix (e.g. "meaning", "example").
        from_end: If True, search for the last occurrence (rfind).
                  If False, search for the first occurrence (find).

    Returns:
        Index after the closing </div>, or -1 if section not found.
    """
    marker = f'fc-section fc-{section_class}'

    if from_end:
        start = field_html.rfind(marker)
    else:
        start = field_html.find(marker)

    if start == -1:
        return -1

    # Find the opening <div for this section
    div_start = field_html.rfind('<div', 0, start)
    if div_start == -1:
        return -1

    # Find the end of the opening tag
    tag_end = field_html.find('>', div_start)
    if tag_end == -1:
        return -1

    depth = 1
    i = tag_end + 1
    while i < len(field_html) and depth > 0:
        if field_html[i] == '<':
            lower = field_html[i:i + 6].lower()
            if lower.startswith('</div>'):
                depth -= 1
                if depth == 0:
                    return i + 6
                i += 6
                continue
            if lower.startswith('<div'):
                depth += 1
        i += 1

    return -1
