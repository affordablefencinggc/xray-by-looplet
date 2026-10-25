// Walk 37: a long-lived headless driver for a first-time-owner journey. It keeps one headless Chromium page open and runs one action at a time, so each
// next step is chosen only from what the screen showed after the last one (no app source used to choose). Actions are files cmd-NNN.js in <exchangeDir>,
// each an async function body with (page, context, browser, h) in scope; it may return { note } or { context, page } to replace them (used for "come back
// the next day": a new context with the same storage). After each action the driver writes result-NNN.json (what is on screen: visible top-level buttons,
// tabs and links with their count, headings, alerts and status lines, the URL) and shot-NNN.png (the viewport).
// Usage: node driver.mjs <baseUrl> <exchangeDir> <width> <height>     (stop it by writing a file named STOP in exchangeDir)
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";

const [baseUrl, dir, w, h] = process.argv.slice(2);
mkdirSync(dir, { recursive: true });
const viewport = { width: +w, height: +h };
const browser = await chromium.launch({ headless: true });
// Pointer lock confines the owner's real cursor to the test window even when headless (2026-10-26 warning). Every context this driver or a command body
// makes gets requestPointerLock refused before any page script runs; X-Ray's Fly and Walk fall back to drag look.
const newContext = browser.newContext.bind(browser);
browser.newContext = async (opts) => { const c = await newContext(opts); await c.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; }); return c; };
let context = await browser.newContext({ viewport, deviceScaleFactor: 1, acceptDownloads: true });
let page = await context.newPage();
const log = [];
const watch = (p) => { p.on("pageerror", (e) => log.push("pageerror: " + e.message.slice(0, 200))); p.on("console", (m) => { if (m.type() === "error") log.push("console: " + m.text().slice(0, 200)); }); p.on("dialog", (d) => { log.push("dialog: " + d.message().slice(0, 120)); d.dismiss().catch(() => {}); }); };
watch(page);
const helpers = {
  /** What a person can see now: controls on screen (in the viewport, not covered), headings, alerts and status lines. */
  screen: () => page.evaluate(() => {
    const onScreen = (e) => { const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return false; const s = getComputedStyle(e); if (s.visibility === "hidden" || s.display === "none") return false; const t = document.elementFromPoint(Math.min(innerWidth - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2))); return !!t && (t === e || e.contains(t) || t.contains(e)); };
    const name = (e) => (e.getAttribute("aria-label") || e.textContent || e.getAttribute("title") || "").replace(/\s+/g, " ").trim().slice(0, 60);
    const controls = [...document.querySelectorAll("button, [role=tab], a[href], select, input[type=file], summary")].filter(onScreen).map((e) => `${e.tagName === "BUTTON" ? (e.getAttribute("role") === "tab" ? "tab" : "button") : e.tagName.toLowerCase()}${e.disabled ? "(off)" : ""}${e.getAttribute("aria-pressed") === "true" || e.getAttribute("aria-selected") === "true" || e.getAttribute("aria-current") ? "*" : ""}: ${name(e)}`);
    const headings = [...document.querySelectorAll("h1,h2,h3,legend,.kicker")].filter(onScreen).map((e) => e.textContent.replace(/\s+/g, " ").trim().slice(0, 80));
    const messages = [...document.querySelectorAll("[role=alert],[role=status]")].filter(onScreen).map((e) => e.textContent.replace(/\s+/g, " ").trim().slice(0, 200)).filter(Boolean);
    return { url: location.href, controlsOnScreen: controls.length, controls, headings, messages, dialogs: [...document.querySelectorAll("dialog[open],[role=dialog]")].map((d) => (d.querySelector("h1,h2,h3")?.textContent ?? "").trim()) };
  }),
};
let n = 0;
for (;;) {
  if (existsSync(join(dir, "STOP"))) break;
  const next = readdirSync(dir).filter((f) => /^cmd-\d{3}\.js$/.test(f)).sort().find((f) => !existsSync(join(dir, f.replace("cmd-", "result-").replace(".js", ".json"))));
  if (!next) { await new Promise((r) => setTimeout(r, 300)); continue; }
  const id = next.slice(4, 7), started = Date.now(); let out = {}, error = null;
  try {
    const body = readFileSync(join(dir, next), "utf8");
    const fn = new (Object.getPrototypeOf(async function () {}).constructor)("page", "context", "browser", "h", "viewport", "watch", body);
    out = (await fn(page, context, browser, helpers, viewport, watch)) ?? {};
    if (out.context) { context = out.context; delete out.context; }
    if (out.page) { page = out.page; delete out.page; }
    await page.waitForTimeout(out.settleMs ?? 900);
  } catch (e) { error = e.message.slice(0, 400); }
  let screen = null; try { screen = await helpers.screen(); } catch (e) { screen = { error: e.message.slice(0, 200) }; }
  try { await page.screenshot({ path: join(dir, `shot-${id}.png`) }); } catch {}
  writeFileSync(join(dir, `result-${id}.json`), JSON.stringify({ id, ms: Date.now() - started, note: out.note ?? null, data: out.data ?? null, error, screen, browserLog: log.splice(0) }, null, 2));
  n++;
}
await browser.close();
