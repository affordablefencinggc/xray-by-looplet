// I-08 sheet image and PDF evidence. Headless Chromium drives the app with real
// pointer and keyboard events. --expect-red forces the canvas PNG encoder to
// fail so both viewports must report the error without a download.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWithDemonstration, repoRootOf, shotWriter, viewports } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";

const repoRoot = repoRootOf(import.meta.url);
const packageDir = join(import.meta.dirname, "..");
const verifyDir = join(packageDir, "verify");
const pdfReader = join(verifyDir, "read_pdf_clip.py");
const red = process.argv.includes("--expect-red");
const baseUrl = (process.argv.find((arg) => arg.startsWith("--base=")) ?? "").slice(7) || "http://127.0.0.1:8136/";
const resultPath = join(import.meta.dirname, red ? "i08-sheet-export-red.json" : "i08-sheet-export.json");
const evidence = makeEvidence({ schema: "xray.i08.sheet-export/v1", baseUrl, mode: red ? "expected-red" : "green", repoRoot,
  sourcePaths: ["src/studio/architect/ArchitectSheets.tsx", "src/studio/architect/issuedDrawingPdf.ts", "src/studio/architect/sheetImageExport.ts", "src/studio/architect/sheetExport.test.ts", "src/studio/architect/ArchitectSheets.scope.test.ts"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: "runs-red" });
const readJson = (args) => JSON.parse(execFileSync("python", ["-I", ...args], { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 24, timeout: 180000 }).trim().split("\n").at(-1));
const failures = [];
let browser = null;

async function save(page, filesDir, click, name) {
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: red ? 7000 : 60000 }), click()]);
  const path = join(filesDir, name);
  await download.saveAs(path);
  return path;
}

async function issueSet(page, filesDir, purpose, name) {
  const details = page.locator("details.arch-issue-set");
  if (!(await details.locator("summary").evaluate((el) => el.parentElement.open))) await details.locator("summary").click();
  await page.getByRole("button", { name: "Select all sheets", exact: true }).click();
  const field = page.locator(".arch-issue-purpose-input");
  await field.click();
  await page.keyboard.press("Control+A");
  await page.keyboard.type(purpose);
  await page.keyboard.press("Tab");
  await page.getByRole("button", { name: "Review issue", exact: true }).click();
  await page.getByRole("region", { name: "Review drawing issue" }).waitFor();
  await save(page, filesDir, () => page.getByRole("button", { name: "Export issue PDF", exact: true }).click(), name);
  await page.getByText(/Issued \d+ sheets with an issue register\./).waitFor({ timeout: 30000 });
  await page.locator(".arch-issue-history-card").filter({ hasText: purpose }).waitFor({ timeout: 30000 });
}

let failure = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.readers = { image: "Pillow", pdf: "PyMuPDF + pikepdf" };
  for (const vp of viewports) {
    const errors = [];
    const run = { name: vp.name, viewport: vp, steps: [] };
    evidence.runs.push(run);
    const step = (id, actual, ok) => {
      run.steps.push({ id, pass: !!ok, actual: clean(actual).slice(0, 1200) });
      if (!ok) throw Error(`${vp.name}: ${id}: ${clean(actual).slice(0, 500)}`);
    };
    const filesDir = join(packageDir, (red ? "runs-red" : "runs") + "/" + vp.name + "/files");
    mkdirSync(filesDir, { recursive: true });
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    try {
      await openDesignWithDemonstration(page);
      await page.getByRole("button", { name: "Drawing sheets", exact: true }).click();
      const paper = page.locator('svg[aria-label="Scaled architectural drawing sheet"]');
      await paper.waitFor();
      const sheetButton = page.getByRole("button", { name: "Export sheet PNG", exact: true });
      await sheetButton.scrollIntoViewIfNeeded();

      if (red) {
        // Inject an encoder failure and check the app reports it with no file.
        let downloads = 0;
        page.on("download", () => { downloads += 1; });
        await page.evaluate(() => {
          HTMLCanvasElement.prototype.toBlob = function (callback) { callback(null); };
        });
        await sheetButton.click();
        const alert = page.locator('p.arch-sheet-review[role="alert"]').filter({ hasText: "Sheet PNG export failed" });
        await alert.waitFor({ timeout: 30000 });
        await alert.scrollIntoViewIfNeeded();
        const message = await alert.innerText();
        await shot(page, vp.name, "red-png-encoding-error.png", "expected-red run: injected PNG encoding failure with the app's visible error");
        step("PNG-encoding-failure-is-visible-and-produces-no-download", message + `; downloads=${downloads}`, /could not encode/i.test(message) && downloads === 0);
        failures.push(vp.name);
        await context.close();
        continue;
      }

      await shot(page, vp.name, "01-live-sheet-before-export.png", "the live sheet and its PNG export control");
await sheetButton.focus();
      const initialPng = await save(page, filesDir, () => page.keyboard.press("Enter"), "live-sheet.png");
      const liveImage = readJson([join(verifyDir, "read_sheet_png.py"), initialPng]);
      evidence.imageReads ??= [];
      evidence.imageReads.push({ viewport: vp.name, kind: "live", ...liveImage });
      step("sheet-PNG-has-physical-sheet-size-and-ink", JSON.stringify(liveImage),
        liveImage.width === 2381 && liveImage.height === 1684 && liveImage.ppmX >= 5668 && liveImage.ppmX <= 5670 && liveImage.colorSamples > 30 && liveImage.opaquePixels > 100000);

      await issueSet(page, filesDir, "Initial issue", "issue-initial.pdf");
      const backupPath = await save(page, filesDir, () => page.getByRole("button", { name: "Backup", exact: true }).click(), "issued-base.json");
      const wide = JSON.parse(readFileSync(backupPath, "utf8"));
      assert.ok(wide.walls.length > 1, "the synthetic demonstration contains multiple walls");
      wide.designRevision = "B";
      wide.walls[0].b = [40000, 0];
      wide.walls[1].a = [40000, 0];
      const widePath = join(filesDir, "wide-design-with-issue.json");
      writeFileSync(widePath, JSON.stringify(wide));
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Restore", exact: true }).click()]);
      await chooser.setFiles(widePath);
      await page.getByRole("button", { name: "Confirm design change", exact: true }).click();
      await page.getByRole("button", { name: "Drawing sheets", exact: true }).click();
      await paper.waitFor();

      const pdfButton = page.getByRole("button", { name: "Export vector PDF", exact: true });
      await pdfButton.scrollIntoViewIfNeeded();
      const livePdfPath = await save(page, filesDir, () => pdfButton.click(), "wide-live-sheet.pdf");
      const model = await page.evaluate(() => {
        const key = Object.keys(localStorage).find((item) => /^xray:architect:v1:[^:]+$/.test(item));
        return JSON.parse(localStorage.getItem(key));
      });
      const [paperWidth, paperHeight] = model.sheet.size === "A1" ? [841, 594] : [420, 297];
      const frame = model.sheet.viewports[0] ?? { x: 12, y: 12, width: paperWidth - 24, height: paperHeight - 62 };
      const clippedPdf = readJson([pdfReader, livePdfPath, String(frame.x), String(frame.y), String(frame.width), String(frame.height)]);
      evidence.pdfReads ??= [];
      evidence.pdfReads.push({ viewport: vp.name, kind: "wide-live", ...clippedPdf });
      step("wide-plan-is-clipped-at-the-frame-and-font-is-embedded", JSON.stringify({ left: clippedPdf.darkLeftBand, right: clippedPdf.darkRightBand, inside: clippedPdf.darkInsideFrame, fonts: clippedPdf.fonts }),
        clippedPdf.darkLeftBand === 0 && clippedPdf.darkRightBand === 0 && clippedPdf.darkInsideFrame > 1000 && clippedPdf.fonts.length > 0 && clippedPdf.fonts.every((font) => font.embedded));

      await issueSet(page, filesDir, "Revised issue", "issue-revised.pdf");
      const oldIssue = page.locator(".arch-issue-history-card").filter({ hasText: "Initial issue" });
      await oldIssue.getByRole("button", { name: "Inspect layout", exact: true }).click();
      await page.getByRole("alert").filter({ hasText: "SUPERSEDED REVISION" }).waitFor();
      await page.locator('svg[aria-label="Scaled architectural drawing sheet"] .arch-superseded-watermark').waitFor();
      await paper.scrollIntoViewIfNeeded();
      await shot(page, vp.name, "02-superseded-sheet-preview.png", "the frozen earlier issue with its 16 percent translucent watermark", paper);

      const historicalPng = await save(page, filesDir, () => page.getByRole("button", { name: "Export issued sheet PNG", exact: true }).click(), "superseded-sheet.png");
      const supersededImage = readJson([join(verifyDir, "read_sheet_png.py"), historicalPng]);
      evidence.imageReads.push({ viewport: vp.name, kind: "superseded", ...supersededImage });
      step("superseded-sheet-PNG-renders-watermark", JSON.stringify(supersededImage),
        supersededImage.width === 2381 && supersededImage.height === 1684 && supersededImage.paleRedPixels > 1200 && supersededImage.colorSamples > 30);

      const historicalPdf = await save(page, filesDir, () => page.getByRole("button", { name: "Export issued PDF", exact: true }).click(), "superseded-sheet.pdf");
      const alphaPdf = readJson([pdfReader, historicalPdf, String(frame.x), String(frame.y), String(frame.width), String(frame.height)]);
      evidence.pdfReads.push({ viewport: vp.name, kind: "superseded", ...alphaPdf });
      const transparency = alphaPdf.transparency.some((item) => /(?:ca|CA)=0\.1[56]/.test(item));
      step("superseded-PDF-has-readable-alpha-and-embedded-font", JSON.stringify({ transparency: alphaPdf.transparency, fonts: alphaPdf.fonts, text: alphaPdf.text.slice(0, 500) }),
        transparency && alphaPdf.fonts.length > 0 && alphaPdf.fonts.every((font) => font.embedded) && /SUPERSEDED/.test(alphaPdf.text));

      const unexpected = errors.filter((message) => !/Failed to load resource/.test(message));
      step("no-unexpected-browser-errors", unexpected.join(" | "), unexpected.length === 0);
      await context.close();
    } catch (error) {
      await context.close().catch(() => {});
      throw error;
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }

if (red) {
  if (failures.length !== viewports.length) failure ??= Error(`expected-red injection failed at ${failures.length}/${viewports.length} viewports`);
  if (!failure && failures.length === viewports.length) {
    failure = null;
    evidence.result = "EXPECTED_RED";
  }
} else if (failures.length) {
  failure ??= Error("unexpected failure injection in green run");
}

finish(evidence, resultPath, failure);
if (red && !failure && failures.length === viewports.length) {
  console.log(`I-08 sheet PNG expected-red detected the injected encoder failure at ${failures.join(", ")}`);
  process.exitCode = 0;
} else if (failure) {
  console.error(clean(failure instanceof Error ? failure.message : failure));
  process.exitCode = 1;
} else {
  console.log(`I-08 sheet export PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures`);
}
