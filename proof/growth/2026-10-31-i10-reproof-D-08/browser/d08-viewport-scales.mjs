// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-reprove-D-08/browser/d08-viewport-scales.mjs. Outputs go to this package. Nothing else changed.
// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-22-d08-viewport-scales/browser/d08-viewport-scales.mjs. Changes: outputs go to this package; fixtures are read from the original package. Nothing else changed.
// D-08 acceptance: independent per-viewport scales measure correctly in the exported PDF. Three viewports of the same plan are given
// 1:50, 1:100 and 1:200 in the sheet editor; the vector PDF is downloaded and its drawn lines are measured with pdf.js. The demonstration
// building is 9000 mm x 6000 mm, so in each viewport a horizontal line of 9000/scale paper mm and a vertical line of 6000/scale paper mm
// must exist, and the line lengths of the other scales must not.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the B-04, D-14 and D-15 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), sourcePackage = resolve(dirname(browserDir), "..", "2026-10-22-d08-viewport-scales"), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const pdfjs = await import(pathToFileURL(join(repoRoot, "node_modules/pdfjs-dist/legacy/build/pdf.mjs")).href);
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const MM = 72 / 25.4, WIDTH_MM = 9000, DEPTH_MM = 6000;
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.d08.viewport-scales/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/architect/sheets.ts", "src/studio/architect/ArchitectSheets.tsx", "src/studio/architect/viewportBox.ts"]) },
  model: { widthMm: WIDTH_MM, depthMm: DEPTH_MM, note: "the built-in demonstration building outer walls" },
  input: "Playwright locator clicks and selects (CDP input, pointerType mouse); the exported PDF is measured with pdfjs-dist operator lists", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

/** Straight segments (single constructPath bounding boxes, in page points) with the page size and the text items. */
async function measurePdf(path) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(path)), useSystemFonts: true }).promise;
  const page = await doc.getPage(1), ol = await page.getOperatorList(), O = pdfjs.OPS, text = await page.getTextContent();
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  let ctm = [1, 0, 0, 1, 0, 0]; const stack = [], segments = [];
  ol.fnArray.forEach((fn, i) => {
    const args = ol.argsArray[i];
    if (fn === O.save) stack.push(ctm); else if (fn === O.restore) ctm = stack.pop() ?? ctm; else if (fn === O.transform) ctm = mul(ctm, args);
    else if (fn === O.constructPath) {
      const [x0, y0, x1, y1] = args[2], at = (x, y) => [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]], A = at(x0, y0), B = at(x1, y1);
      segments.push({ w: Math.abs(B[0] - A[0]), h: Math.abs(B[1] - A[1]), x: Math.min(A[0], B[0]), y: Math.min(A[1], B[1]) });
    }
  });
  return { pages: doc.numPages, width: page.view[2], height: page.view[3], segments, texts: text.items.filter(t => t.str.trim()).map(t => ({ text: t.str, x: t.transform[4], y: t.transform[5] })) };
}

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-d08-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const shot = async (file, label) => {
    await page.locator("svg.arch-paper").evaluate(e => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(250);
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const layout = () => page.evaluate(() => { const k = Object.keys(localStorage).find(key => /^xray:architect:v1:[^:]+$/.test(key)); const v = JSON.parse(localStorage.getItem(k)); const sheet = v.sheetSet ? v.sheetSet.sheets.find(s => s.id === v.sheetSet.activeId).layout : v.sheet; return { size: sheet.size, viewports: sheet.viewports.map(({ x, y, width, height, scale, view }) => ({ x, y, width, height, scale, view })) }; });
  const selectViewport = async index => { const box = await page.locator("svg.arch-paper g[data-viewport] > rect").nth(index).boundingBox(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(250); };
  const exportPdf = async name => { const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export vector PDF", exact: true }).click()]); const path = join(runDir, name); await d.saveAs(path); return path; };
  /** For each viewport frame, which of the expected model-length lines (9000/scale, 6000/scale paper mm) are drawn inside it. */
  const analyse = (pdf, lay) => lay.viewports.map((v, i) => {
    const h = lay.size === "A1" ? 594 : 297, region = { x0: v.x * MM, x1: (v.x + v.width) * MM, y0: (h - v.y - v.height + 8) * MM, y1: (h - v.y) * MM };
    const inside = pdf.segments.filter(s => s.x >= region.x0 - 1 && s.x + s.w <= region.x1 + 1 && s.y >= region.y0 - 1 && s.y + s.h <= region.y1 + 1);
    const found = { };
    for (const scale of [50, 100, 200]) {
      const horizontal = inside.filter(s => s.h < 0.5 && Math.abs(s.w - WIDTH_MM / scale * MM) < WIDTH_MM / scale * MM * 0.005).length;
      const vertical = inside.filter(s => s.w < 0.5 && Math.abs(s.h - DEPTH_MM / scale * MM) < DEPTH_MM / scale * MM * 0.005).length;
      found[scale] = { horizontal, vertical };
    }
    return { index: i, scale: Number(v.scale), segmentsInside: inside.length, found };
  });
  const assertScales = (analysis, expected, label) => {
    analysis.forEach((entry, i) => {
      for (const scale of [50, 100, 200]) {
        const { horizontal, vertical } = entry.found[scale];
        if (scale === expected[i]) assert.ok(horizontal > 0 && vertical > 0, `${label}: viewport ${i + 1} (1:${expected[i]}) draws a ${WIDTH_MM / scale} mm paper line for 9000 mm and a ${DEPTH_MM / scale} mm line for 6000 mm: ${JSON.stringify(entry.found)}`);
        else assert.equal(horizontal + vertical, 0, `${label}: viewport ${i + 1} (1:${expected[i]}) draws no 1:${scale} lines: ${JSON.stringify(entry.found)}`);
      }
    });
  };

  await page.goto(baseUrl); await settle();
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace" }).click();
  await page.getByRole("button", { name: "Load demonstration" }).click();
  await page.getByRole("button", { name: "sheets", exact: false }).first().click();
  await page.locator("svg.arch-paper").waitFor();
  // A1 paper gives every viewport frame room for the whole 1:50 plan, so a drawn line can be attributed to its frame.
  await page.getByLabel("Paper size", { exact: true }).selectOption("A1"); await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Add viewport", exact: true }).click(); await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Add viewport", exact: true }).click(); await page.waitForTimeout(400);
  assert.equal(await page.locator("svg.arch-paper g[data-viewport]").count(), 3, "three viewports on the sheet");
  // Independent scales: 1:50 stays on viewport 1, viewport 2 becomes 1:100 and viewport 3 becomes 1:200.
  await selectViewport(1); await page.getByLabel("Viewport scale", { exact: true }).selectOption("100"); await page.waitForTimeout(300);
  await selectViewport(2); await page.getByLabel("Viewport scale", { exact: true }).selectOption("200"); await page.waitForTimeout(300);
  let lay = await layout();
  assert.deepEqual(lay.viewports.map(v => v.scale), ["50", "100", "200"]);
  const labels = await page.locator("svg.arch-paper g[data-viewport] > text").evaluateAll(list => list.map(t => t.textContent));
  assert.deepEqual(labels.map(t => t.replace(/\s+/g, " ").trim().split(" / ").at(-1)), ["1:50", "1:100", "1:200"], "each viewport is labelled with its own scale on screen");
  await shot("01-three-viewports.png", "Three viewports of the same plan labelled 1:50, 1:100 and 1:200");
  check("scales-set", { layout: lay, onScreenLabels: labels.map(t => t.replace(/\s+/g, " ").trim()) });

  const first = await measurePdf(await exportPdf("sheet-three-scales.pdf"));
  assert.equal(first.pages, 1);
  assertScales(analyse(first, lay), [50, 100, 200], "first export");
  for (const label of ["1:50", "1:100", "1:200"]) assert.ok(first.texts.some(t => t.text.includes(label)), `the PDF labels a viewport ${label}`);
  const firstAnalysis = analyse(first, lay);
  check("pdf-measures-each-scale", { pageSize: [Math.round(first.width), Math.round(first.height)], analysis: firstAnalysis, pdfSha256: sha(readFileSync(join(runDir, "sheet-three-scales.pdf"))) });

  // Change one scale: viewport 1 to 1:100 - its measured line lengths must follow, the others must not move.
  await selectViewport(0); await page.getByLabel("Viewport scale", { exact: true }).selectOption("100"); await page.waitForTimeout(300);
  lay = await layout();
  const second = await measurePdf(await exportPdf("sheet-after-change.pdf"));
  assertScales(analyse(second, lay), [100, 100, 200], "after changing viewport 1");
  await shot("02-viewport-1-changed.png", "Viewport 1 changed to 1:100: two viewports at 1:100 and one at 1:200");
  check("changing-one-scale-moves-only-that-viewport", { scales: lay.viewports.map(v => v.scale), analysis: analyse(second, lay) });

  // Reload: the scales persist and the export measures the same.
  await page.reload(); await settle();
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace" }).click(); await page.waitForTimeout(500);
  await page.getByRole("button", { name: "sheets", exact: false }).first().click();
  await page.locator("svg.arch-paper").waitFor(); await page.waitForTimeout(400);
  const after = await layout();
  assert.deepEqual(after, lay, "layout identical after reload");
  const third = await measurePdf(await exportPdf("sheet-after-reload.pdf"));
  assertScales(analyse(third, after), [100, 100, 200], "after reload");
  await shot("03-after-reload.png", "After reload the three scales are unchanged");
  check("reload", { scales: after.viewports.map(v => v.scale), analysis: analyse(third, after) });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "d08-viewport-scales.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`D-08 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
