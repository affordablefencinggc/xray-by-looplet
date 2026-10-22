// I-08 acceptance (reference-renderer slice): the vector PDF the app exports from Drawing sheets is read and rendered by MuPDF
// (PyMuPDF), which is not the library that wrote it (pdf-lib). With a real click on "Export vector PDF" the demonstration sheet is
// downloaded at desktop 1280x800 and tablet 834x1112 and checked for: page size, the printed scale (a 9000 mm wall and the 5 m scale
// bar have their exact 1:50 lengths in points), nothing drawn outside the page (clipping), the fonts it uses, the text it carries
// (including the superscript in m2), transparency (none used) and a non-blank, bounded render. Expectations come from the stored design
// and the sheet's declared scale and size, never from the exported file.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the T-07 and I-01 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const MM_TO_PT = 72 / 25.4;
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.i08.pdf-export/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/architect/sheets.ts", "src/studio/architect/ArchitectSheets.tsx"]) },
  input: "Playwright real mouse clicks on the Drawing sheets tab and Export vector PDF; the downloaded PDF is read and rendered by PyMuPDF", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const near = (a, b, tol, label) => assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} vs ${b}`);
const STANDARD_14 = new Set(["Helvetica", "Helvetica-Bold", "Helvetica-Oblique", "Helvetica-BoldOblique", "Times-Roman", "Times-Bold", "Times-Italic", "Times-BoldItalic", "Courier", "Courier-Bold", "Courier-Oblique", "Courier-BoldOblique", "Symbol", "ZapfDingbats"]);

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-i08-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], files: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(30_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const design = () => page.evaluate(() => { const k = Object.keys(localStorage).find(key => /^xray:architect:v1:[^:]+$/.test(key)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
  const exportButton = page.getByRole("button", { name: "Export vector PDF", exact: true });
  const shot = async (file, label) => {
    await exportButton.evaluate(e => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };

  await page.goto(baseUrl); await settle();
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace" }).click();
  await page.locator("svg.architect-plan").waitFor();
  await page.getByRole("button", { name: "Load demonstration" }).click();
  await page.waitForTimeout(600);
  await page.getByRole("button", { name: "Drawing sheets", exact: true }).click();
  await exportButton.waitFor();
  const p = await design();
  const south = p.walls.reduce((best, w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) > Math.hypot(best.b[0] - best.a[0], best.b[1] - best.a[1]) ? w : best);
  const wallMm = Math.hypot(south.b[0] - south.a[0], south.b[1] - south.a[1]);
  await shot("01-drawing-sheets-export-button.png", "Drawing sheets with the Export vector PDF button");

  const [download] = await Promise.all([page.waitForEvent("download"), exportButton.click()]);
  const pdfPath = join(runDir, download.suggestedFilename()); await download.saveAs(pdfPath);
  const bytes = readFileSync(pdfPath);
  run.files.push({ file: `runs/${spec.name}/${download.suggestedFilename()}`, bytes: bytes.length, sha256: sha(bytes) });
  assert.ok(bytes.slice(0, 5).toString() === "%PDF-" && bytes.length > 5000, "a real PDF file");
  const reference = join(runDir, "reference-render.png");
  const pdf = JSON.parse(execFileSync("python", ["-I", join(packageDir, "verify", "read_pdf.py"), pdfPath, reference], { cwd: repoRoot, encoding: "utf8", maxBuffer: 128 * 1024 * 1024, timeout: 120_000 }).trim().split("\n").at(-1));
  const referenceBytes = readFileSync(reference);
  run.screenshots.push({ file: `runs/${spec.name}/reference-render.png`, label: "The exported PDF rendered by MuPDF at 110 dpi", viewport: null, bytes: referenceBytes.length, sha256: sha(referenceBytes), ...pngInfo(referenceBytes) });
  assert.match(pdf.reader, /^PyMuPDF /);
  assert.equal(pdf.pages, 1);
  near(pdf.width, 420 * MM_TO_PT, 0.2, "A3 landscape width in points"); near(pdf.height, 297 * MM_TO_PT, 0.2, "A3 landscape height in points");
  assert.match(pdf.text, /A-101/); assert.match(pdf.text, /REV A/); assert.match(pdf.text, /A3/);
  assert.match(pdf.text, /1:50/, "the sheet states its scale");
  // Scale: the longest wall printed at 1:50 and the 5 m scale bar have their exact lengths in points.
  const wantWall = wallMm / 50 * MM_TO_PT, wantBar = 5000 / 50 * MM_TO_PT;
  assert.ok(pdf.horizontalLengths.some(len => Math.abs(len - wantWall) <= 0.05), `a ${wantWall.toFixed(2)} pt line for the ${wallMm} mm wall at 1:50 is drawn: ${pdf.horizontalLengths.slice(0, 8)}`);
  assert.ok(pdf.horizontalLengths.some(len => Math.abs(len - wantBar) <= 0.05), `a ${wantBar.toFixed(2)} pt scale bar for 5 m at 1:50 is drawn`);
  // Clipping: no drawn point falls outside the page.
  assert.equal(pdf.pointsOutsidePage, 0, "nothing is drawn outside the page");
  // Fonts: only standard-14 faces, never an embedded subset.
  assert.ok(pdf.fonts.length > 0 && pdf.fonts.every(f => STANDARD_14.has(f.name) && f.type === "Type1" && f.ext === "n/a"), "every font is a standard-14 Type1 face (not embedded)");
  // Text: names, room names and the superscript survive extraction.
  assert.ok(pdf.text.includes(p.name), "the design name is in the title block");
  for (const room of (p.roomTags ?? []).map(t => t.name)) assert.ok(pdf.text.toUpperCase().includes(room.toUpperCase()), room + " is text");
  assert.ok(pdf.text.includes("²"), "the superscript two in m2 survives");
  // Transparency: none used.
  assert.equal(pdf.softMasks, 0); assert.ok(pdf.alphas.every(a => a > 0 && a <= 1));
  // Render: not blank, not flooded.
  assert.ok(pdf.renderedInkFraction > 0.02 && pdf.renderedInkFraction < 0.4, "the render has content but is not flooded: " + pdf.renderedInkFraction);
  check("pdf-read-by-mupdf", { reader: pdf.reader, pages: pdf.pages, width: pdf.width, height: pdf.height, wallMm, wantWallPt: wantWall, wantBarPt: wantBar, drawingCount: pdf.drawingCount, pointsOutsidePage: pdf.pointsOutsidePage, fonts: [...new Set(pdf.fonts.map(f => f.name))], fontCount: pdf.fonts.length, fontEmbedded: false, alphas: pdf.alphas, softMasks: pdf.softMasks, renderedInkFraction: pdf.renderedInkFraction });
  await shot("02-after-export.png", "Drawing sheets after the export finished with no error");
  assert.equal(await page.locator(".arch-error[role=alert]").count(), 0, "no error shown");
  check("no-error-shown", {});
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "i08-pdf-export.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`I-08 reference-renderer acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
