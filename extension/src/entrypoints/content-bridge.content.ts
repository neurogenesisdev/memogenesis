import {
  CAPTURE_ACK_EVENT,
  CAPTURE_DATA_EVENT,
  WEB_APP_URL,
} from "@/lib/constants";
import { sendCaptureMessage } from "@/lib/messaging";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const RETRY_INTERVAL_MS = 200;
const TOTAL_TIMEOUT_MS = 5_000;

export default defineContentScript({
  matches: [`${WEB_APP_URL}/*`],
  runAt: "document_idle",
  allFrames: false,

  async main() {
    const url = new URL(location.href);
    const captureKey = url.searchParams.get("capture_key");
    if (!captureKey || !UUID_REGEX.test(captureKey)) return;

    let payload;
    try {
      payload = await sendCaptureMessage("get-capture", { captureKey });
    } catch {
      return;
    }
    if (!payload) return;

    let acked = false;
    const stop = () => {
      acked = true;
      document.removeEventListener(CAPTURE_ACK_EVENT, onAck);
      clearInterval(retryTimer);
      clearTimeout(timeoutTimer);
    };

    const onAck = (e: Event) => {
      const detail = (e as CustomEvent<{ captureKey?: string }>).detail;
      if (detail?.captureKey && detail.captureKey !== captureKey) return;
      stop();
      void sendCaptureMessage("ack-capture", { captureKey }).catch(() => {});
    };
    document.addEventListener(CAPTURE_ACK_EVENT, onAck);

    const dispatchPayload = () => {
      if (acked) return;
      document.dispatchEvent(
        new CustomEvent(CAPTURE_DATA_EVENT, {
          detail: { captureKey, payload },
        }),
      );
    };

    dispatchPayload();
    const retryTimer = setInterval(dispatchPayload, RETRY_INTERVAL_MS);
    const timeoutTimer = setTimeout(() => {
      if (!acked) stop();
    }, TOTAL_TIMEOUT_MS);
  },
});
