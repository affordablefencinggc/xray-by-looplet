import { chromium } from "playwright";
import { bootPage } from "../../../2026-10-27-lifecycle-lib/lib.mjs";
import { squash } from "../lib.mjs";
const vpArg = process.argv[2] === "tablet" ? { width: 834, height: 1112 } : { width: 1280, height: 800 };
const steps = JSON.parse(process.argv[3] ?? "[]");
const browser = await chromium.launch({ headless: true });
const errors = [];
const { context, page } = await bootPage(browser, vpArg, "http://127.0.0.1:8126/", errors);
const names = async () => (await page.getByRole("button").evaluateAll(bs => bs.filter(b => b.offsetParent !== null).map(b => (b.getAttribute("aria-label") || b.innerText || "").replace(/\s+/g, " ").trim()).filter(Boolean)));
console.log("TOP:", JSON.stringify((await names()).slice(0, 60)));
for (const s of steps) {
  if (s.click) { await page.getByRole(s.role ?? "button", { name: s.click, exact: s.exact ?? true }).first().click(); await page.waitForTimeout(s.wait ?? 900); console.log("AFTER click", s.click, ":", JSON.stringify((await names()).slice(0, 80))); }
  if (s.text) { console.log("TEXT", s.text, (await page.locator(s.text).first().innerText().catch(() => "none")).replace(/\s+/g, " ").slice(0, 600)); }
  if (s.inputs) { console.log("FILE INPUTS", JSON.stringify(await page.locator("input[type=file]").evaluateAll(is => is.map(i => (i.getAttribute("aria-label") || i.id || i.className || "") + " | " + (i.closest("label")?.innerText ?? "").slice(0, 40))))); }
}
await browser.close();
