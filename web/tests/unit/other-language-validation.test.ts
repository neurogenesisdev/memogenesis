import { describe, it, expect } from "vitest";
import { BCP47_PATTERN } from "@/lib/constants/languages";

describe("BCP47_PATTERN", () => {
  it("does not match an empty string", () => {
    expect(BCP47_PATTERN.test("")).toBe(false);
  });

  it("does not match '!!!'", () => {
    expect(BCP47_PATTERN.test("!!!")).toBe(false);
  });

  it("matches 'tl' (Tagalog)", () => {
    expect(BCP47_PATTERN.test("tl")).toBe(true);
  });

  it("matches 'sw' (Swahili)", () => {
    expect(BCP47_PATTERN.test("sw")).toBe(true);
  });

  it("matches 'zh-TW' (Traditional Chinese)", () => {
    expect(BCP47_PATTERN.test("zh-TW")).toBe(true);
  });

  it("matches 'pt-BR' (Brazilian Portuguese)", () => {
    expect(BCP47_PATTERN.test("pt-BR")).toBe(true);
  });

  it("does not match 'a' (single character — too short)", () => {
    expect(BCP47_PATTERN.test("a")).toBe(false);
  });

  it("does not match 'abcd' (four characters — too long for a primary tag)", () => {
    expect(BCP47_PATTERN.test("abcd")).toBe(false);
  });
});
