// ---- DERIVED 2026-11-08 (w-editor, the stale-harness sweep): this file is proof/growth/2026-10-27-t05-area-basis-csv/browser/t05-area-basis.mjs with ONE line changed, the CSV reader: the exported "Quantity" column is now named "Quantity (m or m2 or ea per Unit)" (U-11, commit e00609835), so the reader keeps reading it under the old key "Quantity" and every check below stays as it was. `diff -u` against the original is in diffs/. ----
// T-05 browser journey: the evidence CSV says what each area's quantity is.
// A person draws a room area and two roof planes on a synthetic sheet with the real pointer (the scale bar, every corner), gives one roof plane its pitch
// evidence and leaves the other without, assigns all three to one takeoff item and downloads the evidence CSV. The expectations are computed here from the
// STORED corners by the shoelace formula and from the entered pitch (plan area over cosine), never from the app's own area code.
//
//   node t05-area-basis.mjs [http://127.0.0.1:8127/]               green run: every check must hold
//   node t05-area-basis.mjs [http://127.0.0.1:8127/] --expect-red  against the previous takeoffItems.ts and sourceAreaMeasurement.ts: every viewport must fail a check
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, sha, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { BAR_M, BAR_PT, BAR_Y, M_PER_PT, PAGE } from "../../2026-10-22-t08-area-duplicates/fixture/geometry.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "t05-area-basis.red.json" : "t05-area-basis.json");
const FIXTURE = "proof/growth/2026-10-22-t08-area-duplicates/fixture/Synthetic-T08-Room.pdf";
const pdf = readFileSync(join(repoRoot, FIXTURE)), pdfSha = sha(pdf);
const SOURCE_PATHS = ["src/studio/takeoffItems.ts", "src/studio/sourceAreaMeasurement.ts"];
const PITCH = 22.5, AZIMUTH = 90, REFERENCE = "Roof plan note 3";
const SLOPE_FACTOR = 1 / Math.cos((PITCH * Math.PI) / 180);
const BASIS_COLUMNS = ["Area basis", "Plan (projected) area m2", "Roof pitch degrees", "Area formula"];

// Every corner is an INTEGER number of screen pixels from the image's own top-left corner. A tap within 12 px of an existing corner or edge selects that geometry
// instead of adding a corner, so the shapes are well apart. The plan's floating controls cover its lowest 55 px and its top-right corner, so everything stays
// above 245 px and left of 500.
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const AREAS = [
  { label: "Room", family: "room-area", pts: rect(10, 20, 150, 60) },
  { label: "Roof 22.5", family: "roof-plane", pitch: PITCH, azimuth: AZIMUTH, reference: REFERENCE, pts: rect(10, 135, 140, 50) },
  { label: "Roof no pitch", family: "roof-plane", pts: rect(260, 45, 200, 100) },
];

// ---- plain arithmetic on the stored corners -----------------------------------------------------------------------------------------------------------
const shoelace = (pts) => Math.abs(pts.reduce((sum, [x1, y1], i) => { const [x2, y2] = pts[(i + 1) % pts.length]; return sum + x1 * y2 - x2 * y1; }, 0)) / 2;
const planM2 = (area) => shoelace(area.points) * M_PER_PT * M_PER_PT;
const within = (actual, expected, relative) => Number.isFinite(actual) && Math.abs(actual - expected) <= relative * Math.abs(expected);
/** What a person would read in the editor: the number in "20.12 m2" (the app writes a superscript two). */
const figure = (text) => Number(String(text).replace(/[^0-9.]/g, ""));
/** The app writes a byte order mark and a few non-ASCII signs; the saved evidence copy is plain ASCII. */
const asciiOf = (text) => clean(text.split(String.fromCharCode(0xfeff)).join("").split(String.fromCharCode(0xb2)).join("^2").split(String.fromCharCode(0x2212)).join("-").split(String.fromCharCode(0xb0)).join(" deg"));

// ---- page helpers -------------------------------------------------------------------------------------------------------------------------------
const IMG = '.measure-document-preview[data-source-ready="true"] img.document-source-page';
/** Where `locator` is and the part of the screen it can be seen in: narrowed by every scrolling ancestor and by every sticky or fixed bar over its columns. */
const clearance = (locator) => locator.evaluate((el) => {
  let top = 0, bottom = innerHeight;
  for (let p = el.parentElement; p; p = p.parentElement) {
    if (p === document.body || p === document.documentElement) continue;
    if (/(auto|scroll|hidden|clip)/.test(getComputedStyle(p).overflowY)) { const r = p.getBoundingClientRect(); top = Math.max(top, r.top); bottom = Math.min(bottom, r.bottom); }
  }
  const r = el.getBoundingClientRect();
  const bars = [...document.querySelectorAll("body *")].filter((e) => { const p = getComputedStyle(e).position; return p === "sticky" || p === "fixed"; })
    .map((e) => e.getBoundingClientRect()).filter((x) => x.width > 100 && x.height > 8 && x.right > r.left && x.left < r.right && x.bottom > top && x.top < bottom);
  const middle = (top + bottom) / 2;
  for (const x of bars) { if ((x.top + x.bottom) / 2 < middle) top = Math.max(top, x.bottom); else bottom = Math.min(bottom, x.top); }
  return { top: r.top, bottom: r.bottom, left: r.left, width: r.width, height: r.height, visibleTop: top, visibleBottom: bottom };
});
const scrollerScript = (el, dy) => {
  let s = el.parentElement;
  while (s && !(s.scrollHeight > s.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(s).overflowY))) s = s.parentElement;
  (s ?? document.scrollingElement).scrollBy(0, dy);
};
const csvOf = (text) => {
  const table = []; let cells = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) { if (ch === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (ch === '"') quoted = false; else cell += ch; }
    else if (ch === '"') quoted = true;
    else if (ch === ",") { cells.push(cell); cell = ""; }
    else if (ch === "\n") { cells.push(cell.replace(/\r$/, "")); table.push(cells); cells = []; cell = ""; }
    else cell += ch;
  }
  const head = table[0];
  return { head, rows: table.slice(1).filter((r) => r.length === head.length).map((r) => Object.fromEntries(r.map((c, k) => [head[k] === "Quantity (m or m2 or ea per Unit)" ? "Quantity" : head[k], c]))), ragged: table.slice(1).filter((r) => r.length !== head.length).length };
};

async function journey(browser, vp, evidence, shot) {
  const errors = [], checks = [];
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const ok = (name, condition, detail = "") => { checks.push({ name, ok: Boolean(condition), detail: clean(detail) }); assert.ok(condition, name + (detail ? ": " + clean(detail) : "")); };
  const img = page.locator(IMG);
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30000 });
  /** Scroll the plan to the middle of the visible area. */
  const centerPlan = async () => { await img.evaluate((el) => el.scrollIntoView({ block: "center", inline: "center" })); await page.waitForTimeout(350); };
  /** Scroll so image rows y0..y1 (pixels from its top) are inside the visible area. */
  async function showBand(y0, y1) {
    for (let i = 0; i < 6; i++) {
      const c = await clearance(img), lo = c.visibleTop + 10, hi = c.visibleBottom - 10;
      const dy = c.top + y0 < lo ? c.top + y0 - lo : c.top + y1 > hi ? c.top + y1 - hi : 0;
      if (Math.abs(dy) < 1) return;
      await img.evaluate(scrollerScript, dy); await page.waitForTimeout(250);
    }
  }
  /** True when the browser would deliver a click at (x, y) to the plan's own canvas, and not to a toolbar, the zoom bar or anything else laid over it. */
  const onPlan = (x, y) => img.evaluate((el, [px, py]) => { const hit = document.elementFromPoint(px, py); const viewport = el.closest(".document-preview-viewport"); return Boolean(hit && viewport && viewport.contains(hit) && hit.tagName === "CANVAS"); }, [x, y]);
  /** A real mouse press and release at an integer number of pixels from the image's current top-left corner. */
  async function tap(offX, offY) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const c = await clearance(img), x = c.left + offX, y = c.top + offY;
      if (await onPlan(x, y)) { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(220); return; }
      if (attempt % 2 === 0) await centerPlan(); else await showBand(offY - 25, offY + 25);
    }
    throw new Error(`the point ${offX},${offY} pixels into the plan is covered by something that is not the plan`);
  }
  const tapPage = async ([x, y]) => { const c = await clearance(img); await tap((x / PAGE.w) * c.width, (y / PAGE.h) * c.height); };
  /** Scroll `locator` fully into view, not under a sticky bar: three points down its left side (its top, middle and bottom) must be what the browser hits there. */
  async function showClear(locator) {
    for (const block of ["center", "start", "end"]) {
      await locator.evaluate((el, b) => el.scrollIntoView({ block: b }), block); await page.waitForTimeout(300);
      const clear = await locator.evaluate((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < 0 || r.bottom > innerHeight) return false;
        const x = r.left + Math.min(150, r.width / 2);
        return [[r.left + 8, r.top + 8], [x, r.top + r.height / 2], [r.left + 8, r.bottom - 8]]
          .every(([px, py]) => { const hit = document.elementFromPoint(px, py); return hit && el.contains(hit); });
      });
      if (clear) return;
    }
    throw new Error("the element is covered or cut off at every scroll position");
  }
  const stored = () => page.evaluate(async () => {
    const s = (await import("/src/studio/store.ts")).useStudio.getState();
    return (s.job.annotations ?? []).filter((a) => a.kind === "area").map((a) => ({
      id: a.id, label: a.label, family: a.measurement?.entityType ?? null, points: a.points.map((p) => [p.x, p.y]),
      slope: a.measurement?.roofSlope ? { pitch: a.measurement.roofSlope.pitchDegrees, azimuth: a.measurement.roofSlope.azimuthDegrees, reference: a.measurement.roofSlope.source.reference } : null,
    }));
  });
  const resultList = page.locator('dl[data-testid="source-area-result"]');
  /** What the area editor shows for the area that is open: the labelled figures, the quantity attribute and the status line under them. */
  const readout = () => resultList.evaluate((dl) => ({
    rows: Object.fromEntries([...dl.querySelectorAll(":scope > div")].map((d) => [d.querySelector("dt").textContent.trim(), d.querySelector("dd").textContent.trim()])),
    measured: dl.getAttribute("data-measured-quantity"), family: dl.getAttribute("data-family"), status: dl.nextElementSibling ? dl.nextElementSibling.textContent.trim() : "",
  }));
  async function download(buttonName, file) {
    const [saved] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: buttonName, exact: true }).click()]);
    const path = join(packageDir, red ? "runs-red" : "runs", vp.name, file);
    mkdirSync(dirname(path), { recursive: true });
    await saved.saveAs(path);
    const ascii = asciiOf(readFileSync(path, "utf8"));
    writeFileSync(path, ascii);
    return csvOf(ascii);
  }
  const openAreaEditor = async (index) => { await page.getByLabel("Source area", { exact: true }).selectOption({ index: index + 1 }); await page.waitForTimeout(400); };

  try {
    // 1. Open the synthetic sheet, take a scale from its bar, add one area item.
    await page.goto(baseUrl); await settle();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles({ name: "Synthetic-T08-Room.pdf", mimeType: "application/pdf", buffer: pdf });
    await page.waitForFunction(async (expected) => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === expected && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30000 });
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await img.waitFor();
    await page.getByPlaceholder("e.g. 5.4").fill(String(BAR_M));
    await page.getByRole("button", { name: "Pick two points", exact: true }).click();
    await centerPlan(); await tapPage([100, BAR_Y]); await tapPage([100 + BAR_PT, BAR_Y]);
    await page.getByRole("button", { name: "Lock scale", exact: true }).click();
    await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);
    await page.getByPlaceholder("e.g. Boundary fence").fill("Roofing");
    await page.locator('select:has(option[value="area"])').first().selectOption("area");
    await page.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(300);
    const snap = page.getByRole("button", { name: /^Snap ON/ });
    if (await snap.count()) await snap.first().click();

    // 2. Draw the three areas with the real pointer and give each its basis in the area editor. Only the first roof plane is given pitch evidence.
    const screen = {};
    for (const [index, area] of AREAS.entries()) {
      await page.getByRole("button", { name: /^Area/ }).first().click();
      await centerPlan();
      for (const [x, y] of area.pts) await tap(x, y);
      const pendingCorners = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().pending.length);
      ok(`${area.label}: the four corner taps were taken as corners`, pendingCorners === 4, String(pendingCorners));
      await page.getByRole("button", { name: "Finish trace", exact: true }).click(); await page.waitForTimeout(500);
      await openAreaEditor(index);
      await page.getByLabel("Area name", { exact: true }).fill(area.label);
      await page.getByLabel("Measurement family").selectOption(area.family);
      if (area.pitch !== undefined) {
        await page.getByLabel("Roof pitch degrees").fill(String(area.pitch));
        await page.getByLabel("Roof rise direction degrees").fill(String(area.azimuth));
        await page.getByLabel("Roof slope source reference").fill(area.reference);
        await page.getByRole("checkbox", { name: /I checked the pitch and rise direction/ }).check();
      }
      await page.getByRole("button", { name: "Apply area basis", exact: true }).click(); await page.waitForTimeout(600);
      screen[area.label] = await readout();
    }
    const areas = await stored();
    const by = Object.fromEntries(areas.map((a) => [a.label, a]));
    ok("three areas are stored: a room area and two roof planes", areas.length === 3 && by["Room"]?.family === "room-area" && by["Roof 22.5"]?.family === "roof-plane" && by["Roof no pitch"]?.family === "roof-plane", JSON.stringify(areas.map((a) => a.label + ":" + a.family)));
    ok("only one roof plane carries pitch evidence: the pitch, the rise direction and its reference", by["Roof 22.5"].slope?.pitch === PITCH && by["Roof 22.5"].slope?.azimuth === AZIMUTH && by["Roof 22.5"].slope?.reference === REFERENCE && by["Roof no pitch"].slope === null && by["Room"].slope === null, JSON.stringify(areas.map((a) => a.slope)));
    const plan = Object.fromEntries(areas.map((a) => [a.label, planM2(a)]));
    evidence.stored = evidence.stored ?? {}; evidence.stored[vp.name] = { planM2: plan, slopeFactor: SLOPE_FACTOR, areas: areas.map((a) => ({ label: a.label, family: a.family, points: a.points, slope: a.slope })), screen: JSON.parse(clean(JSON.stringify(screen))) };

    // 3. The editor, as the person sees it. This part of the app already stated both figures; the check is that they are right.
    const room = screen["Room"], roof = screen["Roof 22.5"], bare = screen["Roof no pitch"];
    ok("the editor shows the room's plan area as its quantity", room.family === "room-area" && figure(room.rows["Projected net area"]) === figure(room.rows["Measured room area"]) && within(figure(room.rows["Projected net area"]), plan["Room"], 0.02), JSON.stringify(room.rows));
    ok("the editor shows the roof's plan area and a larger true surface, in the ratio of one over the cosine of the pitch", figure(roof.rows["True roof surface"]) > figure(roof.rows["Projected net area"]) && within(figure(roof.rows["True roof surface"]) / figure(roof.rows["Projected net area"]), SLOPE_FACTOR, 0.002) && within(figure(roof.rows["Projected net area"]), plan["Roof 22.5"], 0.02), JSON.stringify(roof.rows));
    ok("the editor shows the plan area of the roof without a pitch, no true surface, and what to record", figure(bare.rows["Projected net area"]) > 0 && bare.rows["True roof surface"] === "Unverified" && bare.measured === "" && /pitch/i.test(bare.status), JSON.stringify({ rows: bare.rows, status: bare.status }));
    await openAreaEditor(1);
    await showClear(resultList);
    await shot(page, vp.name, "01-roof-with-pitch-editor.png", "the area editor for the roof plane with pitch evidence: plan area and the larger true roof surface");
    await openAreaEditor(2);
    await showClear(resultList);
    await shot(page, vp.name, "02-roof-without-pitch-editor.png", "the area editor for the roof plane without pitch: plan area, true surface unverified, and what to record");

    // 4. Assign the three areas to the one item.
    const selects = page.locator('select[aria-label^="Item for"]');
    for (let i = 0; i < await selects.count(); i++) {
      const option = await selects.nth(i).locator("option").evaluateAll((list) => list.map((o) => ({ value: o.value, text: o.textContent })).find((o) => o.text === "Roofing"));
      if (option) { await selects.nth(i).selectOption(option.value); await page.waitForTimeout(250); }
    }

    // 5. The evidence CSV.
    const evidenceCsv = await download("Download evidence CSV", "takeoff-evidence.csv");
    ok("the evidence CSV has four area basis columns after the existing ones", BASIS_COLUMNS.every((name) => evidenceCsv.head.includes(name)) && BASIS_COLUMNS.every((name, k) => evidenceCsv.head[evidenceCsv.head.length - BASIS_COLUMNS.length + k] === name), JSON.stringify(evidenceCsv.head.slice(-6)));
    ok("every row has every cell", evidenceCsv.ragged === 0 && evidenceCsv.rows.length > 0, `${evidenceCsv.ragged} rows with another number of cells`);
    const measurementRow = (label) => evidenceCsv.rows.find((r) => r["Record type"] === "measurement" && r.Measurement === label);
    const rRoom = measurementRow("Room"), rRoof = measurementRow("Roof 22.5"), rBare = measurementRow("Roof no pitch");
    ok("the room is a plan area, and its plan area is its quantity", rRoom?.["Area basis"] === "plan area (this is the quantity)" && rRoom["Plan (projected) area m2"] === rRoom.Quantity && within(Number(rRoom.Quantity), plan["Room"], 0.02) && rRoom["Roof pitch degrees"] === "", JSON.stringify(rRoom));
    ok("the pitched roof is a sloped roof surface: its quantity is its plan area over the cosine of 22.5 degrees", rRoof?.["Area basis"] === "sloped roof surface (this is the quantity)" && within(Number(rRoof.Quantity) / Number(rRoof["Plan (projected) area m2"]), SLOPE_FACTOR, 1e-9) && within(Number(rRoof["Plan (projected) area m2"]), plan["Roof 22.5"], 0.02), JSON.stringify(rRoof));
    ok("the pitched roof's pitch and formula are in its row", rRoof?.["Roof pitch degrees"] === String(PITCH) && /cos\(22\.5 deg\)/.test(rRoof["Area formula"]), rRoof?.["Roof pitch degrees"] + " | " + rRoof?.["Area formula"]);
    ok("the roof without a pitch is not established: no quantity, its plan area shown as not the quantity, and the reason says what to record", rBare?.["Area basis"] === "roof surface not established (the plan area is not the quantity)" && rBare.Quantity === "" && within(Number(rBare["Plan (projected) area m2"]), plan["Roof no pitch"], 0.02) && rBare["Roof pitch degrees"] === "" && /pitch/i.test(rBare["Review reason"]), JSON.stringify(rBare));
    const perimeters = evidenceCsv.rows.filter((r) => r["Entity type"] === "perimeter");
    ok("a roof plane's outline is not exported as an edge length: its perimeter rows have no quantity and say why", perimeters.length === 3 && perimeters.filter((r) => /roof/i.test(r.Measurement)).length === 2 && perimeters.filter((r) => /roof/i.test(r.Measurement)).every((r) => r.Quantity === "" && /edges slope/i.test(r["Review reason"])), JSON.stringify(perimeters.map((r) => [r.Measurement, r.Quantity])));
    ok("no row but an area states a basis", evidenceCsv.rows.filter((r) => !(r["Record type"] === "measurement" && r["Entity type"] === "area")).every((r) => BASIS_COLUMNS.every((name) => r[name] === "")), "");
    ok("the CSV and the editor give the same figures to the cent", [["Room", rRoom, room, "Measured room area"], ["Roof 22.5", rRoof, roof, "True roof surface"], ["Roof no pitch", rBare, bare, null]].every(([, row, ed, quantityLabel]) =>
      Math.abs(Number(row["Plan (projected) area m2"]) - figure(ed.rows["Projected net area"])) < 0.0051 && (quantityLabel === null ? row.Quantity === "" : Math.abs(Number(row.Quantity) - figure(ed.rows[quantityLabel])) < 0.0051)), "");

    // 6. The item total: the sloped surface counts, the roof without a pitch is left out, not counted at its plan area.
    const summary = await download("Download summary CSV", "summary.csv");
    const total = summary.rows.find((r) => r.Item === "Roofing" && r.Sheet === "all");
    const expectedTotal = Number(rRoom.Quantity) + Number(rRoof.Quantity);
    ok("the item total is the room plus the sloped surface, and the roof without a pitch is one uncounted measurement", Boolean(total) && Math.abs(Number(total.Quantity) - expectedTotal) < 0.0011 && Number(total.Uncounted) === 1 && Number(total.Measurements) === 2, JSON.stringify(total));
    const itemRow = page.locator("table").filter({ hasText: "Roofing" }).first().locator("tbody tr").first();
    await showClear(itemRow);
    await shot(page, vp.name, "03-roofing-item-total.png", "the Roofing item row: its total and the measurement that is not counted yet");

    // 7. A reload keeps the same answer: it is recomputed from the saved drawing.
    await page.reload(); await settle();
    await page.waitForFunction(async (expected) => (await import("/src/studio/store.ts")).useStudio.getState().activePlanBinary?.sha256 === expected, pdfSha, { timeout: 30000 });
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await img.waitFor();
    const again = await download("Download evidence CSV", "takeoff-evidence-after-reload.csv");
    const keep = (csv) => JSON.stringify(csv.rows.filter((r) => r["Record type"] === "measurement" && r["Entity type"] === "area").map((r) => [r.Measurement, r.Quantity, ...BASIS_COLUMNS.map((n) => r[n])]));
    ok("after a reload the evidence CSV states the same basis, plan area, pitch and formula for every area", keep(again) === keep(evidenceCsv) && again.rows.length === evidenceCsv.rows.length, "");

    ok("no browser errors", errors.length === 0, errors.join(" | "));
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors });
    console.log(`[${vp.name}] ${checks.length} checks passed`);
    return null;
  } catch (error) {
    const failedAt = checks.at(-1)?.ok === false ? checks.at(-1).name : "a step before the next check";
    await shot(page, vp.name, red ? "red-state.png" : "failure.png", "the page at the check that failed").catch(() => {});
    const record = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, failedAt, failure: clean(error instanceof Error ? error.message : error) };
    evidence.runs.push(record);
    if (red) { console.log(`[${vp.name}] RED as expected, failed at: ${failedAt}`); return failedAt; }
    throw error;
  } finally {
    await context.close();
  }
}

const evidence = makeEvidence({ schema: "xray.t05.area-basis/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS, fixtures: { sheet: FIXTURE } });
const shotFn = shotWriter({ packageDir, evidence, red });
const shot = (page, run, file, kind) => shotFn(page, run, file, kind);
let browser, failure = null;
try {
  browser = await chromium.launch({ headless: true });
  const reds = [];
  for (const vp of runViewports) reds.push(await journey(browser, vp, evidence, shot));
  if (red) {
    assert.ok(reds.every(Boolean), "the red run must fail a check at every viewport; it did not at: " + runViewports.filter((_, i) => !reds[i]).map((v) => v.name).join(", "));
    evidence.redFailures = runViewports.map((v, i) => ({ viewport: v.name, failedAt: reds[i] }));
  }
} catch (error) {
  failure = error;
  console.error(clean(error instanceof Error ? error.message : error));
  process.exitCode = 1;
} finally {
  await browser?.close();
  finish(evidence, resultPath, failure);
  console.log((red ? "T-05 RED RUN " : "T-05 GREEN RUN ") + evidence.result);
}
