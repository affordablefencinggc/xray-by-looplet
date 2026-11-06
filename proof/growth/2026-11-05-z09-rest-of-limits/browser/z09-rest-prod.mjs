// PRODUCTION-BUILD COPY of z09-rest.mjs: identical except the three places that read the app's state (storedDesign, projectState, the wait for the stored drawing), which read localStorage and the page instead of importing /src/studio/*.ts (not served by a production build). diff z09-rest.mjs z09-rest-prod.mjs shows exactly that.
// Z-09 (2026-11-05): the oversized inputs the earlier Z-09 runs did not reach, in a real headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node z09-rest.mjs <base url> [--viewport=desktop|tablet] [--suite=a,b] [--only=id,id] [--expect-red=<break name>]
//
// Suites (each case is a real file chosen through a real file chooser, files by path):
//   plan-size   Open drawing: an SVG and a DXF one byte over the 100 MiB plan limit
//   batch       Open drawing: 21 drawings at once (limit 20); three 84 MiB drawings (252 MiB, limit 250 MiB)
//   photo       Checks > Evidence: a photo one byte over 25 MiB, an empty photo, a text file named .png
//   design      Design workspace: Import DXF one byte over 12,000,000 bytes (and exactly 12,000,000, cancelled); Link external source, an SVG and a DXF one byte over 100 MiB
//   xlsx        Estimate > Import price sheet: worksheet count (50/51), columns (40/41), rows (5,001 / 5,002 / 5,100 / 5,101), a 300,000 row sheet, a 16,384 column sheet,
//               a sheet whose <dimension> lies, a cell of 4,000 / 4,001 characters
//   accepted    the files just under each limit: a photo of exactly 25 MiB, photos of 20,000 x 20,000 and 30,000 x 30,000 pixels that are only KB, a plan of exactly 100 MiB
//               (SVG and DXF), 20 drawings at once
//
// Every refusal must be a plain sentence on screen, leave EVERY stored record byte for byte as it was (SHA-256 of every IndexedDB record of every database and of every
// localStorage record, before, right after the refusal and again after the next tab click), leave the project as it was, and leave the page answering a tab click.
//
// --expect-red=<name> makes the named deliberate break(s) of the source (the BREAKS table), runs the suites that exercise the file, requires EXACTLY the declared checks
// to FAIL at both sizes (checks named in `mayFail` are timing and are not judged in a red run), then restores the source byte for byte (git blob hash compared).
import { execFileSync, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, finish, clean, selectedViewports, viewportFilter, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { openDesignWithDemonstration } from "../../2026-10-27-assistant-boundaries/browser/lib.mjs";
// The shipped bundle has no /src/studio/*.ts modules to import, so the state is read from what the app stored, not from its store object.
const storedDesign = (page, jobId) => page.evaluate((id) => localStorage.getItem("xray:architect:v1:" + encodeURIComponent(id)), jobId);
import { MiB, dxfFile, svgFile, pngFile, paddedFile, pixelPng, smallPng, smallSvg, workbook } from "./z09-rest-files.mjs";

const arg = (name) => (process.argv.find((a) => a.startsWith("--" + name + "=")) ?? "").slice(name.length + 3);
const baseUrl = process.argv[2]?.startsWith("http") ? process.argv[2] : "http://127.0.0.1:8126/";
const breakName = arg("expect-red") || (process.argv.includes("--expect-red") ? "" : null);
const red = breakName !== null;
const onlyIds = arg("only").split(",").filter(Boolean);
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const tag = arg("tag") ? "-" + arg("tag") : "";
const resultPath = join(import.meta.dirname, `z09-rest${red ? "-red-" + breakName : ""}${tag}${vpSuffix}.json`);

// ------------------------------------------------------------------------------------------------ the words the person must read
const WORDS = {
  planOver: (name) => ["No plans were imported. 1 selected file needs attention:", `${name} is larger than the 100 MB plan limit. Export a smaller plan set and try again.`],
  batchCount: ["No plans were imported. 1 selected file needs attention:", "Selected batch: Choose no more than 20 drawings in one import."],
  batchBytes: ["No plans were imported. 1 selected file needs attention:", "Selected batch: The selected drawings exceed the 250 MB batch limit."],
  photoOver: (name) => ["Photo evidence needs attention " + name + " exceeds the 25 MiB photo limit."],
  photoEmpty: (name) => ["Photo evidence needs attention " + name + " is empty."],
  photoSignature: (name) => ["Photo evidence needs attention " + name + " does not contain a valid JPEG, PNG, or WebP signature."],
  dxfOver: ["CAD file is empty or exceeds 12 MB."],
  linkOver: ["Choose a non-empty external source no larger than 100 MB."],
  sheets: ["Choose a workbook with 1 to 50 worksheets."],
  range: ["This worksheet exceeds 5,100 rows or 40 columns. Export a smaller supplier table."],
  cells: ["This worksheet exceeds 5,100 rows or 40 columns."],
  rateRows: ["Select a worksheet with 1 to 5,000 rate rows after its header."],
};
/** What a person must never be shown: an exception name, a storage key, a stack, an undefined. */
const RAW = /QuotaExceeded|setItem|Failed to execute|exceeded the quota|DOMException|transaction was aborted|\bundefined\b|\[object |TypeError|RangeError|ReferenceError|SyntaxError|\bat .*:\d+:\d+|xray:[a-z-]+:v\d/i;

// ------------------------------------------------------------------------------------------------ deliberate breaks
// Each break names the layers the limit passes through. `edits` replace ONE single-occurrence anchor each. `expectFail` is written from reading the code BEFORE the runs.
const only = (file, from, to) => ({ file, from, to });
const OFF = "false as boolean";
const BREAKS = {
  // One constant feeds engine.ts (before the file is read), documents.ts (inspectPlanBytes), the stored-record schema and the external-reference reader.
  // (v2 of this table. v1 declared the four design-link checks red as well; the first production run showed the design's own record schema (architect/model.ts, sizeBytes max 100 MiB, its own literal) still refusing the
  // link, in different words, so only the words went red. Kept in z09-rest-prod-v1.mjs and first-pass/. The design link therefore has its own break below.)
  "plan-bytes-constant": { suites: ["plan-size", "design"], edits: [only("src/studio/documentContract.ts", "export const MAX_PLAN_BYTES = 100 * 1024 * 1024;", "export const MAX_PLAN_BYTES = 1024 * 1024 * 1024;")],
    expectFail: [["plan-svg-over", "refused", "words", "storage-unchanged", "storage-unchanged-late", "project-unchanged"], ["plan-dxf-over", "refused", "words", "storage-unchanged", "storage-unchanged-late", "project-unchanged"],
      ["design-link-svg-over", "words"], ["design-link-dxf-over", "words"]].flatMap(([c, ...k]) => k.map((x) => c + "-" + x)) },
  // The constant AND the design record's own limit: the 100 MiB + 1 byte source is linked whole. The link lives in the design record, not in the project record, so project-unchanged is not expected to go red.
  "design-link-both-layers": { suites: ["design"], edits: [only("src/studio/documentContract.ts", "export const MAX_PLAN_BYTES = 100 * 1024 * 1024;", "export const MAX_PLAN_BYTES = 1024 * 1024 * 1024;"), only("src/studio/architect/model.ts", "sizeBytes: z.number().int().positive().max(100 * 1024 * 1024),", "sizeBytes: z.number().int().positive().max(1024 * 1024 * 1024),")],
    expectFail: [["design-link-svg-over", "refused", "words", "storage-unchanged", "storage-unchanged-late", "design-bytes-unchanged"], ["design-link-dxf-over", "refused", "words", "storage-unchanged", "storage-unchanged-late", "design-bytes-unchanged"]].flatMap(([c, ...k]) => k.map((x) => c + "-" + x)) },
  // Only the first layer (engine.ts, before the file is read) is removed: inspectPlanBytes behind it says the same words, so nothing is red. Shows the layers are redundant, not that one is missing.
  "plan-bytes-first-layer-only": { suites: ["plan-size"], edits: [only("src/studio/engine.ts", "if (file.size > MAX_PLAN_BYTES) {", "if (" + OFF + ") {")], expectFail: [] },
  // The first two layers are removed: the stored-record layer still refuses, in different words.
  "plan-bytes-two-layers": { suites: ["plan-size"], edits: [only("src/studio/engine.ts", "if (file.size > MAX_PLAN_BYTES) {", "if (" + OFF + ") {"), only("src/studio/documents.ts", "if (input.bytes.byteLength > MAX_PLAN_BYTES) {", "if (" + OFF + ") {")],
    expectFail: ["plan-svg-over-words", "plan-dxf-over-words"] },
  "batch-count": { suites: ["batch"], edits: [only("src/studio/documentContract.ts", "export const MAX_PLAN_BATCH_FILES = 20;", "export const MAX_PLAN_BATCH_FILES = 200;")],
    expectFail: ["plan-batch-21-files-refused", "plan-batch-21-files-words", "plan-batch-21-files-storage-unchanged", "plan-batch-21-files-storage-unchanged-late", "plan-batch-21-files-project-unchanged"] },
  "batch-bytes": { suites: ["batch"], edits: [only("src/studio/documentContract.ts", "export const MAX_PLAN_BATCH_BYTES = 250 * 1024 * 1024;", "export const MAX_PLAN_BATCH_BYTES = 4096 * 1024 * 1024;")],
    expectFail: ["plan-batch-over-250mb-refused", "plan-batch-over-250mb-words", "plan-batch-over-250mb-storage-unchanged", "plan-batch-over-250mb-storage-unchanged-late", "plan-batch-over-250mb-project-unchanged"] },
  // The DXF limit has two layers: the panel's check on the bytes (CAD_LIMIT) and the importer's own check on the text (exchange.ts importDxf, "DXF exceeds 12 MB."). The FIRST red run of this break
  // declared refused+words and showed only the words red: it found the second layer (first-pass/). So the break is made once per layer and once for both.
  "design-dxf-first-layer-only": { suites: ["design"], edits: [only("src/studio/architect/cadTransport.ts", "export const CAD_LIMIT = 12_000_000;", "export const CAD_LIMIT = 1_200_000_000;")],
    expectFail: ["design-dxf-over-12mb-words"] },
  "design-dxf-both-layers": { suites: ["design"], edits: [only("src/studio/architect/cadTransport.ts", "export const CAD_LIMIT = 12_000_000;", "export const CAD_LIMIT = 1_200_000_000;"), only("src/studio/architect/exchange.ts", 'if (text.length > 12e6) throw Error("DXF exceeds 12 MB.");', "if (" + OFF + ') throw Error("DXF exceeds 12 MB.");')],
    expectFail: ["design-dxf-over-12mb-refused", "design-dxf-over-12mb-words"] },
  // The batch checks of engine.ts (before any file is read) have a second layer in documents.ts putManyScoped (before anything is written): the same limit, spoken without the 'Selected batch:' heading.
  "batch-count-first-layer-only": { suites: ["batch"], edits: [only("src/studio/engine.ts", "if (files.length > MAX_PLAN_BATCH_FILES) {", "if (" + OFF + ") {")], expectFail: ["plan-batch-21-files-words"] },
  "batch-bytes-first-layer-only": { suites: ["batch"], edits: [only("src/studio/engine.ts", "if (!Number.isSafeInteger(selectedBytes) || selectedBytes > MAX_PLAN_BATCH_BYTES) {", "if (" + OFF + ") {")], expectFail: ["plan-batch-over-250mb-words"] },
  // The external-reference reader's own check is removed: inspectPlanBytes behind it refuses in the plan words.
  "design-link-reader-only": { suites: ["design"], edits: [only("src/studio/architect/externalReferences.ts", "file.size > MAX_PLAN_BYTES)", OFF + ")")],
    expectFail: ["design-link-svg-over-words", "design-link-dxf-over-words"] },
  // The photo limit has three layers: importPhotoFile (MAX_PHOTO_BYTES), the stored-content check (same constant) and the project record's schema (domain.ts photo sizeBytes max, its own number). The first red run
  // of the constant alone declared a full acceptance and showed only the words red: the project schema refused (in raw validator text, after the bytes were written and rolled back). So: constant alone, then both.
  "photo-constant-only": { suites: ["photo"], edits: [only("src/studio/evidence.ts", "export const MAX_PHOTO_BYTES = 25 * 1024 * 1024;", "export const MAX_PHOTO_BYTES = 1024 * 1024 * 1024;")],
    expectFail: ["photo-over-25mib-words"] },
  "photo-both-layers": { suites: ["photo"], edits: [only("src/studio/evidence.ts", "export const MAX_PHOTO_BYTES = 25 * 1024 * 1024;", "export const MAX_PHOTO_BYTES = 1024 * 1024 * 1024;"), only("src/studio/domain.ts", ".max(25 * 1024 * 1024),", ".max(1024 * 1024 * 1024),")],
    expectFail: ["photo-over-25mib-refused", "photo-over-25mib-words", "photo-over-25mib-storage-unchanged", "photo-over-25mib-storage-unchanged-late", "photo-over-25mib-project-unchanged"] },
  "photo-reader-only": { suites: ["photo"], edits: [only("src/studio/evidence.ts", "if (file.size > MAX_PHOTO_BYTES) {", "if (" + OFF + ") {")], expectFail: ["photo-over-25mib-words"] },
  "xlsx-sheets": { suites: ["xlsx"], edits: [only("src/studio/pricing/priceWorkbook.ts", "MAX_SHEETS = 50;", "MAX_SHEETS = 5000;")],
    expectFail: ["x-sheets-51-refused", "x-sheets-51-words"] },
  "xlsx-columns": { suites: ["xlsx"], edits: [only("src/studio/pricing/priceWorkbook.ts", "MAX_COLUMNS = 40,", "MAX_COLUMNS = 40000,")],
    expectFail: ["x-cols-41-refused", "x-cols-41-words", "x-cols-bomb-16384-words"] },
  // Only the range check (from the sheet's declared dimension) is removed: the cell-by-cell check behind it still refuses, in shorter words.
  "xlsx-range-layer-only": { suites: ["xlsx"], edits: [only("src/studio/pricing/priceWorkbook.ts", "if (range.e.r >= MAX_ROWS || range.e.c >= MAX_COLUMNS) issue =", "if (" + OFF + ") issue =")],
    expectFail: ["x-cols-41-words", "x-cols-bomb-16384-words", "x-rows-5101-words", "x-rows-bomb-300k-words"] },
  // Only the cell-by-cell check is removed: a sheet whose declared dimension lies reaches the rate-row check, in different words.
  "xlsx-cell-layer-only": { suites: ["xlsx"], edits: [only("src/studio/pricing/priceWorkbook.ts", "if (sourceLine > MAX_ROWS || location.c >= MAX_COLUMNS) {", "if (" + OFF + ") {")],
    expectFail: ["x-lying-dimension-words"] },
  // The one row constant feeds the parse cap, the range check, the cell check: the rate-row check behind them still refuses, in different words.
  "xlsx-rows-constant": { suites: ["xlsx"], edits: [only("src/studio/pricing/priceWorkbook.ts", "const MAX_ROWS = 5100,", "const MAX_ROWS = 5100000,")],
    expectFail: ["x-rows-5101-words", "x-rows-bomb-300k-words", "x-lying-dimension-words"] },
  "xlsx-rate-rows": { suites: ["xlsx"], edits: [only("src/studio/pricing/priceWorkbookTable.ts", "records.length > 5000)", "records.length > 5000000)")],
    expectFail: ["x-rows-5002-refused", "x-rows-5002-words", "x-rows-5100-refused", "x-rows-5100-words"] },
};
if (red && !BREAKS[breakName]) { console.error("unknown break: " + breakName + " (known: " + Object.keys(BREAKS).join(", ") + ")"); process.exit(2); }
const def = red ? BREAKS[breakName] : null;
const SUITES = red ? def.suites : (arg("suite") ? arg("suite").split(",") : ["plan-size", "batch", "photo", "design", "xlsx", "accepted"]);

const git = (args) => execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30000 }).trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (b) => createHash("sha256").update(b).digest("hex");
// Vite stamps module imports with ?t=<time> after every edit; the stamps are removed so a restored module compares equal to the original.
async function served(file) { try { const r = await fetch(new URL("/" + file, baseUrl)); return r.ok ? (await r.text()).replace(/\?t=\d+/g, "") : "HTTP " + r.status; } catch (e) { return "ERR " + e.message; } }
async function waitServed(file, predicate, what) {
  for (let i = 0; i < 120; i++) { const text = await served(file); if (predicate(text)) return text; await sleep(250); }
  throw Error("the dev server did not serve " + what + " for " + file);
}
// Production mode (--build=production): the page is the shipped bundle (vite build + scripts/preview-built.mjs), not the development server. A deliberate break then needs a rebuild, so the
// harness builds, starts its own preview on the base URL's port (nothing may be serving it), and after the restore stops it and rebuilds the clean source.
const production = arg("build") === "production";
let preview = null;
function buildProduction() {
  execFileSync(process.execPath, ["scripts/with-app-env.mjs", "vite", "build"], { cwd: repoRoot, env: { ...process.env, PATH: join(repoRoot, "node_modules", ".bin") + delimiter + process.env.PATH }, stdio: "ignore", timeout: 600000 });
}
async function startPreview() {
  try { const r = await fetch(baseUrl); if (r.ok) throw Error("something is already serving " + baseUrl + ": stop it first, this run builds and serves its own"); } catch (e) { if (/already serving/.test(String(e.message))) throw e; }
  preview = spawn("node", ["scripts/with-app-env.mjs", "node", "scripts/preview-built.mjs"], { cwd: repoRoot, env: { ...process.env, PREVIEW_PORT: new URL(baseUrl).port, PREVIEW_HOST: "127.0.0.1" }, stdio: "ignore", windowsHide: true, shell: true });
  for (let i = 0; i < 160; i++) { try { const r = await fetch(baseUrl); if (r.ok) return; } catch { /* not up yet */ } await sleep(500); }
  throw Error("the preview server did not start");
}
function stopPreview() { if (preview?.pid) { try { execFileSync("taskkill", ["/PID", String(preview.pid), "/T", "/F"], { stdio: "ignore" }); } catch { /* already gone */ } preview = null; } }
const handles = [];
async function applyBreak() {
  for (const edit of def.edits) {
    const abs = join(repoRoot, edit.file), original = readFileSync(abs), text = original.toString("utf8");
    if (text.split(edit.from).length !== 2) throw Error("break anchor must appear exactly once in " + edit.file + ": " + edit.from);
    const handle = { edit, abs, original, blob: git(["hash-object", edit.file]), servedBefore: await served(edit.file), applied: false };
    handles.push(handle);
    writeFileSync(abs, text.replace(edit.from, () => edit.to)); handle.applied = true;
    if (!production) await waitServed(edit.file, (t) => t !== handle.servedBefore, "the broken module");
  }
  if (production) { buildProduction(); await startPreview(); }
}
async function restoreBreak() {
  const report = [];
  if (production) stopPreview();
  for (const handle of handles) {
    if (handle.applied) { writeFileSync(handle.abs, handle.original); handle.applied = false; if (!production) await waitServed(handle.edit.file, (t) => t === handle.servedBefore, "the restored module"); }
    const blobAfter = git(["hash-object", handle.edit.file]);
    report.push({ file: handle.edit.file, blobBefore: handle.blob, blobAfter, identical: handle.blob === blobAfter });
  }
  if (production && handles.length) buildProduction();   // leave the build output as the clean source makes it
  const srcChanges = git(["status", "--porcelain", "--", "src"]);
  return { files: report, srcChanges, srcClean: srcChanges === "", identical: report.every((r) => r.identical) };
}

// ------------------------------------------------------------------------------------------------ invented files (made on first use, shared by both sizes, deleted at the end)
const dir = mkdtempSync(join(tmpdir(), "xray-z09r-files-"));
const FILE_BUILDERS = {
  svgOver: () => svgFile(join(dir, "Z09-plan-100MiB-plus-1.svg"), 100 * MiB + 1),
  dxfOver: () => dxfFile(join(dir, "Z09-plan-100MiB-plus-1.dxf"), 100 * MiB + 1),
  svgAt: () => svgFile(join(dir, "Z09-plan-exactly-100MiB.svg"), 100 * MiB),
  dxfAt: () => dxfFile(join(dir, "Z09-plan-exactly-100MiB.dxf"), 100 * MiB),
  batchBig: () => [1, 2, 3].map((n) => svgFile(join(dir, `Z09-batch-84MiB-${n}.svg`), 84 * MiB)),
  batch21: () => Array.from({ length: 21 }, (_, n) => { const path = join(dir, `Z09-batch-small-${String(n + 1).padStart(2, "0")}.svg`), text = smallSvg("Z09 batch " + (n + 1)); writeFileSync(path, text); return { path, bytes: text.length, sha256: sha256(text) }; }),
  batch20: () => Array.from({ length: 20 }, (_, n) => { const path = join(dir, `Z09-twenty-${String(n + 1).padStart(2, "0")}.svg`), text = smallSvg("Z09 twenty " + (n + 1)); writeFileSync(path, text); return { path, bytes: text.length, sha256: sha256(text) }; }),
  photoOver: () => pngFile(join(dir, "Z09-photo-25MiB-plus-1.png"), 25 * MiB + 1),
  photoAt: () => pngFile(join(dir, "Z09-photo-exactly-25MiB.png"), 25 * MiB),
  photoEmpty: () => { const path = join(dir, "Z09-photo-empty.png"); writeFileSync(path, ""); return { path, bytes: 0, sha256: sha256("") }; },
  photoText: () => { const path = join(dir, "Z09-photo-is-text.png"), t = "This is a text file with a .png name, not a picture.\n"; writeFileSync(path, t); return { path, bytes: t.length, sha256: sha256(t) }; },
  photoPixels20k: () => { const p = pixelPng(20000, 20000), path = join(dir, "Z09-photo-20000x20000.png"); writeFileSync(path, p.bytes); return { path, bytes: p.bytes.length, sha256: p.sha256, pixels: p.rawPixels }; },
  photoPixels30k: () => { const p = pixelPng(30000, 30000), path = join(dir, "Z09-photo-30000x30000.png"); writeFileSync(path, p.bytes); return { path, bytes: p.bytes.length, sha256: p.sha256, pixels: p.rawPixels }; },
  designDxfOver: () => dxfFile(join(dir, "Z09-design-12000001.dxf"), 12_000_001),
  designDxfAt: () => dxfFile(join(dir, "Z09-design-12000000.dxf"), 12_000_000),
  linkSvgOver: () => svgFile(join(dir, "Z09-link-100MiB-plus-1.svg"), 100 * MiB + 1),
  linkDxfOver: () => dxfFile(join(dir, "Z09-link-100MiB-plus-1.dxf"), 100 * MiB + 1),
  storedSvg: () => { const path = join(dir, "Z09-already-stored.svg"), text = smallSvg("Z09 already stored drawing"); writeFileSync(path, text); return { path, bytes: text.length, sha256: sha256(text) }; },
  storedPng: () => { const p = smallPng(), path = join(dir, "Z09-already-stored.png"); writeFileSync(path, p.bytes); return { path, bytes: p.bytes.length, sha256: p.sha256 }; },
};
const FILE_CACHE = {};
const file = (key) => (FILE_CACHE[key] ??= FILE_BUILDERS[key]());
const pathsOf = (f) => (Array.isArray(f) ? f.map((x) => x.path) : f.path);
const bytesOf = (f) => (Array.isArray(f) ? f.reduce((n, x) => n + x.bytes, 0) : f.bytes);
const xlsxCache = {};
function xlsx(id, spec) { if (!xlsxCache[id]) { const w = workbook(spec), path = join(dir, id + ".xlsx"); writeFileSync(path, w.bytes); xlsxCache[id] = { path, name: id + ".xlsx", bytes: w.compressed, expanded: w.expanded, sha256: w.sha256 }; } return xlsxCache[id]; }
const prices = (o) => ({ name: "Prices", ...o });
const XLSX_CASES = [
  // id, workbook spec, what the person must see
  { id: "x-sheets-50", spec: { sheets: Array.from({ length: 50 }, (_, i) => prices({ name: "S" + (i + 1), rows: 3 })) }, expect: "picker", sheetCount: 50 },
  { id: "x-sheets-51", spec: { sheets: Array.from({ length: 51 }, (_, i) => prices({ name: "S" + (i + 1), rows: 3 })) }, expect: "reader-refusal", words: WORDS.sheets, shot: "20-xlsx-51-sheets-refused.png" },
  { id: "x-cols-40", spec: { sheets: [prices({ rows: 3, cols: 40 })] }, expect: "ready" },
  { id: "x-cols-41", spec: { sheets: [prices({ rows: 3, cols: 41 })] }, expect: "sheet-refusal", words: WORDS.range, shot: "21-xlsx-41-columns-refused.png" },
  { id: "x-rows-5001", spec: { sheets: [prices({ rows: 5001 })] }, expect: "ready", valid: 5000, shot: "22-xlsx-5001-rows-accepted.png" },
  { id: "x-rows-5002", spec: { sheets: [prices({ rows: 5002 })] }, expect: "sheet-refusal", words: WORDS.rateRows },
  { id: "x-rows-5100", spec: { sheets: [prices({ rows: 5100 })] }, expect: "sheet-refusal", words: WORDS.rateRows, shot: "23-xlsx-5100-rows-refused-by-rate-row-check.png" },
  { id: "x-rows-5101", spec: { sheets: [prices({ rows: 5101 })] }, expect: "sheet-refusal", words: WORDS.range, shot: "24-xlsx-5101-rows-refused.png" },
  { id: "x-rows-bomb-300k", spec: { sheets: [prices({ rows: 300000, bareRows: true })] }, expect: "sheet-refusal", words: WORDS.range, shot: "25-xlsx-300000-rows-refused.png" },
  { id: "x-cols-bomb-16384", spec: { sheets: [prices({ rows: 1, cols: 16384 })] }, expect: "sheet-refusal", words: WORDS.range },
  { id: "x-lying-dimension", spec: { sheets: [prices({ rows: 5101, dimension: "A1:C3" })] }, expect: "sheet-refusal", words: WORDS.cells, shot: "26-xlsx-lying-dimension-refused.png" },
  { id: "x-cell-300", spec: { sheets: [prices({ rows: 3, cellLength: 300 })] }, expect: "ready" },
  { id: "x-cell-301", spec: { sheets: [prices({ rows: 3, cellLength: 301 })] }, expect: "row-errors", words: ["Line 2:", "300 characters"] },
  { id: "x-cell-4001", spec: { sheets: [prices({ rows: 3, cellLength: 4001 })] }, expect: "row-errors", words: ["Line 2: Cell A2 exceeds 4,000 characters."] },
];

// ------------------------------------------------------------------------------------------------ page helpers
const MAIN = (page, name) => page.getByRole("button", { name, exact: true }).first();
/** SHA-256 of every IndexedDB record of every database, of every record's bytes, and of every localStorage record. Reading only: nothing is written. */
const snapshotStorage = (page) => page.evaluate(async () => {
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const sha = async (data) => hex(await crypto.subtle.digest("SHA-256", data));
  const utf8 = (s) => new TextEncoder().encode(s);
  async function canon(v) {
    if (v === null || typeof v !== "object") return JSON.stringify(v === undefined ? null : v) ?? "null";
    if (v instanceof ArrayBuffer) return "bytes:" + v.byteLength + ":" + await sha(v);
    if (ArrayBuffer.isView(v)) return "bytes:" + v.byteLength + ":" + await sha(new Uint8Array(v.buffer, v.byteOffset, v.byteLength));
    if (v instanceof Blob) return "blob:" + v.type + ":" + v.size + ":" + await sha(await v.arrayBuffer());
    if (v instanceof Date) return "date:" + v.toISOString();
    if (Array.isArray(v)) return "[" + (await Promise.all(v.map(canon))).join(",") + "]";
    const parts = []; for (const k of Object.keys(v).sort()) parts.push(JSON.stringify(k) + ":" + await canon(v[k]));
    return "{" + parts.join(",") + "}";
  }
  const out = { idb: {}, idbBytes: {}, ls: {}, databases: [] };
  const dbs = (await indexedDB.databases()).filter((d) => d.name).sort((a, b) => a.name.localeCompare(b.name));
  for (const info of dbs) {
    const db = await new Promise((resolve) => { const r = indexedDB.open(info.name); r.onsuccess = () => resolve(r.result); r.onerror = () => resolve(null); r.onblocked = () => resolve(null); });
    if (!db) { out.databases.push({ name: info.name, unreadable: true }); continue; }
    out.databases.push({ name: info.name, version: db.version, stores: [...db.objectStoreNames] });
    for (const store of [...db.objectStoreNames]) {
      const rows = await new Promise((resolve) => {
        const tx = db.transaction(store, "readonly"), os = tx.objectStore(store), values = os.getAll(), keys = os.getAllKeys();
        tx.oncomplete = () => resolve({ keys: keys.result, values: values.result }); tx.onerror = tx.onabort = () => resolve({ keys: [], values: [], failed: true });
      });
      for (let i = 0; i < rows.keys.length; i++) {
        const keyJson = JSON.stringify(rows.keys[i]), where = info.name + "/" + store + "/" + keyJson;
        out.idb[where] = await sha(utf8(keyJson + "=" + await canon(rows.values[i])));
        const value = rows.values[i];
        if (value && value.bytes instanceof ArrayBuffer) out.idbBytes[where] = await sha(value.bytes);
        else if (value && ArrayBuffer.isView(value.bytes)) out.idbBytes[where] = await sha(new Uint8Array(value.bytes.buffer, value.bytes.byteOffset, value.bytes.byteLength));
      }
    }
    db.close();
  }
  for (const k of Object.keys(localStorage).sort()) out.ls[k] = await sha(utf8(k + "=" + localStorage.getItem(k)));
  return out;
});
/** Navigation memory the app writes when a person changes tab (which pane was last open, which toolbar row is collapsed): not project data, so it is left out of the 'late' comparison only. */
const NAV_MEMORY = /^xray:(last-pane|top-row):v[0-9]+:/;
function diffSnapshots(a, b, ignoreLs = [], nav = false) {
  const d = { added: [], removed: [], changed: [] };
  for (const part of ["idb", "ls"]) {
    const x = a[part], y = b[part];
    for (const k of Object.keys(y)) { if (part === "ls" && (ignoreLs.includes(k) || (nav && NAV_MEMORY.test(k)))) continue; if (!(k in x)) d.added.push(part + ":" + k); else if (x[k] !== y[k]) d.changed.push(part + ":" + k); }
    for (const k of Object.keys(x)) { if (part === "ls" && (ignoreLs.includes(k) || (nav && NAV_MEMORY.test(k)))) continue; if (!(k in y)) d.removed.push(part + ":" + k); }
  }
  d.same = !d.added.length && !d.removed.length && !d.changed.length;
  return d;
}
const countRecords = (s) => ({ idb: Object.keys(s.idb).length, ls: Object.keys(s.ls).length, databases: s.databases.map((x) => x.name + "@" + (x.version ?? "?")) });
const projectState = (page) => page.evaluate(() => {
  const jobRaw = localStorage.getItem("xray:fencing-job:v2"), job = jobRaw ? JSON.parse(jobRaw) : { id: null, revision: null, documents: [], photos: [] }, id = job.id;
  return { jobId: id, revision: job.revision, documents: (job.documents ?? []).filter((d) => d.source !== "sample").length, photos: (job.photos ?? []).length,
    priceBooks: localStorage.getItem("xray:price-books:v1:" + id), jobRaw };
});
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);
async function timedTabClick(page, name, timeout = 60000) {
  const started = Date.now();
  await MAIN(page, name).click({ timeout });
  await page.waitForFunction((n) => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === n && b.getAttribute("aria-current") === "page"), name, { timeout, polling: "raf" });
  return Date.now() - started;
}
const longTasksReset = (page) => page.evaluate(() => {
  if (!window.__z09Long) { window.__z09Long = { max: 0, count: 0 }; try { new PerformanceObserver((list) => { for (const e of list.getEntries()) { window.__z09Long.max = Math.max(window.__z09Long.max, e.duration); window.__z09Long.count++; } }).observe({ entryTypes: ["longtask"] }); } catch { /* not supported */ } }
  window.__z09Long.max = 0; window.__z09Long.count = 0;
});
const longTasksRead = (page) => page.evaluate(() => ({ maxMs: Math.round(window.__z09Long?.max ?? -1), count: window.__z09Long?.count ?? -1 }));
const squash = (t) => clean(t).replace(/\s+/g, " ").trim();
const alertsText = (page) => page.evaluate(() => [...document.querySelectorAll('[role="alert"]')].map((a) => a.innerText).join(" | "));
const includesAll = (text, fragments) => fragments.every((f) => text.includes(f));
const unreadable = (s) => s.databases.filter((d) => d.unreadable).map((d) => d.name);

// ------------------------------------------------------------------------------------------------ the journey
let evidence, failure = null, restoreReport = null, browser = null;
const t0 = Date.now(); const step = (name) => console.log(`[${Math.round((Date.now() - t0) / 1000)}s] ${name}`);
const want = (id) => !onlyIds.length || onlyIds.includes(id);
try {
  if (red) await applyBreak();
  evidence = makeEvidence({ schema: "xray.z09.rest-of-limits/v1", baseUrl, mode: red ? "red:" + breakName : "green", repoRoot,
    sourcePaths: ["src/studio/documentContract.ts", "src/studio/engine.ts", "src/studio/documents.ts", "src/studio/evidence.ts", "src/studio/store.ts", "src/studio/PhotoEvidencePanel.tsx", "src/studio/pricing/priceWorkbook.ts", "src/studio/pricing/priceWorkbookTable.ts",
      "src/studio/pricing/priceWorkbookClient.ts", "src/studio/pricing/PriceBookPanel.tsx", "src/studio/pricing/priceBooks.ts", "src/studio/architect/ArchitectCadExchange.tsx", "src/studio/architect/cadTransport.ts", "src/studio/architect/externalReferences.ts", "src/studio/architect/ArchitectExternalReferences.tsx", "src/studio/architect/ArchitectWorkspace.tsx"] });
  evidence.build = production ? "production (vite build, scripts/preview-built.mjs)" : "development (vite dev)";
  if (preview) evidence.server = { pid: preview.pid, command: "node scripts/with-app-env.mjs node scripts/preview-built.mjs", port: new URL(baseUrl).port, startedAt: new Date().toISOString() };
  evidence.suites = SUITES; evidence.cases = []; evidence.observations = []; evidence.defects = []; evidence.files = {};
  evidence.harness = { sha256: sha256(readFileSync(import.meta.filename)), files: sha256(readFileSync(join(import.meta.dirname, "z09-rest-files.mjs"))) };
  if (red) evidence.break = { name: breakName, suites: def.suites, edits: def.edits, expectFail: def.expectFail };
  // captures go to runs-rest/ (green) and runs-red-rest/<break>/ (red); runs/ holds the unchanged baseline harnesses' captures. Each is checked to be exactly viewport-sized and hashed.
  const shot = async (page, run, file, kind) => {
    await page.waitForTimeout(300);
    const relative = (red ? "runs-red-rest" : "runs-rest") + tag + "/" + run + "/" + file, path = join(packageDir, relative);
    mkdirSync(dirname(path), { recursive: true });
    const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
    if (bytes.readUInt32BE(16) !== vp.width || bytes.readUInt32BE(20) !== vp.height) throw Error("capture size is not the viewport size");
    evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha256(bytes) });
  };
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  // The first page load after the server was started or a module was edited can be slow (a red run edits the source just before): one warm-up visit, retried, before the journey.
  for (let attempt = 1; attempt <= 3; attempt++) {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } }), page = await context.newPage();
    try { await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 180000 }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 180000 }); await context.close(); break; }
    catch (error) { await context.close().catch(() => {}); if (attempt === 3) throw error; step("warm-up visit " + attempt + " failed: " + String(error.message).split("\n")[0]); }
  }

  for (const vp of selectedViewports()) {
    const shotDir = red ? breakName + "/" + vp.name : vp.name;
    const errors = [];
    const check = (id, pass, detail) => { evidence.checks.push({ run: vp.name, id, pass: !!pass, detail: detail === undefined ? null : detail }); if (!pass) console.log(`  CHECK FAILED [${vp.name}] ${id}: ${JSON.stringify(detail)?.slice(0, 400)}`); return !!pass; };
    const observe = (id, text) => evidence.observations.push({ run: vp.name, id, text: squash(typeof text === "string" ? text : JSON.stringify(text)).slice(0, 900) });
    const record = (id, found) => evidence.cases.push({ run: vp.name, id, ...found });

    // ---------------------------------------------------------------- a fresh browser context with data already stored (a drawing and a photo, put there through the real file choosers)
    async function freshContext({ design = false } = {}) {
      const { context, page } = await bootPage(browser, vp, baseUrl, errors);
      page.on("crash", () => check("no-page-crash-" + Date.now(), false, "the page crashed"));
      await longTasksReset(page);
      const [drawChooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /^(Open drawing|Add drawing)$/ }).first().click()]);
      await drawChooser.setFiles(file("storedSvg").path);
      await page.waitForFunction(() => { const raw = localStorage.getItem("xray:fencing-job:v2"); const job = raw ? JSON.parse(raw) : null; return !!job && (job.documents ?? []).some((d) => d.source !== "sample") && document.body.innerText.includes("Z09-already-stored.svg"); }, null, { timeout: 60000 });
      await gotoPhotos(page);
      const section = page.locator("section.photo-evidence-panel");
      const [photoChooser] = await Promise.all([page.waitForEvent("filechooser"), section.getByRole("button", { name: /Add site photos|Add photos/ }).first().click()]);
      await photoChooser.setFiles(file("storedPng").path);
      await section.locator("article.photo-evidence-card").first().waitFor({ timeout: 30000 });
      if (design) await openDesignWithDemonstration(page);
      await page.waitForTimeout(1500);
      // control: nothing stored changes by itself while the page is idle (so a changed record later is the file's doing)
      const first = await snapshotStorage(page); await page.waitForTimeout(3000); const second = await snapshotStorage(page);
      const idle = diffSnapshots(first, second);
      const ignoreLs = idle.changed.concat(idle.added, idle.removed).filter((k) => k.startsWith("ls:")).map((k) => k.slice(3));
      check("control-" + (design ? "design-" : "") + "idle-storage-quiescent", !idle.changed.concat(idle.added, idle.removed).some((k) => k.startsWith("idb:")) && ignoreLs.length === 0, { idle, ignoreLs });
      return { context, page, ignoreLs, jobId: (await projectState(page)).jobId };
    }
    async function gotoPhotos(page) {
      await MAIN(page, "Checks").click(); await page.waitForTimeout(700);
      await page.getByRole("button", { name: "Evidence & exports", exact: true }).first().click();
      await page.locator("section.photo-evidence-panel").waitFor(); await page.locator("section.photo-evidence-panel").scrollIntoViewIfNeeded();
    }
    const gotoDrawings = async (page) => { await MAIN(page, "Drawings").click(); await page.waitForTimeout(500); };
    async function returnToDesign(page) {
      await MAIN(page, "Design").click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(800);
    }
    const dismissDesignAlert = async (page) => { const d = page.getByRole("button", { name: "Dismiss drafting error" }); if (await d.count()) await d.first().click().catch(() => {}); };

    /**
     * One refused (or accepted) input through a real file chooser. `open(page)` navigates to the screen, `choose(page, files)` opens the chooser and answers it,
     * `read(page)` returns { text, accepted } from the screen, `settle` says when the outcome is on screen.
     */
    async function runCase(ctx, c) {
      const { page, ignoreLs } = ctx;
      await c.open(page);
      await longTasksReset(page);
      const before = await snapshotStorage(page), stateBefore = await projectState(page), screenBefore = await c.read(page);
      const started = Date.now();
      await c.choose(page);
      let seen = null, settled = false;
      const deadline = Date.now() + (c.timeoutMs ?? 40000);
      while (Date.now() < deadline) {
        await page.waitForTimeout(80);
        seen = await Promise.race([c.read(page), sleep(15000).then(() => null)]);
        if (seen && c.done(seen, screenBefore, stateBefore)) { settled = true; break; }
      }
      const ms = Date.now() - started;
      if (!settled && !seen) seen = { text: "", note: "the page did not answer for 15 s" };
      if (c.afterSeen) await c.afterSeen(page, seen);
      await page.waitForTimeout(c.settleMs ?? 400);
      const text = squash(seen?.text ?? "");
      if (c.shot) { await c.reveal?.(page).catch(() => {}); await shot(page, shotDir, c.shot, c.shotKind ?? c.id); }
      const afterRefusal = await snapshotStorage(page), stateAfter = await projectState(page);
      const longTasks = await longTasksRead(page);
      let tabMs = null, tabError = null;
      try { tabMs = await timedTabClick(page, "Takeoff", c.tabTimeoutMs ?? 30000); } catch (error) { tabError = String(error.message ?? error).slice(0, 200); }
      await page.waitForTimeout(1500);
      const afterLate = await snapshotStorage(page);
      const stateLate = await projectState(page);
      const dRefusal = diffSnapshots(before, afterRefusal, ignoreLs), dLate = diffSnapshots(before, afterLate, ignoreLs, true);
      const found = { files: c.filesInfo, settled, ms, text, longTasks, tabMs, tabError, storage: { before: countRecords(before), afterRefusal: countRecords(afterRefusal), afterLate: countRecords(afterLate), diffRefusal: dRefusal, diffLate: dLate, unreadable: unreadable(afterLate) },
        project: { before: { revision: stateBefore.revision, documents: stateBefore.documents, photos: stateBefore.photos }, after: { revision: stateLate.revision, documents: stateLate.documents, photos: stateLate.photos } } };
      record(c.id, found);
      return { found, seen, screenBefore, text, ms, tabMs, longTasks, before, afterRefusal, afterLate, dRefusal, dLate, stateBefore, stateAfter, stateLate };
    }
    /** The checks every REFUSED input must pass. */
    function refusalChecks(c, r) {
      const { found } = r;
      check(c.id + "-refused", r.found.settled && r.seen && c.refusedNow(r.seen, r.screenBefore) && r.stateLate.documents === r.stateBefore.documents && r.stateLate.photos === r.stateBefore.photos, { text: r.text.slice(0, 300), settled: found.settled, documents: [r.stateBefore.documents, r.stateLate.documents], photos: [r.stateBefore.photos, r.stateLate.photos] });
      check(c.id + "-words", r.found.settled && includesAll(r.text, c.words), { says: r.text.slice(0, 400), expected: c.words });
      check(c.id + "-no-raw-text", !RAW.test(r.text), { says: r.text.slice(0, 300) });
      check(c.id + "-storage-unchanged", r.dRefusal.same && !found.storage.unreadable.length, { diff: r.dRefusal, unreadable: found.storage.unreadable });
      check(c.id + "-storage-unchanged-late", r.dLate.same, { diff: r.dLate });
      check(c.id + "-project-unchanged", sameJson({ ...r.stateBefore }, { ...r.stateLate }), { revision: [r.stateBefore.revision, r.stateLate.revision], documents: [r.stateBefore.documents, r.stateLate.documents], photos: [r.stateBefore.photos, r.stateLate.photos] });
      check(c.id + "-responsive", r.tabMs !== null && r.tabMs < 1000, { tabClickMs: r.tabMs, tabError: found.tabError, longestTaskMs: r.longTasks.maxMs });
      step(`${vp.name} ${c.id} refusal ${r.ms} ms, tab click ${r.tabMs} ms, longest task ${r.longTasks.maxMs} ms, storage same ${r.dRefusal.same && r.dLate.same}: ${r.text.slice(0, 90)}`);
    }

    // ============================================================ surface definitions
    const planSurface = (filesKey, extra = {}) => {
      const f = file(filesKey);
      return { filesInfo: Array.isArray(f) ? f.map((x) => ({ name: x.path.split(/[\\/]/).pop(), bytes: x.bytes, sha256: x.sha256 })) : { name: f.path.split(/[\\/]/).pop(), bytes: f.bytes, sha256: f.sha256 },
        open: async (page) => { await gotoDrawings(page); },
        choose: async (page) => { const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: /^(Open drawing|Add drawing)$/ }).first().click()]); await chooser.setFiles(pathsOf(f)); },
        read: async (page) => ({ text: await alertsText(page), docs: (await projectState(page)).documents }),
        done: (seen, screenBefore, stateBefore) => (seen.text && seen.text !== screenBefore.text) || seen.docs !== stateBefore.documents,
        refusedNow: (seen, screenBefore) => seen.text.length > 0 && seen.text !== screenBefore.text,
        reveal: async (page) => { await page.locator('[role="alert"]').first().scrollIntoViewIfNeeded().catch(() => {}); },
        ...extra };
    };
    const photoSurface = (filesKey, extra = {}) => {
      const f = file(filesKey);
      return { filesInfo: { name: f.path.split(/[\\/]/).pop(), bytes: f.bytes, sha256: f.sha256, pixels: f.pixels ?? null },
        open: async (page) => { await gotoPhotos(page); },
        choose: async (page) => { const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.locator("section.photo-evidence-panel").getByRole("button", { name: /Add site photos|Add photos/ }).first().click()]); await chooser.setFiles(f.path); },
        read: async (page) => page.evaluate(() => { const s = document.querySelector("section.photo-evidence-panel"); return { text: s?.querySelector(".photo-evidence-error")?.innerText ?? "", cards: s?.querySelectorAll("article.photo-evidence-card").length ?? 0, adding: /Adding photos/.test(s?.innerText ?? "") }; }),
        done: (seen, screenBefore) => (!!seen.text && seen.text !== screenBefore.text) || seen.cards !== screenBefore.cards,
        refusedNow: (seen, screenBefore) => seen.text.length > 0 && seen.text !== screenBefore.text,
        reveal: async (page) => { await page.locator("section.photo-evidence-panel").scrollIntoViewIfNeeded().catch(() => {}); },
        ...extra };
    };
    const designSurface = (filesKey, labelPattern, extra = {}) => {
      const f = file(filesKey);
      return { filesInfo: { name: f.path.split(/[\\/]/).pop(), bytes: f.bytes, sha256: f.sha256 },
        open: async (page) => { await returnToDesign(page); await dismissDesignAlert(page); },
        choose: async (page) => { const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.locator("label.arch-file-button", { hasText: labelPattern }).click()]); await chooser.setFiles(f.path); },
        read: async (page) => page.evaluate(() => ({ text: [...document.querySelectorAll(".arch-error")].map((a) => a.innerText).join(" | "), review: !!([...document.querySelectorAll('[role="dialog"], dialog')].some((d) => /Review design change/.test(d.innerText))) })),
        done: (seen, screenBefore) => (!!seen.text && seen.text !== screenBefore.text) || seen.review,
        refusedNow: (seen, screenBefore) => seen.text.length > 0 && seen.text !== screenBefore.text && !seen.review,
        // a build without the limit opens the review screen: Cancel it so nothing is replaced
        afterSeen: async (page, seen) => { if (seen?.review) { await page.getByRole("button", { name: "Cancel change" }).click().catch(() => {}); await page.waitForTimeout(500); } },
        reveal: async (page) => { await page.locator(".arch-error").first().scrollIntoViewIfNeeded().catch(() => {}); },
        ...extra };
    };

    // ============================================================ suites
    async function suitePlanSize() {
      for (const [id, key, words] of [["plan-svg-over", "svgOver", WORDS.planOver], ["plan-dxf-over", "dxfOver", WORDS.planOver]]) {
        if (!want(id)) continue;
        const f = file(key), name = f.path.split(/[\\/]/).pop();
        const ctx = await freshContext();
        const c = { id, words: words(name), shot: id === "plan-svg-over" ? "01-plan-svg-100mib-plus-1-refused.png" : "02-plan-dxf-100mib-plus-1-refused.png", ...planSurface(key) };
        refusalChecks(c, await runCase(ctx, c));
        await ctx.context.close();
      }
    }
    async function suiteBatch() {
      for (const [id, key, words, shotName] of [["plan-batch-21-files", "batch21", WORDS.batchCount, "03-plan-21-drawings-refused.png"], ["plan-batch-over-250mb", "batchBig", WORDS.batchBytes, "04-plan-three-84mib-drawings-refused.png"]]) {
        if (!want(id)) continue;
        const ctx = await freshContext();
        const c = { id, words, shot: shotName, ...planSurface(key), timeoutMs: 120000 };
        refusalChecks(c, await runCase(ctx, c));
        await ctx.context.close();
      }
    }
    async function suitePhoto() {
      const ctx = await freshContext();
      for (const [id, key, words, shotName] of [["photo-over-25mib", "photoOver", WORDS.photoOver, "05-photo-25mib-plus-1-refused.png"], ["photo-empty", "photoEmpty", WORDS.photoEmpty, "06-photo-empty-refused.png"], ["photo-bad-signature", "photoText", WORDS.photoSignature, "07-photo-text-named-png-refused.png"]]) {
        if (!want(id)) continue;
        const f = file(key), name = f.path.split(/[\\/]/).pop();
        const c = { id, words: words(name), shot: shotName, ...photoSurface(key), timeoutMs: 60000 };
        refusalChecks(c, await runCase(ctx, c));
        await gotoPhotos(ctx.page);
      }
      await ctx.context.close();
    }
    async function suiteDesign() {
      const ctx = await freshContext({ design: true });
      const designBefore = await storedDesign(ctx.page, ctx.jobId);
      check("design-demonstration-loaded", !!designBefore, { bytes: designBefore?.length ?? 0 });
      const c1 = { id: "design-dxf-over-12mb", words: WORDS.dxfOver, shot: "08-design-dxf-12000001-refused.png", ...designSurface("designDxfOver", /Import DXF/) };
      if (want(c1.id)) {
        const r = await runCase(ctx, c1); refusalChecks(c1, r);
        observe(c1.id + "-error-prefix", "The refusal text on screen is: " + r.text.slice(0, 200) + " | starts with 'Error: ' (raw String(error), src/studio/architect/ArchitectCadExchange.tsx reportError): " + /^Error: /.test(r.text));
        check(c1.id + "-design-bytes-unchanged", (await storedDesign(ctx.page, ctx.jobId)) === designBefore, { sameBytes: (await storedDesign(ctx.page, ctx.jobId)) === designBefore });
      }
      // exactly 12,000,000 bytes: past the size check, to the review screen, then cancelled
      const c2 = { id: "design-dxf-exactly-12mb", ...designSurface("designDxfAt", /Import DXF/), words: [] };
      if (want(c2.id)) {
        await c2.open(ctx.page); await longTasksReset(ctx.page);
        const before = await snapshotStorage(ctx.page);
        await c2.choose(ctx.page);
        const reached = await ctx.page.getByText(/Review design change/).first().waitFor({ timeout: 40000 }).then(() => true).catch(() => false);
        const reviewText = squash(await ctx.page.evaluate(() => [...document.querySelectorAll('[role="dialog"], dialog')].map((d) => d.innerText).join(" | ")));
        await shot(ctx.page, shotDir, "09-design-dxf-exactly-12000000-reaches-review.png", "a DXF of exactly 12,000,000 bytes passes the size check and reaches the review screen (then cancelled)");
        await ctx.page.getByRole("button", { name: "Cancel change" }).click().catch(() => {}); await ctx.page.waitForTimeout(800);
        const after = await snapshotStorage(ctx.page), d = diffSnapshots(before, after, ctx.ignoreLs);
        check(c2.id + "-reaches-review", reached && /Replace the current design\?/.test(reviewText) && /4 lines/.test(reviewText), { reached, review: reviewText.slice(0, 300) });
        check(c2.id + "-cancel-storage-unchanged", d.same, { diff: d });
        record(c2.id, { files: c2.filesInfo, reviewText: reviewText.slice(0, 400), storage: { diff: d } });
        step(`${vp.name} ${c2.id} review reached ${reached}, storage same ${d.same}`);
      }
      for (const [id, key, shotName] of [["design-link-svg-over", "linkSvgOver", "10-design-link-svg-100mib-plus-1-refused.png"], ["design-link-dxf-over", "linkDxfOver", "11-design-link-dxf-100mib-plus-1-refused.png"]]) {
        if (!want(id)) continue;
        const c = { id, words: WORDS.linkOver, shot: shotName, timeoutMs: 60000, ...designSurface(key, /Link external source/) };
        refusalChecks(c, await runCase(ctx, c));
        check(id + "-design-bytes-unchanged", (await storedDesign(ctx.page, ctx.jobId)) === designBefore, {});
      }
      await ctx.context.close();
    }
    async function suiteXlsx() {
      const ctx = await freshContext();
      const { page } = ctx;
      const section = page.locator('section[aria-label="Project price books"]');
      async function openImport() {
        await MAIN(page, "Estimate").click();
        await section.waitFor({ timeout: 60000 });
        if (!(await section.getByRole("button", { name: "Choose CSV or Excel workbook" }).count())) await section.getByRole("button", { name: "Import price sheet" }).click();
        await section.getByRole("button", { name: "Choose CSV or Excel workbook" }).waitFor();
      }
      const readSection = () => page.evaluate(() => {
        const s = document.querySelector('section[aria-label="Project price books"]'); if (!s) return null;
        const notices = [...s.querySelectorAll('.price-notice[role="status"]:not(.pricing-research-status)')].map((n) => n.innerText.trim()).filter((t) => t && t !== "Library reloaded." && !/^Reading workbook/.test(t));
        const valid = (s.innerText.match(/(\d[\d,]*) valid rates/) ?? [])[1] ?? null;
        return { state: s.getAttribute("data-price-import-state"), notice: notices.join(" | "), reading: !!s.querySelector('.price-notice[role="status"] button'),
          fileLine: [...s.querySelectorAll("p strong")].map((n) => n.innerText.trim()).join(" | "), alert: [...s.querySelectorAll('p[role="alert"]')].map((n) => n.innerText.trim()).join(" | "),
          rowErrors: [...s.querySelectorAll('.price-notice[role="alert"] li')].map((n) => n.innerText.trim()).slice(0, 5).join(" | "), valid,
          options: [...s.querySelectorAll('select[aria-label="Workbook worksheet"] option')].map((o) => o.textContent.trim()), reviewButton: [...s.querySelectorAll("button")].some((b) => /Review import/.test(b.textContent) && !b.disabled) };
      });
      for (const xc of XLSX_CASES) {
        if (!want(xc.id)) continue;
        const f = xlsx(xc.id, xc.spec); evidence.files[xc.id] = { name: f.name, bytes: f.bytes, expandedBytes: f.expanded, sha256: f.sha256 };
        await openImport();
        await section.getByRole("button", { name: "Reload library" }).click();           // "Library reloaded." in the notice line: a stale refusal cannot be mistaken for this one
        await page.waitForFunction(() => /Library reloaded\./.test(document.querySelector('section[aria-label="Project price books"]')?.innerText ?? ""), null, { timeout: 5000 }).catch(() => {});
        await longTasksReset(page);
        const before = await snapshotStorage(page), stateBefore = await projectState(page);
        const started = Date.now();
        const [chooser] = await Promise.all([page.waitForEvent("filechooser"), section.getByRole("button", { name: "Choose CSV or Excel workbook" }).click()]);
        await chooser.setFiles(f.path);
        const settled = await page.waitForFunction(() => {
          const s = document.querySelector('section[aria-label="Project price books"]'); if (!s) return null;
          const st = s.getAttribute("data-price-import-state");
          const notices = [...s.querySelectorAll('.price-notice[role="status"]:not(.pricing-research-status)')].map((n) => n.innerText.trim()).filter((t) => t && t !== "Library reloaded." && !/^Reading workbook/.test(t));
          return ["choose-sheet", "ready", "invalid", "review"].includes(st) || notices.length ? true : null;
        }, null, { timeout: 60000, polling: 50 }).then(() => true).catch(() => false);
        let seen = await readSection();
        const readMs = Date.now() - started;
        // a worksheet-level case needs the sheet chosen, the way a person does it
        if (seen.state === "choose-sheet" && ["ready", "sheet-refusal", "row-errors"].includes(xc.expect)) {
          await section.locator('select[aria-label="Workbook worksheet"]').selectOption("Prices");
          await page.waitForFunction(() => document.querySelector('section[aria-label="Project price books"]')?.getAttribute("data-price-import-state") !== "choose-sheet", null, { timeout: 60000, polling: 50 }).catch(() => {});
          await page.waitForTimeout(300); seen = await readSection();
        }
        const ms = Date.now() - started, longTasks = await longTasksRead(page);
        const sentence = squash(seen.alert || seen.notice || seen.rowErrors);
        if (xc.shot) {
          const sentenceNode = section.locator('p[role="alert"], .price-notice[role="alert"], .price-notice[role="status"]:not(.pricing-research-status)').first();
          if (await sentenceNode.count()) await sentenceNode.evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
          else await section.locator(".price-fields").first().evaluate((el) => el.scrollIntoView({ block: "center" })).catch(() => {});
          await shot(page, shotDir, xc.shot, xc.id);
        }
        const afterRefusal = await snapshotStorage(page), stateAfter = await projectState(page);
        let tabMs = null; try { tabMs = await timedTabClick(page, "Takeoff", 30000); } catch { /* recorded as null */ }
        await page.waitForTimeout(1200);
        const afterLate = await snapshotStorage(page), d1 = diffSnapshots(before, afterRefusal, ctx.ignoreLs), d2 = diffSnapshots(before, afterLate, ctx.ignoreLs, true), stateLate = await projectState(page);
        record(xc.id, { file: { name: f.name, bytes: f.bytes, expanded: f.expanded }, ms, readMs, seen, longTasks, tabMs, storageSame: d1.same && d2.same });
        const id = xc.id;
        if (xc.expect === "picker") {
          check(id + "-accepted", settled && seen.state === "choose-sheet" && seen.options.length === xc.sheetCount + 1 && !seen.notice, { state: seen.state, options: seen.options.length, notice: seen.notice });
        } else if (xc.expect === "ready") {
          check(id + "-accepted", settled && seen.state === "ready" && !seen.alert && !seen.rowErrors && (xc.valid ? Number((seen.valid ?? "").replace(/,/g, "")) === xc.valid : true), { state: seen.state, valid: seen.valid, alert: seen.alert, rowErrors: seen.rowErrors });
        } else if (xc.expect === "reader-refusal") {
          check(id + "-refused", settled && seen.state === "idle" && !seen.fileLine.includes(f.name) && !seen.reviewButton && sentence.length > 0, { state: seen.state, sentence });
          check(id + "-words", includesAll(sentence, xc.words) && sentence === xc.words[0], { says: sentence, expected: xc.words });
        } else {
          // worksheet-level refusal: the file is read, the chosen worksheet is refused in words and nothing can be reviewed
          check(id + "-refused", settled && seen.state === "invalid" && !seen.reviewButton && sentence.length > 0, { state: seen.state, sentence });
          check(id + "-words", includesAll(sentence, xc.words) && (xc.expect === "row-errors" || sentence === xc.words[0]), { says: sentence, expected: xc.words });
        }
        if (xc.expect !== "picker" && xc.expect !== "ready") check(id + "-no-raw-text", !RAW.test(sentence), { says: sentence });
        check(id + "-store-unchanged", d1.same, { diff: d1 });
        check(id + "-store-unchanged-late", d2.same, { diff: d2 });
        check(id + "-project-unchanged", sameJson(stateBefore, stateLate), { revision: [stateBefore.revision, stateLate.revision] });
        check(id + "-responsive", tabMs !== null && tabMs < 1000, { tabClickMs: tabMs, longestTaskMs: longTasks.maxMs });
        step(`${vp.name} ${id} ${xc.expect} ${seen.state} read ${readMs} ms total ${ms} ms tab ${tabMs} ms task ${longTasks.maxMs} ms: ${sentence.slice(0, 80) || (seen.valid ? seen.valid + " valid rates" : "")}`);
      }
      await ctx.context.close();
    }

    // The files just under each limit are accepted whole: stored with the bytes of the file, no earlier record touched. Heavy, so each in a fresh context.
    async function acceptedCase(id, key, { surface, shotName, timeoutMs, expectCards, expectDocs, tabLimit = 30000, reload = true, observeBroken = false }) {
      if (!want(id)) return;
      const f = file(key), infos = Array.isArray(f) ? f : [f];
      const ctx = await freshContext(), { page } = ctx;
      const c = surface();
      await c.open(page); await longTasksReset(page);
      const before = await snapshotStorage(page), stateBefore = await projectState(page), screenBefore = await c.read(page);
      const started = Date.now();
      await c.choose(page);
      let seen = null, settled = false; const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        await page.waitForTimeout(150);
        seen = await Promise.race([c.read(page), sleep(30000).then(() => null)]);
        if (seen && (expectCards ? seen.cards >= screenBefore.cards + expectCards : seen.docs >= stateBefore.documents + expectDocs)) { settled = true; break; }
        if (seen?.text && seen.text !== screenBefore.text) break;
      }
      const ms = Date.now() - started, longTasks = await longTasksRead(page);
      await page.waitForTimeout(1500);
      if (shotName) { await c.reveal?.(page).catch(() => {}); await shot(page, shotDir, shotName, id); }
      const stateAfter = await Promise.race([projectState(page), sleep(60000).then(() => null)]);
      let tabMs = null, tabError = null; try { tabMs = await timedTabClick(page, "Takeoff", tabLimit); } catch (error) { tabError = String(error.message ?? error).slice(0, 160); }
      const tasksAfterClick = await longTasksRead(page);
      await page.waitForTimeout(1500);
      const after = await snapshotStorage(page), d = diffSnapshots(before, after, ctx.ignoreLs, true);
      const addedBytes = Object.entries(after.idbBytes).filter(([k]) => !(k in before.idbBytes)).map(([, v]) => v);
      const wantShas = infos.map((x) => x.sha256);
      check(id + "-accepted", settled && !(seen?.text && seen.text !== screenBefore.text), { settled, ms, text: squash(seen?.text ?? "") });
      check(id + "-stored-bytes-equal-the-file", wantShas.every((s) => addedBytes.includes(s)) && addedBytes.length === wantShas.length, { fileSha256: wantShas.slice(0, 3), storedBytesSha256: addedBytes.slice(0, 3), count: [wantShas.length, addedBytes.length] });
      check(id + "-no-earlier-record-touched", d.removed.filter((k) => k.startsWith("idb:")).length === 0 && d.changed.filter((k) => k.startsWith("idb:")).length === 0 && d.added.filter((k) => k.startsWith("idb:")).length === wantShas.length, { added: d.added.length, removed: d.removed.length, changed: d.changed.filter((k) => k.startsWith("idb:")).length });
      check(id + "-eventually-responsive", tabMs !== null, { tabClickMs: tabMs, tabError });
      let reloaded = null;
      if (reload && settled) {
        await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2500);
        const post = await snapshotStorage(page), dr = diffSnapshots(after, post, ctx.ignoreLs, true);
        reloaded = { same: dr.same, diff: dr };
        check(id + "-survives-reload", dr.same, { diff: dr });
      }
      record(id, { files: infos.map((x) => ({ name: x.path.split(/[\\/]/).pop(), bytes: x.bytes, sha256: x.sha256, pixels: x.pixels ?? null })), settled, ms, longTasksDuring: longTasks, tabMs, tabError, longTasksAfterClick: tasksAfterClick, storage: { added: d.added.length, removed: d.removed.length, changed: d.changed.length, addedBytesSha256: addedBytes.slice(0, 3) }, stateAfter: stateAfter ? { documents: stateAfter.documents, photos: stateAfter.photos } : null, reloaded });
      observe(id + "-timing", `accepted in ${ms} ms; longest main-thread task during the import ${longTasks.maxMs} ms (${longTasks.count} long tasks); the next tab click took ${tabMs} ms${tabError ? " (" + tabError + ")" : ""}; longest task through the click ${tasksAfterClick.maxMs} ms`);
      step(`${vp.name} ${id} accepted ${ms} ms, longest task ${longTasks.maxMs} ms, tab click ${tabMs} ms, storage delta +${d.added.length}`);
      if (observeBroken) {
        const img = await (async () => { await gotoPhotos(page).catch(() => {}); return page.evaluate(() => [...document.querySelectorAll("section.photo-evidence-panel img")].map((i) => ({ alt: i.alt, naturalWidth: i.naturalWidth, naturalHeight: i.naturalHeight, complete: i.complete }))); })();
        observe(id + "-preview", img);
        const where = await page.evaluate(() => ({ ready: document.body.innerText.match(/Photo originals\s*\n?\s*(\d+ \/ \d+)\s*\n?\s*(\w+)/)?.slice(1, 3) ?? null }));
        observe(id + "-readiness", where);
        await shot(page, shotDir, "17-photo-30000x30000-accepted-preview-not-drawn.png", id + " preview").catch(() => {});
      }
      await ctx.context.close();
    }
    async function suiteAccepted() {
      await acceptedCase("photo-exactly-25mib", "photoAt", { surface: () => photoSurface("photoAt"), shotName: "12-photo-exactly-25mib-accepted.png", timeoutMs: 90000, expectCards: 1 });
      await acceptedCase("photo-pixels-20000", "photoPixels20k", { surface: () => photoSurface("photoPixels20k"), shotName: "13-photo-20000x20000-small-bytes-accepted.png", timeoutMs: 60000, expectCards: 1 });
      await acceptedCase("photo-pixels-30000", "photoPixels30k", { surface: () => photoSurface("photoPixels30k"), shotName: null, timeoutMs: 60000, expectCards: 1, observeBroken: true });
      const planAccepted = (key) => () => ({ ...planSurface(key) });
      await acceptedCase("plan-batch-20-files", "batch20", { surface: planAccepted("batch20"), shotName: "14-plan-20-drawings-accepted.png", timeoutMs: 120000, expectDocs: 20 });
    }
    // A plan of exactly the 100 MiB limit. Run against the PRODUCTION build (--build=production): the development build's React instrumentation walks the big object on every
    // render and freezes the page for minutes (measured in this package), which says nothing about the shipped app. The cap is the harness's, not the app's.
    async function suiteAcceptedHeavy() {
      const planAccepted = (key) => () => ({ ...planSurface(key) }), cap = Number(arg("heavy-cap")) || 300000;
      await acceptedCase("plan-svg-exactly-100mib", "svgAt", { surface: planAccepted("svgAt"), shotName: "15-plan-svg-exactly-100mib-accepted.png", timeoutMs: cap, expectDocs: 1, tabLimit: 60000 });
      await acceptedCase("plan-dxf-exactly-100mib", "dxfAt", { surface: planAccepted("dxfAt"), shotName: "16-plan-dxf-exactly-100mib-accepted.png", timeoutMs: cap, expectDocs: 1, tabLimit: 120000 });
    }

    // ---------------------------------------------------------------- run the suites
    const runners = { "plan-size": suitePlanSize, batch: suiteBatch, photo: suitePhoto, design: suiteDesign, xlsx: suiteXlsx, accepted: suiteAccepted, "accepted-heavy": suiteAcceptedHeavy };
    // the long-task observer must be able to see a freeze: block a page for 130 ms on purpose and require it to be reported
    {
      const probe = await bootPage(browser, vp, baseUrl, errors);
      await longTasksReset(probe.page);
      await probe.page.evaluate(() => { setTimeout(() => { const t = performance.now(); while (performance.now() - t < 130); }, 10); });
      await sleep(600);
      const seen = await longTasksRead(probe.page);
      check("long-task-observer-sees-a-130ms-block", seen.maxMs >= 100, seen);
      await probe.context.close();
    }
    for (const name of SUITES) { if (!runners[name]) throw Error("unknown suite " + name); step(`${vp.name} suite ${name}`); await runners[name](); }
    check("no-browser-errors", errors.filter((e) => !/Failed to load resource|ERR_CONNECTION_RESET|\/api\/(session|auth)/i.test(e)).length === 0, errors.map(clean).slice(0, 5));
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
  }
} catch (error) { failure = error; }
finally {
  try { if (browser) await browser.close(); } catch { /* closed */ }
  try { if (red) restoreReport = await restoreBreak(); } catch (error) { failure ??= error; restoreReport = { error: String(error) }; }
  rmSync(dir, { recursive: true, force: true });
}

// ------------------------------------------------------------------------------------------------ verdict
if (!evidence) { console.error("no evidence: " + (failure?.stack ?? failure)); process.exit(1); }
for (const [key, f] of Object.entries(FILE_CACHE)) evidence.files[key] = (Array.isArray(f) ? f : [f]).map((x) => ({ name: x.path.split(/[\\/]/).pop(), bytes: x.bytes, sha256: x.sha256 }));
const failed = [...new Set(evidence.checks.filter((c) => !c.pass).map((c) => c.id))].sort();
const perRun = Object.fromEntries(evidence.runs.map((r) => [r.name, evidence.checks.filter((c) => c.run === r.name && !c.pass).map((c) => c.id).sort()]));
evidence.summary = { checks: evidence.checks.length, passed: evidence.checks.filter((c) => c.pass).length, failed, failedPerRun: perRun };
if (red) {
  // timing checks depend on what the broken build then does with a file it accepted (a 100 MiB drawing open on screen), so they are recorded but not judged in a red run
  const timing = (id) => /-responsive$|-eventually-responsive$/.test(id);
  const expected = [...def.expectFail].sort(), judged = (list) => list.filter((id) => !timing(id));
  const exact = JSON.stringify(judged(failed)) === JSON.stringify(expected) && Object.values(perRun).every((f) => JSON.stringify(judged(f)) === JSON.stringify(expected));
  evidence.redVerdict = { break: breakName, expected, failed, failedNotJudged: failed.filter(timing), exact, restore: restoreReport };
  const restored = !!restoreReport?.identical && !!restoreReport?.srcClean;
  evidence.redVerdict.restored = restored;
  finish(evidence, resultPath, failure ?? Error(`red run (${breakName}): failing checks = ${failed.join(", ") || "none"}`));
  console.log(`Z-09 red (${breakName}) ${exact && restored ? "AS EXPECTED" : "UNEXPECTED"}: failed ${JSON.stringify(failed)}; expected ${JSON.stringify(expected)}; source restored byte for byte: ${restored}`);
  process.exit(exact && restored && !failure ? 0 : 1);
} else {
  const ok = !failure && failed.length === 0 && evidence.runs.length === selectedViewports().length;
  finish(evidence, resultPath, failure ?? (failed.length ? Error("checks failed: " + failed.join(", ")) : null));
  if (ok) console.log(`Z-09 rest PASS: ${evidence.runs.length} viewports, ${evidence.checks.length} checks, ${evidence.screenshots.length} captures, observations ${evidence.observations.length}`);
  else console.error("Z-09 rest FAIL: " + (failure?.message ?? failed.join(", ")));
  process.exit(ok ? 0 : 1);
}
