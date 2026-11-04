// Measures what the browser-enforced quota does to IndexedDB writes of different sizes (no application code is loaded: the page is a static file of the dev origin).
// Chromium's quota manager is given a 1 byte limit for the origin through the DevTools protocol (Storage.overrideQuotaForOrigin); the same probe writes are then made at
// several sizes. The result tells which writes the stand-in refuses, so the journey's record sizes are not an accident.
//   node quota-probe.mjs <base url>
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8126/";
const out = { schema: "xray.b13.quota-probe/v1", baseUrl, startedAt: new Date().toISOString(), sizes: [] };
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext();
const page = await context.newPage();
const origin = new URL(baseUrl).origin;
await page.goto(origin + "/robots.txt", { waitUntil: "domcontentloaded" });
const cdp = await context.newCDPSession(page);
const write = (bytes) => page.evaluate((n) => new Promise((resolve) => {
  const r = indexedDB.open("xray-proof-probe", 1); r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains("s")) r.result.createObjectStore("s"); };
  r.onsuccess = () => { const db = r.result, tx = db.transaction("s", "readwrite"), b = new Uint8Array(n); for (let i = 0; i < n; i += 65536) crypto.getRandomValues(b.subarray(i, Math.min(n, i + 65536))); tx.objectStore("s").put(b, "k" + Math.random());
    tx.oncomplete = () => { db.close(); resolve({ outcome: "complete" }); }; tx.onabort = () => { db.close(); resolve({ outcome: "abort", name: tx.error && tx.error.name, message: tx.error && tx.error.message }); }; };
  r.onerror = () => resolve({ outcome: "open-error", name: r.error && r.error.name });
}), bytes);
const sizes = [1000, 4000, 8000, 12000, 16000, 20000, 24000, 40000, 100000, 1000000];
out.beforeLimit = await write(40000);
const t0 = Date.now();
await cdp.send("Storage.overrideQuotaForOrigin", { origin, quotaSize: 1 });
for (let i = 0; i < 40; i++) { const r = await write(100000); if (r.outcome === "abort") { out.secondsUntilEnforced = Math.round((Date.now() - t0) / 1000); break; } await new Promise((r2) => setTimeout(r2, 3000)); }
for (const n of sizes) out.sizes.push({ bytes: n, ...(await write(n)) });
await cdp.send("Storage.overrideQuotaForOrigin", { origin });
out.cleared = true;
out.finishedAt = new Date().toISOString();
writeFileSync(join(dirname(fileURLToPath(import.meta.url)), "quota-probe.json"), JSON.stringify(out, null, 2) + String.fromCharCode(10));
console.log(JSON.stringify(out));
await browser.close();
