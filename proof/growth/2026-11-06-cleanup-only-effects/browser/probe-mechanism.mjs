// Probe 2 (analysis): what React really does when it hides and shows a tree, and in which of those ways the app can hit it.
//   node probe-mechanism.mjs [http://127.0.0.1:8128/]  > mechanism.json
import { chromium } from "playwright";

const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8128/";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
await page.waitForTimeout(1500);
const moduleSource = (await import("node:fs")).readFileSync(new URL("./mechanism-module.mjs", import.meta.url), "utf8");
const result = await page.evaluate(async (moduleSource) => {
  // The dev server serves only files under its allow list, so the probe module goes in as a blob and takes the app's own React from the URLs the app loaded.
  const urls = performance.getEntriesByType("resource").map((e) => e.name);
  const reactUrl = urls.find((u) => /\/node_modules\/\.vite\/deps\/react\.js/.test(u)), domUrl = urls.find((u) => /\/node_modules\/\.vite\/deps\/react-dom_client\.js/.test(u));
  const React = await import(reactUrl), dom = await import(domUrl);
  const mod = await import(URL.createObjectURL(new Blob([moduleSource], { type: "text/javascript" })));
  return mod.runMechanism(React.default ?? React, (dom.default ?? dom).createRoot ?? dom.createRoot);
}, moduleSource);
result.errors = errors;
console.log(JSON.stringify(result, null, 2));
await browser.close();
