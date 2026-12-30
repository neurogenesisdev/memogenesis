import {
  CAPTURE_TTL_MS,
  MAX_URL_CONTENT_BYTES,
  MAX_STORAGE_CONTENT_BYTES,
  RESTRICTED_PREFIXES,
  WEB_APP_URL,
} from "@/lib/constants";
import { detectDomain } from "@/lib/domain-hints";
import { onCaptureMessage } from "@/lib/messaging";
import type { SelectionMode } from "@/lib/selection";
import {
  deleteCapturePayload,
  getCapturePayload,
  getSettings,
  initSessionStorageAccess,
  storeCapturePayload,
} from "@/lib/storage";
import type { CapturePayload } from "@/lib/storage";
import { buildHandoffUrl } from "@/lib/url-builder";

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

const ALARM_PREFIX = "ttl:";

function isRestrictedUrl(url: string | undefined): boolean {
  if (!url) return true;
  return RESTRICTED_PREFIXES.some((prefix) => url.startsWith(prefix));
}

async function updateIconForTab(tabId: number, url: string | undefined) {
  const icons = isRestrictedUrl(url) ? GREYED_ICONS : COLORED_ICONS;
  await browser.action.setIcon({ path: icons, tabId });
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

async function resolveDomainForUrl(
  urlString: string | undefined,
): Promise<string | undefined> {
  if (urlString) {
    try {
      const auto = detectDomain(new URL(urlString).hostname);
      if (auto) return auto;
    } catch {
      // malformed url — fall through to stored default
    }
  }
  const settings = await getSettings();
  return settings.defaultDomain || undefined;
}

async function openStorageHandoff(payload: CapturePayload): Promise<void> {
  const captureKey = crypto.randomUUID();
  await storeCapturePayload(captureKey, payload);

  const handoffUrl = new URL(`${WEB_APP_URL}/app/generate`);
  handoffUrl.searchParams.set("capture_key", captureKey);

  await browser.tabs.create({ url: handoffUrl.toString() });
  await browser.alarms.create(`${ALARM_PREFIX}${captureKey}`, {
    delayInMinutes: CAPTURE_TTL_MS / 60_000,
  });
}

export default defineBackground(() => {
  void initSessionStorageAccess();

  browser.runtime.onInstalled.addListener(() => {
    void initSessionStorageAccess();
    browser.contextMenus.create({
      id: "capture-selection",
      title: "Generate flashcards from selection",
      contexts: ["selection"],
    });
  });

  browser.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId !== "capture-selection" || !info.selectionText) return;
    const text = info.selectionText;
    const sourceUrl = tab?.url ?? "";
    const sourceTitle = tab?.title ?? "";
    const domain = await resolveDomainForUrl(sourceUrl);
    const mode: SelectionMode = "text";

    if (getByteLength(text) > MAX_URL_CONTENT_BYTES) {
      const content = truncateToBytes(text, MAX_STORAGE_CONTENT_BYTES);
      await openStorageHandoff({
        content,
        sourceUrl,
        sourceTitle,
        domain,
        mode,
        timestamp: Date.now(),
      });
      return;
    }

    const { url } = buildHandoffUrl({
      content: text,
      sourceUrl,
      sourceTitle,
      domain,
      mode,
    });
    await browser.tabs.create({ url });
  });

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

      const text: string = response.text;
      const sourceUrl: string = response.sourceUrl ?? tab.url ?? "";
      const sourceTitle: string = response.sourceTitle ?? tab.title ?? "";
      const domain: string | undefined = response.domain;
      const mode: SelectionMode = response.mode === "code" ? "code" : "text";
      const languageHint: string | undefined = response.languageHint;

      if (getByteLength(text) > MAX_URL_CONTENT_BYTES) {
        const content = truncateToBytes(text, MAX_STORAGE_CONTENT_BYTES);
        await openStorageHandoff({
          content,
          sourceUrl,
          sourceTitle,
          domain,
          mode,
          languageHint,
          timestamp: Date.now(),
        });
        return;
      }

      const { url } = buildHandoffUrl({
        content: text,
        sourceUrl,
        sourceTitle,
        domain,
        mode,
        languageHint,
      });
      await browser.tabs.create({ url });
    } catch {
      // Content script not ready — ignore
    }
  });

  browser.runtime.onMessage.addListener(async (message) => {
    if (message?.type === "open-handoff" && message.url) {
      await browser.tabs.create({ url: message.url });
      return;
    }
    if (message?.type === "capture-large" && typeof message.content === "string") {
      await openStorageHandoff({
        content: message.content,
        sourceUrl: message.sourceUrl ?? "",
        sourceTitle: message.sourceTitle ?? "",
        domain: message.domain,
        mode: message.mode === "code" ? "code" : "text",
        languageHint: message.languageHint,
        timestamp: Date.now(),
      });
    }
  });

  onCaptureMessage("get-capture", async ({ data }) => {
    return getCapturePayload(data.captureKey);
  });

  onCaptureMessage("ack-capture", async ({ data }) => {
    await deleteCapturePayload(data.captureKey);
    try {
      await browser.alarms.clear(`${ALARM_PREFIX}${data.captureKey}`);
    } catch {
      // alarm may have already fired / been cleared
    }
  });

  browser.alarms.onAlarm.addListener(async (alarm) => {
    if (!alarm.name.startsWith(ALARM_PREFIX)) return;
    const captureKey = alarm.name.slice(ALARM_PREFIX.length);
    await deleteCapturePayload(captureKey);
  });

  browser.tabs.onActivated.addListener(async (activeInfo) => {
    try {
      const tab = await browser.tabs.get(activeInfo.tabId);
      await updateIconForTab(activeInfo.tabId, tab.url);
    } catch {
      // Tab may have been closed
    }
  });

  browser.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
    if (changeInfo.url || changeInfo.status === "complete") {
      await updateIconForTab(tabId, tab.url);
    }
  });
});
