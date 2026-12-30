import {
  CAPTURE_TTL_MS,
  MAX_STORAGE_CONTENT_BYTES,
  MAX_URL_CONTENT_BYTES,
  MIN_SELECTION_CHARS,
} from "@/lib/constants";
import { detectDomain } from "@/lib/domain-hints";
import { extractSelection } from "@/lib/selection";
import type { SelectionResult } from "@/lib/selection";
import { getSettings } from "@/lib/storage";
import { buildHandoffUrl } from "@/lib/url-builder";
import type { HandoffParams } from "@/lib/url-builder";

export default defineContentScript({
  matches: ["<all_urls>"],
  cssInjectionMode: "ui",

  async main(ctx) {
    let uiMounted = false;
    let dismissTimer: ReturnType<typeof setTimeout> | undefined;
    let lastScrollY = window.scrollY;
    let floatingButtonEnabled = true;

    const initialSettings = await getSettings();
    floatingButtonEnabled = initialSettings.floatingButtonEnabled;

    browser.storage.onChanged.addListener((changes, area) => {
      if (area !== "sync" || !changes["memogenesis-settings"]) return;
      const next = changes["memogenesis-settings"].newValue as
        | { floatingButtonEnabled?: boolean }
        | undefined;
      if (next && typeof next.floatingButtonEnabled === "boolean") {
        floatingButtonEnabled = next.floatingButtonEnabled;
        if (!floatingButtonEnabled) clearButton();
      }
    });

    async function resolveDomain(): Promise<string | undefined> {
      const auto = detectDomain(location.hostname);
      if (auto) return auto;
      const settings = await getSettings();
      return settings.defaultDomain || undefined;
    }

    // Respond to background "get-selection" requests (for keyboard shortcut)
    browser.runtime.onMessage.addListener((message) => {
      if (message?.type === "get-selection") {
        const result = extractSelection();
        const domainPromise = resolveDomain();
        return domainPromise.then((domain) => ({
          text: result?.text ?? "",
          mode: result?.mode ?? "text",
          languageHint: result?.languageHint,
          sourceUrl: location.href,
          sourceTitle: document.title,
          domain,
        }));
      }
    });

    function clearButton() {
      if (dismissTimer) clearTimeout(dismissTimer);
      dismissTimer = undefined;
      if (uiMounted) {
        const el = document.querySelector("memogenesis-capture");
        el?.remove();
        uiMounted = false;
      }
    }

    function showToast(text: string) {
      const host = document.createElement("memogenesis-toast");
      host.style.cssText = `
        position: fixed;
        bottom: 24px;
        left: 50%;
        transform: translateX(-50%);
        z-index: 2147483647;
        padding: 8px 16px;
        font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        font-size: 13px;
        color: #fff;
        background: rgba(17, 24, 39, 0.92);
        border-radius: 6px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.2);
        opacity: 0;
        transition: opacity 150ms ease-in;
        pointer-events: none;
      `;
      host.textContent = text;
      document.body.appendChild(host);
      requestAnimationFrame(() => {
        host.style.opacity = "1";
      });
      setTimeout(() => {
        host.style.opacity = "0";
        setTimeout(() => host.remove(), 200);
      }, 2400);
    }

    function getByteLength(text: string): number {
      return new TextEncoder().encode(text).byteLength;
    }

    function truncateToBytes(text: string, maxBytes: number): string {
      const encoder = new TextEncoder();
      const encoded = encoder.encode(text);
      if (encoded.byteLength <= maxBytes) return text;
      const decoder = new TextDecoder();
      let truncated = decoder.decode(encoded.slice(0, maxBytes));
      if (truncated.endsWith("\uFFFD")) truncated = truncated.slice(0, -1);
      return truncated;
    }

    async function handleCapture() {
      const selection = extractSelection();
      if (!selection || selection.text.length < MIN_SELECTION_CHARS) return;
      await dispatchCapture(selection);
      clearButton();
    }

    async function dispatchCapture(selection: SelectionResult) {
      const domain = await resolveDomain();
      const byteLength = getByteLength(selection.text);

      if (byteLength > MAX_URL_CONTENT_BYTES) {
        let content = selection.text;
        let wasTruncated = false;
        if (byteLength > MAX_STORAGE_CONTENT_BYTES) {
          content = truncateToBytes(content, MAX_STORAGE_CONTENT_BYTES);
          wasTruncated = true;
        }
        browser.runtime.sendMessage({
          type: "capture-large",
          content,
          sourceUrl: location.href,
          sourceTitle: document.title,
          domain,
          mode: selection.mode,
          languageHint: selection.languageHint,
          ttlMs: CAPTURE_TTL_MS,
        });
        if (wasTruncated) {
          showToast("Content truncated to 100KB");
        }
        return;
      }

      const params: HandoffParams = {
        content: selection.text,
        sourceUrl: location.href,
        sourceTitle: document.title,
        domain,
        mode: selection.mode,
        languageHint: selection.languageHint,
      };
      const { url, wasTruncated } = buildHandoffUrl(params);
      browser.runtime.sendMessage({
        type: "open-handoff",
        url,
        wasTruncated,
      });
    }

    async function showButton() {
      if (uiMounted) return;
      if (!floatingButtonEnabled) return;

      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) return;

      const preview = extractSelection();
      if (!preview || preview.text.length < MIN_SELECTION_CHARS) return;

      const range = sel.getRangeAt(0);
      const rect = range.getBoundingClientRect();

      uiMounted = true;
      lastScrollY = window.scrollY;

      const ui = await createShadowRootUi(ctx, {
        name: "memogenesis-capture",
        position: "overlay",
        onMount(container) {
          const btn = document.createElement("button");
          btn.textContent = "Create Cards";
          btn.style.cssText = `
            position: fixed;
            top: ${rect.bottom + 8}px;
            left: ${rect.right}px;
            z-index: 2147483647;
            padding: 6px 14px;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            font-size: 13px;
            font-weight: 500;
            color: #fff;
            background: #6d28d9;
            border: none;
            border-radius: 9999px;
            cursor: pointer;
            box-shadow: 0 2px 8px rgba(0,0,0,0.2);
            opacity: 0;
            transition: opacity 150ms ease-in;
          `;
          requestAnimationFrame(() => {
            btn.style.opacity = "1";
          });
          btn.addEventListener("click", (e) => {
            e.stopPropagation();
            void handleCapture();
          });
          container.appendChild(btn);
        },
        onRemove() {
          uiMounted = false;
        },
      });

      ui.mount();
      dismissTimer = setTimeout(clearButton, 10_000);
    }

    // Selection detection — only mounts the floating button when enabled.
    document.addEventListener("mouseup", () => {
      if (!floatingButtonEnabled) return;
      setTimeout(showButton, 50);
    });

    document.addEventListener("mousedown", (e) => {
      if (uiMounted) {
        const shadow = document.querySelector("memogenesis-capture");
        if (shadow && !shadow.contains(e.target as Node)) {
          clearButton();
        }
      }
    });

    document.addEventListener("scroll", () => {
      if (uiMounted && Math.abs(window.scrollY - lastScrollY) > 50) {
        clearButton();
      }
    });

    document.addEventListener("selectionchange", () => {
      if (!uiMounted) return;
      const current = window.getSelection()?.toString().trim() ?? "";
      if (current.length < MIN_SELECTION_CHARS) {
        clearButton();
      }
    });
  },
});
