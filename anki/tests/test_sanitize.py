"""
Tests for the HTML sanitizer and section-end finder utilities.
"""

import pytest

from src.utils.sanitize import sanitize_card_html
from src.utils.html_sections import find_section_end


# ------------------------------------------------------------------
# sanitize_card_html
# ------------------------------------------------------------------

class TestSanitizeCardHtml:
    """Test HTML sanitization for card content."""

    def test_empty_string(self) -> None:
        assert sanitize_card_html("") == ""

    def test_plain_text(self) -> None:
        assert sanitize_card_html("hello world") == "hello world"

    def test_preserves_fc_classes(self) -> None:
        html = (
            '<div class="fc-front">'
            '<div class="fc-section fc-meaning">'
            '<div class="fc-heading">Meaning</div>'
            '<div class="fc-content">A word</div>'
            '</div></div>'
        )
        assert sanitize_card_html(html) == html

    def test_preserves_ruby_furigana(self) -> None:
        html = '<ruby>食<rt>た</rt></ruby>べる'
        assert sanitize_card_html(html) == html

    def test_preserves_audio(self) -> None:
        html = (
            '<div class="fc-audio">'
            '<audio controls src="file.mp3"></audio>'
            '</div>'
        )
        assert sanitize_card_html(html) == html

    def test_preserves_img(self) -> None:
        html = '<img src="image.jpg">'
        assert sanitize_card_html(html) == html

    def test_strips_script_tag(self) -> None:
        html = '<div>safe</div><script>alert("xss")</script>'
        assert sanitize_card_html(html) == '<div>safe</div>'

    def test_strips_iframe(self) -> None:
        html = '<p>text</p><iframe src="evil.com"></iframe>'
        assert sanitize_card_html(html) == '<p>text</p>'

    def test_strips_on_handlers(self) -> None:
        html = '<div onclick="alert(1)">text</div>'
        assert sanitize_card_html(html) == '<div>text</div>'

    def test_strips_onmouseover(self) -> None:
        html = '<span onmouseover="steal()">hover</span>'
        assert sanitize_card_html(html) == '<span>hover</span>'

    def test_strips_javascript_url_in_href(self) -> None:
        html = '<a href="javascript:alert(1)">click</a>'
        assert sanitize_card_html(html) == '<a>click</a>'

    def test_strips_javascript_url_with_spaces(self) -> None:
        html = '<a href="  javascript:void(0)">link</a>'
        assert sanitize_card_html(html) == '<a>link</a>'

    def test_strips_vbscript_url(self) -> None:
        html = '<a href="vbscript:run">link</a>'
        assert sanitize_card_html(html) == '<a>link</a>'

    def test_strips_data_url_in_src(self) -> None:
        html = '<img src="data:text/html,<script>alert(1)</script>">'
        assert sanitize_card_html(html) == '<img>'

    def test_preserves_normal_href(self) -> None:
        html = '<a href="https://example.com">link</a>'
        assert sanitize_card_html(html) == html

    def test_preserves_entity_refs(self) -> None:
        html = 'a &amp; b &lt; c'
        assert sanitize_card_html(html) == html

    def test_strips_nested_script(self) -> None:
        html = '<div>before<script>var x = 1;</script>after</div>'
        assert sanitize_card_html(html) == '<div>beforeafter</div>'

    def test_strips_style_tag(self) -> None:
        html = '<style>body{display:none}</style><p>visible</p>'
        assert sanitize_card_html(html) == '<p>visible</p>'

    def test_strips_object_embed(self) -> None:
        html = '<object><embed src="flash.swf"></embed></object>'
        assert sanitize_card_html(html) == ''

    def test_preserves_html_comments(self) -> None:
        html = '<!-- FC_STYLES_START --><div>text</div>'
        assert sanitize_card_html(html) == html

    def test_idempotent_on_safe_html(self) -> None:
        """Sanitizing already-safe content should return it unchanged."""
        html = (
            '<div class="fc-back">'
            '<div class="fc-section fc-example">'
            '<div class="fc-jp">日本語</div>'
            '<div class="fc-en">English</div>'
            '</div></div>'
        )
        assert sanitize_card_html(sanitize_card_html(html)) == html


# ------------------------------------------------------------------
# find_section_end
# ------------------------------------------------------------------

class TestFindSectionEnd:
    """Test shared fc-section boundary finder."""

    def test_finds_section_end(self) -> None:
        html = (
            '<div class="fc-section fc-meaning">'
            '<div class="fc-content">text</div>'
            '</div>'
            '<div>other</div>'
        )
        pos = find_section_end(html, "meaning")
        assert pos != -1
        assert html[:pos].endswith('</div>')
        assert html[pos:].startswith('<div>other')

    def test_returns_minus_one_when_not_found(self) -> None:
        html = '<div class="fc-section fc-example">text</div>'
        assert find_section_end(html, "meaning") == -1

    def test_handles_nested_divs(self) -> None:
        html = (
            '<div class="fc-section fc-meaning">'
            '<div class="fc-heading">Head</div>'
            '<div class="fc-content"><div>nested</div></div>'
            '</div>'
            'AFTER'
        )
        pos = find_section_end(html, "meaning")
        assert pos != -1
        assert html[pos:] == 'AFTER'

    def test_from_end_finds_last_occurrence(self) -> None:
        html = (
            '<div class="fc-section fc-meaning">'
            'first</div>'
            '<div class="fc-section fc-meaning">'
            'second</div>'
            'END'
        )
        first = find_section_end(html, "meaning", from_end=False)
        last = find_section_end(html, "meaning", from_end=True)
        assert first != last
        assert html[last:] == 'END'

    def test_empty_html(self) -> None:
        assert find_section_end("", "meaning") == -1

    def test_missing_closing_div(self) -> None:
        html = '<div class="fc-section fc-meaning">no close'
        assert find_section_end(html, "meaning") == -1
