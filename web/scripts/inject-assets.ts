/**
 * Post-build script: inject Vite CSS assets into prerendered HTML pages.
 *
 * Prerendered pages (pricing, privacy, terms, landing) are generated at
 * prebuild time and copied verbatim to dist/ by Vite. They lack the CSS
 * <link> tags that Vite injects only into dist/index.html. This script
 * reads the built index.html, extracts stylesheet links, and injects
 * them into every other HTML file in dist/.
 *
 * Run: `tsx scripts/inject-assets.ts` (runs automatically as `postbuild`).
 */

import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const distDir = resolve(import.meta.dirname, "../dist");

const indexHtml = readFileSync(resolve(distDir, "index.html"), "utf-8");

const cssLinkRegex = /<link\s+rel="stylesheet"[^>]*>/g;
const cssLinks = indexHtml.match(cssLinkRegex);

if (!cssLinks || cssLinks.length === 0) {
  console.warn("  ⚠ No CSS <link> tags found in dist/index.html — skipping injection");
  process.exit(0);
}

const htmlFiles = readdirSync(distDir)
  .filter((f) => f.endsWith(".html") && f !== "index.html");

if (htmlFiles.length === 0) {
  console.log("  No prerendered HTML files found in dist/ — nothing to inject");
  process.exit(0);
}

const cssBlock = cssLinks.join("\n    ");
let injected = 0;

for (const file of htmlFiles) {
  const filePath = resolve(distDir, file);
  let html = readFileSync(filePath, "utf-8");

  if (html.includes('rel="stylesheet"')) {
    console.log(`  ⏭ ${file} (already has stylesheet links)`);
    continue;
  }

  html = html.replace("</head>", `    ${cssBlock}\n  </head>`);
  writeFileSync(filePath, html, "utf-8");
  injected++;
  console.log(`  ✓ ${file} (+${cssLinks.length} CSS link${cssLinks.length > 1 ? "s" : ""})`);
}

console.log(`\nInjected CSS assets into ${injected}/${htmlFiles.length} prerendered pages`);
