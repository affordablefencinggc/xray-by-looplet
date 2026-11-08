import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { inflateSync } from "node:zlib";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "c13-screen-pdf-style-parity.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-c13-screen-pdf-style-parity/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.c13.screen-pdf-style-parity/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/architect/sheets.ts",
  "src/studio/architect/DrawingPrimitives.tsx",
  "src/studio/architect/drawing.ts",
  "src/studio/architect/pdfStyleParity.test.ts"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind, selector) {
  if (selector) await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), selector);
  await page.waitForTimeout(250);
  const relative = "runs/" + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}

const MM = 72 / 25.4, MIN_PT = 0.18, MAX_PT = 0.9;
const pdfStrokes = (bytes) => {
  const text = Buffer.from(bytes).toString("latin1"), list = [];
  for (const m of text.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    let content; try { content = inflateSync(Buffer.from(m[1], "latin1")).toString("latin1"); } catch { continue; }
    let width = 1, rgb = "0 0 0";
    for (const line of content.split(/\r?\n/)) {
      const w = line.match(/^(-?[\d.]+) w$/); if (w) width = Number(w[1]);
      const c = line.match(/^([\d.]+) ([\d.]+) ([\d.]+) RG$/); if (c) rgb = [c[1], c[2], c[3]].map((x) => Number(x).toFixed(2)).join(" ");
      if (line === "S") list.push({ width: +width.toFixed(2), rgb });
    }
  }
  return list;
};

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Load demonstration" }).click();
    await page.waitForTimeout(2500);

    // The screen: every line drawn in the plan, with its real computed stroke colour and width (drawing units, which are millimetres of model).
    const screen = await page.evaluate(() => {
      const svg = document.querySelector("svg.architect-plan");
      return [...svg.querySelectorAll("line[data-entity-id]")].map((e) => { const cs = getComputedStyle(e); return { stroke: cs.stroke, width: parseFloat(cs.strokeWidth) }; });
    });
    const scale = await page.evaluate(() => { const k = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x)); return Number(JSON.parse(localStorage.getItem(k)).sheet.scale); });
    assert.ok(screen.length >= 100, "the plan shows its lines: " + screen.length);
    assert.ok(scale > 0, "the sheet has a scale: " + scale);
    await shot(page, vp.name, "01-plan-on-screen.png", "the plan as drawn on screen: " + screen.length + " lines");

    // The PDF: exported by the real button.
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click();
    await page.waitForTimeout(1200);
    const [download] = await Promise.all([page.waitForEvent("download", { timeout: 60_000 }), page.getByRole("button", { name: "Export sheet as PDF" }).click()]);
    const bytes = readFileSync(await download.path());
    assert.equal(bytes.subarray(0, 5).toString("latin1"), "%PDF-");
    const pdf = pdfStrokes(bytes);
    assert.ok(pdf.length >= screen.length, "the PDF draws at least as many strokes as the screen draws lines: " + pdf.length + " vs " + screen.length);
    await shot(page, vp.name, "02-drawing-sheets-after-export.png", "the Drawing sheets panel after exporting the sheet PDF");

    // Compare: each screen line (colour, width) must appear in the PDF at paper width = width x (paper mm per model mm), kept in the legible band, in the same colour.
    const rgbOf = (s) => { const m = s.match(/rgb\((\d+), (\d+), (\d+)\)/); return [m[1], m[2], m[3]].map((x) => (Number(x) / 255).toFixed(2)).join(" "); };
    const want = new Map(), have = new Map();
    for (const l of screen) { const w = +Math.max(MIN_PT, Math.min(MAX_PT, l.width * (MM / scale))).toFixed(2), k = w + "|" + rgbOf(l.stroke); want.set(k, (want.get(k) ?? 0) + 1); }
    for (const s of pdf) { const k = s.width + "|" + s.rgb; have.set(k, (have.get(k) ?? 0) + 1); }
    const missing = [];
    for (const [k, n] of want) { const got = have.get(k) ?? 0; if (got < n) missing.push(k + " screen " + n + " pdf " + got); }
    assert.deepEqual(missing, [], "styles on screen that the PDF does not carry (width pt | colour)");
    const hatch = [...want.keys()].filter((k) => k.endsWith(rgbOf("rgb(127, 137, 133)")));
    assert.ok(hatch.length >= 1 && want.size >= 3, "hatch and outline weights are both present and distinct: " + [...want.keys()].join("; "));
    const clamped = screen.filter((l) => l.width * (MM / scale) < MIN_PT || l.width * (MM / scale) > MAX_PT).length;
    evidence.styleParity = evidence.styleParity ?? {};
    evidence.styleParity[vp.name] = { screenLines: screen.length, pdfStrokes: pdf.length, scale, distinctStyles: want.size, linesHeldToTheLegibleBand: clamped, styles: [...want.entries()].map(([k, n]) => k + " x" + n) };
    found["style parity"] = screen.length + " screen lines, " + want.size + " distinct width/colour styles, all present in the PDF at 1:" + scale + "; " + clamped + " held to the 0.18-0.9 pt legible band";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 500));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("C-13 PASS");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
