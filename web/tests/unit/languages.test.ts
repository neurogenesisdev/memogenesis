import { describe, it, expect } from "vitest";
import {
  LANGUAGE_OPTIONS,
  getHookKeyForCode,
  getLanguageOption,
} from "@/lib/constants/languages";

const VALID_HOOK_KEYS = new Set(["ja", "zh", "ko", "ar", "ru", "default"]);

describe("LANGUAGE_OPTIONS", () => {
  it("has no duplicate language codes", () => {
    const codes = LANGUAGE_OPTIONS.map((l) => l.code);
    const unique = new Set(codes);
    expect(unique.size).toBe(codes.length);
  });

  it("all hookKeys are valid", () => {
    for (const option of LANGUAGE_OPTIONS) {
      expect(VALID_HOOK_KEYS.has(option.hookKey)).toBe(true);
    }
  });
});

describe("getHookKeyForCode", () => {
  it("returns 'default' for French", () => {
    expect(getHookKeyForCode("fr")).toBe("default");
  });

  it("returns 'ja' for Japanese", () => {
    expect(getHookKeyForCode("ja")).toBe("ja");
  });

  it("returns 'default' for an unknown code", () => {
    expect(getHookKeyForCode("unknown")).toBe("default");
  });
});

describe("getLanguageOption", () => {
  it("returns the French option for 'fr'", () => {
    const option = getLanguageOption("fr");
    expect(option).toBeDefined();
    expect(option?.code).toBe("fr");
    expect(option?.label).toBe("French");
  });

  it("returns undefined for a nonexistent code", () => {
    expect(getLanguageOption("nonexistent")).toBeUndefined();
  });
});
