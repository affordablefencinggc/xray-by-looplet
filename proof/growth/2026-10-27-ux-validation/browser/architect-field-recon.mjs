// Design > Architectural workspace with the demonstration design: every number box of every kind of object gets -5, 0 and 99999999, one at a time, then is put back.
// Prints what the drafting banner says (alert=) and, since U-09, the sentence under the box (under-box=). Run with the dev server on the port in the URL below.
//   node architect-field-recon.mjs [tablet]
import { chromium } from "playwright";
const base = "http://127.0.0.1:8124/";
const vp = process.argv[2] === "tablet" ? { width: 834, height: 1112 } : { width: 1280, height: 800 };
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: vp });
await ctx.addInitScript(() => { Element.prototype.requestPointerLock = () => Promise.reject(new DOMException("off", "NotSupportedError")); });
const page = await ctx.newPage();
const errs = [];
page.on("pageerror", (e) => errs.push(e.message));
await page.goto(base, { waitUntil: "domcontentloaded" });
await page.waitForSelector('[data-hydration-status="ready"]');
await page.waitForTimeout(2000);
await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(800);
await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1000);
await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(2500);
const summary = page.locator("details.arch-design-tree > summary");
await summary.click();
const items = page.locator("details.arch-design-tree button[aria-pressed]");
const n = await items.count();
console.log("design objects:", n);
const seenKinds = new Set();
for (let i = 0; i < n; i++) {
  const btn = items.nth(i);
  const label = (await btn.innerText()).trim().replace(/\s+/g, " ");
  const kind = label.replace(/[0-9]+/g, "#").slice(0, 12);
  if (seenKinds.has(kind)) continue; seenKinds.add(kind);
  await btn.click(); await page.waitForTimeout(400);
  const vis = () => page.locator("label.arch-field:visible input[type=number]");
  const cnt = await vis().count();
  const names = [];
  for (let k = 0; k < cnt; k++) names.push((await vis().nth(k).evaluate((e) => e.closest("label").innerText.trim().replace(/\s+/g, " "))));
  console.log(`
== ${label}: ${cnt} visible number fields`);
  for (let k = 0; k < cnt; k++) {
    for (const bad of ["-5", "0", "99999999"]) {
      const input = vis().nth(k);
      const cur = await input.inputValue();
      await input.click({ timeout: 5000 }).catch(() => {}); await page.keyboard.press("Control+A"); await page.keyboard.type(bad); await page.keyboard.press("Tab"); await page.waitForTimeout(350);
      const alert = (await page.locator(".arch-error").allInnerTexts()).join(" | ").replace(/\s+/g, " ").slice(0, 230);
      const underBox = (await page.locator(".arch-field-problem").allInnerTexts()).join(" | ").replace(/\s+/g, " ").slice(0, 230);
      const after = await vis().nth(k).inputValue().catch(() => "?");
      console.log(`  ${names[k]} [${cur}] <- ${bad}: after=${after} alert=${alert || "(none)"}${underBox ? " under-box=" + underBox : ""}`);
      await page.locator('.arch-error button[aria-label="Dismiss drafting error"]').click().catch(() => {});
      if (after !== cur) { await vis().nth(k).click({ timeout: 5000 }).catch(() => {}); await page.keyboard.press("Control+A"); await page.keyboard.type(cur); await page.keyboard.press("Tab"); await page.waitForTimeout(250); }
    }
  }
}
console.log("page errors:", errs.length);
await browser.close();
