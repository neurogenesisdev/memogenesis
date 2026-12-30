export type SelectionMode = "text" | "code";

export interface SelectionResult {
  text: string;
  mode: SelectionMode;
  languageHint?: string;
}

/**
 * Pulls the active selection. Returns null when nothing is selected or the
 * selection is empty after trimming whitespace in text mode.
 *
 * Walks up from the selection's common ancestor looking for a `<pre>` or
 * `<code>` wrapper. When found, whitespace is preserved (`.toString()` on
 * the range) and a language hint is harvested from `class="language-*" |
 * "lang-*"` or `data-lang` attributes.
 */
export function extractSelection(): SelectionResult | null {
  const sel = typeof window !== "undefined" ? window.getSelection() : null;
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;

  const range = sel.getRangeAt(0);
  const codeAncestor = findCodeAncestor(range.commonAncestorContainer);

  if (codeAncestor) {
    const text = sel.toString();
    if (text.length === 0) return null;
    const languageHint = extractLanguageHint(codeAncestor);
    return languageHint !== undefined
      ? { text, mode: "code", languageHint }
      : { text, mode: "code" };
  }

  const text = sel.toString().trim();
  if (text.length === 0) return null;
  return { text, mode: "text" };
}

function findCodeAncestor(node: Node): HTMLElement | null {
  let current: Node | null =
    node.nodeType === Node.ELEMENT_NODE ? node : node.parentNode;
  while (current && current.nodeType === Node.ELEMENT_NODE) {
    const el = current as HTMLElement;
    const tag = el.tagName;
    if (tag === "PRE" || tag === "CODE") return el;
    current = el.parentNode;
  }
  return null;
}

function extractLanguageHint(start: HTMLElement): string | undefined {
  let current: HTMLElement | null = start;
  while (current) {
    const fromData = current.getAttribute("data-lang");
    if (fromData) return fromData.toLowerCase();

    const className = current.className;
    if (typeof className === "string" && className.length > 0) {
      for (const token of className.split(/\s+/)) {
        const match = /^(?:language|lang)-([\w+#.-]+)$/i.exec(token);
        if (match) return match[1].toLowerCase();
      }
    }

    const parent: HTMLElement | null = current.parentElement;
    if (!parent) return undefined;
    const parentTag = parent.tagName;
    if (parentTag !== "PRE" && parentTag !== "CODE") return undefined;
    current = parent;
  }
  return undefined;
}
