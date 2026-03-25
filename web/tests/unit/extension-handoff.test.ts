import { describe, it, expect, beforeEach } from "vitest";

/**
 * Tests for the extension handoff URL param logic.
 * These are pure logic tests — no React rendering.
 */

const CAPTURE_PARAMS = ["content", "domain", "source_url", "source_title"];
const CAPTURE_STORAGE_KEY = "memogenesis-capture-params";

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
});
