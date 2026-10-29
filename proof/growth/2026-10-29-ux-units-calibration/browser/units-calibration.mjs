// U-11 delivery 3 browser journey: calibration in feet and inches, and an imperial printed scale (w-services, 2026-10-29).
// Headless installed Chrome, a fresh on-disk profile per viewport, desktop 1280x800 and tablet 834x1112. Real file
// chooser, real mouse picks on the drawing, real clicks and typing.
// Fixture: ../fixture/synthetic-imperial-two-sheet.pdf, made by ../fixture/make-imperial-fixture.mjs (synthetic; SHA-256 in the
// evidence). Page 1 prints SCALE: 1/4" = 1'-0" and a 360 pt line labelled 20'-0". Page 2 prints no scale; line A is 400 pt
// labelled 13' 1 1/2", line B is 200 pt.
// 1. Settings > Units > Imperial, then open the drawing.
// 2. Takeoff, page 1: the printed-scale card says it found 1/4" = 1'-0" (1:48) and the field holds 48. Apply printed scale:
//    "Scale set: 1:48". Measure the 20'-0" line as a run: it reads 20' 0" (360 pt x 48 / 72 = 240 in).
// 3. Typing 1/8" = 1'-0" into the field on page 2 says it reads as 1:96 (not applied).
// 4. Page 2, two-point calibration: the Unit box shows ft first and is on ft; type 13' 1 1/2" in Known distance, pick the
//    ends of line A, lock. The candidate is 13.125 ft. Measure line B: it reads 6' 6 3/4" (half of 157.5 in = 78.75 in).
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
const fixtureRel = "proof/growth/2026-10-29-ux-units-calibration/fixture/synthetic-imperial-two-sheet.pdf";
const pdf = readFileSync(join(repoRoot, fixtureRel)), sha = (v) => createHash("sha256").update(v).digest("hex"), pdfSha = sha(pdf);
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const W = 792, H = 612;
const P1 = [{ fx: 100 / W, fy: (H - 300) / H }, { fx: 460 / W, fy: (H - 300) / H }];
const A = [{ fx: 100 / W, fy: (H - 400) / H }, { fx: 500 / W, fy: (H - 400) / H }];
const B = [{ fx: 100 / W, fy: (H - 250) / H }, { fx: 300 / W, fy: (H - 250) / H }];
const evidence = {
  schema: "xray.ux.units-calibration/v1", baseUrl, expectRed, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixture: { path: fixtureRel, bytes: pdf.length, sha256: pdfSha, generator: "proof/growth/2026-10-29-ux-units-calibration/fixture/make-imperial-fixture.mjs" },
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  input: "real file chooser, Playwright locator clicks, page.mouse picks on the drawing canvas, keyboard typing; headless installed Chrome; fresh on-disk profile per viewport",
  runs: [], browserErrors: [], failures: [],
};
const pngInfo = (b) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });
let currentContext = null;
const SHOW = `(el) => { for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
  if (getComputedStyle(p).overflowY === "visible" || p.scrollHeight <= p.clientHeight) continue;
  const box = p.getBoundingClientRect(), at = el.getBoundingClientRect(); p.scrollTop += at.top - box.top - (box.height - Math.min(at.height, box.height)) / 2; } }`;

async function runOne(spec) {
  const runDir = join(packageDir, runsName, spec.name);
  mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-units-cal-")), {
    headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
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
  const store = () => page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState();
    return { sheet: s.sheet, runs: s.job.runs.map((r) => ({ sheet: r.sheet, label: r.label })), calibrations: s.job.calibrations.map((c) => ({ sheet: c.sheet, locked: c.locked, metresPerUnit: c.metresPerUnit,
      candidates: c.candidates.map((k) => ({ method: k.provenance?.method ?? k.method, knownDistance: k.knownDistance ?? null, knownDistanceM: k.knownDistanceM ?? null })) })) }; });
  const measure = async (ends) => {
    await page.getByRole("button", { name: /^Run/ }).first().click();
    for (const f of ends) await tap(await pagePoint(f));
    await button("Finish trace").click();
    await page.waitForTimeout(800);
  };

  // 1. Imperial, then the drawing.
  await page.goto(baseUrl);
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 90_000 });
  await button("Settings").click();
  const aside = page.locator("aside.workspace-settings");
  await aside.getByRole("button", { name: "Measurement", exact: true }).click();
  await aside.locator("fieldset.unit-choice").getByRole("radio", { name: /^Imperial/ }).click();
  await aside.getByRole("button", { name: /Close/ }).first().click().catch(async () => { await page.keyboard.press("Escape"); });
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button("Open drawing").click()]);
  await chooser.setFiles({ name: "synthetic-imperial-two-sheet.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForFunction(async (w) => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === w && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30_000 });
  await page.getByLabel("Main workflow").getByRole("button", { name: "Takeoff", exact: true }).click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').first().waitFor({ timeout: 30_000 });

  // 2. The printed imperial scale on page 1.
  const card = page.locator(".printed-scale-action").first();
  // Wait until the sheet has been read (the note stops saying it is looking), then capture before checking what it found.
  await card.locator('[data-testid="printed-scale-found"]').filter({ hasNotText: "Looking for a printed scale" }).waitFor({ timeout: 20_000 });
  const found = await text(card.locator('[data-testid="printed-scale-found"]'));
  const field = await card.getByLabel("Printed scale denominator").inputValue();
  await bring(card); await page.waitForTimeout(300);
  await shot("01-printed-scale-found.png", "Page 1: the card found 1/4\" = 1'-0\" (1:48) and put 48 in the field");
  assert.equal(found, "Scale text found on this sheet: 1/4\" = 1'-0\" (1:48). It is in the field; check it against the drawing, then apply it.");
  assert.equal(field, "48");
  await card.getByRole("button", { name: "Apply printed scale" }).click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
  const ready = await text(page.locator(".printed-scale-ready strong").first());
  assert.equal(ready, "Scale set: 1:48 · Sheet 1");
  await measure(P1);
  const run1 = await text(page.locator("li", { hasText: "Run 01 · sheet 1" }).first());
  await bring(page.locator("li", { hasText: "Run 01 · sheet 1" }).first()); await page.waitForTimeout(300);
  await shot("02-run-20ft.png", "Page 1 at 1:48: the 20'-0\" line measures 20' 0\"");
  assert.ok(run1.includes(`20' 0"`), run1);
  check("imperial-printed-scale", { found, field, ready, run1 });

  // 3. Page 2: an imperial scale typed into the field says what it reads as.
  await page.getByTitle("Next Page", { exact: true }).first().click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().sheet === 1);
  await page.waitForTimeout(1500);
  const card2 = page.locator(".printed-scale-action").first();
  const ratioField = card2.getByLabel("Printed scale denominator");
  await ratioField.click();
  await page.keyboard.press("Control+A");
  await page.keyboard.type("1/8\" = 1'-0\"");
  const readsAs = await text(card2.locator('[data-testid="printed-scale-reads-as"]'));
  await bring(card2); await page.waitForTimeout(300);
  await shot("03-typed-imperial-scale.png", "Typing 1/8\" = 1'-0\" says it reads as 1:96 (not applied)");
  assert.equal(readsAs, "1/8\" = 1'-0\" reads as 1:96.");
  await ratioField.click(); await page.keyboard.press("Control+A"); await page.keyboard.press("Delete");
  check("typed-imperial-scale", { readsAs });

  // 4. Two-point calibration in feet and inches.
  const unitBox = page.locator(".calibration-unit-field select").first();
  const unitOptions = await unitBox.locator("option").allInnerTexts();
  const unitValue = await unitBox.inputValue();
  assert.deepEqual(unitOptions, ["ft", "in", "m", "cm", "mm"]);
  assert.equal(unitValue, "ft");
  const distance = page.getByLabel("Known distance", { exact: true });
  await distance.click();
  await page.keyboard.type("13' 1 1/2\"");
  await bring(distance); await page.waitForTimeout(300);
  await shot("04-known-distance-feet-inches.png", "Known distance typed as 13' 1 1/2\" in a ft Unit box");
  await button("Pick two points").click();
  for (const f of A) await tap(await pagePoint(f));
  await button("Lock scale").click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
  const stored = await store();
  const sheet2 = stored.calibrations.find((c) => c.sheet === 1);
  run.stored = stored;
  // 13' 1 1/2" over 400 pt: 4.0005 m / 400 = 0.01000125 m per pt.
  assert.ok(Math.abs(sheet2.metresPerUnit - 4.0005 / 400) < 1e-6, `metres per unit ${sheet2.metresPerUnit}`);
  await measure(B);
  const runB = await text(page.locator("li", { hasText: "sheet 2" }).first());
  await bring(page.locator("li", { hasText: "sheet 2" }).first()); await page.waitForTimeout(300);
  await shot("05-line-b-feet-inches.png", "Page 2 calibrated on 13' 1 1/2\": line B (half of A) measures 6' 6 3/4\"");
  assert.ok(runB.includes(`6' 6 3/4"`), runB);
  check("feet-inches-calibration", { unitOptions, unitValue, metresPerUnit: sheet2.metresPerUnit, runB });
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
writeFileSync(join(browserDir, expectRed ? "units-calibration-red.json" : "units-calibration.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.map((c) => c.id) })), browserErrors: evidence.browserErrors }, null, 2));
if (expectRed ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
