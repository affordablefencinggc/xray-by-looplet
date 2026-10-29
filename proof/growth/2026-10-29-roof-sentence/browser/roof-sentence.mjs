// Roof sentence, browser journey: the area editor says "Unknown slope permits a projected footprint only. The true roof surface remains unverified." only while a roof plane has no pitch evidence.
// A person draws two roof planes on a synthetic sheet with the real pointer (every corner), classifies both as roof planes, and gives only the first a pitch, a rise direction and a reference, with the
// box ticked. The check reads the sentence on the screen at each step and the "True roof surface" figure beside it:
//   - both planes, classified and not yet applied: the sentence is shown (nothing is known about their slope)
//   - the first plane with its fields filled in and not yet applied: still shown (until Apply the surface is unverified)
//   - the first plane after Apply: the sentence is gone and the true roof surface is a figure
//   - the second plane after Apply with no pitch: the sentence is shown and the surface reads Unverified
//   - the first plane with its three fields cleared and applied again: the sentence is back and the surface reads Unverified
// Headless Chromium at desktop 1280x800 and tablet 834x1112; taps, typing and the tick are real pointer and keyboard events.
//
//   node roof-sentence.mjs [http://127.0.0.1:8127/]               green run: every check must hold
//   node roof-sentence.mjs [http://127.0.0.1:8127/] --expect-red  against the previous SourceAreaEditor.tsx: every viewport must fail a check
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, sha, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { BAR_M, BAR_PT, BAR_Y, PAGE } from "../../2026-10-22-t08-area-duplicates/fixture/geometry.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "roof-sentence.red.json" : "roof-sentence.json");
const FIXTURE = "proof/growth/2026-10-22-t08-area-duplicates/fixture/Synthetic-T08-Room.pdf";
const pdf = readFileSync(join(repoRoot, FIXTURE)), pdfSha = sha(pdf);
const SOURCE_PATHS = ["src/studio/SourceAreaEditor.tsx", "src/studio/sourceAreaMeasurement.ts"];
const PITCH = 22.5, AZIMUTH = 90, REFERENCE = "Roof plan note 3";
const SENTENCE = "Unknown slope permits a projected footprint only. The true roof surface remains unverified.";

// Every corner is an INTEGER number of screen pixels from the image's own top-left corner. A tap within 12 px of an existing corner or edge selects that geometry instead of adding a corner, so the
// shapes are well apart. The plan's floating controls cover its lowest 55 px and its top-right corner, so everything stays above 245 px and left of 500.
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const AREAS = [
  { label: "Roof 22.5", pts: rect(10, 135, 140, 50) },
  { label: "Roof no pitch", pts: rect(260, 45, 200, 100) },
];
/** What a person would read in the editor: the number in "20.12 m2" (the app writes a superscript two). */
const figure = (text) => Number(String(text).replace(/[^0-9.]/g, ""));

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
  const onPlan = (x, y) => img.evaluate((el, [px, py]) => { const hit = document.elementFromPoint(px, py); const viewport = el.closest(".document-preview-viewport"); return Boolean(hit && viewport && viewport.contains(hit) && hit.tagName !== "BUTTON" && !hit.closest("button")); }, [x, y]);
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
  const editor = page.getByTestId("source-area-editor");
  const resultList = page.locator('dl[data-testid="source-area-result"]');
  /** What the area editor shows for the area that is open: the sentence (how many times), the labelled figures and the status line. */
  const readout = async () => ({
    sentences: await editor.getByText(SENTENCE, { exact: true }).count(),
    rows: await resultList.evaluate((dl) => Object.fromEntries([...dl.querySelectorAll(":scope > div")].map((d) => [d.querySelector("dt").textContent.trim(), d.querySelector("dd").textContent.trim()]))),
  });
  const openAreaEditor = async (index) => { await page.getByLabel("Source area", { exact: true }).selectOption({ index: index + 1 }); await page.waitForTimeout(400); };
  const applyButton = page.getByRole("button", { name: "Apply area basis", exact: true });
  const apply = async () => { await applyButton.click(); await page.waitForTimeout(600); };
  const fillSlope = async () => {
    await page.getByLabel("Roof pitch degrees").fill(String(PITCH));
    await page.getByLabel("Roof rise direction degrees").fill(String(AZIMUTH));
    await page.getByLabel("Roof slope source reference").fill(REFERENCE);
    await page.getByRole("checkbox", { name: /I checked the pitch and rise direction/ }).check();
  };

  try {
    // 1. Open the synthetic sheet and take a scale from its bar (the editor is locked until a scale is).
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
    const snap = page.getByRole("button", { name: /^Snap ON/ });
    if (await snap.count()) await snap.first().click();

    // 2. Draw the two roof planes with the real pointer and classify both as roof planes, without applying anything yet.
    for (const [index, area] of AREAS.entries()) {
      await page.getByRole("button", { name: /^Area/ }).first().click();
      await centerPlan();
      for (const [x, y] of area.pts) await tap(x, y);
      const pendingCorners = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().pending.length);
      ok(`${area.label}: the four corner taps were taken as corners`, pendingCorners === 4, String(pendingCorners));
      await page.getByRole("button", { name: "Finish trace", exact: true }).click(); await page.waitForTimeout(500);
      await openAreaEditor(index);
      await page.getByLabel("Area name", { exact: true }).fill(area.label);
      await page.getByLabel("Measurement family").selectOption("roof-plane");
      if (index === 0) await apply(); // a classification with no slope: the plane now exists as a roof plane with unknown slope
    }
    ok("two areas are stored", (await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.annotations.filter((a) => a.kind === "area").length)) === 2);

    // 3. The second plane is open and has been classified, not applied: nothing is known about its slope, so the sentence is shown.
    let r = await readout();
    ok("a roof plane that is classified and not applied shows the sentence once", r.sentences === 1, JSON.stringify(r));

    // 4. The first plane: its fields filled in but not applied. Until Apply the surface is still unverified, so the sentence stays.
    await openAreaEditor(0);
    await page.getByLabel("Measurement family").selectOption("roof-plane");
    await fillSlope();
    r = await readout();
    ok("the first plane with its fields filled in and not applied still shows the sentence, and its true roof surface is unverified", r.sentences === 1 && r.rows["True roof surface"] === "Unverified", JSON.stringify(r));

    // 5. Apply: the plane now has pitch evidence. The true roof surface is a figure and the sentence that called it unverified is gone.
    await apply();
    r = await readout();
    const plan = figure(r.rows["Projected net area"]), surface = figure(r.rows["True roof surface"]);
    ok("after Apply the first plane's true roof surface is a figure larger than its plan area, in the ratio of one over the cosine of the pitch", plan > 0 && Math.abs(surface / plan - 1 / Math.cos((PITCH * Math.PI) / 180)) < 0.01, JSON.stringify(r));
    ok("and the sentence that says the surface is unverified is not shown", r.sentences === 0, JSON.stringify(r));
    await showClear(applyButton);
    await shot(page, vp.name, "01-roof-with-pitch-no-sentence.png", "the area editor for the roof plane with pitch evidence: the pitch, rise direction, reference and ticked box, the Apply button, and the true roof surface figure; the sentence that called the surface unverified is no longer there");

    // 6. The plane without pitch evidence, applied as it is: the sentence is shown and the surface is unverified.
    await openAreaEditor(1);
    await page.getByLabel("Measurement family").selectOption("roof-plane"); // the unsaved choice of step 2 does not survive opening another area
    await apply();
    r = await readout();
    ok("the second plane, applied with no pitch, shows the sentence once and its true roof surface is unverified", r.sentences === 1 && r.rows["True roof surface"] === "Unverified", JSON.stringify(r));
    await showClear(applyButton);
    await shot(page, vp.name, "02-roof-without-pitch-sentence.png", "the area editor for the roof plane without pitch evidence: empty pitch, rise direction and reference, the sentence that the true roof surface remains unverified, and the figure reading Unverified");

    // 7. Taking the evidence away brings the sentence back: the first plane with its three fields cleared and applied again.
    await openAreaEditor(0);
    await page.getByLabel("Roof pitch degrees").fill("");
    await page.getByLabel("Roof rise direction degrees").fill("");
    await page.getByLabel("Roof slope source reference").fill("");
    await apply();
    r = await readout();
    ok("the first plane with its evidence cleared and applied again shows the sentence once and its surface is unverified", r.sentences === 1 && r.rows["True roof surface"] === "Unverified", JSON.stringify(r));

    ok("no browser errors", errors.length === 0, errors.join(" | "));
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors });
    console.log(`[${vp.name}] ${checks.length} checks passed`);
    return null;
  } catch (error) {
    const failedAt = checks.at(-1)?.ok === false ? checks.at(-1).name : "a step before the next check";
    await showClear(applyButton).catch(() => {});
    await shot(page, vp.name, red ? "red-state.png" : "failure.png", "the page at the check that failed").catch(() => {});
    const record = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks, browserErrors: errors, failedAt, failure: clean(error instanceof Error ? error.message : error) };
    evidence.runs.push(record);
    if (red) { console.log(`[${vp.name}] RED as expected, failed at: ${failedAt}`); return failedAt; }
    throw error;
  } finally {
    await context.close();
  }
}

const evidence = makeEvidence({ schema: "xray.t05.roof-sentence/v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS, fixtures: { sheet: FIXTURE } });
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
  console.log((red ? "ROOF SENTENCE RED RUN " : "ROOF SENTENCE GREEN RUN ") + evidence.result);
}
