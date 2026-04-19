/**
 * @vitest-environment jsdom
 */
import { afterEach, describe, expect, it } from "vitest";
import { extractSelection } from "../../src/lib/selection";

function selectContents(el: Element): void {
  const range = document.createRange();
  range.selectNodeContents(el);
  const sel = window.getSelection();
  sel?.removeAllRanges();
  sel?.addRange(range);
}

afterEach(() => {
  document.body.replaceChildren();
  window.getSelection()?.removeAllRanges();
});

describe("extractSelection — no selection", () => {
  it("returns null when nothing is selected", () => {
    expect(extractSelection()).toBeNull();
  });

  it("returns null when selection is collapsed", () => {
    const p = document.createElement("p");
    p.textContent = "hello";
    document.body.appendChild(p);
    const range = document.createRange();
    range.setStart(p.firstChild!, 2);
    range.setEnd(p.firstChild!, 2);
    window.getSelection()?.removeAllRanges();
    window.getSelection()?.addRange(range);
    expect(extractSelection()).toBeNull();
  });
});

describe("extractSelection — plain text mode", () => {
  it("returns trimmed text from a paragraph", () => {
    const p = document.createElement("p");
    p.textContent = "  hello world  ";
    document.body.appendChild(p);
    selectContents(p);
    const result = extractSelection();
    expect(result).toEqual({ text: "hello world", mode: "text" });
  });

  it("returns null when selection is only whitespace", () => {
    const p = document.createElement("p");
    p.textContent = "     ";
    document.body.appendChild(p);
    selectContents(p);
    expect(extractSelection()).toBeNull();
  });
});

describe("extractSelection — code mode whitespace preservation", () => {
  it("preserves leading/trailing whitespace inside <pre>", () => {
    const pre = document.createElement("pre");
    pre.textContent = "    indented\n  preserved\n";
    document.body.appendChild(pre);
    selectContents(pre);
    const result = extractSelection();
    expect(result?.mode).toBe("code");
    expect(result?.text).toBe("    indented\n  preserved\n");
  });

  it("sets code mode when selection ancestor is <code>", () => {
    const code = document.createElement("code");
    code.textContent = "const x = 1;";
    document.body.appendChild(code);
    selectContents(code);
    expect(extractSelection()?.mode).toBe("code");
  });
});

describe("extractSelection — language hint detection", () => {
  it("reads class='language-ts'", () => {
    const pre = document.createElement("pre");
    pre.className = "language-ts";
    pre.textContent = "const x: number = 1;";
    document.body.appendChild(pre);
    selectContents(pre);
    expect(extractSelection()?.languageHint).toBe("ts");
  });

  it("reads class='lang-python'", () => {
    const code = document.createElement("code");
    code.className = "lang-python";
    code.textContent = "print('hi')";
    document.body.appendChild(code);
    selectContents(code);
    expect(extractSelection()?.languageHint).toBe("python");
  });

  it("reads data-lang attribute", () => {
    const pre = document.createElement("pre");
    pre.setAttribute("data-lang", "Rust");
    pre.textContent = "fn main() {}";
    document.body.appendChild(pre);
    selectContents(pre);
    expect(extractSelection()?.languageHint).toBe("rust");
  });

  it("walks from <code> up to <pre> for the hint", () => {
    const pre = document.createElement("pre");
    pre.className = "language-go";
    const code = document.createElement("code");
    code.textContent = "package main";
    pre.appendChild(code);
    document.body.appendChild(pre);
    selectContents(code);
    expect(extractSelection()?.languageHint).toBe("go");
  });

  it("prefers data-lang on inner element over class on outer", () => {
    const pre = document.createElement("pre");
    pre.className = "language-js";
    const code = document.createElement("code");
    code.setAttribute("data-lang", "typescript");
    code.textContent = "let x;";
    pre.appendChild(code);
    document.body.appendChild(pre);
    selectContents(code);
    expect(extractSelection()?.languageHint).toBe("typescript");
  });

  it("omits languageHint when no language class or attribute present", () => {
    const pre = document.createElement("pre");
    pre.textContent = "unknown code";
    document.body.appendChild(pre);
    selectContents(pre);
    const result = extractSelection();
    expect(result?.mode).toBe("code");
    expect(result?.languageHint).toBeUndefined();
  });

  it("supports tokens with + / # characters (c++, c#)", () => {
    const pre = document.createElement("pre");
    pre.className = "language-c++";
    pre.textContent = "int main() {}";
    document.body.appendChild(pre);
    selectContents(pre);
    expect(extractSelection()?.languageHint).toBe("c++");
  });
});

describe("extractSelection — nested selections", () => {
  it("detects code ancestor when selection is inside a child text node", () => {
    const pre = document.createElement("pre");
    pre.className = "language-js";
    const span = document.createElement("span");
    span.textContent = "const y = 2;";
    pre.appendChild(span);
    document.body.appendChild(pre);
    selectContents(span);
    const result = extractSelection();
    expect(result?.mode).toBe("code");
    expect(result?.languageHint).toBe("js");
  });
});
