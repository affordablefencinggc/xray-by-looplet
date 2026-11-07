// ---- DERIVED 2026-11-08 (w-editor, the stale-harness sweep): this file is proof/growth/2026-10-22-t08-area-duplicates/browser/t08-area-duplicates.mjs with ONLY the line that reads the exported summary CSV changed (two column names now carry their unit: Quantity and OverlapExcludedQuantity). The app is right: since 2026-10-29 (commit e00609835, U-11) the CSV quantity headers name their unit. `diff -u` against the original is in diffs/. ----
// T-08 acceptance (area slice): two areas drawn over the same space are held for operator review instead of being counted twice.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the T-04 and T-11 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { BAR_PT, BAR_Y, BAR_M, M_PER_PT, PAGE } from "../fixture/geometry.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const pdf = readFileSync(join(packageDir, "fixture", "Synthetic-T08-Room.pdf")), pdfSha = createHash("sha256").update(pdf).digest("hex");
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
// Three distinct spots; the first is clicked twice, the second time one screen pixel to the right (the Marker tool already refuses a
// second click under 0.5 source units away), so four markers exist and one pair is a possible duplicate.
const SHAPES = [
  { points: [[650, 520], [850, 520], [850, 640], [650, 640]] },
  { points: [[674, 536], [874, 536], [874, 656], [674, 656]] },
  { points: [[920, 520], [1120, 520], [1120, 640], [920, 640]] },
];
const EXPECT_M2 = 200 * 120 * M_PER_PT * M_PER_PT;
const TOL = EXPECT_M2 * 0.06;
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.t08.area-duplicates/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/takeoffItems.ts", "src/studio/takeoffOverlapReview.ts", "src/studio/TakeoffItemsView.tsx", "src/studio/domain.ts", "src/studio/store.ts"]) },
  fixture: { name: "Synthetic-T08-Room.pdf", bytes: pdf.length, sha256: pdfSha, mPerPt: M_PER_PT, shapes: SHAPES },
  input: "Playwright page.mouse (CDP Input.dispatchMouseEvent, pointerType mouse) for the scale bar and every marker; locator clicks for the review buttons", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-t08-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(30_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const review = page.locator("section.takeoff-overlap-review");
  const shot = async (file, label, target) => {
    await target.evaluate(e => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, PAGE.w, PAGE.h]);
  const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate(e => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };
  const tap = async (pt, dx = 0) => { const p = await toScreen(pt); p.x += dx; await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(260); };
  const table = () => page.locator("table").filter({ hasText: "Slabs" }).first();
  const row = () => table().locator("tbody tr").first();
  const rowText = async () => (await row().innerText()).replace(/\s+/g, " ").trim();
  const markers = () => page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return (s.job.annotations ?? []).filter(a => a.kind === "marker").map(a => ({ id: a.id, x: a.points[0].x, y: a.points[0].y })); });
  const reviews = () => page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return (s.job.takeoffOverlapReviews ?? []).map(r => ({ decision: r.decision, kinds: [r.left.entityType, r.right.entityType], fp: r.left.geometryFingerprint.length })); });
  const csv = async (button, file) => {
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: button, exact: true }).click()]);
    const path = join(runDir, file); await download.saveAs(path);
    const text = readFileSync(path, "utf8").replace(/^\uFEFF/, "");
    const table = []; let rowCells = [], cell = "", quoted = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quoted) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch; }
      else if (ch === '"') quoted = true;
      else if (ch === ",") { rowCells.push(cell); cell = ""; }
      else if (ch === "\n") { rowCells.push(cell.replace(/\r$/, "")); table.push(rowCells); rowCells = []; cell = ""; }
      else cell += ch;
    }
    const head = table[0];
    return { head, rows: table.slice(1).filter(r => r.length === head.length).map(r => Object.fromEntries(r.map((c, k) => [head[k], c]))) };
  };
  const slabsSummary = async file => { const c = await csv("Download summary CSV", file); const r = c.rows.find(x => x.Item === "Slabs" && x.Sheet === "all"); return { Quantity: Number(r["Quantity (m or m2 or ea per Unit)"]), Measurements: Number(r.Measurements), Held: Number(r.OverlapHeldMeasurements), Excluded: Number(r.OverlapExcludedMeasurements), ExcludedQuantity: Number(r["OverlapExcludedQuantity (m or m2 or ea per Unit)"]) }; };
  const evidenceRows = async file => { const c = await csv("Download evidence CSV", file); return c.rows.filter(r => r["Record type"] === "measurement" && /\S/.test(r["Overlap review"] ?? "") && r.Unit === "m\u00b2"); };

  await page.goto(baseUrl); await settle();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
  await chooser.setFiles({ name: "Synthetic-T08-Room.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForFunction(async expected => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === expected && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30_000 });
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();
  await focusSheet();
  await page.getByPlaceholder("e.g. 5.4").fill(String(BAR_M));
  await page.getByRole("button", { name: "Pick two points", exact: true }).click();
  await focusSheet(); await tap([100, BAR_Y]); await tap([100 + BAR_PT, BAR_Y]);
  await page.getByRole("button", { name: "Lock scale", exact: true }).click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);

  // 1. Three areas (two drawn over the same space) assigned to one area item: the overlapping pair is held, the separate one counts.
  await page.getByPlaceholder("e.g. Boundary fence").fill("Slabs");
  await page.locator('select:has(option[value="area"])').first().selectOption("area");
  await page.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(300);
  const snap = page.getByRole("button", { name: /^Snap ON/ });
  if (await snap.count()) await snap.first().click();
  for (const [index, shape] of SHAPES.entries()) {
    await page.getByRole("button", { name: /^Area/ }).first().click();
    await focusSheet();
    for (const pt of shape.points) await tap(pt, shape.dx ?? 0);
    await page.getByRole("button", { name: "Finish trace", exact: true }).click(); await page.waitForTimeout(500);
    await page.getByLabel("Source area", { exact: true }).selectOption({ index: index + 1 }); await page.waitForTimeout(300);
    await page.getByLabel("Area name", { exact: true }).fill("Slab " + (index + 1));
    await page.getByLabel("Measurement family").selectOption("room-area");
    await page.getByRole("button", { name: "Apply area basis", exact: true }).click(); await page.waitForTimeout(500);
  }
  const areas = await page.evaluate(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return (s.job.annotations ?? []).filter(a => a.kind === "area").map(a => ({ id: a.id, label: a.label, n: a.points.length })); });
  assert.equal(areas.length, 3, "three areas were drawn: " + JSON.stringify(areas));
  const selects = page.locator('select[aria-label^="Item for"]');
  assert.ok(await selects.count() >= 3);
  for (let i = 0; i < await selects.count(); i++) {
    const select = selects.nth(i);
    const option = await select.locator("option").evaluateAll(list => list.map(o => ({ value: o.value, text: o.textContent })).find(o => o.text === "Slabs"));
    if (option) { await select.selectOption(option.value); await page.waitForTimeout(250); }
  }
  await review.waitFor();
  const reviewText = (await review.innerText()).replace(/\s+/g, " ");
  assert.match(reviewText, /Review required/);
  assert.match(reviewText, /cover each other by at least half of the smaller one/);
  assert.equal(await review.locator("article.takeoff-overlap-pair").count(), 1, "exactly one possible duplicate pair");
  let text = await rowText();
  assert.match(text, /2 held pending overlap review/);
  let summary = await slabsSummary("summary-held.csv");
  assert.ok(Math.abs(summary.Quantity - EXPECT_M2) < TOL, "only the separate area is counted: " + JSON.stringify(summary));
  assert.deepEqual([summary.Held, summary.Excluded], [2, 0]);
  let ev = await evidenceRows("evidence-held.csv");
  assert.equal(ev.filter(r => /Held pending operator review/.test(r["Overlap review"])).length, 2, "both overlapping areas are listed as held");
  await shot("01-held-pair.png", "Two areas drawn over the same space are held for review; only the separate area is counted", review);
  check("held-until-reviewed", { rowText: text, summary, heldInEvidence: 2 });

  // 2. Excluding one: the other keeps its own area.
  const excludeButtons = review.getByRole("button", { name: /^Exclude .* as duplicate$/ });
  const excludeLabel = (await excludeButtons.nth(1).innerText()).replace(/^Exclude /, "").replace(/ as duplicate$/, "");
  await excludeButtons.nth(1).click(); await page.waitForTimeout(500);
  text = await rowText();
  assert.match(text, /1 duplicate measurement excluded/);
  summary = await slabsSummary("summary-excluded.csv");
  assert.ok(Math.abs(summary.Quantity - 2 * EXPECT_M2) < 2 * TOL, "two areas counted once each: " + JSON.stringify(summary));
  assert.deepEqual([summary.Held, summary.Excluded], [0, 1]);
  assert.ok(Math.abs(summary.ExcludedQuantity - EXPECT_M2) < TOL);
  ev = await evidenceRows("evidence-excluded.csv");
  const excludedRows = ev.filter(r => /Excluded by operator as duplicate/.test(r["Overlap review"]));
  assert.equal(excludedRows.length, 1, "exactly one area is listed as the excluded duplicate");
  assert.equal(excludedRows[0].Measurement, excludeLabel, "the excluded row is the area the operator chose");
  await shot("02-one-excluded.png", "One duplicate excluded: the other area still counts once", table());
  check("excluded-once", { excludeLabel, summary });

  // 3. Reopening holds both again; keeping both counts all three. The decision is saved against the outlines.
  await review.getByRole("button", { name: "Reopen review", exact: true }).click(); await page.waitForTimeout(500);
  assert.match(await rowText(), /2 held pending overlap review/);
  await review.getByRole("button", { name: "Both are distinct · include both", exact: true }).click(); await page.waitForTimeout(500);
  summary = await slabsSummary("summary-included.csv");
  assert.ok(Math.abs(summary.Quantity - 3 * EXPECT_M2) < 3 * TOL, "keeping both counts all three: " + JSON.stringify(summary));
  assert.deepEqual([summary.Held, summary.Excluded], [0, 0]);
  const saved = await reviews();
  assert.equal(saved.length, 1);
  assert.deepEqual(saved[0], { decision: "include-both", kinds: ["area", "area"], fp: 64 });
  await shot("03-both-kept.png", "Both kept as distinct: all three areas count and the decision is recorded", table());
  check("reopen-and-include-both", { summary, saved: saved[0] });

  // 4. A reload keeps the decision.
  await page.reload(); await settle();
  await page.waitForFunction(async expected => (await import("/src/studio/store.ts")).useStudio.getState().activePlanBinary?.sha256 === expected, pdfSha, { timeout: 30_000 });
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();
  await review.waitFor();
  assert.match((await review.innerText()).replace(/\s+/g, " "), /Reviewed · both included/);
  assert.deepEqual((await reviews()).map(r => r.decision), ["include-both"]);
  text = await rowText();
  assert.doesNotMatch(text, /held pending/);
  await shot("04-after-reload.png", "After a reload the pair is still reviewed and all three areas count", review);
  check("reload", { reviews: await reviews() });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); evidence.result = evidence.browserErrors.length ? "FAIL" : "PASS"; evidence.screenshots = evidence.runs.flatMap(r => r.screenshots); evidence.source.changes = evidence.source.srcChanges ?? ""; writeFileSync(join(browserDir, "t08-area-duplicates.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`T-08 area-duplicate acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
