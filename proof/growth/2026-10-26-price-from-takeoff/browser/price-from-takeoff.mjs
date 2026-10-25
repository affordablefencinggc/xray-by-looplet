// Walk 37 L2 and walk 42 L1: a priced line can start from a takeoff item and remembers it; when the takeoff item changes the line says so, one click updates it,
// and a quote is refused until then. Synthetic sketch only (the walk 42 fixture: a 14 x 12 m yard with a 38 m run at 1:100), desktop 1280x800 and tablet 834x1112,
// headless, fresh profile per size, real pointer events. --expect-red runs the journey against a build WITHOUT the change; it must fail at the first check.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find(a => a.startsWith("http")) ?? "http://127.0.0.1:8084/";
const red = process.argv.includes("--expect-red");
const outName = (red ? "price-from-takeoff-red" : "price-from-takeoff") + ".json";
const SKETCH = join(repoRoot, "proof", "growth", "2026-10-24-chrome-checklist", "walk-42", "fixture", "Synthetic-Backyard-Fence-Sketch.pdf");
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.pricing.price-from-takeoff/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/studio/pricing", "src/studio/Studio.tsx"]) ?? "" }, runs: [], screenshots: [] };
async function pdfText(path) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: new Uint8Array(readFileSync(path)) }), doc = await task.promise, parts = [];
  for (let n = 1; n <= doc.numPages; n++) parts.push((await (await doc.getPage(n)).getTextContent()).items.map(i => "str" in i ? i.str : "").join(" "));
  await task.destroy(); return parts.join(" ").replace(/\s+/g, " ");
}

const browser = await chromium.launch({ headless: true });
let redFailure = null;
try {
  for (const vp of viewports) {
    const dir = join(packageDir, red ? "runs-red" : "runs", vp.name); mkdirSync(dir, { recursive: true });
    const run = { name: vp.name, checks: [] }; evidence.runs.push(run);
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
    await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
    const page = await context.newPage(); page.setDefaultTimeout(60_000);
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    const shot = async (id, label) => { const bytes = await page.screenshot({ path: join(dir, `${id}.png`) }); evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/${id}.png`, label, bytes: bytes.length, sha256: sha(bytes) }); };
    const check = (id, pass, detail) => { run.checks.push({ id, pass, detail }); assert.ok(pass, `${vp.name} ${id}: ${JSON.stringify(detail)}`); };
    const nav = n => page.getByLabel("Main workflow").getByRole("button", { name: n, exact: true }).click();
    const sketchPx = async (x, y) => { const img = page.locator("img.document-source-page"); await img.evaluate(e => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); const r = await img.boundingBox(); return [Math.round(r.x + x * r.width / 297.01), Math.round(r.y + y * r.height / 210.23)]; };
    const clickAt = async p => { await page.mouse.move(p[0] + 3, p[1] + 3, { steps: 3 }); await page.mouse.move(p[0], p[1], { steps: 3 }); await page.mouse.click(p[0], p[1]); await page.waitForTimeout(350); };
    const worksheet = async () => { await nav("Estimate"); await page.waitForTimeout(1500); const s = page.locator('section[aria-label="Project price books"]'); await s.getByRole("button", { name: /^Priced worksheet/ }).click(); await page.waitForTimeout(500); return s; };
    try {
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(1500);
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
      await chooser.setFiles(SKETCH); await page.waitForTimeout(4000);
      // Trace the run and put it in a takeoff item, the way a person does.
      await page.getByRole("button", { name: "Measure it", exact: true }).click(); await page.waitForTimeout(2000);
      await page.getByRole("button", { name: "Apply printed scale", exact: true }).first().click(); await page.waitForTimeout(800);
      const apply = page.getByRole("button", { name: "Apply printed scale", exact: true }); await apply.nth((await apply.count()) - 1).click(); await page.waitForTimeout(1500);
      await page.getByRole("button", { name: "Run L", exact: true }).click();
      for (const [x, y] of [[40, 172], [40, 52], [180, 52], [180, 172]]) await clickAt(await sketchPx(x, y));
      await page.getByRole("button", { name: "Finish trace", exact: true }).click(); await page.waitForTimeout(1200);
      // The run just traced is offered for pricing before any takeoff item exists (walk 45 L2).
      { const w0 = await worksheet(); const f0 = w0.locator("form[data-typed-rate]").getByLabel("Start from the takeoff", { exact: true }); await f0.waitFor({ timeout: 15_000 }).catch(() => {});
        const traced = await f0.locator("option").allInnerTexts().catch(() => []);
        check("traced-run-is-offered-before-any-item-exists", traced.some(t => /^Run 01: 38 m$/.test(t.trim())), { options: traced });
        await shot("00-traced-run-offered", "Right after tracing a run, before any takeoff item exists, the worksheet offers Run 01: 38 m");
        await nav("Takeoff"); await page.waitForTimeout(1500); }
      const heading = page.getByRole("heading", { name: "Takeoff items", exact: true }).first(); await heading.scrollIntoViewIfNeeded();
      const box = heading.locator('xpath=ancestor::*[.//button[normalize-space()="Add item"]][1]');
      await box.getByLabel("Item name", { exact: true }).fill("Pool fence"); await box.locator("select").first().selectOption({ label: "Length (m)" });
      await box.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(600);
      const assign = page.locator('select:has(option:text-is("Pool fence"))'); for (let k = 0; k < await assign.count(); k++) await assign.nth(k).selectOption({ label: "Pool fence" });
      await page.waitForTimeout(600);

      let s = await worksheet();
      const form = s.locator("form[data-typed-rate]");
      const from = () => form.getByLabel("Start from the takeoff", { exact: true });
      const what = () => form.getByLabel("What is it", { exact: true }), qty = () => form.getByLabel("Quantity", { exact: true }), unit = () => form.getByLabel("Unit", { exact: true }), rate = () => form.getByLabel(/^Your rate for one unit/);
      const strip = async () => (await s.locator("[data-testid=price-lines-summary]").innerText().catch(() => "")).replace(/\s+/g, " ");
      const cards = async () => (await s.locator("article.price-book-card").allInnerTexts()).map(t => t.replace(/\s+/g, " "));
      const waitLines = n => page.waitForFunction(k => new RegExp(`${k} priced line`).test(document.querySelector("[data-testid=price-lines-summary]")?.textContent ?? ""), n, { timeout: 15_000 });
      const openForm = async () => { const d = s.locator("details.price-typed-details"); if ((await d.getAttribute("open")) === null) await d.locator("summary").click(); };
      await openForm();
      // 1 and 2. The takeoff item is offered, and choosing it fills the line in.
      const waited = Date.now(); await from().waitFor({ timeout: 15_000 }).catch(() => {});
      check("takeoff-item-is-offered-in-the-form", (await from().count()) === 1 && (await from().locator("option").allInnerTexts()).some(t => /^Pool fence: 38 m$/.test(t.trim())), { waitedMs: Date.now() - waited, options: await from().locator("option").allInnerTexts().catch(() => []) });
      await from().selectOption({ label: "Pool fence: 38 m" });
      check("choosing-fills-what-quantity-unit", (await what().inputValue()) === "Pool fence" && (await qty().inputValue()) === "38" && (await unit().inputValue()) === "m", { what: await what().inputValue(), qty: await qty().inputValue(), unit: await unit().inputValue() });
      await rate().fill("165"); await form.getByRole("button", { name: "Add priced line" }).click(); await waitLines(1);
      let list = await cards();
      check("line-priced-and-linked", /38 m/.test(list[0]) && /AUD 6270\.00/.test(list[0]) && /Quantity from the takeoff item Pool fence; it still matches\./.test(list[0]) && /AUD 6270\.00/.test(await strip()), { card: list[0], strip: await strip() });
      await form.scrollIntoViewIfNeeded(); await shot("01-line-from-the-takeoff", "A priced line started from the takeoff item: 38 m at 165 is AUD 6270.00 and says where the quantity came from");

      // 3. A quote is possible while the line matches.
      const makeQuote = async (name, expectDownload = true) => {
        await page.getByRole("button", { name: "Go to sections", exact: true }).first().click(); await page.waitForTimeout(500);
        await page.getByRole("button", { name: "Draft quote", exact: true }).first().click(); await page.waitForTimeout(700);
        const summary = page.locator("summary", { hasText: "Prepare a draft quote PDF" }).first(); if (!(await summary.evaluate(x => x.parentElement.open))) await summary.click();
        for (const [l, v] of [["Quote from", "Synthetic Fencing Co"], ["Quote customer", "Synthetic Client"], ["Quote reference", "F-" + name], ["Quote validity days", "30"], ["Quote site address", "Synthetic site"]]) await page.getByLabel(l, { exact: true }).fill(v);
        const wait = page.waitForEvent("download", { timeout: expectDownload ? 30_000 : 4_000 }).catch(() => null);
        await page.getByRole("button", { name: "Download draft quote PDF", exact: true }).first().click();
        const download = await wait; if (!download) return { downloaded: false, text: "" };
        const path = join(dir, `quote-${name}.pdf`); await download.saveAs(path); return { downloaded: true, text: await pdfText(path) };
      };
      let quote = await makeQuote("matching");
      check("quote-made-while-the-line-matches", quote.downloaded && /AUD 6270\.00/.test(quote.text), { downloaded: quote.downloaded });

      // 4. The takeoff changes (a 5 percent allowance on the item: 38 x 1.05 = 39.9), and the worksheet says so.
      await nav("Takeoff"); await page.waitForTimeout(1500);
      const waste = page.getByLabel("Waste percent for Pool fence"); await waste.scrollIntoViewIfNeeded(); await waste.fill("5"); await waste.press("Tab"); await page.waitForTimeout(800);
      s = await worksheet();
      list = await cards();
      const stale = (await s.locator("[data-takeoff-stale]").first().innerText().catch(() => "")).replace(/\s+/g, " ");
      check("changed-takeoff-marks-the-line", /The takeoff now says 39\.9 m for Pool fence; this line is priced at 38 m\./.test(stale) && /Update to 39\.9 m/.test(stale) && /Keep my quantity/.test(stale) && /1 line is out of date with the takeoff/.test(await strip()), { stale, strip: await strip() });
      await shot("02-takeoff-changed", "The takeoff now reads 39.9 m: the line says it is priced at 38 m and offers Update or Keep my quantity");

      // 5. And the quote is refused in words, with nothing produced.
      quote = await makeQuote("stale", false);
      const msg = page.locator("[data-quote-message]");
      const noticeText = (await msg.innerText().catch(() => "")).replace(/\s+/g, " ");
      const msgOnScreen = await msg.evaluate(el => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }).catch(() => false);
      check("quote-refused-while-the-line-is-out-of-date", !quote.downloaded && msgOnScreen && /The takeoff changed after this line was priced \(Pool fence\)\. Open Estimate > Priced worksheet and update it to the takeoff quantity, then prepare the quote\./.test(noticeText), { downloaded: quote.downloaded, msgOnScreen, noticeText });
      await shot("03-quote-refused", "The draft quote is refused with a sentence that names the item and the way out");

      // 6. One click updates the line to the takeoff; the amount follows at the line's own rate: 39.9 x 165 = 6583.50.
      s = await worksheet();
      await s.getByRole("button", { name: "Update to 39.9 m", exact: true }).click(); await page.waitForTimeout(900);
      list = await cards();
      check("update-brings-the-line-to-the-takeoff", /39\.9 m/.test(list[0]) && /AUD 6583\.50/.test(list[0]) && !/out of date/.test(await strip()) && (await s.locator("[data-takeoff-stale]").count()) === 0, { card: list[0], strip: await strip() });
      quote = await makeQuote("updated");
      check("quote-made-again-after-the-update", quote.downloaded && /AUD 6583\.50/.test(quote.text), { downloaded: quote.downloaded });

      // 7. A figure the person typed over the takeoff is theirs: no link, no warning later.
      s = await worksheet(); await openForm();
      await from().selectOption({ label: "Pool fence: 39.9 m" }); await qty().fill("30"); await rate().fill("10"); await form.getByRole("button", { name: "Add priced line" }).click(); await waitLines(2);
      list = await cards();
      check("typed-over-quantity-is-not-linked", list.length === 2 && !/Quantity from the takeoff/.test(list[1]) && /30 m/.test(list[1]), { card: list[1] });
      // A second linked line, then the takeoff moves again (10 percent: 38 x 1.1 = 41.8): both linked lines are marked; Keep my quantity ends the warning on one.
      await openForm(); await from().selectOption({ label: "Pool fence: 39.9 m" }); await rate().fill("20"); await form.getByRole("button", { name: "Add priced line" }).click(); await waitLines(3);
      await nav("Takeoff"); await page.waitForTimeout(1500);
      const waste2 = page.getByLabel("Waste percent for Pool fence"); await waste2.scrollIntoViewIfNeeded(); await waste2.fill("10"); await waste2.press("Tab"); await page.waitForTimeout(800);
      s = await worksheet();
      check("two-linked-lines-both-marked", /2 lines are out of date with the takeoff/.test(await strip()), { strip: await strip() });
      await s.getByRole("button", { name: "Keep my quantity", exact: true }).first().click(); await page.waitForTimeout(900);
      check("keep-my-quantity-ends-the-warning-for-that-line", /1 line is out of date with the takeoff/.test(await strip()) && (await s.locator("[data-takeoff-stale]").count()) === 1, { strip: await strip() });
      await shot("04-one-line-kept-one-marked", "Keep my quantity ended the warning on one line; the other is still marked");

      // 8. The link and the warning survive a reload.
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(2500);
      s = await worksheet();
      check("link-and-warning-survive-reload", /1 line is out of date with the takeoff/.test(await strip()) && (await s.locator("[data-takeoff-stale]").count()) === 1, { strip: await strip() });
      const overflow = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
      check("no-horizontal-overflow", overflow.scrollWidth <= overflow.innerWidth, overflow);
      assert.deepEqual(errors, [], "no page errors"); run.pageErrors = errors;
    } catch (error) {
      if (!red || !/traced-run-is-offered-before-any-item-exists|takeoff-item-is-offered-in-the-form/.test(String(error?.message))) throw error;
      redFailure = { viewport: vp.name, message: String(error.message).slice(0, 300) }; run.expectedRed = redFailure;
    } finally { await context.close(); }
  }
  if (red && !redFailure) throw Error("The red run passed, so it does not show the change is needed.");
} finally {
  evidence.finishedAt = new Date().toISOString();
  const BS = String.fromCharCode(92);
  const asAscii = text => text.split("").map(ch => ch.charCodeAt(0) < 128 ? ch : BS + "u" + ch.charCodeAt(0).toString(16).padStart(4, "0")).join("");
  writeFileSync(join(browserDir, outName), asAscii(JSON.stringify(evidence, null, 2)) + "\n");
  await browser.close();
}
console.log(red ? `Price from takeoff red run failed as expected: ${redFailure.message}` : `Price from takeoff ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
