import { WEB_APP_URL } from "@/lib/constants";

const isMac =
  typeof navigator !== "undefined" && /Mac/.test(navigator.userAgent);
const shortcut = isMac ? "⌘+Shift+F" : "Ctrl+Shift+F";

export default function App() {
  const version = browser.runtime.getManifest().version;

  return (
    <div
      style={{
        width: 280,
        padding: 20,
        fontFamily:
          "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
        textAlign: "center",
      }}
    >
      <h1 style={{ fontSize: 18, fontWeight: 600, margin: "0 0 4px" }}>
        Memogenesis
      </h1>
      <p style={{ fontSize: 12, color: "#888", margin: "0 0 16px" }}>
        AI Flashcard Generator
      </p>

      <button
        onClick={() => browser.tabs.create({ url: WEB_APP_URL })}
        style={{
          width: "100%",
          padding: "10px 0",
          fontSize: 14,
          fontWeight: 500,
          color: "#fff",
          background: "#6d28d9",
          border: "none",
          borderRadius: 8,
          cursor: "pointer",
        }}
      >
        Open Memogenesis
      </button>

      <p
        style={{
          fontSize: 11,
          color: "#888",
          marginTop: 12,
          marginBottom: 0,
        }}
      >
        Select text on any page, then press{" "}
        <kbd
          style={{
            padding: "1px 4px",
            background: "#f0f0f0",
            borderRadius: 3,
            fontSize: 10,
          }}
        >
          {shortcut}
        </kbd>
      </p>

      <p style={{ fontSize: 10, color: "#bbb", margin: "8px 0 0" }}>
        v{version}
      </p>
    </div>
  );
}
