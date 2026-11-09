// U-05: keyboard point placement on the Measure plan. Headless Chromium, desktop 1280x800 and tablet 834x1112, fresh profile.
// Setup (pointer allowed): open the synthetic plan (fixture/u05-synthetic-4m-plan.pdf: a 400 pt line labelled 4000) and go to Measure.
// Under test, keyboard only (Tab, Shift+Tab, typing, arrows, Enter, Space, Escape, letter shortcuts): type the known distance 4 m,
// choose Pick two points, Tab to the plan, steer the cross-hair onto each end of the dimension with arrow keys (reading the
// announced position the way a screen-reader user would), place both calibration points with Enter, select the evidence and lock
// the scale, then press L, place the two ends of the same line with Enter and finish with Enter: the run measures 4.00 m.
// Escape removes the cross-hair and cancels a point in progress.
//   node u05-keyboard-points.mjs <base url> [--expect-red] [--tag=name]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8125/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `u05-red${tag ? "-" + tag : ""}.json` : "u05.json");
const fixture = "proof/growth/2026-10-29-u05-keyboard-points/fixture/u05-synthetic-4m-plan.pdf";
const evidence = makeEvidence({ schema: "xray.u05.keyboard-points/v1", baseUrl, mode: red ? "red" : "green", repoRoot, fixtures: { pdf: fixture },
  sourcePaths: ["src/studio/IsoCanvas.tsx", "src/studio/canvasKeyboard.ts", "src/studio/canvasKeyboard.css"] });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
// The dimension line in drawing coordinates (PDF points, origin top left): (221, 295) to (621, 295).
const LEFT = { x: 221, y: 295 }, RIGHT = { x: 621, y: 295 };

const active = (page) => page.evaluate(() => { const e = document.activeElement; return e ? { tag: e.tagName, label: e.getAttribute("aria-label") ?? "", text: (e.textContent ?? "").trim().slice(0, 60), type: e.getAttribute("type") ?? "", name: e.closest("label")?.textContent?.trim().slice(0, 40) ?? "" } : null; });
/** Tab (or Shift+Tab) until the focused element matches; returns how many presses it took. */
async function tabTo(page, matches, { back = false, max = 160 } = {}) {
  for (let i = 1; i <= max; i++) { await page.keyboard.press(back ? "Shift+Tab" : "Tab"); const a = await active(page); if (a && matches(a)) return i; }
  throw Error(`focus never reached the target after ${max} ${back ? "Shift+Tab" : "Tab"} presses`);
}
const announcement = (page) => page.locator("[data-keyboard-announcement]").innerText();
const position = async (page) => { const m = /Cross-hair at (-?[\d.]+), (-?[\d.]+) on the drawing/.exec(await announcement(page)); return m ? { x: Number(m[1]), y: Number(m[2]) } : null; };
/** Steer the cross-hair onto a drawing point with arrow keys only, reading the announced position after each burst. */
async function steer(page, target, keys) {
  await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowLeft"); await page.waitForTimeout(150);
  let here = await position(page); if (!here) throw Error("no announced position");
  // Units per pixel, measured from one large step.
  await page.keyboard.press("Shift+ArrowRight"); await page.waitForTimeout(150);
  const after = await position(page); const unitsPerPx = (after.x - here.x) / 40; here = after;
  for (let round = 0; round < 6; round++) {
    const dx = (target.x - here.x) / unitsPerPx, dy = (target.y - here.y) / unitsPerPx;
    if (Math.abs(dx) < 3 && Math.abs(dy) < 3) break;
    for (const [d, pos, neg] of [[dx, "ArrowRight", "ArrowLeft"], [dy, "ArrowDown", "ArrowUp"]]) {
      let px = Math.round(d); const key = px > 0 ? pos : neg; px = Math.abs(px);
      for (let i = 0; i < Math.floor(px / 40); i++) { await page.keyboard.press(`Shift+${key}`); keys.count++; }
      for (let i = 0; i < Math.floor((px % 40) / 4); i++) { await page.keyboard.press(key); keys.count++; }
      for (let i = 0; i < px % 4; i++) { await page.keyboard.press(`Alt+${key}`); keys.count++; }
    }
    await page.waitForTimeout(200); here = await position(page);
  }
  return here;
}
const runs = (page) => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState();
  return { runs: s.job.runs.map((r) => ({ lengthM: r.lengthM, points: r.points })), pending: s.pending.length, tool: s.tool, locked: Boolean(s.currentCalibration?.locked), metresPerUnit: s.currentCalibration?.metresPerUnit ?? null }; });

let browser = null, failure = null;
const failures = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const errors = [], run = { name: vp.name, viewport: vp, steps: [], keyPresses: {} }; evidence.runs.push(run);
    let context = null, page = null;
    const note = (id, text, pass = true) => { run.steps.push({ id, pass, text: clean(text) }); if (!pass) throw Error(`${vp.name}: ${id}: ${clean(text)}`); };
    try {
      const booted = await boot(browser, vp, baseUrl, errors); context = booted.context; page = booted.page;
      const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
      await chooser.setFiles({ name: "u05-synthetic-4m-plan.pdf", mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, fixture)) });
      await page.waitForTimeout(5000);
      await page.keyboard.press("3"); await page.waitForTimeout(2000);
      note("setup-measure-open", clean(await page.locator("h2#calibration-heading").innerText()));
      await page.evaluate(() => document.activeElement && document.activeElement.blur && document.activeElement.blur());

      // Keyboard only from here.
      const keys = { count: 0 };
      run.keyPresses.toDistance = await tabTo(page, (a) => a.tag === "INPUT" && a.name.startsWith("Known distance"));
      await page.keyboard.type("4"); await page.waitForTimeout(200);
      run.keyPresses.toPick = await tabTo(page, (a) => a.tag === "BUTTON" && a.text === "Pick two points");
      await page.keyboard.press("Enter"); await page.waitForTimeout(500);
      run.keyPresses.toCanvas = await tabTo(page, (a) => a.tag === "CANVAS", { back: true });
      note("the-plan-takes-focus-and-says-how-to-use-it", JSON.stringify(await active(page)) + " | " + await page.evaluate(() => document.getElementById(document.activeElement.getAttribute("aria-describedby"))?.textContent ?? ""),
        (await active(page)).label === "Select calibration points on plan");
      let at = await steer(page, LEFT, keys);
      const nearLeft = clean(await announcement(page));
      note("the-cross-hair-is-announced-and-snaps-to-the-line-end", nearLeft, /snapped to a line end/.test(nearLeft) && Math.abs(at.x - LEFT.x) < 1 && Math.abs(at.y - LEFT.y) < 1);
      await shot(page, vp.name, "01-cross-hair-on-left-end.png", "calibration: the keyboard cross-hair on the left end of the 4000 line, with the announcement");
      await page.keyboard.press("Enter"); await page.waitForTimeout(400);
      const placed1 = clean(await announcement(page));
      note("enter-places-calibration-point-1-at-the-snapped-end", placed1, placed1.startsWith("Calibration point 1 of 2 placed. Cross-hair at 221.0, 295.0 on the drawing."));
      at = await steer(page, RIGHT, keys);
      await page.keyboard.press("Enter"); await page.waitForTimeout(800);
      const candidate = await page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const c = useStudio.getState().currentCalibration; return { candidates: c?.candidates?.length ?? 0, capture: Boolean(useStudio.getState().calibrationCapture) }; });
      const placed2 = clean(await announcement(page));
      note("point-2-is-announced-as-placed", placed2, placed2.startsWith("Calibration point 2 of 2 placed."));
      note("enter-places-calibration-point-2-and-records-evidence", JSON.stringify(candidate), candidate.candidates >= 1 && !candidate.capture);
      run.keyPresses.toEvidence = await tabTo(page, (a) => a.tag === "INPUT" && a.type === "radio");
      await page.keyboard.press("Space"); await page.waitForTimeout(300);
      run.keyPresses.toLock = await tabTo(page, (a) => a.tag === "BUTTON" && a.text === "Lock scale");
      await page.keyboard.press("Enter"); await page.waitForTimeout(800);
      let state = await runs(page);
      note("the-scale-is-locked-from-keyboard-points", JSON.stringify(state), state.locked && Math.abs(state.metresPerUnit - 0.01) < 1e-9);
      await shot(page, vp.name, "02-scale-locked.png", "the scale locked from the two keyboard-placed points: 1 unit = 0.01 m");

      run.keyPresses.backToCanvas = await tabTo(page, (a) => a.tag === "CANVAS", { back: true });
      await page.keyboard.press("l"); await page.waitForTimeout(400);
      at = await steer(page, LEFT, keys);
      await page.keyboard.press("Enter"); await page.waitForTimeout(400);
      at = await steer(page, RIGHT, keys);
      const toEnd = clean(await announcement(page));
      note("the-distance-from-the-last-point-is-announced-in-metres", toEnd, /4\.00 m from the last point/.test(toEnd));
      await shot(page, vp.name, "03-measuring-4m.png", "measuring: the first point placed, the cross-hair on the right end, 4.00 m from the last point");
      await page.keyboard.press("Enter"); await page.waitForTimeout(400);
      await page.keyboard.press("Enter"); await page.waitForTimeout(900);
      state = await runs(page);
      note("enter-twice-finishes-a-4-00-m-run", JSON.stringify(state.runs), state.runs.length === 1 && Math.abs(state.runs[0].lengthM - 4) < 1e-9 && state.pending === 0);
      const done = clean(await announcement(page));
      note("finishing-is-announced", done, done.startsWith("No points in progress: the shape is finished."));
      const listed = clean(await page.locator("body").innerText());
      note("the-takeoff-lists-the-run-at-4-00-m", (listed.match(/4\.00 m/g) ?? []).length + " mentions of 4.00 m", /4\.00 m/.test(listed));
      await shot(page, vp.name, "04-run-measured.png", "the measured run at 4.00 m after finishing with Enter");

      // Escape cancels: start a point, then Escape removes the cross-hair and the point in progress.
      await page.keyboard.press("l"); await page.waitForTimeout(300);
      await steer(page, { x: 421, y: 225 }, keys);
      await page.keyboard.press("Enter"); await page.waitForTimeout(300);
      const before = (await runs(page)).pending;
      await page.keyboard.press("ArrowDown"); await page.keyboard.press("Escape"); await page.waitForTimeout(400);
      state = await runs(page);
      note("escape-removes-the-cross-hair-and-cancels", `pending ${before} -> ${state.pending} | cross-hair ${await page.locator("canvas[data-keyboard-cursor]").count()} | runs ${state.runs.length}`,
        before === 1 && state.pending === 0 && (await page.locator("canvas[data-keyboard-cursor]").count()) === 0 && state.runs.length === 1);
      run.keyPresses.arrows = keys.count;
      await context.close();
      const real = errors.filter((e) => !/pricing-research|Failed to load resource/.test(e));
      if (real.length) throw Error(`${vp.name}: browser errors: ${real.slice(0, 3).join(" | ")}`);
    } catch (error) {
      run.failure = clean(error instanceof Error ? error.message : error); failures.push(run.failure);
      if (page) await shot(page, vp.name, "99-state-at-the-failing-check.png", "the page at the check that failed").catch(() => {});
      await context?.close().catch(() => {});
    }
  }
  if (failures.length) throw Error(failures.map((m) => m.slice(0, 600)).join(" || "));
} catch (error) { failure = error; }
finally { await browser?.close(); }
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `U-05 red run failed as expected: ${evidence.failure}` : "U-05 red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; }
else console.log(`U-05 PASS: ${evidence.runs.length} runs, ${evidence.walks.reduce((a, r) => a + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
