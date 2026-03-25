import { defineConfig } from "wxt";

export default defineConfig({
  srcDir: "src",
  modules: ["@wxt-dev/module-react"],
  manifest: {
    name: "Memogenesis Capture",
    description: "Capture web content for AI flashcard generation",
    icons: {
      16: "/icon-16.png",
      32: "/icon-32.png",
      48: "/icon-48.png",
      128: "/icon-128.png",
    },
    permissions: ["storage", "contextMenus", "tabs"],
    commands: {
      "capture-selection": {
        suggested_key: {
          default: "Ctrl+Shift+F",
          mac: "Command+Shift+F",
        },
        description: "Generate flashcards from selection",
      },
    },
  },
});
