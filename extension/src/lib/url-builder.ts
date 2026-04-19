import { WEB_APP_URL, MAX_URL_CONTENT_BYTES } from "./constants";
import type { SelectionMode } from "./selection";

export interface HandoffParams {
  content: string;
  sourceUrl: string;
  sourceTitle: string;
  domain?: string;
  mode?: SelectionMode;
  languageHint?: string;
}

export interface HandoffResult {
  url: string;
  wasTruncated: boolean;
}

/**
 * Build the web app handoff URL with encoded params.
 * Truncates content to MAX_URL_CONTENT_BYTES and signals truncation.
 */
export function buildHandoffUrl(params: HandoffParams): HandoffResult {
  let content = params.content;
  let wasTruncated = false;

  // Truncate content to fit URL param limits
  const encoder = new TextEncoder();
  const encoded = encoder.encode(content);
  if (encoded.byteLength > MAX_URL_CONTENT_BYTES) {
    // Decode truncated bytes back to a valid string
    const decoder = new TextDecoder();
    content = decoder.decode(encoded.slice(0, MAX_URL_CONTENT_BYTES));
    // Remove potential partial character at the end
    if (content.endsWith("\uFFFD")) {
      content = content.slice(0, -1);
    }
    wasTruncated = true;
  }

  const searchParams = new URLSearchParams();
  searchParams.set("content", content);
  searchParams.set("source_url", params.sourceUrl);
  searchParams.set("source_title", params.sourceTitle);

  if (params.domain) {
    searchParams.set("domain", params.domain);
  }

  if (params.mode === "code") {
    searchParams.set("mode", "code");
  }

  if (params.languageHint) {
    searchParams.set("language_hint", params.languageHint);
  }

  const url = `${WEB_APP_URL}/app/generate?${searchParams.toString()}`;
  return { url, wasTruncated };
}
