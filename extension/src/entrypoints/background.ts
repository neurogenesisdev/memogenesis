import { buildHandoffUrl } from "@/lib/url-builder";
import { RESTRICTED_PREFIXES } from "@/lib/constants";

// Icon paths
const COLORED_ICONS = {
  16: "/icon-16.png",
  32: "/icon-32.png",
  48: "/icon-48.png",
  128: "/icon-128.png",
};
const GREYED_ICONS = {
  16: "/icon-16-grey.png",
  32: "/icon-32-grey.png",
  48: "/icon-48-grey.png",
  128: "/icon-128-grey.png",
};

function isRestrictedUrl(url: string | undefined): boolean {
  if (!url) return true;
  return RESTRICTED_PREFIXES.some((prefix) => url.startsWith(prefix));
}

async function updateIconForTab(tabId: number, url: string | undefined) {
  const icons = isRestrictedUrl(url) ? GREYED_ICONS : COLORED_ICONS;
  await browser.action.setIcon({ path: icons, tabId });
}

export default defineBackground(() => {
  // Register context menu on install
  browser.runtime.onInstalled.addListener(() => {
    browser.contextMenus.create({
      id: "capture-selection",
      title: "Generate flashcards from selection",
      contexts: ["selection"],
    });
  });

  // Context menu click → open web app with selection
  browser.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId !== "capture-selection" || !info.selectionText) return;

    const { url } = buildHandoffUrl({
      content: info.selectionText,
      sourceUrl: tab?.url ?? "",
      sourceTitle: tab?.title ?? "",
    });

    await browser.tabs.create({ url });
  });

  // Keyboard shortcut → ask content script for selection
  browser.commands.onCommand.addListener(async (command) => {
    if (command !== "capture-selection") return;

    const [tab] = await browser.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (!tab?.id || isRestrictedUrl(tab.url)) return;

    try {
      const response = await browser.tabs.sendMessage(tab.id, {
        type: "get-selection",
      });

      if (!response?.text?.trim()) return;

      const { url } = buildHandoffUrl({
        content: response.text,
        sourceUrl: response.sourceUrl,
        sourceTitle: response.sourceTitle,
      });

      await browser.tabs.create({ url });
    } catch {
      // Content script not ready — ignore
    }
  });

  // Handle open-handoff messages from content script floating button
  browser.runtime.onMessage.addListener(async (message) => {
    if (message?.type === "open-handoff" && message.url) {
      await browser.tabs.create({ url: message.url });
    }
  });

  // Update icon state on tab activation
  browser.tabs.onActivated.addListener(async (activeInfo) => {
    try {
      const tab = await browser.tabs.get(activeInfo.tabId);
      await updateIconForTab(activeInfo.tabId, tab.url);
    } catch {
      // Tab may have been closed
    }
  });

  // Update icon state on tab URL change
  browser.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
    if (changeInfo.url || changeInfo.status === "complete") {
      await updateIconForTab(tabId, tab.url);
    }
  });
});
