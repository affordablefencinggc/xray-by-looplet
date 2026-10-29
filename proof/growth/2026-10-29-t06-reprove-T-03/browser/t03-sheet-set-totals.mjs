// Wave 9 re-proof copy (w-plan, 2026-10-29) of proof/growth/2026-10-29-ux-units-estimate-reprove-T-03/browser/t03-sheet-set-totals.mjs. One change, in
// itemTotals: T-14 put a Choose check box in a new first column of the item table, so the item name is read from the row's first input that is
// not a check box, and the By sheet cell is the cell after the name cell. Every assertion and expected value is unchanged.
// U-11 re-proof copy (w-services, 2026-10-29): the only change is that CSV quantity columns are looked up by their new names, which carry the unit
// ("Quantity (m or m2 or ea per Unit)" and the like). The values and every other assertion are unchanged.
// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-reprove-T-03/browser/t03-sheet-set-totals.mjs. Outputs go to this package. Nothing else changed.
// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-22-t03-sheet-set-totals/browser/t03-sheet-set-totals.mjs. Changes: outputs go to this package; fixtures are read from the original package. Nothing else changed.
// T-03 acceptance: totals match independently measured fixture values across a whole sheet set. A three-sheet synthetic plan whose
// sheets carry two different scales is calibrated sheet by sheet from its printed scale bar, a run, an area and posts are measured with
// the real mouse, every measurement is assigned to a takeoff item, and the item totals - on screen and in the downloaded summary CSV -
// are compared with expectations computed from the fixture's own geometry (geometry.mjs), which never passes through the app.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the B-04, D-14 and D-15 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { BAR_PT, BAR_Y, PAGE, SHEETS, expected } from "../../2026-10-22-t03-sheet-set-totals/fixture/geometry.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), sourcePackage = resolve(dirname(browserDir), "..", "2026-10-22-t03-sheet-set-totals"), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const pdf = readFileSync(join(sourcePackage, "fixture", "Synthetic-T03-Sheet-Set.pdf")), pdfSha = createHash("sha256").update(pdf).digest("hex");
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const EXPECT = expected();
/** A clicked point can land a few hundredths of a metre from a vertex when the snap picks a nearby line; 0.1% of length is the stated tolerance. */
const TOL = 0.001;
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.t03.sheet-set-totals/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/takeoffItems.ts", "src/studio/TakeoffItemsView.tsx", "src/studio/TakeoffItemsPanel.tsx", "src/studio/tracing.ts", "src/studio/store.ts"]) },
  fixture: { name: "Synthetic-T03-Sheet-Set.pdf", bytes: pdf.length, sha256: pdfSha, pages: SHEETS.length, expected: EXPECT },
  input: "Playwright page.mouse (CDP Input.dispatchMouseEvent, pointerType mouse) for every measurement point; locator clicks for items", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-t03-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const shot = async (file, label, target) => {
    if (target) { await target.evaluate(e => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(250); }
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const state = () => page.evaluate(async () => {
    const s = (await import("/src/studio/store.ts")).useStudio.getState(), j = s.job;
    return { sheet: s.sheet, runs: j.runs.map(r => ({ sheet: r.sheet, lengthM: r.lengthM })), annotations: j.annotations.map(a => ({ kind: a.kind, sheet: a.sheet, value: a.value, unit: a.unit })),
      locked: j.calibrations.filter(c => c.locked).map(c => ({ sheet: c.sheet, metresPerUnit: c.metresPerUnit })) };
  });
  const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, PAGE.w, PAGE.h]);
  const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate(e => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };
  const tap = async pt => { const p = await toScreen(pt); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(220); };
  const waitSheet = async index => {
    await page.waitForFunction(async i => (await import("/src/studio/store.ts")).useStudio.getState().sheet === i, index);
    await page.waitForFunction(() => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); return Boolean(img?.complete && img.naturalWidth > 0); });
    await page.waitForTimeout(500);
  };
  /** Bring the drawing back to the middle of the screen (on tablet the controls sit below it and scroll it away), then tap each point. */
  const tapAll = async pts => { await focusSheet(); for (const pt of pts) await tap(pt); };
  const tool = name => page.getByRole("button", { name }).first().click();
  const finish = async () => { await page.getByRole("button", { name: "Finish trace", exact: true }).click(); await page.waitForTimeout(450); };
  const addItem = async (name, measures) => {
    await page.getByPlaceholder("e.g. Boundary fence").fill(name);
    await page.locator('select:has(option[value="area"])').first().selectOption(measures);
    await page.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(300);
  };
  const ITEM_FOR = label => /^Run/.test(label) ? "Boundary fence" : /^Area perimeter/.test(label) ? "Slab edge" : /^Area/.test(label) ? "Floor slab" : /^Mark/.test(label) ? "Posts" : null;
  const assignAll = async () => {
    const selects = page.locator('select[aria-label^="Item for"]'), n = await selects.count();
    for (let i = 0; i < n; i++) {
      const select = selects.nth(i);
      if ((await select.inputValue()) !== "") continue;
      const label = (await select.getAttribute("aria-label")).replace(/^Item for /, ""), want = ITEM_FOR(label);
      assert.ok(want, "a known measurement kind: " + label);
      const options = await select.locator("option").evaluateAll(list => list.map(o => ({ value: o.value, text: o.textContent })).filter(o => o.value));
      const option = options.find(o => o.text === want);
      assert.ok(option, `${label} can be assigned to ${want}: ${JSON.stringify(options)}`);
      await select.selectOption(option.value); await page.waitForTimeout(200);
    }
  };
  const itemTotals = () => page.locator("table").filter({ hasText: "Boundary fence" }).first().locator("tbody tr").evaluateAll(rows => rows.map(r => { const tds = [...r.querySelectorAll("td")].filter(td => !td.querySelector('input[type="checkbox"]')); return { name: tds[0].querySelector('input:not([type="checkbox"])')?.value ?? tds[0].innerText.split(String.fromCharCode(10))[0].trim(), cells: tds[1].innerText.replace(/\s+/g, " ").trim(), total: r.querySelector("td.takeoff-number strong").innerText.trim() }; }));

  await page.goto(baseUrl); await settle();
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
  await chooser.setFiles({ name: "Synthetic-T03-Sheet-Set.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForFunction(async expected => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === expected && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30_000 });
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();
  await waitSheet(0);
  await addItem("Boundary fence", "length"); await addItem("Floor slab", "area"); await addItem("Slab edge", "length"); await addItem("Posts", "count");

  const perSheet = [];
  for (let i = 0; i < SHEETS.length; i++) {
    const sheet = SHEETS[i], exp = EXPECT.rows[i];
    if (i > 0) { await focusSheet(); await page.getByTitle("Next Page", { exact: true }).first().click(); await waitSheet(i); }
    await focusSheet();
    // Calibrate from the printed scale bar, whose ends the point snap finds exactly.
    await page.getByPlaceholder("e.g. 5.4").fill(String(sheet.barM));
    await page.getByRole("button", { name: "Pick two points", exact: true }).click();
    await tapAll([[100, BAR_Y], [100 + BAR_PT, BAR_Y]]);
    await page.getByRole("button", { name: "Lock scale", exact: true }).click();
    await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
    let st = await state();
    const cal = st.locked.find(c => c.sheet === i);
    assert.ok(cal && Math.abs(cal.metresPerUnit - exp.mPerPt) < 1e-9, `sheet ${i + 1} calibrated to ${exp.mPerPt} m per point: ${JSON.stringify(cal)}`);
    if (sheet.rectangle) {
      const [[x0, y0], [x1, y1]] = sheet.rectangle, corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      await tool(/^Run/); await tapAll([...corners, corners[0]]); await finish();
      await tool(/^Area/); await tapAll(corners); await finish();
      // A traced area is only counted once it is classified explicitly as a room area.
      const editor = page.locator("section.source-area-editor");
      await editor.waitFor();
      await editor.getByLabel("Source area", { exact: true }).selectOption({ index: 1 });
      await editor.getByLabel("Measurement family", { exact: true }).selectOption("room-area");
      await editor.getByRole("button", { name: "Apply area basis", exact: true }).click();
      await page.waitForFunction(() => document.querySelector("[data-testid=source-area-result]")?.getAttribute("data-family") === "room-area");
      // The panel reports the area to two decimals like every other quantity, never as a raw float.
      const reported = await page.locator("[data-testid=source-area-result] dd").evaluateAll(list => list.map(e => e.textContent.trim()));
      assert.ok(reported.filter(t => /m²$/.test(t)).every(t => /^\d+\.\d{2} m²$/.test(t)), "areas are reported to two decimals: " + reported.join(" | "));
    }
    if (sheet.run) { await tool(/^Run/); await tapAll(sheet.run); await finish(); }
    await tool(/^Marker/); await tapAll(sheet.posts);
    await page.waitForTimeout(400);
    st = await state();
    const runs = st.runs.filter(r => r.sheet === i), areas = st.annotations.filter(a => a.kind === "area" && a.sheet === i), marks = st.annotations.filter(a => a.kind === "marker" && a.sheet === i);
    const lengthM = runs.reduce((a, r) => a + r.lengthM, 0), areaM2 = areas.reduce((a, r) => a + r.value, 0);
    assert.ok(Math.abs(lengthM - exp.runM) <= Math.max(0.01, exp.runM * TOL), `sheet ${i + 1} run length ${lengthM} vs ${exp.runM}`);
    assert.ok(Math.abs(areaM2 - exp.areaM2) <= Math.max(0.01, exp.areaM2 * 2 * TOL), `sheet ${i + 1} area ${areaM2} vs ${exp.areaM2}`);
    assert.equal(marks.length, exp.count, `sheet ${i + 1} posts`);
    await assignAll();
    perSheet.push({ sheet: i + 1, name: sheet.name, mPerPt: cal.metresPerUnit, measured: { lengthM, areaM2, count: marks.length }, expected: { lengthM: exp.runM, perimeterM: exp.perimeterM, areaM2: exp.areaM2, count: exp.count } });
    await shot(`0${i + 1}-sheet-${i + 1}-measured.png`, `Sheet ${i + 1} (${sheet.name}) calibrated to its own scale bar and measured`, page.locator(".measure-document-preview"));
  }
  check("per-sheet-measurements-match-fixture", { sheets: perSheet });

  // Item totals across the whole sheet set, on screen.
  const rows = await itemTotals();
  const parse = row => ({ name: row.name, bySheet: [...row.cells.matchAll(/Sheet (\d+): ([\d,.]+) (m²|m|ea)/g)].map(m => ({ sheet: Number(m[1]), quantity: Number(m[2].replace(/,/g, "")) })), total: Number(row.total.replace(/[^\d.]/g, "")) });
  const items = Object.fromEntries(rows.map(r => [r.name, parse(r)]));
  const within = (a, b, rel) => Math.abs(a - b) <= Math.max(0.01, b * rel);
  assert.deepEqual(Object.keys(items).sort(), ["Boundary fence", "Floor slab", "Posts", "Slab edge"]);
  EXPECT.rows.forEach((row, k) => {
    const fence = items["Boundary fence"].bySheet.find(x => x.sheet === k + 1), slab = items["Floor slab"].bySheet.find(x => x.sheet === k + 1), posts = items["Posts"].bySheet.find(x => x.sheet === k + 1);
    assert.ok(fence && within(fence.quantity, row.runM, TOL), `fence on sheet ${k + 1}: ${JSON.stringify(fence)} vs ${row.runM}`);
    if (row.areaM2) assert.ok(slab && within(slab.quantity, row.areaM2, 2 * TOL), `slab on sheet ${k + 1}: ${JSON.stringify(slab)} vs ${row.areaM2}`); else assert.equal(slab, undefined, "no slab on the site plan");
    assert.ok(posts && posts.quantity === row.count, `posts on sheet ${k + 1}`);
  });
  assert.ok(within(items["Boundary fence"].total, EXPECT.lengthM, TOL), `fence total ${items["Boundary fence"].total} vs ${EXPECT.lengthM}`);
  assert.ok(within(items["Slab edge"].total, EXPECT.perimeterM, TOL), `slab edge total ${items["Slab edge"].total} vs ${EXPECT.perimeterM}`);
  assert.ok(within(items["Floor slab"].total, EXPECT.areaM2, 2 * TOL), `slab total ${items["Floor slab"].total} vs ${EXPECT.areaM2}`);
  assert.equal(items["Posts"].total, EXPECT.count);
  await shot("04-item-totals.png", "Item totals across the sheet set: fence 105 m, slab edge 57.5 m, slab 100 m2, posts 9", page.locator("table").filter({ hasText: "Boundary fence" }).first());
  check("item-totals-on-screen", { items, expected: { lengthM: EXPECT.lengthM, perimeterM: EXPECT.perimeterM, areaM2: EXPECT.areaM2, count: EXPECT.count } });

  // The downloaded summary CSV carries the same totals.
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download summary CSV", exact: true }).click()]);
  const csvPath = join(runDir, download.suggestedFilename()); await download.saveAs(csvPath);
  const csv = readFileSync(csvPath, "utf8");
  const csvLines = csv.replace(/^﻿/, "").split(/\r?\n/).filter(Boolean);
  const header = csvLines[0].split(",").map(c => c.replace(/"/g, ""));
  const csvRows = csvLines.slice(1).map(l => Object.fromEntries(l.split(",").map((c, k) => [header[k], c.replace(/^"|"$/g, "")])));
  const csvQty = (item, sheet) => { const row = csvRows.find(r => r.Item === item && r.Sheet === String(sheet)); return row ? Number(row["Quantity (m or m2 or ea per Unit)"]) : undefined; };
  const rowsFor = { "Boundary fence": EXPECT.rows.map(r => r.runM), "Slab edge": EXPECT.rows.map(r => r.perimeterM), "Floor slab": EXPECT.rows.map(r => r.areaM2), "Posts": EXPECT.rows.map(r => r.count) };
  for (const [item, perSheetExpected] of Object.entries(rowsFor)) {
    const rel = item === "Floor slab" ? 2 * TOL : TOL;
    perSheetExpected.forEach((want, k) => {
      const got = csvQty(item, k + 1);
      if (want) assert.ok(got !== undefined && within(got, want, rel), `CSV ${item} sheet ${k + 1}: ${got} vs ${want}`); else assert.equal(got, undefined, `CSV has no ${item} row for sheet ${k + 1}`);
    });
    const total = csvQty(item, "all"), wantTotal = perSheetExpected.reduce((a, b) => a + b, 0);
    assert.ok(total !== undefined && within(total, wantTotal, rel), `CSV ${item} total ${total} vs ${wantTotal}`);
    assert.equal(csvRows.find(r => r.Item === item && r.Sheet === "all").Uncounted, "0", `${item} has nothing uncounted`);
  }
  assert.equal(csvQty("Posts", "all"), EXPECT.count);
  check("summary-csv", { file: download.suggestedFilename(), csvSha256: sha(csv), totals: Object.fromEntries(Object.keys(rowsFor).map(item => [item, csvQty(item, "all")])) });

  // Reload: measurements, calibrations and totals are unchanged.
  const before = await state();
  await page.reload(); await settle();
  await page.waitForFunction(async expected => (await import("/src/studio/store.ts")).useStudio.getState().activePlanBinary?.sha256 === expected, pdfSha, { timeout: 30_000 });
  await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor();
  const after = await state();
  assert.deepEqual({ ...after, sheet: 0 }, { ...before, sheet: 0 });
  const rows2 = await itemTotals();
  assert.deepEqual(rows2, rows, "item totals identical after reload");
  await shot("05-after-reload.png", "After reload the item totals are unchanged", page.locator("table").filter({ hasText: "Boundary fence" }).first());
  check("reload", { runs: after.runs.length, annotations: after.annotations.length });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "t03-sheet-set-totals.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`T-03 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
