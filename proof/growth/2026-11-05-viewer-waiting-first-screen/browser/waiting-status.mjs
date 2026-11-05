// Visualise > Existing building visualisation: the wait shows it is alive (owner report 2026-11-05: a still screen with one 30 px logo in a far corner cannot be told from a frozen page).
// The trace answer is held back by 10.5 seconds on a synthetic plan (a network delay put in by this run; the engine is not slowed), so there is a real wait to look at. At desktop 1280x800 and tablet
// 834x1112, with motion on and with a system set to reduce motion, nothing scrolled, real clicks: the wait is inside the first screen and in the middle of its panel, the clock counts, the bar moves
// (and is still when motion is reduced), a note appears once it has gone on a while, and the wait goes away when the trace ends. The old corner logo is gone.
//   node waiting-status.mjs <base url> [--expect-red] [--tag=name]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { SYNTHETIC_PDF, boot, clean, finish, makeEvidence, openDrawing, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const red = process.argv.includes("--expect-red");
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const resultPath = join(import.meta.dirname, red ? `waiting-status-red${tag ? "-" + tag : ""}.json` : "waiting-status.json");
const DELAY_MS = 10500;
const evidence = makeEvidence({ schema: "xray.visualise.waiting-status/v1", baseUrl, mode: red ? "red" : "green", repoRoot,
  sourcePaths: ["src/studio/WaitingStatus.tsx", "src/studio/waitingStatus.ts", "src/studio/waitingStatus.css", "src/studio/LiveWireframeViewer.tsx"], fixtures: { synthetic: SYNTHETIC_PDF } });
const shot = shotWriter({ packageDir, evidence, red, redDir: tag ? `runs-red-${tag}` : "runs-red" });
const seconds = (text) => { const m = /Working for (?:(\d+) min )?(\d+) s/.exec(text ?? ""); return m ? Number(m[1] ?? 0) * 60 + Number(m[2]) : null; };

/** What the wait looks like right now: its words, where it is, how far its bar has slid, what the bar's animation is. */
const sample = (page) => page.evaluate(() => {
  const wait = document.querySelector('[data-testid="waiting-status"]'), panel = document.querySelector(".live-wireframe-empty");
  if (!wait || !panel) return null;
  const w = wait.getBoundingClientRect(), p = panel.getBoundingClientRect(), bar = wait.querySelector('[data-testid="waiting-bar"]'), slider = bar?.querySelector("span");
  const style = slider ? getComputedStyle(slider) : null, b = bar?.getBoundingClientRect(), s = slider?.getBoundingClientRect();
  return {
    clock: wait.querySelector('[data-testid="waiting-clock"]')?.textContent ?? null, note: wait.querySelector('[data-testid="waiting-note"]')?.textContent ?? null,
    inside: w.top >= 0 && w.bottom <= innerHeight && w.left >= 0 && w.right <= innerWidth, rect: [Math.round(w.left), Math.round(w.top), Math.round(w.width), Math.round(w.height)], window: [innerWidth, innerHeight],
    offCentre: Math.round(Math.abs((w.left + w.width / 2) - (p.left + p.width / 2))), panelWidth: Math.round(p.width),
    barName: bar?.getAttribute("aria-label") ?? null, barRole: bar?.getAttribute("role") ?? null, animation: style?.animationName ?? null, slideLeft: s && b ? Math.round((s.left - b.left) * 10) / 10 : null, slideShare: s && b ? Math.round((s.width / b.width) * 100) : null,
    cornerLogos: document.querySelectorAll(".live-wireframe-loading-mark").length, spinner: !!wait.querySelector("img.looplet-mark--spinning"),
  };
});

let browser = null, failure = null;
const table = [];
try {
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    for (const motion of ["motion", "reduced-motion"]) {
      const errors = [], run = { name: vp.name, viewport: vp, model: `synthetic printed-scale plan, trace held ${DELAY_MS / 1000} s, ${motion}`, steps: [] }; evidence.runs.push(run);
      const note = (id, text, pass = true) => { run.steps.push({ id: `${motion}-${id}`, pass, text }); if (!pass) throw Error(`${vp.name}: ${motion}: ${id}: ${text}`); };
      const { context, page } = await boot(browser, vp, baseUrl, errors);
      if (motion === "reduced-motion") await page.emulateMedia({ reducedMotion: "reduce" });
      await page.route("**/api/plan-trace", async (route) => { await new Promise((r) => setTimeout(r, DELAY_MS)); await route.continue(); });
      await openDrawing(page, "Synthetic-Printed-Scale-Plan.pdf", "application/pdf", readFileSync(join(repoRoot, SYNTHETIC_PDF)), 3500);
      await page.getByRole("button", { name: "Visualise", exact: true }).first().click();
      await page.getByRole("tab", { name: "Existing building visualisation" }).click().catch(() => {});
      await page.waitForSelector('[data-testid="waiting-status"], section.live-wireframe canvas', { timeout: 60000 });
      const early = await sample(page); note("the-wait-is-on-screen", early ? `clock reads "${early.clock}"` : "no wait on screen", Boolean(early));
      await page.waitForTimeout(1500);
      const a = await sample(page);
      await shot(page, vp.name, `wait-01-${motion}-first-seconds.png`, `${motion}: the wait a second or two in, nothing scrolled`);
      await page.waitForTimeout(1200);
      const b = await sample(page);
      await page.waitForTimeout(400);
      const c = await sample(page);
      note("the-wait-is-inside-the-first-screen", `rect ${a.rect.join(",")} in a window of ${a.window.join("x")}`, a.inside);
      note("the-wait-sits-in-the-middle-of-its-panel", `${a.offCentre} px from the panel's centre line (panel ${a.panelWidth} px wide)`, a.offCentre <= a.panelWidth * 0.1);
      note("the-old-corner-logo-is-gone", `${a.cornerLogos} corner logo(s); the new spinner is in the wait: ${a.spinner}`, a.cornerLogos === 0 && a.spinner);
      const sa = seconds(a.clock), sb = seconds(b.clock);
      note("the-clock-counts", `"${a.clock}" then "${b.clock}"`, sa !== null && sb !== null && sb - sa >= 1);
      note("the-bar-has-a-name-and-the-role-of-a-progress-bar", `role ${a.barRole}, name "${a.barName}"`, a.barRole === "progressbar" && Boolean(a.barName));
      if (motion === "motion") {
        const slid = new Set([a.slideLeft, b.slideLeft, c.slideLeft]).size;
        note("the-bar-moves", `animation ${a.animation}; the slider sat at ${a.slideLeft}, ${b.slideLeft}, ${c.slideLeft} px`, a.animation !== "none" && slid >= 2);
      } else {
        note("the-bar-is-still-and-says-so-by-being-full-width-and-pale", `animation ${a.animation}; the slider fills ${a.slideShare}% of the bar`, a.animation === "none" && a.slideShare >= 95);
      }
      note("there-is-no-note-in-the-first-seconds", `note: ${a.note ?? "none"}`, a.note === null);
      await page.waitForFunction(() => /Still working/.test(document.querySelector('[data-testid="waiting-note"]')?.textContent ?? ""), null, { timeout: 15000 }).catch(() => {});
      const late = await sample(page);
      await shot(page, vp.name, `wait-02-${motion}-still-working.png`, `${motion}: the same wait after eight seconds, with its note`);
      note("a-note-appears-once-it-runs-long", `clock "${late?.clock}", note: ${late?.note ?? "none"}`, Boolean(late?.note) && /Still working/.test(late.note) && seconds(late.clock) >= 8);
      await page.waitForFunction(() => { const s = document.querySelector("section.live-wireframe"); return s && s.getAttribute("data-live-status") !== "running"; }, null, { timeout: 120000 });
      await page.waitForSelector("section.live-wireframe canvas", { timeout: 60000 }); await page.waitForTimeout(1500);
      const gone = await page.locator('[data-testid="waiting-status"]').count();
      note("the-wait-goes-away-when-the-trace-ends", `${gone} wait element(s) left; the model canvas is there`, gone === 0);
      table.push({ viewport: vp.name, motion, first: a.clock, then: b.clock, late: late?.clock, note: late?.note?.slice(0, 40) ?? null });
      await context.close();
      if (errors.length) throw Error(`${vp.name}: ${motion}: browser errors: ${errors.slice(0, 3).join(" | ")}`);
      evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    }
  }
} catch (error) { failure = error; }
finally { await browser?.close(); }
console.log(table.map((r) => `${r.viewport.padEnd(17)} ${r.motion.padEnd(14)} clock "${r.first}" -> "${r.then}" -> "${r.late}"  note: ${r.note}`).join("\n"));
evidence.table = table;
finish(evidence, resultPath, failure);
if (red) { console.log(failure ? `Waiting-status red run failed as expected: ${evidence.failure}` : "Waiting-status red run PASSED: the build under test is not the broken one"); process.exitCode = failure ? 0 : 1; }
else if (failure) { console.error(evidence.failure); process.exitCode = 1; } else console.log(`Waiting-status PASS: ${evidence.walks.length} walks, ${evidence.walks.reduce((n, r) => n + r.steps.length, 0)} checks, ${evidence.screenshots.length} captures`);
