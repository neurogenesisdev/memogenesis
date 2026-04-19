import { useEffect, useState } from "react";
import { AVAILABLE_DOMAINS, WEB_APP_URL } from "@/lib/constants";
import { getSettings, saveSettings } from "@/lib/storage";
import type { ExtensionSettings } from "@/lib/storage";

const isMac =
  typeof navigator !== "undefined" && /Mac/.test(navigator.userAgent);
const shortcut = isMac ? "⌘+Shift+F" : "Ctrl+Shift+F";

const NO_DEFAULT = "__none__";

export default function App() {
  const version = browser.runtime.getManifest().version;
  const [settings, setSettings] = useState<ExtensionSettings | null>(null);

  useEffect(() => {
    void getSettings().then(setSettings);
  }, []);

  async function updateSettings(partial: Partial<ExtensionSettings>) {
    if (!settings) return;
    const next = { ...settings, ...partial };
    setSettings(next);
    await saveSettings(partial);
  }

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

      {settings && (
        <div
          style={{
            marginTop: 16,
            paddingTop: 12,
            borderTop: "1px solid #eee",
            textAlign: "left",
          }}
        >
          <label
            htmlFor="default-domain"
            style={{
              display: "block",
              fontSize: 11,
              fontWeight: 500,
              color: "#555",
              marginBottom: 4,
            }}
          >
            Default domain
          </label>
          <select
            id="default-domain"
            value={settings.defaultDomain ?? NO_DEFAULT}
            onChange={(e) => {
              const value = e.target.value;
              void updateSettings({
                defaultDomain: value === NO_DEFAULT ? undefined : value,
              });
            }}
            style={{
              width: "100%",
              padding: "6px 8px",
              fontSize: 12,
              borderRadius: 4,
              border: "1px solid #ddd",
              background: "#fff",
              marginBottom: 10,
            }}
          >
            <option value={NO_DEFAULT}>Auto-detect only</option>
            {AVAILABLE_DOMAINS.map((d) => (
              <option key={d.value} value={d.value}>
                {d.label}
              </option>
            ))}
          </select>

          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 6,
              fontSize: 11,
              color: "#555",
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              checked={settings.floatingButtonEnabled}
              onChange={(e) =>
                void updateSettings({
                  floatingButtonEnabled: e.target.checked,
                })
              }
            />
            Show floating button on selection
          </label>
        </div>
      )}

      <p style={{ fontSize: 10, color: "#bbb", margin: "12px 0 0" }}>
        v{version}
      </p>
    </div>
  );
}
