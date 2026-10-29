// I-08: clipping, transparency and image export, read by a renderer that is not the one that wrote the file.
// At 1280x800 and 834x1112, with real pointer events:
//   Design > Architectural workspace > Load demonstration; Backup (a real click) gives the saved design; a copy whose first wall runs to
//   40 m (far wider than an A3 sheet at 1:50 can show) is restored with Restore and confirmed; Drawing sheets: the PDF report says drawn
//   elements are cut off at the viewport frame; Export vector PDF; PyMuPDF renders the page: no ink in the bands between the page border and
//   the viewport frame where the unclipped wall would run, ink inside the frame; pikepdf finds no soft mask or alpha below 1; the fonts are
//   listed with whether they are embedded. Then the 3D view's PNG button: PyMuPDF decodes the PNG (its size, a varied picture, the footer).
//   node i08-clip-and-image.mjs [--base=...] [--expect-red] [--tag=name]
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, conclude, eachViewport, finish, makeEvidence, openDesignWithDemonstration, repoRootOf, shotWriter, startApp, PORT } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, ".."), verifyDir = join(packageDir, "verify");
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const given = (process.argv.find((a) => a.startsWith("--base=")) ?? "").slice(7);
const resultPath = join(import.meta.dirname, red ? `i08-clip-and-image-red${tag ? "-" + tag : ""}.json` : "i08-clip-and-image.json");
const evidence = makeEvidence({ schema: "xray.i08.clip-and-image/v1", baseUrl: given || `http://127.0.0.1:${PORT}/`, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/architect/sheets.ts", "src/studio/architect/conversionReport.ts", "src/studio/architect/designImage.ts", "src/studio/architect/Architect3D.tsx"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const readJson = (command, args) => JSON.parse(execFileSync(command, args, { cwd: repoRoot, encoding: "utf8", maxBuffer: 1 << 26, timeout: 180000 }).trim().split("\n").at(-1));

let browser = null, failure = null, app = null;
try {
  if (!given) app = await startApp({ repoRoot });
  const baseUrl = given || app.baseUrl;
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  evidence.readers = {};
  await eachViewport(red, async (vp, ctx) => {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [] }; evidence.runs.push(run);
    const step = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text).slice(0, 900) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text).slice(0, 400)}`); };
    const filesDir = join(packageDir, (red ? `runs-red-${tag || "x"}` : "runs") + "/" + vp.name + "/files");
    mkdirSync(filesDir, { recursive: true });
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    ctx.page = page;
    const save = async (click, file) => { const [d] = await Promise.all([page.waitForEvent("download"), click()]); const path = join(filesDir, file); await d.saveAs(path); return path; };

    // 1. The demonstration design, and a copy whose first wall runs to 40 m, restored through the Restore button.
    await openDesignWithDemonstration(page);
    const backup = JSON.parse(readFileSync(await save(() => page.getByRole("button", { name: "Backup" }).click(), "demonstration-backup.json"), "utf8"));
    const wide = structuredClone(backup);
    wide.walls[0].b = [40000, 0]; wide.walls[1].a = [40000, 0];
    const widePath = join(filesDir, "wide-design.json"); writeFileSync(widePath, JSON.stringify(wide));
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Restore" }).click()]);
    await chooser.setFiles(widePath);
    await page.getByRole("button", { name: "Confirm design change", exact: true }).click();
    await page.waitForTimeout(1500);
    const saved = await page.evaluate(() => { const k = Object.keys(localStorage).find((key) => /^xray:architect:v1:[^:]+$/.test(key)); return JSON.parse(localStorage.getItem(k)); });
    step("the-wide-design-is-restored", JSON.stringify(saved.walls[0].b), saved.walls[0].b[0] === 40000);

    // 2. Drawing sheets: the PDF report names the elements cut off by the viewport frame; then the real Export vector PDF.
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).click();
    await page.waitForTimeout(1500);
    const fold = page.locator('details.conversion-report[data-conversion-report="pdf"]');
    await fold.locator("summary").scrollIntoViewIfNeeded();
    await fold.locator("summary").click();
    const clipped = fold.locator('li[data-entry="clipped"]');
    const clippedText = (await clipped.count()) ? clean(await clipped.innerText()) : "";
    step("the-pdf-report-says-drawing-is-cut-off-at-the-frame", clippedText || "no clipped entry", /drawn elements?: run past their viewport frame and are cut off/.test(clippedText));
    await clipped.scrollIntoViewIfNeeded().catch(() => {});
    await shot(page, vp.name, "01-pdf-report-cut-off.png", "the PDF report before export: drawn elements run past the viewport frame");
    const pdfPath = await save(() => page.getByRole("button", { name: "Export vector PDF", exact: true }).click(), "A-101.pdf");
    const frame = saved.sheet.viewports.length ? saved.sheet.viewports[0] : { x: 12, y: 12, width: (saved.sheet.size === "A1" ? 841 : 420) - 24, height: (saved.sheet.size === "A1" ? 594 : 297) - 62 };
    const pdf = readJson("python", ["-I", join(verifyDir, "read_pdf_clip.py"), pdfPath, String(frame.x), String(frame.y), String(frame.width), String(frame.height)]);
    evidence.readers.pdf = pdf.reader;
    step("no-ink-outside-the-viewport-frame", JSON.stringify({ page: pdf.pageMm, frame, left: pdf.darkLeftBand, right: pdf.darkRightBand, inside: pdf.darkInsideFrame }),
      pdf.darkLeftBand === 0 && pdf.darkRightBand === 0 && pdf.darkInsideFrame > 1000);
    step("no-transparency-is-used", JSON.stringify(pdf.transparency), pdf.transparency.length === 0);
    step("the-fonts-are-recorded", JSON.stringify(pdf.fonts), pdf.fonts.length > 0);
    evidence.pdfFonts = pdf.fonts;

    // 3. The 3D view's PNG, decoded by PyMuPDF.
    await page.getByRole("button", { name: "Drawing studio", exact: true }).click();
    await page.waitForTimeout(2500);
    const png = page.getByRole("button", { name: "Download design PNG", exact: true }).first();
    await png.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    const pngPath = await save(() => png.click(), "design-3d-view.png");
    const image = readJson("python", ["-I", join(verifyDir, "read_png.py"), pngPath]);
    evidence.readers.png = image.reader;
    step("the-3d-view-png-is-a-real-picture-with-its-footer", JSON.stringify(image), image.width >= 300 && image.height >= 200 && image.pictureColours >= 20 && image.footerPaperShare >= 0.6);
    await shot(page, vp.name, "02-3d-view-with-png-button.png", "the 3D view with the PNG button that saved the image");
    const unexpected = errors.filter((e) => !/Failed to load resource/.test(e));
    step("no-unexpected-browser-errors", unexpected.slice(0, 3).join(" | "), unexpected.length === 0);
    await context.close();
  }, (vp, page, error) => shot(page, vp.name, "red-at-the-failed-check.png", "what the page showed when the check failed: " + clean(error.message).slice(0, 140)));
} catch (error) { failure = error; }
finally { await browser?.close(); app?.stop(); }
finish(evidence, resultPath, failure);
conclude({ name: "I-08", red, failure, evidence });
