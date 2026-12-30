import { defineConfig } from "wxt";

const STAGING_FALLBACK_URL =
  "https://memogenesis-web-staging.luiswgordon.workers.dev";

export default defineConfig({
  srcDir: "src",
  modules: ["@wxt-dev/module-react"],
  manifest: () => {
    const webAppUrl = import.meta.env.WXT_WEB_APP_URL ?? STAGING_FALLBACK_URL;
    return {
      name: "Memogenesis Capture",
      description: "Capture web content for AI flashcard generation",
      icons: {
        16: "/icon-16.png",
        32: "/icon-32.png",
        48: "/icon-48.png",
        128: "/icon-128.png",
      },
      permissions: ["storage", "contextMenus", "tabs", "alarms"],
      host_permissions: [`${webAppUrl}/*`],
      commands: {
        "capture-selection": {
          suggested_key: {
            default: "Ctrl+Shift+F",
            mac: "Command+Shift+F",
          },
          description: "Generate flashcards from selection",
        },
      },
    };
  },
});
