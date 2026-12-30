import { describe, it, expect } from "vitest";
import { buildHandoffUrl } from "@/lib/url-builder";

const base = {
  content: "Test content for flashcards",
  sourceUrl: "https://example.com/article",
  sourceTitle: "Example Article",
};

describe("buildHandoffUrl", () => {
  it("builds a valid URL with all params", () => {
    const { url, wasTruncated } = buildHandoffUrl(base);
    expect(wasTruncated).toBe(false);
    expect(url).toContain("/app/generate?");
    expect(url).toContain("content=");
    expect(url).toContain("source_url=");
    expect(url).toContain("source_title=");
  });

  it("includes domain when provided", () => {
    const { url } = buildHandoffUrl({ ...base, domain: "med" });
    expect(url).toContain("domain=med");
  });

  it("omits domain when undefined", () => {
    const { url } = buildHandoffUrl(base);
    expect(url).not.toContain("domain=");
  });

  it("truncates content exceeding 2KB", () => {
    const longContent = "A".repeat(3000);
    const { url, wasTruncated } = buildHandoffUrl({
      ...base,
      content: longContent,
    });
    expect(wasTruncated).toBe(true);
    // Decoded content should be <= 2048 bytes
    const params = new URLSearchParams(url.split("?")[1]);
    const content = params.get("content")!;
    expect(new TextEncoder().encode(content).byteLength).toBeLessThanOrEqual(
      2048,
    );
  });

  it("does not truncate content at exactly 2KB", () => {
    const exactContent = "B".repeat(2048);
    const { wasTruncated } = buildHandoffUrl({
      ...base,
      content: exactContent,
    });
    expect(wasTruncated).toBe(false);
  });

  it("handles empty domain string as omitted", () => {
    const { url } = buildHandoffUrl({ ...base, domain: "" });
    expect(url).not.toContain("domain=");
  });

  it("encodes special characters in content", () => {
    const { url } = buildHandoffUrl({
      ...base,
      content: "hello world & foo=bar",
    });
    expect(url).toContain("content=hello+world");
    expect(url).not.toContain("foo=bar"); // Should be encoded, not a separate param
  });

  it("handles multi-byte characters in truncation", () => {
    // Japanese characters are 3 bytes each in UTF-8
    const japaneseContent = "日".repeat(700); // 2100 bytes
    const { url, wasTruncated } = buildHandoffUrl({
      ...base,
      content: japaneseContent,
    });
    expect(wasTruncated).toBe(true);
    const params = new URLSearchParams(url.split("?")[1]);
    const content = params.get("content")!;
    // Should not end with a replacement character
    expect(content).not.toContain("\uFFFD");
  });
});
