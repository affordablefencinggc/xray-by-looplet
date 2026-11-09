// Probe: what does a SECOND tab of the same browser profile show for the same project? (The E-06 journey wants to apply a stale preview from a second tab.)
//   node probe-second-tab.mjs [<base url>]     prints what tab A and tab B show and writes probe-second-tab.json next to this file
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { boot, clean, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const browser = await chromium.launch({ headless: true });
const errors = [], { context, page } = await boot(browser, viewports[0], baseUrl, errors);
const pageB = await context.newPage(); pageB.setDefaultTimeout(30000);
await pageB.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
await pageB.waitForTimeout(9000);
const read = async (p) => ({ url: p.url(), hydration: await p.locator("[data-hydration-status]").first().getAttribute("data-hydration-status").catch(() => "(no such attribute)"), text: (await p.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 600) });
const out = { tabA: await read(page), tabB: await read(pageB) };
console.log(JSON.stringify(out, null, 1));
writeFileSync(join(import.meta.dirname, "probe-second-tab.json"), JSON.stringify({ schema: "xray.e06-second-tab-probe/v1", ...Object.fromEntries(Object.entries(out).map(([k, v]) => [k, { ...v, text: clean(v.text) }])) }, null, 2) + "\n");
await browser.close();
