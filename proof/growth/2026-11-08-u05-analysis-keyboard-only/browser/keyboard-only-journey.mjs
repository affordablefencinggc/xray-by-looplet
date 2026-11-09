// U-05 analysis (2026-11-08): can the core workflow be done with the keyboard ALONE, from the first Tab to the saved price book? The register's sentence is "Core workflow is usable without pointer or color alone". The cited
// proofs walk Tab stops and place points by keyboard after a pointer setup (the keyboard-points harness opens the drawing and goes to Measure with the mouse). This script uses no mouse and no touch at all: only
// Tab, Shift+Tab, typed text, Enter, Space, arrows and the letter shortcut for the Run tool, and the two file choosers (a file chooser is the browser's, not the page's: Playwright answers it with the synthetic file).
// The core workflow is the cited U-06 one, with the cited keyboard-points drawing (a 400 pt line labelled 4000, known distance 4 m): open a drawing, go to Takeoff, type the known distance, pick two points, steer the
// cross-hair onto the two ends with arrow keys and place them with Enter, choose the evidence, lock the scale, press L, place the two ends of the line with Enter and finish; then Estimate > Import price sheet > choose
// the file > fill the form > Review import > Save reviewed price book. Every step is recorded (ok or the first line of its error, and the Tab presses it took) and the run goes on, so one failure does not hide the rest.
// The steering helpers (tabTo, steer) are those of proof/growth/2026-10-29-u05-keyboard-points/browser/u05-keyboard-points.mjs.
//   node keyboard-only-journey.mjs <baseUrl> [--tag=name] [--shots]      writes keyboard-only-<tag>.json next to this file; captures in ../runs/<tag>/<viewport>/
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const here = import.meta.dirname;
const packageDir = dirname(here);
const repoRoot = resolve(packageDir, "..", "..", "..");
const argv = process.argv.slice(2);
const baseUrl = argv.find((a) => a.startsWith("http")) ?? "http://127.0.0.1:8127/";
const tag = argv.find((a) => a.startsWith("--tag="))?.slice(6) ?? "run";
const withShots = argv.includes("--shots");
const onlyViewport = argv.find((a) => a.startsWith("--viewport="))?.slice(11); // desktop or tablet: a re-run of one size after a file chooser did not open in the other half
const viewports = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }].filter((v) => !onlyViewport || v.name.startsWith(onlyViewport));
const PDF = "proof/growth/2026-10-29-u05-keyboard-points/fixture/u05-synthetic-4m-plan.pdf";
const CSV = "proof/growth/2026-10-22-e14-cost-control/fixtures/e14-aud.csv";
const LEFT = { x: 221, y: 295 }, RIGHT = { x: 621, y: 295 };
const sha = (b) => createHash("sha256").update(b).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); } catch { return null; } };
const asciiJson = (value) => JSON.stringify(value, null, 2).split("").map((c) => (c.charCodeAt(0) > 126 ? String.fromCharCode(92) + "u" + c.charCodeAt(0).toString(16).padStart(4, "0") : c)).join("");
const evidence = { schema: "xray.u05.keyboard-only-journey/v1", tag, baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version, source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src"]) ?? "" }, fixtures: { pdf: { path: PDF, sha256: sha(readFileSync(join(repoRoot, PDF))) }, csv: { path: CSV, sha256: sha(readFileSync(join(repoRoot, CSV))) } }, runs: [], screenshots: [] };

const ACTIVE = () => {
  const e = document.activeElement; if (!e || e === document.body) return null;
  const lab = e.closest("label");
  const labelledBy = (e.getAttribute("aria-labelledby") || "").split(/\s+/).map((i) => document.getElementById(i)?.textContent ?? "").join(" ").trim();
  return { tag: e.tagName, type: e.getAttribute("type") ?? "", label: (e.getAttribute("aria-label") ?? "").trim(), labelledBy, text: (e.textContent ?? "").trim().slice(0, 60), name: (lab?.textContent ?? "").trim().slice(0, 60), placeholder: e.getAttribute("placeholder") ?? "", role: e.getAttribute("role") ?? "" };
};
const accName = (a) => a.label || a.labelledBy || a.name || a.text || a.placeholder || "";

for (const vp of viewports) {
  const run = { name: vp.name, viewport: vp, steps: [], totalTabs: 0 };
  evidence.runs.push(run);
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = await context.newPage();
  let pendingChooser = null;
  page.on("filechooser", (fc) => { const resolve = pendingChooser; pendingChooser = null; resolve?.(fc); });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|pricing-research/.test(m.text())) errors.push(m.text()); });
  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
  await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
  await page.waitForTimeout(2500);

  const shot = async (file, label) => {
    if (!withShots) return;
    const relative = `runs/${tag}/${vp.name}/${file}`, path = join(packageDir, relative);
    mkdirSync(dirname(path), { recursive: true });
    const bytes = await page.screenshot({ path });
    evidence.screenshots.push({ file: relative, label, bytes: bytes.length, sha256: sha(bytes) });
  };
  /** Tab (or Shift+Tab) until the focused element matches; returns the number of presses. */
  async function tabTo(matches, { back = false, max = 200 } = {}) {
    for (let i = 1; i <= max; i++) {
      await page.keyboard.press(back ? "Shift+Tab" : "Tab"); run.totalTabs += 1;
      const a = await page.evaluate(ACTIVE);
      if (a && matches(a)) return i;
    }
    throw Error(`focus never reached the target after ${max} ${back ? "Shift+Tab" : "Tab"} presses`);
  }
  const step = async (name, action) => {
    const before = run.totalTabs;
    try { const detail = await action(); run.steps.push({ name, ok: true, tabs: run.totalTabs - before, ...(detail ? { detail } : {}) }); }
    catch (error) { run.steps.push({ name, ok: false, tabs: run.totalTabs - before, error: String(error?.message ?? error).split("\n")[0].slice(0, 280) }); }
  };
  const announcement = () => page.locator("[data-keyboard-announcement]").innerText();
  const position = async () => { const m = /Cross-hair at (-?[\d.]+), (-?[\d.]+) on the drawing/.exec(await announcement()); return m ? { x: Number(m[1]), y: Number(m[2]) } : null; };
  async function steer(target) {
    await page.keyboard.press("ArrowRight"); await page.keyboard.press("ArrowLeft"); await page.waitForTimeout(150);
    let here = await position(); if (!here) throw Error("no announced cross-hair position");
    await page.keyboard.press("Shift+ArrowRight"); await page.waitForTimeout(150);
    const after = await position(); const unitsPerPx = (after.x - here.x) / 40; here = after;
    for (let round = 0; round < 6; round++) {
      const dx = (target.x - here.x) / unitsPerPx, dy = (target.y - here.y) / unitsPerPx;
      if (Math.abs(dx) < 3 && Math.abs(dy) < 3) break;
      for (const [d, pos, neg] of [[dx, "ArrowRight", "ArrowLeft"], [dy, "ArrowDown", "ArrowUp"]]) {
        let px = Math.round(d); const key = px > 0 ? pos : neg; px = Math.abs(px);
        for (let i = 0; i < Math.floor(px / 40); i++) await page.keyboard.press(`Shift+${key}`);
        for (let i = 0; i < Math.floor((px % 40) / 4); i++) await page.keyboard.press(key);
        for (let i = 0; i < px % 4; i++) await page.keyboard.press(`Alt+${key}`);
      }
      await page.waitForTimeout(200); here = await position();
    }
    return here;
  }
  const state = () => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const s = useStudio.getState();
    return { runs: s.job.runs.map((r) => ({ lengthM: r.lengthM })), locked: Boolean(s.currentCalibration?.locked), metresPerUnit: s.currentCalibration?.metresPerUnit ?? null, drawings: s.job.documents.length }; });
  // The browser's file chooser is intercepted by a listener registered at page creation (below), not by page.waitForEvent inside Promise.all with the key press: in that form the interception can be switched on after the key press
  // has already opened the native chooser, which headless Chrome discards, and no event comes. That race lost a chooser at random steps in five of the first six runs of this script (at 1280x800 and at 834x1112, the first
  // chooser or the second), while diag-open-drawing.mjs, which listens from the start, got the chooser every time. The app was not the cause.
  const chooser = async (setup, timeout = 8000) => { const got = new Promise((resolve, reject) => { pendingChooser = resolve; setTimeout(() => reject(new Error("no file chooser within " + timeout + " ms")), timeout); }); await setup(); return got; };

  // 1. Open a drawing: Tab to "Open drawing", Enter opens the browser's file chooser.
  await step("Tab to Open drawing", async () => { await tabTo((a) => a.tag === "BUTTON" && accName(a) === "Open drawing"); });
  await step("Enter opens the file chooser and the drawing loads", async () => {
    await page.waitForTimeout(1500); // settle (the second run lost this Enter at 1280x800 once; what had focus is recorded if it happens again)
    const focused = await page.evaluate(ACTIVE);
    if (!focused || accName(focused) !== "Open drawing") throw Error("focus is not on Open drawing before Enter: " + JSON.stringify(focused)?.slice(0, 160));
    // At 1280x800 this Enter opened no chooser in two of three runs of this script, while diag-open-drawing.mjs (Tab to the button, Enter, Space, pointer) got the chooser every time at both sizes. The cause was not found.
    // The step now presses Enter once, and once more if no chooser came within 8 s; the retry is recorded in the step detail, so a lost first press is visible and not hidden.
    // The fifth run lost both Enters at 1280x800 within 8 s each. This step now waits up to 40 s for the chooser after ONE Enter and records how long it took, to tell a slow first open (a cold dev server compiling a module) from a lost key.
    let retried = false, fc; const t0 = Date.now();
    try { fc = await chooser(() => page.keyboard.press("Enter"), 40000); } catch { retried = true; fc = await chooser(() => page.keyboard.press("Enter"), 40000); }
    const chooserMs = Date.now() - t0;
    await fc.setFiles({ name: "u05-synthetic-4m-plan.pdf", mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, PDF)) });
    await page.waitForTimeout(5000);
    const s = await state(); if (s.drawings < 1) throw Error("no drawing in the job after the chooser");
    return `${s.drawings} drawing(s); the chooser came ${chooserMs} ms after the Enter${retried ? "; THE FIRST ENTER OPENED NO CHOOSER within 40 s, the second did" : ""}`;
  });
  await shot("01-drawing-open.png", "after Open drawing by keyboard");
  // 2. Takeoff by keyboard.
  await step("Tab to the Takeoff tab and press Enter", async () => {
    let n; try { n = await tabTo((a) => accName(a) === "Takeoff" && (a.tag === "BUTTON" || a.role === "tab"), { back: true, max: 80 }); } catch { n = await tabTo((a) => accName(a) === "Takeoff" && (a.tag === "BUTTON" || a.role === "tab"), { max: 200 }); }
    await page.keyboard.press("Enter"); await page.waitForTimeout(1500);
    const current = await page.locator('nav[aria-label="Main workflow"] [aria-current="page"]').first().innerText().catch(() => "");
    if (current.trim() !== "Takeoff") throw Error(`Takeoff is not the current tab (${current.trim()})`);
    return `reached after ${n} press(es)`;
  });
  // 3. Calibrate by keyboard.
  await step("Tab to the known distance field and type 4", async () => { await tabTo((a) => a.tag === "INPUT" && /^Known distance/.test(accName(a))); await page.keyboard.type("4"); });
  await step("Tab to Pick two points and press Enter", async () => { await tabTo((a) => a.tag === "BUTTON" && a.text === "Pick two points"); await page.keyboard.press("Enter"); await page.waitForTimeout(500); });
  await step("Tab back to the plan (canvas)", async () => { await tabTo((a) => a.tag === "CANVAS", { back: true }); });
  await step("steer the cross-hair to the left end and place point 1", async () => { await steer(LEFT); await page.keyboard.press("Enter"); await page.waitForTimeout(400); return (await announcement()).slice(0, 80); });
  await step("steer to the right end and place point 2", async () => { await steer(RIGHT); await page.keyboard.press("Enter"); await page.waitForTimeout(800); return (await announcement()).slice(0, 80); });
  await step("Tab to the scale evidence and press Space", async () => { await tabTo((a) => a.tag === "INPUT" && a.type === "radio"); await page.keyboard.press("Space"); await page.waitForTimeout(300); });
  await step("Tab to Lock scale and press Enter", async () => {
    await tabTo((a) => a.tag === "BUTTON" && a.text === "Lock scale"); await page.keyboard.press("Enter"); await page.waitForTimeout(800);
    const s = await state(); if (!s.locked) throw Error("the scale is not locked"); return `metres per unit ${s.metresPerUnit}`;
  });
  await shot("02-scale-locked.png", "the scale locked from the keyboard");
  // 4. Trace a run by keyboard.
  await step("Tab back to the plan and press L (Run)", async () => { await tabTo((a) => a.tag === "CANVAS", { back: true }); await page.keyboard.press("l"); await page.waitForTimeout(400); });
  await step("place the two ends of the run and finish with Enter", async () => {
    await steer(LEFT); await page.keyboard.press("Enter"); await page.waitForTimeout(400);
    await steer(RIGHT); await page.keyboard.press("Enter"); await page.waitForTimeout(400);
    await page.keyboard.press("Enter"); await page.waitForTimeout(900);
    const s = await state(); if (s.runs.length !== 1 || Math.abs(s.runs[0].lengthM - 4) > 0.02) throw Error("no 4 m run: " + JSON.stringify(s.runs)); return `run ${s.runs[0].lengthM} m`;
  });
  await shot("03-run-measured.png", "the 4 m run traced from the keyboard");
  // 5. Price sheet by keyboard.
  await step("Tab to the Estimate tab and press Enter", async () => {
    let n; try { n = await tabTo((a) => accName(a) === "Estimate" && (a.tag === "BUTTON" || a.role === "tab"), { back: true, max: 120 }); } catch { n = await tabTo((a) => accName(a) === "Estimate" && (a.tag === "BUTTON" || a.role === "tab"), { max: 250 }); }
    await page.keyboard.press("Enter"); await page.waitForTimeout(1200); return `reached after ${n} press(es)`;
  });
  await step("Tab to Import price sheet and press Enter", async () => { await tabTo((a) => a.tag === "BUTTON" && /^Import price sheet/.test(accName(a))); await page.keyboard.press("Enter"); await page.waitForTimeout(500); });
  await step("Tab to Choose CSV or Excel workbook and press Enter (file chooser)", async () => {
    // (the file input itself is hidden: the button is what a keyboard reaches; the first run of this script looked for the input and failed, which was the script's flaw)
    await tabTo((a) => a.tag === "BUTTON" && /^Choose CSV or Excel/.test(accName(a)));
    const fc = await chooser(() => page.keyboard.press("Enter"));
    await fc.setFiles({ name: "e14-aud.csv", mimeType: "text/csv", buffer: readFileSync(join(repoRoot, CSV)) }); await page.waitForTimeout(700);
  });
  // (the second run of this script filled Tax percent before choosing the tax basis and could not reach it: the field is not editable until a basis is chosen, which the cited U-06 journey also does first; the order is now the cited one)
  const typeField = async (label, value) => step(`Tab to ${label} and type`, async () => { await tabTo((a) => (a.tag === "INPUT" || a.tag === "TEXTAREA") && accName(a).startsWith(label)); await page.keyboard.press("Control+A");
    if (value === "DATE") { const order = await page.evaluate(() => new Intl.DateTimeFormat(navigator.language).formatToParts(new Date(2026, 9, 22)).filter((p) => ["day", "month", "year"].includes(p.type)).map((p) => p.type)); value = order.map((k) => ({ day: "22", month: "10", year: "2026" })[k]).join(""); }
    await page.keyboard.type(value);
    // (the Effective date is a date input: a keyboard user types its segments in the locale's order, month day year for en-US, so "10222026" and not the ISO text the cited journey fills; the value is read back to prove it)
    if (label === "Effective date") { const v = await page.evaluate(() => document.activeElement?.value); if (v !== "2026-10-22") throw Error("the date field holds " + v + ", not 2026-10-22"); return "value " + v; } });
  for (const [label, value] of [["Price book name", "Keyboard price book"], ["Supplier", "Keyboard supplier"], ["Currency code", "AUD"]]) await typeField(label, value);
  // (the options are "Unspecified", "Tax excluded", "Tax included": typing "e" matched none of them, the third run's Tax percent field was never shown; ArrowDown moves to "Tax excluded")
  await step("Tab to Tax basis and choose Tax excluded with the Down arrow", async () => { await tabTo((a) => a.tag === "SELECT" && /Tax basis/.test(accName(a) + a.name)); await page.keyboard.press("ArrowDown"); await page.waitForTimeout(300); const v = await page.evaluate(() => document.activeElement?.value); if (v !== "exclusive") throw Error("the tax basis is " + v + ", not exclusive"); return "value " + v; });
  for (const [label, value] of [["Tax percent (optional)", "10"], ["Effective date", "DATE"], ["Source reference", "Synthetic keyboard walk"]]) await typeField(label, value);
  await step("Tab to Review import and press Enter", async () => { await tabTo((a) => a.tag === "BUTTON" && a.text === "Review import"); await page.keyboard.press("Enter"); await page.waitForTimeout(700); });
  await step("Tab to Save reviewed price book and press Enter", async () => {
    await tabTo((a) => a.tag === "BUTTON" && a.text === "Save reviewed price book"); await page.keyboard.press("Enter"); await page.waitForTimeout(1200);
    await page.getByRole("button", { name: /^Library \(1\)/ }).waitFor({ timeout: 8000 }); return "Library (1)";
  });
  await shot("04-price-book-saved.png", "the price book saved from the keyboard");

  run.failed = run.steps.filter((s) => !s.ok).map((s) => s.name);
  run.browserErrors = errors.slice(0, 5);
  console.log(`[${vp.name}] steps ok ${run.steps.length - run.failed.length} of ${run.steps.length}; ${run.totalTabs} Tab presses in all${run.failed.length ? "; failed: " + run.failed.join(" | ") : ""}`);
  await context.close(); await browser.close();
}
evidence.finishedAt = new Date().toISOString();
evidence.result = evidence.runs.every((r) => r.failed.length === 0) ? "ALL STEPS OK" : "SOME STEPS FAILED";
writeFileSync(join(here, `keyboard-only-${tag}.json`), asciiJson(evidence) + String.fromCharCode(10));
console.log(evidence.result);
