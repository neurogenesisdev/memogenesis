import { describe, it, expect } from "vitest";
import {
  WEB_APP_URL,
  MAX_URL_CONTENT_BYTES,
  MIN_SELECTION_CHARS,
  RESTRICTED_PREFIXES,
} from "@/lib/constants";

describe("constants", () => {
  it("WEB_APP_URL is a valid https URL", () => {
    expect(WEB_APP_URL).toMatch(/^https:\/\//);
  });

  it("MAX_URL_CONTENT_BYTES is a reasonable limit", () => {
    expect(MAX_URL_CONTENT_BYTES).toBe(2048);
  });

  it("MIN_SELECTION_CHARS matches web app minimum", () => {
    expect(MIN_SELECTION_CHARS).toBe(10);
  });

  it("RESTRICTED_PREFIXES covers Chrome, Edge, Firefox, and about", () => {
    expect(RESTRICTED_PREFIXES).toContain("chrome://");
    expect(RESTRICTED_PREFIXES).toContain("edge://");
    expect(RESTRICTED_PREFIXES).toContain("about:");
    expect(RESTRICTED_PREFIXES).toContain("chrome-extension://");
    expect(RESTRICTED_PREFIXES).toContain("moz-extension://");
  });
});
