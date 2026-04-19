import { describe, expect, it } from "vitest";
import { detectDomain } from "../../src/lib/domain-hints";

describe("detectDomain — exact matches", () => {
  const cases: Array<[string, string]> = [
    ["pubmed.ncbi.nlm.nih.gov", "med"],
    ["uptodate.com", "med"],
    ["medscape.com", "med"],
    ["nejm.org", "med"],
    ["github.com", "stem-cs"],
    ["stackoverflow.com", "stem-cs"],
    ["developer.mozilla.org", "stem-cs"],
    ["leetcode.com", "stem-cs"],
    ["westlaw.com", "law"],
    ["lexisnexis.com", "law"],
    ["law.cornell.edu", "law"],
    ["investopedia.com", "fin"],
    ["sec.gov", "fin"],
    ["bloomberg.com", "fin"],
    ["jisho.org", "lang"],
    ["wordreference.com", "lang"],
    ["duolingo.com", "lang"],
    ["tatoeba.org", "lang"],
    ["mathworld.wolfram.com", "stem-m"],
    ["math.stackexchange.com", "stem-m"],
    ["metmuseum.org", "arts"],
    ["imslp.org", "arts"],
  ];

  it.each(cases)("maps %s → %s", (hostname, expected) => {
    expect(detectDomain(hostname)).toBe(expected);
  });

  it("covers all 22 spec patterns", () => {
    expect(cases.length).toBe(22);
  });
});

describe("detectDomain — subdomain matches", () => {
  it("matches subdomains of listed hostnames", () => {
    expect(detectDomain("gist.github.com")).toBe("stem-cs");
    expect(detectDomain("blog.github.com")).toBe("stem-cs");
    expect(detectDomain("www.nejm.org")).toBe("med");
    expect(detectDomain("en.wordreference.com")).toBe("lang");
  });
});

describe("detectDomain — false-positive rejection", () => {
  it("rejects hostnames that only share a suffix substring without dot boundary", () => {
    expect(detectDomain("evilgithub.com")).toBeUndefined();
    expect(detectDomain("fakeleetcode.com")).toBeUndefined();
    expect(detectDomain("notmedscape.com")).toBeUndefined();
  });

  it("rejects unrelated hostnames", () => {
    expect(detectDomain("google.com")).toBeUndefined();
    expect(detectDomain("example.org")).toBeUndefined();
    expect(detectDomain("")).toBeUndefined();
  });

  it("rejects hostnames that are a prefix of a pattern", () => {
    expect(detectDomain("github")).toBeUndefined();
    expect(detectDomain("math.stackexchange")).toBeUndefined();
  });
});

describe("detectDomain — case insensitivity", () => {
  it("normalizes hostname case", () => {
    expect(detectDomain("GitHub.com")).toBe("stem-cs");
    expect(detectDomain("STACKOVERFLOW.COM")).toBe("stem-cs");
  });
});
