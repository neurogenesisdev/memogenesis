import { describe, it, expect } from 'vitest';
import { stripHtmlTags, isFcHtml, extractTtsContent } from '../../../src/lib/html-utils';

describe('stripHtmlTags', () => {
  it('removes div tags and returns plain text', () => {
    expect(stripHtmlTags('<div class="fc-front"><div class="fc-word">食べる</div></div>'))
      .toBe('食べる');
  });

  it('handles ruby correctly: removes rt content, keeps base text', () => {
    expect(stripHtmlTags('<ruby>食<rt>た</rt></ruby>べる'))
      .toBe('食べる');
  });

  it('returns plain text unchanged', () => {
    expect(stripHtmlTags('食べる')).toBe('食べる');
    expect(stripHtmlTags('to eat')).toBe('to eat');
  });

  it('space-separates adjacent span elements', () => {
    expect(stripHtmlTags('<span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::verb</span>'))
      .toBe('jlpt::n5 pos::verb');
  });

  it('space-separates adjacent div elements', () => {
    expect(stripHtmlTags('<div class="fc-section">meaning</div><div class="fc-section">example</div>'))
      .toBe('meaning example');
  });

  it('handles nested divs without extra spaces in content text', () => {
    expect(stripHtmlTags('<div class="fc-back"><div class="fc-meaning">to eat</div></div>'))
      .toBe('to eat');
  });

  it('collapses multiple whitespace to single space', () => {
    expect(stripHtmlTags('<div>hello</div>   <div>world</div>'))
      .toBe('hello world');
  });

  it('handles complex HTML with ruby and multiple sections', () => {
    const html = '<div class="fc-front"><div class="fc-word"><ruby>食<rt>た</rt></ruby>べる</div><div class="fc-reading">たべる</div></div>';
    expect(stripHtmlTags(html)).toBe('食べる たべる');
  });

  it('handles empty string', () => {
    expect(stripHtmlTags('')).toBe('');
  });

  it('strips p, li, and heading tags with space insertion', () => {
    expect(stripHtmlTags('<p>first</p><p>second</p>')).toBe('first second');
    expect(stripHtmlTags('<li>item1</li><li>item2</li>')).toBe('item1 item2');
    expect(stripHtmlTags('<h3>title</h3><p>body</p>')).toBe('title body');
  });
});

describe('extractTtsContent', () => {
  it('strips metadata sections (fc-tags, fc-reading) from fc-* HTML', () => {
    const html = '<div class="fc-front"><div class="fc-word"><ruby>食<rt>た</rt></ruby>べる</div><div class="fc-reading">たべる</div><div class="fc-tags"><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::verb</span></div></div>';
    expect(extractTtsContent(html)).toBe('食べる');
  });

  it('removes ruby annotations from fc-* HTML', () => {
    const html = '<div class="fc-front"><div class="fc-word"><ruby>食<rt>た</rt></ruby>べる</div></div>';
    expect(extractTtsContent(html)).toBe('食べる');
  });

  it('preserves example sentences without metadata', () => {
    const html = '<div class="fc-back"><div class="fc-meaning">to eat</div><div class="fc-example">I eat sushi every day.</div><div class="fc-tags"><span class="fc-tag">jlpt::n5</span></div></div>';
    expect(extractTtsContent(html)).toBe('to eat I eat sushi every day.');
  });

  it('falls back to stripHtmlTags for non-fc HTML', () => {
    const html = '<b>bold text</b> and <i>italic</i>';
    expect(extractTtsContent(html)).toBe(stripHtmlTags(html));
  });

  it('removes fc-notes and fc-mnemonic sections', () => {
    const html = '<div class="fc-back"><div class="fc-meaning">mitochondria</div><div class="fc-notes">Often tested in AP Biology exams</div><div class="fc-mnemonic">mighty mitochondria</div></div>';
    expect(extractTtsContent(html)).toBe('mitochondria');
  });

  it('handles empty/metadata-only fc HTML gracefully', () => {
    const html = '<div class="fc-front"><div class="fc-tags"><span class="fc-tag">topic::bio</span></div></div>';
    expect(extractTtsContent(html)).toBe('');
  });
});

describe('isFcHtml', () => {
  it('returns true for strings with fc- classes', () => {
    expect(isFcHtml('<div class="fc-front">')).toBe(true);
    expect(isFcHtml('<span class="fc-tag">test</span>')).toBe(true);
    expect(isFcHtml('some text <div class="fc-word">word</div> more text')).toBe(true);
  });

  it('returns false for plain text', () => {
    expect(isFcHtml('食べる')).toBe(false);
    expect(isFcHtml('to eat')).toBe(false);
    expect(isFcHtml('')).toBe(false);
  });

  it('returns false for HTML without fc- classes', () => {
    expect(isFcHtml('<div class="my-class">text</div>')).toBe(false);
    expect(isFcHtml('<b>bold</b>')).toBe(false);
  });
});
