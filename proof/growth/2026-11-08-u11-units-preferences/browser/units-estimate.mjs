// U-11 delivery 2 browser journey: Estimate in imperial, saved in metric (w-services, 2026-10-29).
// Headless installed Chrome, a fresh on-disk profile per viewport, desktop 1280x800 and tablet 834x1112. Real file
// chooser, real mouse picks on the drawing, real clicks and typing.
// Fixture reused unchanged: proof/growth/2026-10-18-audit-to-az/fixtures/rotation-calibration-two-sheet-synthetic.pdf
// (page 1 has a labelled 400 pt line = 4.00 m).
// 1. Measure the 4 m line as Run 01, add "Boundary fence" and assign the run (metric, as before).
// 2. Settings > Measurement > Units: Imperial.
// 3. Estimate > Price a line with your own rate: "Start from the takeoff" offers "Boundary fence: 13.12 ft"; choosing it
//    fills 13.12336 ft. Type 13.716 per ft, tax extra, Add priced line. The worksheet reads 13.12 ft x 13.716 =
//    AUD 180.00 and the line still matches the takeoff. Saved: quantity 4, unit m, rate 45 (per m).
// 4. Type a second line: Slab, 100 sq ft at 2.50 per sq ft. Worksheet: 100.00 sq ft x 2.50 = AUD 250.00. Saved:
//    9.290304 m2 at 26.909776 per m2.
// 5. The draft quote section says the quote stays metric; the downloaded PDF reads 4 m at 45.00 and 9.290304 m2.
// 6. Back to Metric: 4 m x 45.00 = AUD 180.00.
// Hand checks: 4 / 0.3048 = 13.1233596 ft -> 13.12336 (6 dp) -> x 0.3048 = 4.000000128 -> 4 m. 13.716 / 0.3048 = 45
// exactly. 100 x 0.09290304 = 9.290304 m2; 2.5 / 0.09290304 = 26.9097760... -> 26.909776; 9.290304 x 26.909776 =
// 249.99999... -> AUD 250.00.
// --expect-red: the run passes only if every viewport fails (used with the fix broken).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:8131/";
const expectRed = process.argv.includes("--expect-red");
const runsName = expectRed ? "runs-red" : "runs";
const fixtureRel = "proof/growth/2026-10-18-audit-to-az/fixtures/rotation-calibration-two-sheet-synthetic.pdf";
const pdf = readFileSync(join(repoRoot, fixtureRel)), sha = (v) => createHash("sha256").update(v).digest("hex"), pdfSha = sha(pdf);
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const ENDS = [{ fx: 100 / 600, fy: 400 / 800 }, { fx: 500 / 600, fy: 400 / 800 }];
const evidence = {
  schema: "xray.ux.units-estimate/v1", baseUrl, expectRed, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixture: { path: fixtureRel, bytes: pdf.length, sha256: pdfSha },
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  input: "real file chooser, Playwright locator clicks, page.mouse picks on the drawing canvas, keyboard typing; headless installed Chrome; fresh on-disk profile per viewport",
  runs: [], browserErrors: [], failures: [],
};
const pngInfo = (b) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });
let currentContext = null;
const SHOW = `(el) => { for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
  if (getComputedStyle(p).overflowY === "visible" || p.scrollHeight <= p.clientHeight) continue;
  const box = p.getBoundingClientRect(), at = el.getBoundingClientRect(); p.scrollTop += at.top - box.top - (box.height - Math.min(at.height, box.height)) / 2; } }`;

async function pdfText(bytes) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), disableWorker: true }).promise;
  let text = "";
  for (let i = 1; i <= doc.numPages; i++) text += (await (await doc.getPage(i)).getTextContent()).items.map((it) => it.str).join(" ") + "\n";
  return text.replace(/\s+/g, " ");
}

async function runOne(spec) {
  const runDir = join(packageDir, runsName, spec.name);
  mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-units-estimate-")), {
    headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
  });
  currentContext = context;
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|status of 422/.test(m.text())) evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, detail) => run.checks.push({ id, pass: true, ...detail });
  const shot = async (file, label) => {
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `${runsName}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const bring = (locator) => locator.evaluate((el, show) => (0, eval)(show)(el), SHOW);
  const pagePoint = async (f) => {
    const img = page.locator(".measure-document-preview img.document-source-page").first();
    await bring(img); await page.waitForTimeout(300);
    const r = await img.boundingBox();
    return { x: r.x + r.width * f.fx, y: r.y + r.height * f.fy };
  };
  const tap = async (p) => { await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(350); };
  const button = (name) => page.getByRole("button", { name, exact: true }).first();
  const text = (locator) => locator.innerText().then((t) => t.replace(/\s+/g, " ").trim());
  const tab = (name) => page.getByLabel("Main workflow").getByRole("button", { name, exact: true }).click();
  const saved = () => page.evaluate(async () => {
    const s = (await import("/src/studio/store.ts")).useStudio.getState();
    const { readBrowserPriceBooks, resolvePricedLine } = await import("/src/studio/pricing/priceBooks.ts");
    const lib = readBrowserPriceBooks(s.job.id).value;
    return (lib?.worksheet ?? []).map((line) => { const r = resolvePricedLine(lib, line); return { quantity: line.quantity, unit: r.row.unit, rate: r.row.rate, amount: r.amount, book: r.book.name }; });
  });
  const setUnits = async (label) => {
    await button("Settings").click();
    const aside = page.locator("aside.workspace-settings");
    await aside.getByRole("button", { name: "Measurement", exact: true }).click();
    await aside.locator("fieldset.unit-choice").getByRole("radio", { name: new RegExp(`^${label}`) }).click();
    await page.waitForTimeout(300);
    await aside.getByRole("button", { name: /Close/ }).first().click().catch(async () => { await page.keyboard.press("Escape"); });
    await page.waitForTimeout(600);
  };

  await page.goto(baseUrl);
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 90_000 });
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button("Open drawing").click()]);
  await chooser.setFiles({ name: "synthetic-two-sheet.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForFunction(async (w) => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === w && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30_000 });
  await tab("Takeoff");
  await page.locator('.measure-document-preview[data-source-ready="true"]').first().waitFor({ timeout: 30_000 });

  // 1. Metric takeoff.
  await page.getByLabel("Known distance", { exact: true }).fill("4");
  await button("Pick two points").click();
  for (const f of ENDS) await tap(await pagePoint(f));
  await button("Lock scale").click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
  await page.getByRole("button", { name: /^Run/ }).first().click();
  for (const f of ENDS) await tap(await pagePoint(f));
  await button("Finish trace").click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.length === 1);
  const form = page.locator('form[aria-label="Add a takeoff item"]');
  await form.getByLabel("Item name").fill("Boundary fence");
  await form.getByRole("button", { name: "Add item", exact: true }).click();
  await page.locator('section[aria-label="Measurements on this drawing"] tr', { hasText: "Run 01" }).first().locator("select").first().selectOption({ label: "Boundary fence" });
  await page.waitForTimeout(600);

  // 2. Imperial.
  await setUnits("Imperial");

  // 3. Price the takeoff item per ft.
  await tab("Estimate");
  const typed = page.locator('form[aria-label="Price a line with your own rate"]');
  await typed.waitFor();
  const start = typed.getByLabel("Start from the takeoff");
  const offers = await start.locator("option").allInnerTexts();
  await bring(typed); await page.waitForTimeout(300);
  await shot("01-typed-form-imperial.png", "Imperial: the typed-rate form asks for feet and says the line is saved metric");
  run.offers = offers;
  const offer = offers.find((o) => o.startsWith("Boundary fence"));
  assert.equal(offer, "Boundary fence: 13.12 ft", `offers: ${offers.join(" | ")}`);
  await start.selectOption({ label: offer });
  const filled = { quantity: await typed.getByLabel("Quantity", { exact: true }).inputValue(), unit: await typed.getByLabel("Unit", { exact: true }).inputValue() };
  await page.waitForTimeout(300);
  await shot("01b-offer-filled-in-feet.png", "Boundary fence chosen from the takeoff: 13.12336 ft filled in");
  assert.deepEqual(filled, { quantity: "13.12336", unit: "ft" });
  await typed.getByLabel(/^Your rate for one unit/).click();
  await page.keyboard.type("13.716");
  await typed.getByLabel("Is tax in that rate?").selectOption({ label: "No, tax is extra" });
  await typed.getByRole("button", { name: "Add priced line", exact: true }).click();
  await page.locator("article.price-book-card", { hasText: "Boundary fence" }).first().waitFor({ timeout: 15_000 });
  await page.waitForTimeout(800);
  const fenceCard = page.locator("article.price-book-card", { hasText: "Boundary fence" }).first();
  const fenceText = await text(fenceCard);
  await bring(fenceCard); await page.waitForTimeout(300);
  await shot("02-fence-line-imperial.png", "The line in feet: 13.12 ft x 13.716 = AUD 180.00, still matching the takeoff");
  assert.ok(fenceText.includes("13.12 ft × 13.716 = AUD 180.00"), fenceText);
  assert.match(fenceText, /Quantity from the takeoff item Boundary fence; it still matches\./);
  let stored = await saved();
  assert.deepEqual(stored.map((l) => [l.quantity, l.unit, l.rate, l.amount]), [["4", "m", 45, "180.00"]]);
  check("fence-per-ft-saved-per-m", { offer, filled, line: fenceText.slice(0, 200), stored });

  // 4. A second line typed per sq ft.
  const opener = page.locator("details.price-typed-details > summary").first();
  if (!(await page.locator("details.price-typed-details").first().evaluate((d) => d.open))) await opener.click();
  await typed.getByLabel("What is it").fill("Slab");
  await typed.getByLabel("Quantity", { exact: true }).fill("100");
  await typed.getByLabel("Unit", { exact: true }).fill("sq ft");
  await typed.getByLabel(/^Your rate for one unit/).fill("2.50");
  await typed.getByRole("button", { name: "Add priced line", exact: true }).click();
  await page.locator("article.price-book-card", { hasText: "Slab" }).first().waitFor({ timeout: 15_000 });
  await page.waitForTimeout(800);
  const slabCard = page.locator("article.price-book-card", { hasText: "Slab" }).first();
  const slabText = await text(slabCard);
  await bring(slabCard); await page.waitForTimeout(300);
  await shot("03-slab-line-imperial.png", "A line typed per sq ft: 100.00 sq ft x 2.50 = AUD 250.00");
  assert.ok(slabText.includes("100.00 sq ft × 2.50 = AUD 250.00"), slabText);
  stored = await saved();
  assert.deepEqual(stored.map((l) => [l.quantity, l.unit, l.rate, l.amount]), [["4", "m", 45, "180.00"], ["9.290304", "m2", 26.909776, "250.00"]]);
  check("slab-per-sqft-saved-per-m2", { line: slabText.slice(0, 200), stored });

  // 5. The quote stays metric and says so.
  await page.locator("summary", { hasText: "Prepare a draft quote PDF" }).click();
  const note = page.locator("[data-quote-units]");
  await bring(note); await page.waitForTimeout(300);
  await shot("04-quote-says-metric.png", "The draft quote section says it lists the saved metric figures");
  assert.equal(await text(note), "The quote lists quantities and rates as saved, in metric (m, m2, m3).");
  await page.getByLabel("Quote from").fill("Synthetic Fencing Co");
  await page.getByLabel("Quote customer").fill("Synthetic customer");
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), button("Download draft quote PDF").click()]);
  const pdfPath = join(runDir, "draft-quote.pdf");
  await download.saveAs(pdfPath);
  const quote = await pdfText(readFileSync(pdfPath));
  assert.match(quote, /Boundary fence 4 m 45\.00 AUD 180\.00/);
  assert.match(quote, /Slab 9\.290304 m2 26\.909776 AUD 250\.00/);
  check("quote-metric", { quote: quote.slice(0, 600) });

  // 6. Back to metric.
  await setUnits("Metric");
  await tab("Estimate");
  const back = await text(page.locator("article.price-book-card", { hasText: "Boundary fence" }).first());
  await bring(page.locator("article.price-book-card", { hasText: "Boundary fence" }).first()); await page.waitForTimeout(300);
  await shot("05-back-to-metric.png", "Back to metric: 4 m x 45.00 = AUD 180.00");
  assert.ok(back.includes("4 m × 45.00 = AUD 180.00"), back);
  check("back-to-metric", { line: back.slice(0, 200) });
  await context.close();
}

for (const spec of RUNS) {
  try { await runOne(spec); }
  catch (error) {
    evidence.failures.push({ run: spec.name, error: String(error?.message ?? error).split("\n").slice(0, 6).join(" ") });
    await currentContext?.close().catch(() => {});
  }
}
evidence.finishedAt = new Date().toISOString();
evidence.result = expectRed ? (evidence.failures.length === RUNS.length ? "RED-AS-EXPECTED" : "NOT-RED")
  : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
writeFileSync(join(browserDir, expectRed ? "units-estimate-red.json" : "units-estimate.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.map((c) => c.id) })), browserErrors: evidence.browserErrors }, null, 2));
if (expectRed ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
