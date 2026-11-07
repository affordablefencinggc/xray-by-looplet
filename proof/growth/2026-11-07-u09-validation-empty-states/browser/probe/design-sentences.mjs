// Probe (visible text only, a collapsed panel does not count): which paragraph, status or note text on the empty Design screen starts with an instruction verb? (explains why the Design gap did not fire)
import { chromium } from "playwright";
import { bootPage } from "../../../2026-10-27-lifecycle-lib/lib.mjs";
const browser = await chromium.launch({ headless: true });
const errors = [];
const { context, page } = await bootPage(browser, { name: "desktop-1280x800", width: 1280, height: 800 }, "http://127.0.0.1:8128/", errors);
await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1500);
const all = await page.evaluate(() => [...document.querySelectorAll("p, [role=status], .arch-note, .arch-hint, .empty-state")].filter((e) => (e.checkVisibility ? e.checkVisibility() : e.offsetParent !== null)).map((e) => ({ tag: e.tagName, cls: e.className, text: (e.textContent || "").trim().replace(/\s+/g, " ").slice(0, 160) })).filter((x) => x.text.length > 12));
for (const x of all) console.log(/^(Draw|Add|Import|Start|Click|Choose|Pick|Press|Begin|Trace)\b[^.]{3,}\./.test(x.text) ? "MATCH " : "      ", x.tag, x.cls, "|", x.text);
await context.close(); await browser.close();
