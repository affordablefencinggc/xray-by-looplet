// P-14 receiving, returns and reconciliation (with F-09's recorded rejection reason) in the construction worksheet.
// Journey, all typed through the screen with real events: order PO-1 (100 lm TIMBER-90, 10 box NAIL-60); docket D1 delivers 110 lm
// with 4 lm rejected (no reason yet) and 10 box; return R1 sends 6 lm back; invoice INV-1 bills 110 lm and 10 box. The result shows
// accepted 106, returned 6, kept 100 (complete), invoiced 110 and "Over by 10", and reports the rejection with no reason and the
// over-invoice in sentences. Then the receiver's reason is entered and credit note CN-1 credits 10 lm: invoiced 100 matches kept and
// nothing is reported; the rejection is listed with its reason, who received it and when. The records survive a reload.
// Installed Chrome, headless, fresh on-disk profile per run, desktop 1280x800 and tablet 834x1112.
// Usage: node p14-receiving-returns.mjs [baseUrl] [outName]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const outName = process.argv[3] ?? "p14-receiving-returns";
const runsRoot = outName === "p14-receiving-returns" ? "runs" : `runs-${outName}`;
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.field.p14-receiving-returns/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: "Synthetic order, docket, return, invoice and credit note figures typed by this script; no supplier, customer or address.",
  input: "Playwright locator clicks (trusted mouse events), typing and native select choice; installed Chrome, headless, a fresh on-disk profile per run.",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const flat = (s) => s.replace(/\s+/g, " ").trim();

async function runOne(spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-p14-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  try {
    const page = context.pages()[0] ?? await context.newPage();
    page.setDefaultTimeout(20_000);
    page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
    page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
    const check = (id, detail) => run.checks.push({ id, pass: true, ...detail });
    const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
    const shot = async (file, label, target, block = "start") => {
      if (target) { await target.evaluate((e, b) => e.scrollIntoView({ block: b }), block); await page.waitForTimeout(250); }
      const bytes = await page.screenshot({ path: join(runDir, file) });
      run.screenshots.push({ file: `${runsRoot}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
    };
    const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(150); };
    const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(60); };
    const choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await locator.press("Escape"); await page.waitForTimeout(120); };

    let form;
    const openWorksheet = async () => {
      await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
      const workbench = page.locator(".industry-workbench");
      await workbench.waitFor({ timeout: 20_000 });
      if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) await press(workbench.locator("> summary"));
      await choose(workbench.getByLabel("Industry worksheet", { exact: true }), "construction");
      form = workbench.locator("form[data-construction-worksheet]");
      await form.waitFor();
    };
    const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
    const add = async (button, legend, fields) => {
      await press(form.getByRole("button", { name: button, exact: true }));
      const row = section(legend);
      await row.waitFor();
      for (const [label, value] of fields) await fill(row.getByLabel(label, { exact: true }), value);
      return row;
    };
    const calculate = () => press(form.getByRole("button", { name: "Calculate construction draft", exact: true }));
    const receivingText = async () => flat(await form.locator('[data-construction-section="delivery-receiving"]').innerText());
    const itemRow = async (key) => (await form.locator(`[data-delivery-item="${key}"] td`).allInnerTexts()).map(flat);
    const invoiceRow = async (key) => (await form.locator(`[data-delivery-invoice="${key}"] td`).allInnerTexts()).map(flat);
    // Every column of both tables must be in view at this width, not hidden behind a horizontal scroll.
    const tablesFit = async () => {
      const wraps = await form.locator('[data-construction-section="delivery-receiving"] .industry-table-wrap').evaluateAll((list) => list.map((e) => ({ client: e.clientWidth, scroll: e.scrollWidth })));
      assert.ok(wraps.length === 2 && wraps.every((w) => w.scroll <= w.client + 1), `tables overflow: ${JSON.stringify(wraps)}`);
      return wraps;
    };

    await page.goto(baseUrl);
    await settle();
    await openWorksheet();

    // 1. Order, docket (rejection without a reason), return and an invoice that bills more than was kept.
    await add("Add order", "Order 1", [["Order", "PO-1"], ["Order date", "2026-10-10"]]);
    await add("Add order line", "Order line 1", [["Order line order", "PO-1"], ["Order line item", "TIMBER-90"], ["Order line unit", "lm"], ["Order line ordered quantity", "100"]]);
    await add("Add order line", "Order line 2", [["Order line order", "PO-1"], ["Order line item", "NAIL-60"], ["Order line unit", "box"], ["Order line ordered quantity", "10"]]);
    await add("Add docket", "Docket 1", [["Docket", "D1"], ["Docket order", "PO-1"], ["Docket delivered date", "2026-10-12"], ["Docket received by", "Storeman"]]);
    await add("Add docket line", "Docket line 1", [["Docket line docket", "D1"], ["Docket line item", "TIMBER-90"], ["Docket line unit", "lm"], ["Docket line delivered quantity", "110"], ["Docket line rejected quantity", "4"]]);
    await add("Add docket line", "Docket line 2", [["Docket line docket", "D1"], ["Docket line item", "NAIL-60"], ["Docket line unit", "box"], ["Docket line delivered quantity", "10"], ["Docket line rejected quantity", "0"]]);
    await add("Add return", "Return 1", [["Return", "R1"], ["Return order", "PO-1"], ["Return date", "2026-10-15"]]);
    await add("Add return line", "Return line 1", [["Return line return", "R1"], ["Return line item", "TIMBER-90"], ["Return line unit", "lm"], ["Return line returned quantity", "6"], ["Return line reason", "Surplus"]]);
    await add("Add invoice or credit note", "Invoice 1", [["Invoice", "INV-1"], ["Invoice order", "PO-1"], ["Invoice date", "2026-10-16"]]);
    await add("Add invoice line", "Invoice line 1", [["Invoice line invoice", "INV-1"], ["Invoice line item", "TIMBER-90"], ["Invoice line unit", "lm"], ["Invoice line quantity", "110"]]);
    await add("Add invoice line", "Invoice line 2", [["Invoice line invoice", "INV-1"], ["Invoice line item", "NAIL-60"], ["Invoice line unit", "box"], ["Invoice line quantity", "10"]]);
    check("records-entered", { order: "PO-1", docket: "D1", return: "R1", invoice: "INV-1" });
    await shot("01-return-and-invoice-entered.png", "Return R1 (6 lm TIMBER-90, Surplus) and invoice INV-1 entered", section("Return line 1"));

    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    let text = await receivingText();
    assert.deepEqual(await itemRow("PO-1/TIMBER-90"), ["TIMBER-90", "lm", "100", "110", "4", "106", "6", "100", "Complete"]);
    assert.deepEqual(await itemRow("PO-1/NAIL-60"), ["NAIL-60", "box", "10", "10", "0", "10", "0", "10", "Complete"]);
    assert.deepEqual(await invoiceRow("PO-1/TIMBER-90"), ["TIMBER-90", "lm", "100", "110", "Over by 10"]);
    assert.deepEqual(await invoiceRow("PO-1/NAIL-60"), ["NAIL-60", "box", "10", "10", "Matches kept"]);
    const fit = await tablesFit();
    assert.match(text, /Docket D1 rejects 4 of TIMBER-90 with no reason recorded\./, text);
    assert.match(text, /Order PO-1 is invoiced for 110 lm of TIMBER-90, more than the 100 lm kept after rejections and returns\./, text);
    assert.match(text, /Docket D1 \(2026-10-12, received by Storeman\): 4 lm of TIMBER-90 rejected, no reason recorded\./, text);
    assert.ok(!/invoiced-more-than-kept|rejection-without-reason|\{|undefined|NaN/.test(text), "no raw issue kind or JSON");
    check("over-invoice-and-unexplained-rejection", { timber: "110 delivered, 4 rejected, 106 accepted, 6 returned, 100 kept, 110 invoiced (over by 10)", tablesFit: fit });
    await shot("02-over-invoiced.png", "Kept 100 lm against 110 lm invoiced: over by 10, reported; the 4 lm rejection has no reason, reported", form.locator('[data-construction-section="delivery-receiving"]'));

    // 2. The receiver's reason, and a credit note for the 10 lm over-billed.
    await fill(section("Docket line 1").getByLabel("Docket line rejection reason", { exact: true }), "Split lengths");
    const credit = await add("Add invoice or credit note", "Invoice 2", [["Invoice", "CN-1"], ["Invoice order", "PO-1"], ["Invoice date", "2026-10-18"]]);
    await choose(credit.getByLabel("Invoice type", { exact: true }), "credit-note");
    await add("Add invoice line", "Invoice line 3", [["Invoice line invoice", "CN-1"], ["Invoice line item", "TIMBER-90"], ["Invoice line unit", "lm"], ["Invoice line quantity", "10"]]);
    assert.equal(await form.locator("[data-construction-result]").count(), 0, "the result is cleared once an input changes");
    await shot("03-credit-note-entered.png", "Credit note CN-1 for 10 lm TIMBER-90 entered", credit);
    await calculate();
    await form.locator("[data-construction-result]").waitFor();
    text = await receivingText();
    assert.deepEqual(await itemRow("PO-1/TIMBER-90"), ["TIMBER-90", "lm", "100", "110", "4", "106", "6", "100", "Complete"]);
    assert.deepEqual(await invoiceRow("PO-1/TIMBER-90"), ["TIMBER-90", "lm", "100", "100", "Matches kept"]);
    await tablesFit();
    assert.match(text, /No issues reported by this check\./, text);
    assert.match(text, /Docket D1 \(2026-10-12, received by Storeman\): 4 lm of TIMBER-90 rejected, reason: Split lengths\./, text);
    check("credited-and-explained", { invoiced: 100, kept: 100 });
    await shot("04-reconciled.png", "After the credit note: invoiced 100 lm matches kept; the rejection is listed with its reason; no issues", form.locator('[data-construction-section="delivery-receiving"]'));

    // 3. Reload: the records are kept and the result is the same.
    await page.reload();
    await settle();
    await openWorksheet();
    assert.equal(await section("Invoice 2").getByLabel("Invoice type", { exact: true }).inputValue(), "credit-note");
    assert.equal(await section("Docket line 1").getByLabel("Docket line rejection reason", { exact: true }).inputValue(), "Split lengths");
    if (await form.locator("[data-construction-result]").count() === 0) await calculate();
    await form.locator("[data-construction-result]").waitFor();
    assert.deepEqual(await itemRow("PO-1/TIMBER-90"), ["TIMBER-90", "lm", "100", "110", "4", "106", "6", "100", "Complete"]);
    assert.deepEqual(await invoiceRow("PO-1/TIMBER-90"), ["TIMBER-90", "lm", "100", "100", "Matches kept"]);
    check("survives-reload", {});
    await shot("05-after-reload.png", "After a reload: the same reconciliation", form.locator('[data-construction-section="delivery-receiving"]'));
  } finally {
    await context.close();
  }
}

let failure = null;
try {
  for (const spec of RUNS) await runOne(spec);
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
} catch (error) {
  failure = error;
}
evidence.completedAt = new Date().toISOString();
evidence.result = failure ? "FAIL" : "PASS";
if (failure) evidence.failure = String(failure.stack ?? failure).split("\n").slice(0, 6).join("\n");
writeFileSync(join(browserDir, `${outName}.json`), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${evidence.result}: ${evidence.runs.map((r) => `${r.name} ${r.checks.length} checks`).join("; ")}${failure ? `\n${evidence.failure}` : ""}`);
process.exit(failure ? 1 : 0);
