import { defineExtensionMessaging } from "@webext-core/messaging";
import type { CapturePayload } from "./storage";

/**
 * Type-safe protocol for content-bridge ↔ background messaging.
 *
 * Only the content-bridge uses this messaging layer. The raw `browser.runtime.sendMessage`
 * / `onMessage` path used in Phase 1 (`open-handoff`, `get-selection`, `capture-large`)
 * remains unchanged — changing it now would be a breaking rewrite for no benefit.
 */
export interface CaptureProtocol {
  "get-capture"(data: { captureKey: string }): CapturePayload | null;
  "ack-capture"(data: { captureKey: string }): void;
}

export const { sendMessage: sendCaptureMessage, onMessage: onCaptureMessage } =
  defineExtensionMessaging<CaptureProtocol>();
