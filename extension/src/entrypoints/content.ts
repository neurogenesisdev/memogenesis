import { MIN_SELECTION_CHARS } from "@/lib/constants";
import { buildHandoffUrl } from "@/lib/url-builder";
import type { HandoffParams } from "@/lib/url-builder";

export default defineContentScript({
  matches: ["<all_urls>"],
  cssInjectionMode: "ui",

  async main(ctx) {
    let uiMounted = false;
    let dismissTimer: ReturnType<typeof setTimeout> | undefined;
    let lastScrollY = window.scrollY;

    // Respond to background "get-selection" requests (for keyboard shortcut)
    browser.runtime.onMessage.addListener((message) => {
      if (message?.type === "get-selection") {
        const sel = window.getSelection();
        return Promise.resolve({
          text: sel?.toString() ?? "",
          sourceUrl: location.href,
          sourceTitle: document.title,
        });
      }
    });

    function getSelectionText(): string {
      return window.getSelection()?.toString().trim() ?? "";
    }

    function clearButton() {
      if (dismissTimer) clearTimeout(dismissTimer);
      dismissTimer = undefined;
      // UI auto-removes when ctx is invalidated; for manual dismiss we remove the root
      if (uiMounted) {
        const el = document.querySelector("memogenesis-capture");
        el?.remove();
        uiMounted = false;
      }
    }

    function handleCapture() {
      const text = getSelectionText();
      if (text.length < MIN_SELECTION_CHARS) return;

      const params: HandoffParams = {
        content: text,
        sourceUrl: location.href,
        sourceTitle: document.title,
      };

      const { url, wasTruncated } = buildHandoffUrl(params);

      // Delegate tab creation to background
      browser.runtime.sendMessage({
        type: "open-handoff",
        url,
        wasTruncated,
      });

      clearButton();
    }

    async function showButton() {
      if (uiMounted) return;

      const sel = window.getSelection();
      if (!sel || sel.isCollapsed) return;

      const text = sel.toString().trim();
      if (text.length < MIN_SELECTION_CHARS) return;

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
            handleCapture();
          });
          container.appendChild(btn);
        },
        onRemove() {
          uiMounted = false;
        },
      });

      ui.mount();

      // Auto-dismiss after 10s
      dismissTimer = setTimeout(clearButton, 10_000);
    }

    // Selection detection
    document.addEventListener("mouseup", () => {
      setTimeout(showButton, 50);
    });

    // Dismiss on click outside
    document.addEventListener("mousedown", (e) => {
      if (uiMounted) {
        const shadow = document.querySelector("memogenesis-capture");
        if (shadow && !shadow.contains(e.target as Node)) {
          clearButton();
        }
      }
    });

    // Dismiss on scroll 50px+
    document.addEventListener("scroll", () => {
      if (uiMounted && Math.abs(window.scrollY - lastScrollY) > 50) {
        clearButton();
      }
    });

    // Dismiss on selection clear
    document.addEventListener("selectionchange", () => {
      if (uiMounted && getSelectionText().length < MIN_SELECTION_CHARS) {
        clearButton();
      }
    });
  },
});
