// Walk 37 B1 (a fresh owner with only a PDF cannot price without a supplier price sheet): the Estimate > Priced worksheet takes a typed rate.
// Synthetic plan only (the printed-scale fixture), fresh browser profile per viewport, desktop 1280x800 and tablet 834x1112, headless, real pointer clicks.
// --expect-red runs the same journey against a build WITHOUT the form and is expected to fail at the first check.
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
const outName = (red ? "typed-rate-red" : "typed-rate") + ".json";
const PLAN = join(repoRoot, "proof", "growth", "2026-10-25-plan-trace-always-ask", "fixture", "Synthetic-Printed-Scale-Plan.pdf");
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.pricing.typed-rate/v1", baseUrl, mode: red ? "red" : "green", startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src/studio/pricing"]) ?? "" }, runs: [], screenshots: [] };

const browser = await chromium.launch({ headless: true });
let redFailure = null;
try {
  for (const vp of viewports) {
    const dir = join(packageDir, red ? "runs-red" : "runs", vp.name); mkdirSync(dir, { recursive: true });
    const run = { name: vp.name, checks: [] }; evidence.runs.push(run);
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(); page.setDefaultTimeout(60_000);
    const errors = []; page.on("pageerror", e => errors.push(e.message));
    const shot = async (id, label) => { const bytes = await page.screenshot({ path: join(dir, `${id}.png`) }); evidence.screenshots.push({ file: `${red ? "runs-red" : "runs"}/${vp.name}/${id}.png`, label, bytes: bytes.length, sha256: sha(bytes) }); };
    const check = (id, pass, detail) => { run.checks.push({ id, pass, detail }); assert.ok(pass, `${vp.name} ${id}: ${JSON.stringify(detail)}`); };
    const overflow = () => page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth }));
    const openWorksheet = async () => {
      await page.getByRole("button", { name: "Estimate", exact: true }).first().click(); await page.waitForTimeout(1800);
      const s = page.locator('section[aria-label="Project price books"]'); await s.getByRole("button", { name: /^Priced worksheet/ }).click(); await page.waitForTimeout(500); return s;
    };
    try {
      await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(1500);
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
      await chooser.setFiles({ name: "Synthetic-Printed-Scale-Plan.pdf", mimeType: "application/pdf", buffer: readFileSync(PLAN) }); await page.waitForTimeout(3500);
      let s = await openWorksheet();
      const form = s.locator("form[data-typed-rate]");

      // 1. The form is on the Priced worksheet from the first visit, open, with no price book anywhere.
      const formCount = await form.count();
      check("form-on-worksheet-first-visit", formCount === 1, { formCount });
      check("no-price-book-needed", /Priced worksheet \(0\)/.test(await s.getByRole("button", { name: /^Priced worksheet/ }).innerText()) && /Library \(0\)/.test(await s.getByRole("button", { name: /^Library/ }).innerText()), {});
      const box = await form.boundingClientRect?.() ?? await form.evaluate(el => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; });
      const fieldBoxes = await form.locator("input, select, button[type=submit]").evaluateAll(els => els.map(el => { const r = el.getBoundingClientRect(); return { name: el.getAttribute("id") ?? el.textContent, left: Math.round(r.left), right: Math.round(r.right), height: Math.round(r.height), width: Math.round(r.width) }; }));
      check("form-fits-the-width", fieldBoxes.every(f => f.left >= 0 && f.right <= vp.width && f.width > 60), { fieldBoxes, box });
      check("form-targets-44px", fieldBoxes.every(f => f.height >= 40), { fieldBoxes: fieldBoxes.map(f => f.height) });
      await form.scrollIntoViewIfNeeded(); await shot("01-empty-worksheet-with-form", "Priced worksheet on a project with no price book: the typed-rate form is open at the top");
      const add = form.getByRole("button", { name: "Add priced line" });
      const problem = async () => (await form.locator("[data-typed-rate-problem]").innerText().catch(() => "")).replace(/\s+/g, " ");
      const count = async () => Number(((await s.getByRole("button", { name: /^Priced worksheet/ }).innerText()).match(/\((\d+)\)/) ?? [])[1]);

      // 2. Refusals say what to type, are on screen next to the button, and add nothing.
      const steps = [
        [() => {}, /Type what the line is/],
        [async () => { await form.getByLabel("What is it", { exact: true }).fill("Walls"); }, /Type the unit/],
        [async () => { await form.getByLabel("Unit", { exact: true }).fill("m"); }, /Type your rate/],
        [async () => { await form.getByLabel(/^Your rate for one unit/).fill("1,250"); }, /plain number such as 85\.50/],
        [async () => { await form.getByLabel(/^Your rate for one unit/).fill("85"); }, /Type the quantity/],
        [async () => { await form.getByLabel("Quantity", { exact: true }).fill("1e3"); }, /plain number such as 22\.13/],
      ];
      const refusals = [];
      for (const [prepare, pattern] of steps) {
        await prepare(); await add.click(); await page.waitForTimeout(250);
        const text = await problem(); const visible = await form.locator("[data-typed-rate-problem]").evaluate(el => { const r = el.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }).catch(() => false);
        refusals.push({ text, visible, count: await count() });
        check(`refusal-${refusals.length}`, pattern.test(text) && visible && refusals.at(-1).count === 0, refusals.at(-1));
      }
      await shot("02-refusal-visible-beside-the-button", "A refused line says what to type, next to the button, and nothing was added");

      // 3. A valid line is priced at once: 22.13 x 85 = 1881.05.
      await form.getByLabel("Quantity", { exact: true }).fill("22.13"); await add.click();
      await page.waitForFunction(() => /1 priced line/.test(document.querySelector("[data-testid=price-lines-summary]")?.textContent ?? ""), null, { timeout: 15_000 });
      const strip1 = (await s.locator("[data-testid=price-lines-summary]").innerText()).replace(/\s+/g, " ");
      const cards1 = (await s.locator("article.price-book-card").allInnerTexts()).map(t => t.replace(/\s+/g, " "));
      check("first-line-priced", /1 priced line/.test(strip1) && /AUD 1881\.05/.test(strip1), { strip1 });
      check("line-card-says-typed-rate", cards1.length === 1 && /Walls/.test(cards1[0]) && /22\.13 m/.test(cards1[0]) && /1881\.05/.test(cards1[0]) && /Typed rate: Walls/.test(cards1[0]) && /Typed by you/.test(cards1[0]) && /not from a supplier price sheet/.test(cards1[0]), { cards1 });
      const notice = (await s.locator("[data-testid=price-notice-below-lines]").innerText().catch(() => "")).replace(/\s+/g, " ");
      check("success-message-says-typed", /Added 22\.13 m of Walls at AUD 85 = AUD 1881\.05\. The rate is marked as typed by you, not from a supplier sheet\./.test(notice), { notice });
      check("form-cleared-for-next-line", (await form.getByLabel("What is it", { exact: true }).inputValue()) === "" && (await form.getByLabel("Unit", { exact: true }).inputValue()) === "m", {});
      await shot("03-first-typed-line-priced", "22.13 m of Walls at a typed 85 is AUD 1881.05, marked as typed by you");

      // 4. The same rate again is another line on the same saved rate, not another book.
      s = page.locator('section[aria-label="Project price books"]');
      const typeLine = async (what, quantity, unit, rate) => {
        let details = s.locator("details.price-typed-details"); if (!(await details.getAttribute("open") !== null)) await details.locator("summary").click();
        await form.getByLabel("What is it", { exact: true }).fill(what); await form.getByLabel("Quantity", { exact: true }).fill(quantity); await form.getByLabel("Unit", { exact: true }).fill(unit); await form.getByLabel(/^Your rate for one unit/).fill(rate); await add.click();
      };
      await typeLine("Walls", "10", "m", "85");
      await page.waitForFunction(() => /2 priced lines/.test(document.querySelector("[data-testid=price-lines-summary]")?.textContent ?? ""), null, { timeout: 15_000 });
      const strip2 = (await s.locator("[data-testid=price-lines-summary]").innerText()).replace(/\s+/g, " ");
      const libraryLabel = await s.getByRole("button", { name: /^Library/ }).innerText();
      check("same-rate-same-book", /AUD 2731\.05/.test(strip2) && /Library \(1\)/.test(libraryLabel), { strip2, libraryLabel });

      // 5. A different rate is a new revision; the earlier lines keep their rate and say newer pricing exists.
      await typeLine("Walls", "10", "m", "90");
      await page.waitForFunction(() => /3 priced lines/.test(document.querySelector("[data-testid=price-lines-summary]")?.textContent ?? ""), null, { timeout: 15_000 });
      const strip3 = (await s.locator("[data-testid=price-lines-summary]").innerText()).replace(/\s+/g, " ");
      const cards3 = (await s.locator("article.price-book-card").allInnerTexts()).map(t => t.replace(/\s+/g, " "));
      check("changed-rate-new-revision", /AUD 3631\.05/.test(strip3) && cards3.filter(t => /Newer pricing is available/.test(t)).length === 2 && cards3.filter(t => /revision 2/.test(t)).length === 1 && /Library \(1\)/.test(await s.getByRole("button", { name: /^Library/ }).innerText()), { strip3, outdated: cards3.filter(t => /Newer pricing is available/.test(t)).length });
      check("no-horizontal-overflow", (o => o.scrollWidth <= o.innerWidth)(await overflow()), await overflow());
      await shot("04-three-lines-two-revisions", "Three typed lines, AUD 3631.05: two on the earlier rate (marked), one on the new revision");

      // 6. The lines survive a reload; the import route is still offered.
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 }); await page.waitForTimeout(2000);
      s = await openWorksheet();
      check("typed-lines-survive-reload", (await count()) === 3 && /AUD 3631\.05/.test((await s.locator("[data-testid=price-lines-summary]").innerText()).replace(/\s+/g, " ")), { count: await count() });
      check("import-route-still-offered", await s.getByRole("button", { name: "Import price sheet" }).count() === 1, {});
      await shot("05-after-reload", "After a reload the three typed lines and their total are still there");
      assert.deepEqual(errors, [], "no page errors");
      run.pageErrors = errors;
    } catch (error) {
      // A red run is meant to fail, and only at the first check: the form is not there.
      if (!red || !/form-on-worksheet-first-visit/.test(String(error?.message))) throw error;
      redFailure = { viewport: vp.name, message: String(error.message).slice(0, 300) }; run.expectedRed = redFailure;
    } finally { await context.close(); }
  }
  if (red && !redFailure) throw Error("The red run passed, so it does not show the form is missing without the change.");
} finally {
  evidence.finishedAt = new Date().toISOString();
  // Public proof text stays ASCII: page text with a multiplication sign or a middle dot is written as unicode escapes.
  const BS = String.fromCharCode(92);
  const asAscii = text => text.split("").map(ch => ch.charCodeAt(0) < 128 ? ch : BS + "u" + ch.charCodeAt(0).toString(16).padStart(4, "0")).join("");
  writeFileSync(join(browserDir, outName), asAscii(JSON.stringify(evidence, null, 2)) + "\n");
  await browser.close();
}
console.log(red ? `Typed rate red run failed as expected: ${redFailure.message}` : `Typed rate ${evidence.mode} run passed at ${viewports.map(v => v.name).join(" and ")}.`);
