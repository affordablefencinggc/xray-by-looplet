// Probe 2b: the same mechanism probe on React's PRODUCTION build (see build-prod-mechanism.mjs). Served to headless Chromium by request interception; no server and no port.
//   node build-prod-mechanism.mjs && node probe-mechanism-prod.mjs > mechanism-prod.json
import { chromium } from "playwright";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";

const dir = resolve(import.meta.dirname, "../../../../node_modules/.cache/w-tmp/prod-mechanism");
const origin = "http://prod-mechanism.invalid";
const browser = await chromium.launch({ headless: true });
const page = await (await browser.newContext({ viewport: { width: 1280, height: 800 } })).newPage();
const errors = [];
page.on("pageerror", (e) => errors.push("pageerror: " + e.message));
await page.route(origin + "/**", (route) => {
  const path = new URL(route.request().url()).pathname;
  const file = join(dir, path === "/" ? "index.html" : path);
  route.fulfill({ body: readFileSync(file), contentType: file.endsWith(".html") ? "text/html" : "text/javascript" });
});
await page.goto(origin + "/", { waitUntil: "load" });
const result = await page.evaluate(() => window.__mechanismResult);
const bundle = readdirSync(join(dir, "assets")).filter((f) => f.endsWith(".js")).map((f) => readFileSync(join(dir, "assets", f), "utf8")).join("\n");
result.bundleHas = { doubleInvokeEffectsOnFiber: /doubleInvokeEffectsOnFiber/.test(bundle), commitDoubleInvokeEffectsInDEV: /commitDoubleInvokeEffectsInDEV/.test(bundle), recursivelyTraverseDisconnectPassiveEffects: /recursivelyTraverseDisconnectPassiveEffects/.test(bundle) };
result.errors = errors;
console.log(JSON.stringify(result, null, 2));
await browser.close();
