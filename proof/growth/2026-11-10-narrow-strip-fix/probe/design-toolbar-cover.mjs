// Narrow-width follow-up (2026-11-10), a finding outside this GO: on Design at tablet width the plan canvas's own toolbar buttons (Snap ON, Vectors, Manual, and five icon buttons) sit in the bottom 45 px row, where the Live assistant launcher and the diagnostics strip are. For each button
// reaching that row: its box, the element at its centre point, the 5x5 grid count (how many of 25 points hit the button itself). Look only: nothing is clicked.
// Usage: node design-toolbar-cover.mjs <baseUrl> --size=834x1112     prints the table and writes design-toolbar-cover-<size>.json (ASCII)
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
const here = import.meta.dirname;
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const size = argv.find((a) => a.startsWith("--size="))?.slice(7) ?? "834x1112";
const [W, H] = size.split("x").map(Number);
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic source</title><rect x="1" y="1" width="238" height="118" fill="none" stroke="#173b38" stroke-width="1"/></svg>';
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
const page = await context.newPage();
await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
await page.waitForTimeout(2500);
await openSyntheticDrawing(page, "u05-design-toolbar.svg", SVG);
await page.getByRole("button", { name: "Design", exact: true }).first().tap(); await page.waitForTimeout(900);
const rows = await page.evaluate(() => {
  const band = window.innerHeight - 45;
  const btns = [...document.querySelectorAll("button, [role=button]")].filter((b) => b.getClientRects().length && !b.closest("footer.workspace-diagnostics") && !b.closest(".live-assistant")).map((b) => ({ b, r: b.getBoundingClientRect() })).filter((x) => x.r.bottom > band + 2 && x.r.top < window.innerHeight && x.r.width > 0);
  return btns.map(({ b, r }) => {
    let hit = 0; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { const e = document.elementFromPoint(Math.min(window.innerWidth - 1, r.x + (r.width * (i + 0.5)) / 5), Math.min(window.innerHeight - 1, r.y + (r.height * (j + 0.5)) / 5)); if (e && (e === b || b.contains(e))) hit++; }
    const c = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return { name: (b.getAttribute("aria-label") || b.textContent || "").trim().replace(/\s+/g, " ").slice(0, 24) || "(icon)", box: [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)], gridOf25: hit, topAtCentre: c === b || b.contains(c) ? "the button" : (c && (String(c.className).slice(0, 36) || c.tagName)) };
  });
});
for (const r of rows) console.log(`${r.name.padEnd(24)} ${JSON.stringify(r.box).padEnd(22)} ${String(r.gridOf25).padStart(2)}/25  top at centre: ${r.topAtCentre}`);
console.log(`${rows.length} buttons reach the bottom 45 px row on Design at ${size}; ${rows.filter((r) => r.gridOf25 === 0).length} of them have 0 of 25 points visible, ${rows.filter((r) => r.gridOf25 > 0 && r.gridOf25 < 25).length} are partly covered`);
writeFileSync(join(here, `design-toolbar-cover-${size}.json`), JSON.stringify(rows, null, 2) + "\n", "ascii");
await browser.close();
