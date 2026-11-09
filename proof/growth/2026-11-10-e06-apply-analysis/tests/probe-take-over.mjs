// Probe: what does tab B show over time after "Take Over Session", and what does tab A show? (The E-06 journey's S7 timed out at tablet and phone but not at desktop.)
//   node probe-take-over.mjs [<base url>] [--size=0|1]     0 desktop 1280x800, 1 tablet 834x1112; writes probe-take-over-<size>.json next to this file and two captures into ../runs/probe/
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { boot, clean, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8121/";
const size = Number((process.argv.find((a) => a.startsWith("--size=")) ?? "--size=1").slice(7));
const vp = size === 0 ? viewports[0] : size === 1 ? viewports[1] : { name: "phone-390x844", width: 390, height: 844 };
const outDir = join(import.meta.dirname, "..", "runs", "probe"); mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch({ headless: true });
const errors = [], { context, page } = await boot(browser, vp, baseUrl, errors);
const pageB = await context.newPage(); pageB.setDefaultTimeout(30000);
await pageB.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120000 });
await pageB.waitForTimeout(6000);
const read = async (p) => ({ hydration: await p.locator("[data-hydration-status]").first().getAttribute("data-hydration-status", { timeout: 1500 }).catch(() => "(no such attribute)"), viewport: p.viewportSize(), text: clean((await p.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 260)) });
const timeline = [{ at: "before take over", tabA: await read(page), tabB: await read(pageB) }];
await pageB.getByRole("button", { name: "Take Over Session" }).click();
const t0 = Date.now();
for (let i = 0; i < 12; i++) { await pageB.waitForTimeout(5000); timeline.push({ at: `${Math.round((Date.now() - t0) / 1000)} s after the click`, tabA: await read(page), tabB: await read(pageB) }); if (timeline.at(-1).tabB.hydration === "ready") break; }
await pageB.screenshot({ path: join(outDir, `tabB-after-take-over-${vp.name}.png`) });
await page.screenshot({ path: join(outDir, `tabA-after-take-over-${vp.name}.png`) });
for (const t of timeline) console.log(`${t.at}: A=${t.tabA.hydration} B=${t.tabB.hydration} | B says "${t.tabB.text.slice(0, 110)}"`);
console.log("browser errors:", errors.length);
writeFileSync(join(import.meta.dirname, `probe-take-over-${vp.name}.json`), JSON.stringify({ schema: "xray.e06-take-over-probe/v1", viewport: vp.name, timeline, browserErrors: errors.slice(0, 10).map(clean) }, null, 2) + "\n");
await browser.close();
