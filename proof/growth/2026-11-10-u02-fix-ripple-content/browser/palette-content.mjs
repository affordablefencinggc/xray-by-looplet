// U-02 browser journey: the command list finds the project's own content (w-services, 2026-10-29).
// Headless installed Chrome, a fresh on-disk profile per viewport, desktop 1280x800 and tablet 834x1112.
// Real file chooser, real pointer picks on the drawing, real keyboard (Ctrl+K, typing, Enter).
// Fixture reused unchanged: proof/growth/2026-10-18-audit-to-az/fixtures/rotation-calibration-two-sheet-synthetic.pdf
// (page 1 is 600 x 800 pt with a labelled 400 pt line from (100,400) to (500,400) in PDF coordinates; page 2 is 800 x 600).
// 1. Open the drawing, add a takeoff item "Synthetic retaining wall" with the Add item form, calibrate page 1 on the
//    4 m line and measure it as Run 01. Move to page 2 and the Estimate tab.
// 2. Ctrl+K with nothing typed: the list is the screens and actions only (no project content).
// 3. Ctrl+K, type "run 01", Enter: Takeoff opens on page 1 with Run 01 selected.
// 4. Ctrl+K, type "page 2", Enter: page 2 shows (the preview header reads "Page 2").
// 5. From Estimate, Ctrl+K, type "retaining", Enter: the takeoff item's name field has focus and is on screen.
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
const ITEM = "Synthetic retaining wall";
const evidence = {
  schema: "xray.ux.palette-content/v1", baseUrl, expectRed, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixture: { path: fixtureRel, bytes: pdf.length, sha256: pdfSha },
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  input: "real file chooser, page.mouse picks on the drawing canvas, keyboard Control+K, typing and Enter; headless installed Chrome; fresh on-disk profile per viewport",
  runs: [], browserErrors: [], failures: [],
};
const pngInfo = (b) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });
let currentContext = null;

async function runOne(spec) {
  const runDir = join(packageDir, runsName, spec.name);
  mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-palette-content-")), {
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
  const state = () => page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState();
    return { pane: s.pane, sheet: s.sheet, selectedRunId: s.selectedRunId, runs: s.job.runs.map((r) => ({ id: r.id, label: r.label, sheet: r.sheet })), items: (s.job.takeoffItems ?? []).map((t) => t.name) }; });
  const preview = page.locator('.measure-document-preview[data-source-ready="true"]').first();
  const pagePoint = async (f) => {
    await page.locator(".measure-document-preview img.document-source-page").first().evaluate((img, fy) => {
      img.scrollIntoView({ block: "center" });
      const r = img.getBoundingClientRect(), y = r.top + r.height * fy, target = (window.innerHeight + 320) / 2;
      const scrolls = (el) => { const was = el.scrollTop; el.scrollTop = was + 1; const moved = el.scrollTop !== was; el.scrollTop = was; if (!moved) { el.scrollTop = was - 1; const back = el.scrollTop !== was; el.scrollTop = was; return back; } return true; };
      let el = img.parentElement; while (el && el !== document.body && !scrolls(el)) el = el.parentElement;
      (el && el !== document.body ? el : document.scrollingElement).scrollBy(0, y - target);
    }, f.fy);
    await page.waitForTimeout(300);
    const r = await page.locator(".measure-document-preview img.document-source-page").first().boundingBox();
    return { x: r.x + r.width * f.fx, y: r.y + r.height * f.fy };
  };
  const tap = async (p) => { await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(350); };
  const palette = page.locator('dialog.workspace-dialog[open] input[aria-label="Search commands"]');
  const openPalette = async () => {
    await page.evaluate(() => { document.activeElement?.blur?.(); });
    await page.keyboard.press("Control+k");
    await palette.waitFor();
  };
  const options = () => page.locator('dialog.workspace-dialog[open] [role="option"]').allInnerTexts();

  // 1. Set up: drawing, takeoff item, calibrated page 1 with Run 01.
  await page.goto(baseUrl);
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 90_000 });
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
  await chooser.setFiles({ name: "rotation-calibration-two-sheet-synthetic.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForFunction(async (w) => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === w && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30_000 });
  await page.getByLabel("Main workflow").getByRole("button", { name: "Takeoff", exact: true }).click();
  await preview.waitFor({ timeout: 30_000 });
  const form = page.locator('form[aria-label="Add a takeoff item"]');
  await form.getByPlaceholder("e.g. Boundary fence").click();
  await page.keyboard.type(ITEM);
  await form.getByRole("button", { name: "Add item", exact: true }).click();
  await page.waitForFunction(async (n) => ((await import("/src/studio/store.ts")).useStudio.getState().job.takeoffItems ?? []).some((t) => t.name === n), ITEM);
  await page.getByPlaceholder("e.g. 5.4").fill("4");
  await page.getByRole("button", { name: "Pick two points", exact: true }).click();
  for (const f of ENDS) await tap(await pagePoint(f));
  await page.getByRole("button", { name: "Lock scale", exact: true }).click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
  await page.getByRole("button", { name: /^Run/ }).first().click();
  for (const f of ENDS) await tap(await pagePoint(f));
  await page.getByRole("button", { name: "Finish trace", exact: true }).click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.length === 1);
  await page.keyboard.press("Escape");
  await page.getByTitle("Next Page", { exact: true }).first().click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().sheet === 1);
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  await page.waitForTimeout(1000);
  const setup = await state();
  assert.equal(setup.runs.length, 1); assert.equal(setup.runs[0].sheet, 0); assert.equal(setup.pane, "cost"); assert.equal(setup.sheet, 1);
  check("setup", { setup });

  // 2. Empty query: screens and actions only.
  await openPalette();
  const empty = await options();
  await shot("01-empty-list.png", "Ctrl+K with nothing typed: screens and actions only");
  assert.ok(empty.length > 5 && empty.every((t) => !/In this project/.test(t)), "an empty query lists no project content");
  check("empty-query-unchanged", { count: empty.length });

  // 3. Find the measured run.
  await page.keyboard.type("run 01");
  await page.waitForTimeout(300);
  const runList = await options();
  await shot("02-typed-run-01.png", "Typed 'run 01': the measured run is offered");
  assert.match(runList[0] ?? "", /^Measured run: Run 01 \(4\.00 m, sheet 1\)\s*In this project$/, `first option: ${runList[0]}`);
  await page.keyboard.press("Enter");
  await page.waitForFunction(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.pane === "measure" && s.selectedRunId; });
  await page.waitForTimeout(800);
  const atRun = await state();
  await shot("03-went-to-run.png", "Enter: Takeoff on page 1 with Run 01 selected");
  assert.equal(atRun.sheet, 0); assert.equal(atRun.selectedRunId, atRun.runs[0].id);
  check("goes-to-run", { option: runList[0], atRun });

  // 4. Find page 2.
  await openPalette();
  await page.keyboard.type("page 2");
  await page.waitForTimeout(300);
  const sheetList = await options();
  assert.match(sheetList[0] ?? "", /^Sheet: Sheet 2 \(rotation-calibration-two-sheet-synthetic\.pdf, page 2\)/, `first option: ${sheetList[0]}`);
  await page.keyboard.press("Enter");
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().sheet === 1);
  await page.waitForTimeout(800);
  const pageLabel = await page.locator(".document-preview-page").first().innerText();
  await shot("04-went-to-page-2.png", "Typed 'page 2', Enter: page 2 shows (Page 2, sheet rail on 02 Sheet 2)");
  assert.equal(pageLabel.trim(), "Page 2");
  check("goes-to-sheet", { option: sheetList[0], pageLabel });

  // 5. Find the takeoff item from another tab.
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  await page.waitForTimeout(800);
  await openPalette();
  await page.keyboard.type("retaining");
  await page.waitForTimeout(300);
  const itemList = await options();
  assert.match(itemList[0] ?? "", /^Takeoff item: Synthetic retaining wall/, `first option: ${itemList[0]}`);
  await page.keyboard.press("Enter");
  await page.waitForFunction(() => document.activeElement?.classList.contains("takeoff-item-name"), null, { timeout: 5_000 });
  await page.waitForTimeout(500);
  const focused = await page.evaluate(() => { const e = document.activeElement; const r = e.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return { value: e.value, onScreen: r.top >= 0 && r.bottom <= innerHeight, uncovered: top === e || e.contains(top), pageScrollTop: document.scrollingElement.scrollTop, workbenchTop: Math.round(document.querySelector(".workbench").getBoundingClientRect().top) }; });
  await shot("05-went-to-item.png", "Typed 'retaining', Enter: the takeoff item's name field has focus");
  assert.deepEqual(focused, { value: ITEM, onScreen: true, uncovered: true, pageScrollTop: 0, workbenchTop: 0 }, "the field is focused on screen and the page itself has not shifted");
  check("goes-to-takeoff-item", { option: itemList[0], focused });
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
writeFileSync(join(browserDir, expectRed ? "palette-content-red.json" : "palette-content.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors }, null, 2));
if (expectRed ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
