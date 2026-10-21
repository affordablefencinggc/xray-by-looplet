// D-12 observation: does a detail callout (or any cross-sheet reference or hyperlink) open the intended sheet revision?
// On a design with several sheets and an issued revision, every control of the drawing tools and the Drawing sheets panel is
// matched against callout, reference and link wording; the sheet drawing is clicked and double-clicked and the active sheet must not
// change; the exported vector PDF is read with pdf.js and must carry no link annotation.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the B-04, D-14 and D-15 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const pdfjs = await import(pathToFileURL(join(repoRoot, "node_modules/pdfjs-dist/legacy/build/pdf.mjs")).href);
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const REFERENCE = /call-?out|hyperlink|cross-?(sheet|reference)|detail (tag|ref|mark|bubble)|sheet (ref|link)|link (to )?(a )?(sheet|detail|view)|go to (sheet|detail)|reference (sheet|detail)/i;
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.d12.observation/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]) }, pattern: REFERENCE.source,
  input: "Playwright locator clicks and double-clicks (CDP input, pointerType mouse); the exported PDF is read with pdfjs-dist", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-d12-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const shot = async (file, label, target) => {
    if (target) { await target.evaluate(e => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(250); }
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const controls = scope => scope.evaluate(root => [...root.querySelectorAll("button, input, select, a, summary, [role=button], [role=tab], option")].map(e => (e.getAttribute("aria-label") || e.getAttribute("placeholder") || e.getAttribute("title") || e.textContent || "").replace(/\s+/g, " ").trim()).filter(Boolean));
  const activeSheet = () => page.evaluate(() => { const k = Object.keys(localStorage).find(key => /^xray:architect:v1:[^:]+$/.test(key)); const v = JSON.parse(localStorage.getItem(k)); return v.sheetSet?.activeId ?? "legacy"; });

  await page.goto(baseUrl); await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace" }).click();
  await page.getByRole("button", { name: "Load demonstration" }).click();
  await page.waitForTimeout(500);
  // 1. The drawing tools.
  const workspace = page.locator(".architect-workspace, main, body").first();
  const toolControls = await controls(page.locator("body"));
  const drawingTools = await page.locator("button").evaluateAll(list => list.map(b => (b.textContent || "").trim()).filter(t => /^(Select|Wall|Door|Window|Slab|Roof|Line|Circle|Dimension|Room tag|Section|Grid)$/.test(t)));
  assert.ok(drawingTools.length >= 8, "the drawing tool row was read: " + drawingTools.join(", "));
  assert.ok(!toolControls.some(c => REFERENCE.test(c)), "no drawing control mentions a callout, reference or link: " + toolControls.filter(c => REFERENCE.test(c)).join(" | "));
  await shot("01-drawing-tools.png", "Drawing studio tools: select, wall, door, window, slab, roof, line, circle, dimension, room tag, section, grid - no callout or reference tool");
  // 2. Three sheets, then click and double-click the sheet drawing and its viewport label.
  await page.getByRole("button", { name: "sheets", exact: false }).first().click();
  await page.locator("svg.arch-paper").waitFor();
  await page.getByRole("button", { name: "Add drawing sheet", exact: true }).click(); await page.waitForTimeout(300);
  await page.getByRole("button", { name: "Add drawing sheet", exact: true }).click(); await page.waitForTimeout(300);
  const sheetControls = await controls(page.locator("fieldset.arch-sheet-layout"));
  assert.ok(sheetControls.length > 20 && !sheetControls.some(c => REFERENCE.test(c)), "no sheet control mentions a callout, reference or link: " + sheetControls.filter(c => REFERENCE.test(c)).join(" | "));
  const before = await activeSheet();
  const label = page.locator("svg.arch-paper g[data-viewport] > text").first();
  const box = await page.locator("svg.arch-paper g[data-viewport] > rect").first().boundingBox();
  await page.mouse.dblclick(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(300);
  await label.dblclick({ force: true }).catch(() => {}); await page.waitForTimeout(300);
  assert.equal(await activeSheet(), before, "double-clicking the drawing or its caption does not open another sheet");
  assert.match((await label.textContent()).trim(), /^PLAN \/ Ground \/ 1:50$/, "the viewport caption is plain text");
  await shot("02-sheets-three.png", "Three authored sheets; double-clicking the drawing leaves the active sheet unchanged", page.locator("svg.arch-paper"));
  // 3. The exported PDF carries no link annotation.
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export vector PDF", exact: true }).click()]);
  const pdfPath = join(runDir, "sheet.pdf"); await download.saveAs(pdfPath);
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(pdfPath)), useSystemFonts: true }).promise;
  const annotations = await (await doc.getPage(1)).getAnnotations();
  const raw = readFileSync(pdfPath).toString("latin1");
  assert.equal(annotations.length, 0, "the exported PDF has no link annotation");
  assert.ok(!/\/Subtype\s*\/Link|\/Annots/.test(raw), "no /Link or /Annots in the PDF bytes");
  check("no-callout-or-link", { drawingTools, sheetControlsRead: sheetControls.length, toolControlsRead: toolControls.length, activeSheetUnchanged: true, pdfSha256: sha(readFileSync(pdfPath)), pdfAnnotations: annotations.length });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "d12-observation.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`D-12 observation done at ${RUNS.map(r => r.name).join(" and ")}: no callout, cross-sheet reference or hyperlink exists.`);
