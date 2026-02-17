import { describe, it, expect } from 'vitest';
import { stripHtmlTags, isFcHtml, extractTtsContent, extractBackTtsSections, redactClozeForTts } from '../../../src/lib/htmlUtils';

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

describe('extractTtsContent — LANG domain whitelist', () => {
  it('extracts only kanji word from JA vocab front', () => {
    const html = '<div class="fc-front"><div class="fc-word"><ruby>食<rt>た</rt></ruby>べる</div><div class="fc-reading">たべる</div></div>';
    expect(extractTtsContent(html, 'lang')).toBe('食べる');
  });

  it('extracts only Japanese example sentences from JA vocab back', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to eat</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp"><ruby>毎<rt>まい</rt></ruby><ruby>朝<rt>あさ</rt></ruby>パンを<ruby>食<rt>た</rt></ruby>べます。</span><span class="fc-en">I eat bread every morning.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Ichidan verb.</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span></div></div>';
    expect(extractTtsContent(html, 'lang')).toBe('毎朝パンを食べます。');
  });

  it('extracts cloze content from grammar card front with markers stripped', () => {
    const html = '<div class="fc-front"><div class="fc-cloze"><ruby>図<rt>と</rt></ruby><ruby>書<rt>しょ</rt></ruby><ruby>館<rt>かん</rt></ruby>{{c1::で}}<ruby>勉<rt>べん</rt></ruby><ruby>強<rt>きょう</rt></ruby>します。</div></div>';
    expect(extractTtsContent(html, 'lang')).toBe('図書館で勉強します。');
  });

  it('extracts target language text from CEFR front', () => {
    const html = '<div class="fc-front"><div class="fc-word"><span class="fc-target">नमस्ते</span></div><div class="fc-reading">namaste</div></div>';
    expect(extractTtsContent(html, 'lang')).toBe('नमस्ते');
  });

  it('extracts target language examples from CEFR back', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">hello, greetings</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">नमस्ते, आप कैसे हैं?</span><span class="fc-en">Hello, how are you?</span></div></div><div class="fc-section fc-meta"><span class="fc-tag">cefr::a1</span></div></div>';
    expect(extractTtsContent(html, 'lang')).toBe('नमस्ते, आप कैसे हैं?');
  });

  it('excludes headings, English, metadata, and notes', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to eat</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp">パンを食べます。</span><span class="fc-en">I eat bread.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Common verb.</div></div><div class="fc-section fc-meta"><span class="fc-tag">jlpt::n5</span></div></div>';
    const result = extractTtsContent(html, 'lang');
    expect(result).toBe('パンを食べます。');
    expect(result).not.toContain('Meaning');
    expect(result).not.toContain('to eat');
    expect(result).not.toContain('I eat bread');
    expect(result).not.toContain('Common verb');
    expect(result).not.toContain('jlpt');
  });

  it('falls back to blacklist when no whitelist elements found', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Definition</div><div class="fc-content">A common greeting</div></div></div>';
    expect(extractTtsContent(html, 'lang')).toBe('A common greeting');
  });

  it('extracts multiple fc-jp spans from card with several examples', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp">朝ごはんを食べます。</span><span class="fc-en">I eat breakfast.</span></div></div><div class="fc-section fc-example"><div class="fc-heading">Example 2</div><div class="fc-content"><span class="fc-jp">寿司を食べたい。</span><span class="fc-en">I want to eat sushi.</span></div></div></div>';
    expect(extractTtsContent(html, 'lang')).toBe('朝ごはんを食べます。 寿司を食べたい。');
  });

  it('returns null for JA production front with English word (no TTS)', () => {
    const html = '<div class="fc-front"><div class="fc-word">to eat</div><div class="fc-reading">たべる</div></div>';
    expect(extractTtsContent(html, 'lang')).toBe('');
  });

  it('returns null for CEFR production front with English word (no TTS)', () => {
    const html = '<div class="fc-front"><div class="fc-word">the table</div></div>';
    expect(extractTtsContent(html, 'lang')).toBe('');
  });

  it('extracts answer word + example from JA production back', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><ruby>食<rt>た</rt></ruby>べる</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp"><ruby>毎<rt>まい</rt></ruby><ruby>朝<rt>あさ</rt></ruby>パンを<ruby>食<rt>た</rt></ruby>べます。</span><span class="fc-en">I eat bread every morning.</span></div></div></div>';
    expect(extractTtsContent(html, 'lang')).toBe('毎朝パンを食べます。 食べる');
  });

  it('strips cloze markers with hints from TTS text', () => {
    const html = '<div class="fc-front"><div class="fc-cloze"><ruby>図<rt>と</rt></ruby><ruby>書<rt>しょ</rt></ruby><ruby>館<rt>かん</rt></ruby>{{c1::で::particle}}<ruby>勉<rt>べん</rt></ruby><ruby>強<rt>きょう</rt></ruby>します。</div></div>';
    expect(extractTtsContent(html, 'lang')).toBe('図書館で勉強します。');
  });

  it('exact few-shot: production card back — extracts answer + example, excludes notes with ruby', () => {
    // Exact HTML from ja.ts line 139 (production card back for 食べる)
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><ruby>食<rt>た</rt></ruby>べる</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp"><ruby>毎<rt>まい</rt></ruby><ruby>朝<rt>あさ</rt></ruby>パンを<ruby>食<rt>た</rt></ruby>べます。</span><span class="fc-en">I eat bread every morning.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Ichidan (る) verb. Conjugation: <ruby>食<rt>た</rt></ruby>べます (polite), <ruby>食<rt>た</rt></ruby>べない (negative).</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::verb</span></div></div>';
    const result = extractTtsContent(html, 'lang');
    // Must include answer word and example sentence
    expect(result).toContain('食べる');
    expect(result).toContain('毎朝パンを食べます。');
    // Must NOT include notes content
    expect(result).not.toContain('Ichidan');
    expect(result).not.toContain('Conjugation');
    expect(result).not.toContain('polite');
    expect(result).not.toContain('negative');
    // Must NOT include metadata
    expect(result).not.toContain('jlpt');
    expect(result).not.toContain('neutral');
  });

  it('exact few-shot: recognition card back — extracts only example, excludes notes and English meaning', () => {
    // Exact HTML from ja.ts line 116 (recognition card back for 食べる)
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to eat</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp"><ruby>毎<rt>まい</rt></ruby><ruby>朝<rt>あさ</rt></ruby>パンを<ruby>食<rt>た</rt></ruby>べます。</span><span class="fc-en">I eat bread every morning.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Ichidan (る) verb. Conjugation: <ruby>食<rt>た</rt></ruby>べます (polite), <ruby>食<rt>た</rt></ruby>べない (negative).</div></div><div class="fc-section fc-meta"><span class="fc-register">neutral</span><span class="fc-tag">jlpt::n5</span><span class="fc-tag">pos::verb</span></div></div>';
    const result = extractTtsContent(html, 'lang');
    expect(result).toBe('毎朝パンを食べます。');
    expect(result).not.toContain('to eat');
    expect(result).not.toContain('Ichidan');
    expect(result).not.toContain('Conjugation');
  });
});

describe('extractTtsContent — blacklist improvements', () => {
  it('strips fc-heading from general domain cards', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">The process by which plants convert sunlight</div></div></div>';
    expect(extractTtsContent(html)).toBe('The process by which plants convert sunlight');
  });

  it('strips fc-section fc-meta', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Mitochondria</div></div><div class="fc-section fc-meta"><span class="fc-tag">category::biology</span><span class="fc-tag">type::definition</span></div></div>';
    expect(extractTtsContent(html)).toBe('Mitochondria');
  });

  it('strips fc-section fc-notes (pre-existing bug fix)', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Glucose and oxygen</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Key equation: 6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂</div></div></div>';
    expect(extractTtsContent(html)).toBe('Glucose and oxygen');
  });

  it('strips fc-en spans defensively for non-LANG domains', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Primary content <span class="fc-en">English note</span></div></div></div>';
    expect(extractTtsContent(html)).toBe('Primary content');
  });
});

describe('extractTtsContent — backward compatibility', () => {
  it('strips standalone fc-tags (no domain param)', () => {
    const html = '<div class="fc-front"><div class="fc-word">食べる</div><div class="fc-tags"><span class="fc-tag">jlpt::n5</span></div></div>';
    expect(extractTtsContent(html)).toBe('食べる');
  });

  it('strips standalone fc-reading (no domain param)', () => {
    const html = '<div class="fc-front"><div class="fc-word">食べる</div><div class="fc-reading">たべる</div></div>';
    expect(extractTtsContent(html)).toBe('食べる');
  });

  it('falls back to stripHtmlTags for non-fc HTML', () => {
    const html = '<b>bold text</b> and <i>italic</i>';
    expect(extractTtsContent(html)).toBe('bold text and italic');
  });
});

describe('extractBackTtsSections', () => {
  it('JA recognition back: English meaning skipped, JP example extracted', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">to eat</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp"><ruby>毎<rt>まい</rt></ruby><ruby>朝<rt>あさ</rt></ruby>パンを<ruby>食<rt>た</rt></ruby>べます。</span><span class="fc-en">I eat bread every morning.</span></div></div></div>';
    const result = extractBackTtsSections(html, 'lang');
    expect(result.answer).toBe('');
    expect(result.example).toBe('毎朝パンを食べます。');
  });

  it('JA production back: JP answer word + JP example', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><ruby>食<rt>た</rt></ruby>べる</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp"><ruby>毎<rt>まい</rt></ruby><ruby>朝<rt>あさ</rt></ruby>パンを<ruby>食<rt>た</rt></ruby>べます。</span><span class="fc-en">I eat bread every morning.</span></div></div></div>';
    const result = extractBackTtsSections(html, 'lang');
    expect(result.answer).toBe('食べる');
    expect(result.example).toBe('毎朝パンを食べます。');
  });

  it('CEFR back: English meaning skipped, target-lang example extracted', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Meaning</div><div class="fc-content">hello, greetings</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-target">नमस्ते, आप कैसे हैं?</span><span class="fc-en">Hello, how are you?</span></div></div><div class="fc-section fc-meta"><span class="fc-tag">cefr::a1</span></div></div>';
    const result = extractBackTtsSections(html, 'lang');
    expect(result.answer).toBe('');
    expect(result.example).toBe('नमस्ते, आप कैसे हैं?');
  });

  it('non-LANG general back with sections: answer and example extracted', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Mitochondria</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content">Produces ATP through cellular respiration.</div></div></div>';
    const result = extractBackTtsSections(html);
    expect(result.answer).toBe('Mitochondria');
    expect(result.example).toBe('Produces ATP through cellular respiration.');
  });

  it('non-LANG back without sections (unstructured): full back as answer', () => {
    const html = '<div class="fc-back"><div class="fc-meaning">Mitochondria is the powerhouse</div></div>';
    const result = extractBackTtsSections(html);
    expect(result.answer).toBe('Mitochondria is the powerhouse');
    expect(result.example).toBe('');
  });

  it('notes section content NEVER in answer or example (LANG)', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><ruby>食<rt>た</rt></ruby>べる</div></div><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp">パンを食べます。</span><span class="fc-en">I eat bread.</span></div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Ichidan verb. Conjugation: <ruby>食<rt>た</rt></ruby>べます (polite).</div></div></div>';
    const result = extractBackTtsSections(html, 'lang');
    expect(result.answer).not.toContain('Ichidan');
    expect(result.answer).not.toContain('Conjugation');
    expect(result.example).not.toContain('Ichidan');
    expect(result.example).not.toContain('Conjugation');
  });

  it('notes section content NEVER in answer or example (non-LANG)', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">Glucose</div></div><div class="fc-section fc-notes"><div class="fc-heading">Notes</div><div class="fc-content">Key equation: 6CO₂</div></div></div>';
    const result = extractBackTtsSections(html);
    expect(result.answer).toBe('Glucose');
    expect(result.example).toBe('');
  });

  it('empty sections return empty strings', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"></div></div></div>';
    const result = extractBackTtsSections(html, 'lang');
    expect(result.answer).toBe('');
    expect(result.example).toBe('');
  });

  it('cloze markers stripped from answer', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content">{{c1::食べる}}</div></div></div>';
    const result = extractBackTtsSections(html, 'lang');
    expect(result.answer).not.toContain('{{');
    expect(result.answer).not.toContain('}}');
  });

  it('ruby annotations stripped from TTS text', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><ruby>食<rt>た</rt></ruby>べる</div></div></div>';
    const result = extractBackTtsSections(html, 'lang');
    expect(result.answer).toBe('食べる');
    expect(result.answer).not.toContain('た');
  });

  it('adversarial nesting: fc-content with nested divs (depth 3+)', () => {
    const html = '<div class="fc-section fc-meaning"><div class="fc-heading">Answer</div><div class="fc-content"><div class="fc-vocab"><ruby>食<rt>た</rt></ruby>べる</div></div></div>';
    const result = extractBackTtsSections(html, 'lang');
    expect(result.answer).toBe('食べる');
  });

  it('multiple fc-example sections combined', () => {
    const html = '<div class="fc-back"><div class="fc-section fc-example"><div class="fc-heading">Example</div><div class="fc-content"><span class="fc-jp">朝ごはんを食べます。</span><span class="fc-en">I eat breakfast.</span></div></div><div class="fc-section fc-example"><div class="fc-heading">Example 2</div><div class="fc-content"><span class="fc-jp">寿司を食べたい。</span><span class="fc-en">I want to eat sushi.</span></div></div></div>';
    const result = extractBackTtsSections(html, 'lang');
    expect(result.example).toContain('朝ごはんを食べます。');
    expect(result.example).toContain('寿司を食べたい。');
  });

  it('non-fc HTML returns full text as answer', () => {
    const html = '<b>bold text</b> and <i>italic</i>';
    const result = extractBackTtsSections(html);
    expect(result.answer).toBe('bold text and italic');
    expect(result.example).toBe('');
  });

  it('caps answer and example at 500 chars', () => {
    const longText = 'A'.repeat(600);
    const html = `<div class="fc-section fc-meaning"><div class="fc-content">${longText}</div></div>`;
    const result = extractBackTtsSections(html);
    expect(result.answer.length).toBeLessThanOrEqual(500);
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

describe('redactClozeForTts', () => {
  it('replaces single cloze deletion with "blank"', () => {
    expect(redactClozeForTts('The {{c1::mitochondria}} is the powerhouse'))
      .toBe('The blank is the powerhouse');
  });

  it('replaces cloze with hint', () => {
    expect(redactClozeForTts('The {{c1::mitochondria::organelle}} is the powerhouse'))
      .toBe('The blank is the powerhouse');
  });

  it('replaces multiple cloze deletions', () => {
    expect(redactClozeForTts('{{c1::Paris}} is the capital of {{c2::France}}'))
      .toBe('blank is the capital of blank');
  });

  it('handles different cloze numbers', () => {
    expect(redactClozeForTts('{{c12::answer}}'))
      .toBe('blank');
  });

  it('returns text unchanged when no cloze markers', () => {
    expect(redactClozeForTts('plain text')).toBe('plain text');
  });

  it('handles cloze with HTML content inside', () => {
    expect(redactClozeForTts('Test {{c1::<b>bold</b>}} here'))
      .toBe('Test blank here');
  });

  it('handles empty string', () => {
    expect(redactClozeForTts('')).toBe('');
  });
});
