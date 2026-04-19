import { describe, it, expect, beforeEach } from "vitest";

/**
 * Tests for the extension handoff URL param logic.
 * These are pure logic tests — no React rendering.
 */

const CAPTURE_PARAMS = [
  "content",
  "domain",
  "source_url",
  "source_title",
  "mode",
  "language_hint",
  "capture_key",
];
const CAPTURE_STORAGE_KEY = "memogenesis-capture-params";
const CAPTURE_PAYLOAD_STORAGE_KEY = "memogenesis-capture-payload";

describe("source_url validation", () => {
  function isValidSourceUrl(raw: string): boolean {
    try {
      const parsed = new URL(raw);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }

  it("accepts http URLs", () => {
    expect(isValidSourceUrl("http://example.com")).toBe(true);
  });

  it("accepts https URLs", () => {
    expect(isValidSourceUrl("https://example.com/path?q=1")).toBe(true);
  });

  it("rejects javascript: scheme", () => {
    expect(isValidSourceUrl("javascript:alert(1)")).toBe(false);
  });

  it("rejects data: scheme", () => {
    expect(isValidSourceUrl("data:text/html,<h1>Hi</h1>")).toBe(false);
  });

  it("rejects file: scheme", () => {
    expect(isValidSourceUrl("file:///etc/passwd")).toBe(false);
  });

  it("rejects empty string", () => {
    expect(isValidSourceUrl("")).toBe(false);
  });

  it("rejects malformed URL", () => {
    expect(isValidSourceUrl("not a url")).toBe(false);
  });
});

describe("capture param preservation", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  function saveCaptureParams(search: string): void {
    const params = new URLSearchParams(search);
    if (CAPTURE_PARAMS.some((key) => params.has(key))) {
      sessionStorage.setItem(CAPTURE_STORAGE_KEY, search);
    }
  }

  function restoreCaptureParams(): string | null {
    const params = sessionStorage.getItem(CAPTURE_STORAGE_KEY);
    if (params) {
      sessionStorage.removeItem(CAPTURE_STORAGE_KEY);
    }
    return params;
  }

  it("saves capture params to sessionStorage", () => {
    saveCaptureParams("?content=hello&domain=general");
    expect(sessionStorage.getItem(CAPTURE_STORAGE_KEY)).toBe(
      "?content=hello&domain=general",
    );
  });

  it("does not save when no capture params present", () => {
    saveCaptureParams("?unrelated=value");
    expect(sessionStorage.getItem(CAPTURE_STORAGE_KEY)).toBeNull();
  });

  it("restores and clears capture params", () => {
    sessionStorage.setItem(CAPTURE_STORAGE_KEY, "?content=test");
    const restored = restoreCaptureParams();
    expect(restored).toBe("?content=test");
    expect(sessionStorage.getItem(CAPTURE_STORAGE_KEY)).toBeNull();
  });

  it("returns null when no stored params", () => {
    expect(restoreCaptureParams()).toBeNull();
  });

  it("preserves source_url and source_title params", () => {
    const search =
      "?content=hello&source_url=https%3A%2F%2Fexample.com&source_title=Example";
    saveCaptureParams(search);
    expect(sessionStorage.getItem(CAPTURE_STORAGE_KEY)).toBe(search);
  });

  it("triggers preservation when capture_key is present", () => {
    saveCaptureParams(
      "?capture_key=6ba7b810-9dad-11d1-80b4-00c04fd430c8",
    );
    expect(sessionStorage.getItem(CAPTURE_STORAGE_KEY)).toBe(
      "?capture_key=6ba7b810-9dad-11d1-80b4-00c04fd430c8",
    );
  });

  it("triggers preservation when mode/language_hint are present", () => {
    saveCaptureParams("?content=code&mode=code&language_hint=rust");
    expect(sessionStorage.getItem(CAPTURE_STORAGE_KEY)).toBe(
      "?content=code&mode=code&language_hint=rust",
    );
  });
});

describe("code fence formatting for mode=code", () => {
  function formatExtensionContent(
    content: string,
    mode: string | null,
    languageHint: string | null,
  ): string {
    if (mode !== "code") return content;
    const fenceLang = (languageHint ?? "").replace(/[\r\n]/g, "");
    return `\`\`\`${fenceLang}\n${content}\n\`\`\``;
  }

  it("wraps code content with a language fence", () => {
    expect(formatExtensionContent("const x = 1;", "code", "ts")).toBe(
      "```ts\nconst x = 1;\n```",
    );
  });

  it("wraps code content with an empty fence when no languageHint", () => {
    expect(formatExtensionContent("fn main() {}", "code", null)).toBe(
      "```\nfn main() {}\n```",
    );
  });

  it("leaves text-mode content untouched", () => {
    expect(formatExtensionContent("hello world", "text", null)).toBe(
      "hello world",
    );
  });

  it("leaves content untouched when mode is null", () => {
    expect(formatExtensionContent("plain", null, null)).toBe("plain");
  });

  it("strips newlines from languageHint to prevent fence injection", () => {
    const malicious = "ts\n```\nconsole.log('pwned')\n```";
    const output = formatExtensionContent("safe", "code", malicious);
    expect(output).not.toContain("\n```\nconsole.log");
  });
});

describe("capture payload sessionStorage round-trip", () => {
  beforeEach(() => {
    sessionStorage.clear();
  });

  function persistPayload(payload: unknown): void {
    sessionStorage.setItem(CAPTURE_PAYLOAD_STORAGE_KEY, JSON.stringify(payload));
  }

  function recoverPayload(): unknown | null {
    const raw = sessionStorage.getItem(CAPTURE_PAYLOAD_STORAGE_KEY);
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  it("persists and recovers a payload", () => {
    const payload = {
      content: "hello",
      sourceUrl: "https://example.com",
      mode: "text",
      timestamp: 123,
    };
    persistPayload(payload);
    expect(recoverPayload()).toEqual(payload);
  });

  it("returns null for missing payload", () => {
    expect(recoverPayload()).toBeNull();
  });

  it("returns null for malformed JSON", () => {
    sessionStorage.setItem(CAPTURE_PAYLOAD_STORAGE_KEY, "{not json");
    expect(recoverPayload()).toBeNull();
  });
});

describe("capture_key idempotency guard", () => {
  it("ignores a second dispatch for the same key", () => {
    let processedCount = 0;
    let processed = false;

    const receive = (_payload: unknown) => {
      if (processed) return;
      processed = true;
      processedCount += 1;
    };

    receive({ content: "first" });
    receive({ content: "second" });
    receive({ content: "third" });

    expect(processedCount).toBe(1);
  });
});
