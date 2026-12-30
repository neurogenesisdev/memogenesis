import { describe, it, expect } from "vitest";
import {
  AVAILABLE_DOMAINS,
  CAPTURE_ACK_EVENT,
  CAPTURE_DATA_EVENT,
  CAPTURE_TTL_MS,
  MAX_STORAGE_CONTENT_BYTES,
  MAX_URL_CONTENT_BYTES,
  MIN_SELECTION_CHARS,
  RESTRICTED_PREFIXES,
  WEB_APP_URL,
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

  it("MAX_STORAGE_CONTENT_BYTES is 100KB", () => {
    expect(MAX_STORAGE_CONTENT_BYTES).toBe(102_400);
  });

  it("CAPTURE_TTL_MS is 5 minutes", () => {
    expect(CAPTURE_TTL_MS).toBe(5 * 60 * 1000);
  });

  it("CAPTURE_TTL_MS is cleanly divisible into minutes (for browser.alarms)", () => {
    expect(CAPTURE_TTL_MS / 60_000).toBe(5);
  });

  it("CAPTURE_DATA_EVENT and CAPTURE_ACK_EVENT are distinct string names", () => {
    expect(CAPTURE_DATA_EVENT).toBe("memogenesis-capture");
    expect(CAPTURE_ACK_EVENT).toBe("memogenesis-capture-ack");
    expect(CAPTURE_DATA_EVENT).not.toBe(CAPTURE_ACK_EVENT);
  });

  it("AVAILABLE_DOMAINS covers all 10 backend-supported domains", () => {
    const values = AVAILABLE_DOMAINS.map((d) => d.value);
    expect(values).toEqual([
      "general",
      "lang",
      "med",
      "fin",
      "law",
      "arts",
      "stem-cs",
      "stem-m",
      "skill",
      "mem",
    ]);
  });
});
