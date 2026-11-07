// ---- DERIVED 2026-11-08 (w-editor, the T-08 analysis): this file is proof/growth/2026-10-27-t08-exact-area-overlap/browser/t08-exact-overlap.mjs with ONLY the lines that read the exported summary CSV changed, one line (the Quantity column is now named Quantity (m or m2 or ea per Unit)). The app is right: since 2026-10-29 (commit e00609835, U-11) the CSV quantity headers name their unit. `diff -u` against the original is in browser/diffs/; the ORIGINAL run, which fails at the first of these lines, is in the sibling analysis folder. ----
// T-08 browser journey (second pass): areas are held for review by their exact overlap, with deductions taken out.
// A person draws six areas with real pointer events (the scale bar, every corner, every deduction corner), assigns them to one takeoff item, and the
// Overlaps to review list must show exactly the pairs whose true shared area is at least half of the smaller one. The expectation is computed here from the
// STORED corners by plain rectangle arithmetic (inclusion and exclusion for the deduction), never from the app's own overlap code.
//
//   node t08-exact-overlap.mjs [http://127.0.0.1:8127/]               green run: every check must hold
//   node t08-exact-overlap.mjs [http://127.0.0.1:8127/] --expect-red  against the previous takeoffItems.ts: every viewport must fail a check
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
const resultPath = join(import.meta.dirname, red ? "t08-exact-overlap.red.json" : "t08-exact-overlap.json");
const FIXTURE = "proof/growth/2026-10-22-t08-area-duplicates/fixture/Synthetic-T08-Room.pdf";
const pdf = readFileSync(join(repoRoot, FIXTURE)), pdfSha = sha(pdf);
const SOURCE_PATHS = ["src/studio/takeoffItems.ts", "src/studio/takeoffAreaOverlap.ts", "src/studio/takeoffOverlapReview.ts"];
const HALF = 0.5, TOLERANCE = 1e-9;

// Every corner is an INTEGER number of screen pixels from the image's own top-left corner, so the stored geometry carries no rounding of its own.
// A tap within 12 px of an existing corner or edge selects that geometry instead of adding a corner, so every second shape's corners are 16 px or more
// from the first's edges. The plan's own floating controls cover its lowest 55 px (zoom bar) and its top-right corner (Scope), so the shapes stay above 245 px. Slab 5 reaches x = 550 and its deduction x = 515, which can be under the Scope control at some sizes: every tap is checked with onPlan (what the browser would deliver the press to) and the plan is moved until it is the plan's own canvas. Pair B shares 50.6 percent: a
// 64 x 64 grid called it 49.5 percent and let it through. Pair C is a clear control. D has a deduction and E is drawn wholly inside that deduction:
// the old check compared outlines only, so it held E against D.
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const AREAS = [
  { label: "Slab 1", pts: rect(10, 20, 150, 60) },                           // pair B, shifted by (27, 23): (1 - 27/150)(1 - 23/60) = 0.5057
  { label: "Slab 2", pts: rect(37, 43, 150, 60) },
  { label: "Slab 3", pts: rect(10, 135, 140, 50) },                          // pair C, shifted by (16, 16): about 60 percent shared
  { label: "Slab 4", pts: rect(26, 151, 140, 50) },
  { label: "Slab 5", pts: rect(260, 45, 290, 195), holes: [rect(295, 80, 220, 125)] },   // D: 290 x 195 with a 220 x 125 deduction, 35 px in on every side
  { label: "Slab 6", pts: rect(340, 115, 130, 55) },                          // E: wholly inside D's deduction, 40 px or more clear of its edges
];
// ---- plain arithmetic on the stored corners (axis-aligned rectangles) -------------------------------------------------------------------------------
const boxOf = (pts) => ({ x0: Math.min(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), x1: Math.max(...pts.map((p) => p[0])), y1: Math.max(...pts.map((p) => p[1])) });
const boxArea = (b) => (b.x1 - b.x0) * (b.y1 - b.y0);
const common = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));
const net = (s) => boxArea(s.outer) - s.holes.reduce((t, h) => t + boxArea(h), 0);
/** (A minus its holes) intersect (B minus its holes) by inclusion and exclusion; the holes of one area are disjoint and inside it. */
function sharedNet(a, b) {
  let area = common(a.outer, b.outer);
  for (const h of a.holes) area -= common(h, b.outer);
  for (const h of b.holes) area -= common(a.outer, h);
  for (const ha of a.holes) for (const hb of b.holes) area += common(ha, hb);
  return area;
}
const shareOf = (a, b) => sharedNet(a, b) / Math.min(net(a), net(b));

// ---- page helpers -------------------------------------------------------------------------------------------------------------------------------
const IMG = '.measure-document-preview[data-source-ready="true"] img.document-source-page';
/**
 * Where `locator` is and the part of the screen it can be seen in: the viewport narrowed by every scrolling ancestor, and by every sticky or fixed bar that lies
 * over the element's columns (the preview's own toolbar sticks to the top of the scrolling panel and its zoom bar to the bottom, so they cover the plan when the
 * panel is scrolled; a bar in the upper half of the visible area narrows it from above, one in the lower half from below).
 */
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
  return table.slice(1).filter((r) => r.length === head.length).map((r) => Object.fromEntries(r.map((c, k) => [head[k], c])));
};

async function journey(browser, vp, evidence, shot) {
  const errors = [], checks = [];
  const { context, page } = await boot(browser, vp, baseUrl, errors);
  const ok = (name, condition, detail = "") => { checks.push({ name, ok: Boolean(condition), detail: clean(detail) }); assert.ok(condition, name + (detail ? ": " + clean(detail) : "")); };
  const img = page.locator(IMG);
  const review = page.locator("section.takeoff-overlap-review");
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
  const stored = () => page.evaluate(async () => {
    const s = (await import("/src/studio/store.ts")).useStudio.getState();
    return (s.job.annotations ?? []).filter((a) => a.kind === "area").map((a) => ({ id: a.id, label: a.label, family: a.measurement?.entityType ?? null, points: a.points.map((p) => [p.x, p.y]), holes: (a.measurement?.holes ?? []).map((h) => h.map((p) => [p.x, p.y])) }));
  });
  const slabsRow = () => page.locator("table").filter({ hasText: "Slabs" }).first().locator("tbody tr").first();
  const summary = async () => {
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download summary CSV", exact: true }).click()]);
    const path = join(packageDir, red ? "runs-red" : "runs", vp.name, "summary.csv");
    mkdirSync(dirname(path), { recursive: true });
    await download.saveAs(path);
    // The app writes a byte order mark and a superscript two; the saved evidence copy is plain ASCII.
    const ascii = clean(readFileSync(path, "utf8").split(String.fromCharCode(0xfeff)).join("").split(String.fromCharCode(0xb2)).join("2"));
    writeFileSync(path, ascii);
    const row = csvOf(ascii).find((r) => r.Item === "Slabs" && r.Sheet === "all");
    return { Quantity: Number(row["Quantity (m or m2 or ea per Unit)"]), Measurements: Number(row.Measurements), Held: Number(row.OverlapHeldMeasurements), Excluded: Number(row.OverlapExcludedMeasurements) };
  };
  const pairLabels = () => review.locator("article.takeoff-overlap-pair p").evaluateAll((list) => list
    .map((p) => p.textContent.replace(/\s+/g, " "))
    .filter((text) => /cover each other/.test(text))
    .map((text) => { const m = text.match(/^(.+?) \([^)]*\) and (.+?) \([^)]*\)/); return m ? m[1] + " + " + m[2] : text; }));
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
    await page.getByPlaceholder("e.g. Boundary fence").fill("Slabs");
    await page.locator('select:has(option[value="area"])').first().selectOption("area");
    await page.getByRole("button", { name: "Add item", exact: true }).click(); await page.waitForTimeout(300);
    const snap = page.getByRole("button", { name: /^Snap ON/ });
    if (await snap.count()) await snap.first().click();

    // 2. Draw the six areas and the one deduction with the real pointer.
    for (const [index, area] of AREAS.entries()) {
      await page.getByRole("button", { name: /^Area/ }).first().click();
      await centerPlan();
      for (const [x, y] of area.pts) await tap(x, y);
      const pendingCorners = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().pending.length);
      console.log(`  [${vp.name}] ${area.label}: ${pendingCorners} corners pending`);
      ok(`${area.label}: the four corner taps were taken as corners`, pendingCorners === 4, String(pendingCorners));
      await page.getByRole("button", { name: "Finish trace", exact: true }).click(); await page.waitForTimeout(500);
      await page.getByLabel("Source area", { exact: true }).selectOption({ index: index + 1 }); await page.waitForTimeout(300);
      await page.getByLabel("Area name", { exact: true }).fill(area.label);
      await page.getByLabel("Measurement family").selectOption("room-area");
      await page.getByRole("button", { name: "Apply area basis", exact: true }).click(); await page.waitForTimeout(500);
      for (const hole of area.holes ?? []) {
        await page.getByRole("button", { name: "Add deduction (opening)", exact: true }).click();
        await centerPlan();
        for (const [x, y] of hole) await tap(x, y);
        await page.getByRole("button", { name: "Finish trace", exact: true }).click(); await page.waitForTimeout(500);
      }
    }
    const areas = await stored();
    ok("six areas are stored, all classified as room areas", areas.length === 6 && areas.every((a) => a.family === "room-area"), JSON.stringify(areas.map((a) => a.label + ":" + a.family)));
    ok("exactly one area carries a deduction, and it has four corners", areas.filter((a) => a.holes.length).length === 1 && areas.find((a) => a.label === "Slab 5").holes.length === 1 && areas.find((a) => a.label === "Slab 5").holes[0].length === 4);
    const selects = page.locator('select[aria-label^="Item for"]');
    for (let i = 0; i < await selects.count(); i++) {
      const option = await selects.nth(i).locator("option").evaluateAll((list) => list.map((o) => ({ value: o.value, text: o.textContent })).find((o) => o.text === "Slabs"));
      if (option) { await selects.nth(i).selectOption(option.value); await page.waitForTimeout(250); }
    }

    // 3. What the drawing really is, by plain arithmetic on the stored corners.
    const shapes = Object.fromEntries(areas.map((a) => [a.label, { outer: boxOf(a.points), holes: a.holes.map(boxOf) }]));
    const share = (x, y) => shareOf(shapes[x], shapes[y]);
    const shares = { "Slab 1 + Slab 2": share("Slab 1", "Slab 2"), "Slab 3 + Slab 4": share("Slab 3", "Slab 4"), "Slab 5 + Slab 6": share("Slab 5", "Slab 6") };
    evidence.stored = evidence.stored ?? {}; evidence.stored[vp.name] = { shares, areas: areas.map((a) => ({ label: a.label, bbox: boxOf(a.points), holes: a.holes.map(boxOf) })) };
    ok("pair B shares just over half (a 64 x 64 grid let this pair through)", shares["Slab 1 + Slab 2"] > HALF && shares["Slab 1 + Slab 2"] < 0.511, String(shares["Slab 1 + Slab 2"]));
    ok("pair C is two areas drawn mostly over each other", shares["Slab 3 + Slab 4"] > 0.55, String(shares["Slab 3 + Slab 4"]));
    ok("Slab 6 lies wholly in Slab 5's deduction: its outline is covered by Slab 5's outline, but nothing of it is on Slab 5", Math.abs(shares["Slab 5 + Slab 6"]) < 1e-9 && common(shapes["Slab 6"].outer, shapes["Slab 5"].outer) === boxArea(shapes["Slab 6"].outer), String(shares["Slab 5 + Slab 6"]));
    const labels = areas.map((a) => a.label).sort();
    const expectedPairs = [];
    for (let i = 0; i < labels.length; i++) for (let j = i + 1; j < labels.length; j++) if (shareOf(shapes[labels[i]], shapes[labels[j]]) >= HALF - TOLERANCE) expectedPairs.push(labels[i] + " + " + labels[j]);
    evidence.stored[vp.name].expectedPairs = expectedPairs;
    ok("by arithmetic exactly two pairs are possible duplicates: B and C", JSON.stringify(expectedPairs) === JSON.stringify(["Slab 1 + Slab 2", "Slab 3 + Slab 4"]), JSON.stringify(expectedPairs));

    // 4. What the app holds for review.
    await review.waitFor();
    const shownPairs = (await pairLabels()).map((p) => p.split(" + ").sort().join(" + ")).sort();
    ok("the review lists exactly those pairs", JSON.stringify(shownPairs) === JSON.stringify(expectedPairs), JSON.stringify(shownPairs));
    ok("the area drawn inside the deduction is not listed against the area that has it", !shownPairs.some((p) => /Slab 5|Slab 6/.test(p)), JSON.stringify(shownPairs));
    const reviewText = (await review.innerText()).replace(/\s+/g, " ");
    ok("the list says why a pair is held", /cover each other by at least half of the smaller one/.test(reviewText));
    const row = (await slabsRow().innerText()).replace(/\s+/g, " ").trim();
    ok("the item row says four measurements are held", /4 held pending overlap review/.test(row), row);
    const csv = await summary();
    const m2 = (label) => net(shapes[label]) * M_PER_PT * M_PER_PT;
    const counted = m2("Slab 5") + m2("Slab 6");
    ok("the summary counts only the two areas that are not held, the deduction taken out of Slab 5", Math.abs(csv.Quantity - counted) < counted * 0.02, `csv ${csv.Quantity} expected ${counted.toFixed(3)}`);
    ok("the summary reports four held and none excluded", csv.Held === 4 && csv.Excluded === 0, JSON.stringify(csv));
    await centerPlan();
    await shot(page, vp.name, "01-six-areas-drawn.png", "the six areas as drawn on the synthetic sheet");
    await review.evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "02-areas-held-for-review.png", "the Overlaps to review list: pairs B and C only");

    // 5. A reload keeps the same answer: it is recomputed from the saved drawing, not remembered.
    await page.reload(); await settle();
    await page.waitForFunction(async (expected) => (await import("/src/studio/store.ts")).useStudio.getState().activePlanBinary?.sha256 === expected, pdfSha, { timeout: 30000 });
    await page.getByRole("button", { name: "Takeoff", exact: true }).first().click();
    await img.waitFor(); await review.waitFor();
    const afterReload = (await pairLabels()).map((p) => p.split(" + ").sort().join(" + ")).sort();
    ok("after a reload the same two pairs are held", JSON.stringify(afterReload) === JSON.stringify(expectedPairs), JSON.stringify(afterReload));
    await review.evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "03-after-reload.png", "after a reload the same pairs are held");

    ok("no browser errors", errors.length === 0, errors.join(" | "));
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors });
    console.log(`[${vp.name}] ${checks.length} checks passed`);
    return null;
  } catch (error) {
    const failedAt = checks.at(-1)?.ok === false ? checks.at(-1).name : "a step before the next check";
    if (await review.count().catch(() => 0)) { await review.evaluate((el) => el.scrollIntoView({ block: "start" })).catch(() => {}); await page.waitForTimeout(300); }
    await shot(page, vp.name, red ? "red-state.png" : "failure.png", "the page at the check that failed").catch(() => {});
    const record = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, failedAt, failure: clean(error instanceof Error ? error.message : error) };
    evidence.runs.push(record);
    if (red) { console.log(`[${vp.name}] RED as expected, failed at: ${failedAt}`); return failedAt; }
    throw error;
  } finally {
    await context.close();
  }
}

const evidence = makeEvidence({ schema: "xray.t08.exact-overlap/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS, fixtures: { sheet: FIXTURE } });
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
  console.log((red ? "T-08 RED RUN " : "T-08 GREEN RUN ") + evidence.result);
}
