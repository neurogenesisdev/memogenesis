/**
 * Storage wrappers — session for capture payloads, sync for user settings.
 *
 * Session storage is MV3's in-memory service-worker-scoped store; payloads
 * survive SW restarts inside a single browser session but not across relaunches.
 * TTL is enforced via `browser.alarms` in the background (see background.ts).
 */

import type { SelectionMode } from "./selection";

export interface CapturePayload {
  content: string;
  sourceUrl: string;
  sourceTitle: string;
  domain?: string;
  mode: SelectionMode;
  languageHint?: string;
  timestamp: number;
}

export interface ExtensionSettings {
  defaultDomain?: string;
  floatingButtonEnabled: boolean;
}

const CAPTURE_KEY_PREFIX = "memogenesis-capture:";
const SETTINGS_KEY = "memogenesis-settings";

const DEFAULT_SETTINGS: ExtensionSettings = {
  floatingButtonEnabled: true,
};

function captureKey(uuid: string): string {
  return `${CAPTURE_KEY_PREFIX}${uuid}`;
}

/**
 * Grants content scripts (untrusted contexts) read access to session storage.
 * Required for content-bridge to read capture payloads via the messaging layer.
 * Safe to call more than once; Chrome treats repeated calls as idempotent.
 */
export async function initSessionStorageAccess(): Promise<void> {
  const session = browser.storage.session as typeof browser.storage.session & {
    setAccessLevel?: (opts: { accessLevel: string }) => Promise<void>;
  };
  if (typeof session.setAccessLevel === "function") {
    try {
      await session.setAccessLevel({
        accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS",
      });
    } catch {
      // Firefox lacks setAccessLevel; session storage there is accessible by default
    }
  }
}

export async function storeCapturePayload(
  uuid: string,
  payload: CapturePayload,
): Promise<void> {
  await browser.storage.session.set({ [captureKey(uuid)]: payload });
}

export async function getCapturePayload(
  uuid: string,
): Promise<CapturePayload | null> {
  const key = captureKey(uuid);
  const result = await browser.storage.session.get(key);
  return (result[key] as CapturePayload | undefined) ?? null;
}

export async function deleteCapturePayload(uuid: string): Promise<void> {
  await browser.storage.session.remove(captureKey(uuid));
}

export async function getSettings(): Promise<ExtensionSettings> {
  const result = await browser.storage.sync.get(SETTINGS_KEY);
  const stored = result[SETTINGS_KEY] as Partial<ExtensionSettings> | undefined;
  return { ...DEFAULT_SETTINGS, ...(stored ?? {}) };
}

export async function saveSettings(
  settings: Partial<ExtensionSettings>,
): Promise<void> {
  const current = await getSettings();
  const merged: ExtensionSettings = { ...current, ...settings };
  await browser.storage.sync.set({ [SETTINGS_KEY]: merged });
}
