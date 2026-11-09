// DERIVED COPY (U-05 analysis, 2026-11-09) of proof/growth/2026-10-29-ux-focus-walk/browser/focus-walk.mjs: "collecting". The cited walk throws at the first screen of a viewport that has a focus problem, so on the tip it never
// reaches the other eight desktop screens. Here the two assertions of the walk (at least 3 stops, no focus problem) are recorded per screen (fewStops, problemList) instead of thrown; the result file is focus-walk-collect.json.
// Exact change: diffs/focus-walk.mjs.diff. The walk itself (Tab presses, the pixel check, the hit grid) is the cited one.
// U-05: keyboard focus walked to the end of every screen (w-services, 2026-10-29). Headless
// installed Chrome, fresh on-disk profile per viewport, desktop 1280x800 and tablet 834x1112, real
// Tab presses (page.keyboard) from a click on the page edge, with a synthetic plan open.
//
// Screens: Drawings, Takeoff > Measure, Takeoff > Quantities & components, Design, Visualise,
// Estimate, the Checks panel, the Settings panel and the open Live assistant. On each, Tab is
// pressed until focus comes back round to a stop already seen (or 400 presses). Every stop must:
//  - have an accessible name (aria-label, label, title, text or placeholder);
//  - show focus: the element's area (or, failing that, its frame: a parent at most 64px larger on
//    each side), captured focused and then blurred, must differ in pixels;
//  - not be wholly hidden: of a 5x5 grid of points over it (after the browser scrolls it into view),
//    at least one must hit the element itself (WCAG 2.4.11: not entirely obscured).
// --strip-focus injects a stylesheet that removes every focus indicator, standing in for a
// regression. --expect-red: the run passes only if every viewport fails.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:8131/";
const expectRed = process.argv.includes("--expect-red");
const runsName = expectRed ? "runs-red" : "runs";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const PLAN = "proof/growth/2026-10-18-audit-to-az/fixtures/rotation-calibration-two-sheet-synthetic.pdf";
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.ux.focus-walk/v1", baseUrl, expectRed, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixture: { path: PLAN, sha256: sha(readFileSync(join(repoRoot, PLAN))) },
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  input: "real Tab presses (page.keyboard) after a click on the page edge; headless installed Chrome; fresh on-disk profile per viewport",
  runs: [], browserErrors: [], failures: [],
};
let currentContext = null;

async function runOne(spec) {
  const runDir = join(packageDir, runsName, spec.name);
  mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, screens: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-focus-walk-")), {
    headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
  });
  currentContext = context;
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  if (process.argv.includes("--strip-focus")) await context.addInitScript(() => { addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "*:focus, *:focus-visible { outline: none !important; box-shadow: none !important; } *:focus::before, *:focus::after, *:focus-visible::before, *:focus-visible::after { content: none !important; } *:focus, *:focus-visible { background: inherit !important; border-color: inherit !important; }"; document.head.append(s); }); });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|status of 422/.test(m.text())) evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));

  await page.goto(baseUrl);
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 90_000 });
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
  await chooser.setFiles({ name: "rotation-calibration-two-sheet-synthetic.pdf", mimeType: "application/pdf", buffer: readFileSync(join(repoRoot, PLAN)) });
  await page.getByText("Your drawing is in. What next?").waitFor();
  await page.waitForTimeout(2500);

  const walk = async (label, scopeSelector) => {
    await page.mouse.click(2, spec.viewport.height / 2);
    await page.evaluate(() => document.activeElement?.blur());
    const stops = []; const seen = new Set(); let repeats = 0; const problems = [];
    for (let i = 0; i < 400 && repeats < 3; i++) {
      await page.keyboard.press("Tab");
      await page.waitForTimeout(30);
      const info = await page.evaluate((scope) => {
        const e = document.activeElement;
        if (!e || e === document.body) return null;
        if (scope && !e.closest(scope)) return { outside: true };
        e.scrollIntoView({ block: "nearest", inline: "nearest" });
        const r = e.getBoundingClientRect();
        const name = (e.getAttribute("aria-label") || e.getAttribute("title") || e.labels?.[0]?.textContent || e.getAttribute("aria-labelledby") && document.getElementById(e.getAttribute("aria-labelledby"))?.textContent || e.textContent || e.getAttribute("placeholder") || e.getAttribute("value") || "").trim();
        let hits = 0, samples = 0;
        for (let a = 0.1; a <= 0.91; a += 0.2) for (let b = 0.1; b <= 0.91; b += 0.2) {
          const x = r.left + r.width * a, y = r.top + r.height * b;
          if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
          samples++; const top = document.elementFromPoint(x, y); if (top && (top === e || e.contains(top))) hits++;
        }
        const key = `${e.tagName}|${e.id}|${name.slice(0, 40)}|${Math.round(r.left)},${Math.round(r.top)}`;
        // A ring drawn on a close parent (a field frame with its own buttons, up to 64px around it) also counts.
        let frame = null;
        for (let p = e.parentElement, n = 0; p && n < 3; p = p.parentElement, n++) {
          const q = p.getBoundingClientRect();
          if (r.left - q.left <= 64 && r.top - q.top <= 64 && q.right - r.right <= 64 && q.bottom - r.bottom <= 64 && (q.width > r.width + 2 || q.height > r.height + 2)) { frame = q; break; }
        }
        const clip = (q) => ({ x: Math.max(0, q.left - 4), y: Math.max(0, q.top - 4), width: Math.min(innerWidth, q.right + 4) - Math.max(0, q.left - 4), height: Math.min(innerHeight, q.bottom + 4) - Math.max(0, q.top - 4) });
        return { key, tag: e.tagName, name: name.replace(/\s+/g, " ").slice(0, 60), frameRect: frame ? clip(frame) : null, rect: { x: Math.max(0, r.left - 4), y: Math.max(0, r.top - 4), width: Math.min(innerWidth, r.right + 4) - Math.max(0, r.left - 4), height: Math.min(innerHeight, r.bottom + 4) - Math.max(0, r.top - 4) }, hits, samples };
      }, scopeSelector);
      if (!info) continue;
      // Stops outside a scoped panel (the header before it) are passed over, not counted as repeats.
      if (info.outside) continue;
      if (seen.has(info.key)) { repeats++; continue; }
      seen.add(info.key);
      let visibleFocus = null;
      if (info.rect.width > 1 && info.rect.height > 1) {
        const focused = await page.screenshot({ clip: info.rect });
        await page.evaluate(() => { window.__lastFocus = document.activeElement; document.activeElement?.blur(); });
        await page.waitForTimeout(30);
        const blurred = await page.screenshot({ clip: info.rect });
        await page.evaluate(() => window.__lastFocus?.focus());
        visibleFocus = sha(focused) !== sha(blurred);
        if (!visibleFocus && info.frameRect && info.frameRect.width > 1 && info.frameRect.height > 1) {
          const focusedFrame = await page.screenshot({ clip: info.frameRect });
          await page.evaluate(() => { window.__lastFocus = document.activeElement; document.activeElement?.blur(); });
          await page.waitForTimeout(30);
          const blurredFrame = await page.screenshot({ clip: info.frameRect });
          await page.evaluate(() => window.__lastFocus?.focus());
          visibleFocus = sha(focusedFrame) !== sha(blurredFrame);
        }
      }
      const stop = { tag: info.tag, name: info.name, hits: info.hits, samples: info.samples, visibleFocus };
      stops.push(stop);
      if (!info.name) problems.push({ ...stop, problem: "no accessible name" });
      if (visibleFocus === false) problems.push({ ...stop, problem: "no visible focus" });
      if (info.samples > 0 && info.hits === 0) problems.push({ ...stop, problem: "wholly hidden when focused" });
    }
    run.screens.push({ screen: label, stops: stops.length, problems, sample: stops.slice(0, 5) });
    const file = `focus-${run.screens.length.toString().padStart(2, "0")}-${label.replace(/[^a-z0-9]+/gi, "-").toLowerCase()}.png`;
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `${runsName}/${spec.name}/${file}`, label: `${label}: focus at the last stop`, bytes: bytes.length, sha256: sha(bytes) });
    // COLLECTING COPY: the two assertions of the cited walk are recorded instead of thrown, so every screen of a viewport is walked and every problem is listed.
    run.screens[run.screens.length - 1].fewStops = stops.length < 3;
    run.screens[run.screens.length - 1].problemList = problems.map((p) => `${p.problem}: ${p.tag} "${p.name}"`);
  };

  const go = async (tab, sub) => {
    await page.getByLabel("Main workflow").getByRole("button", { name: tab, exact: true }).click();
    if (sub) await page.getByRole("button", { name: sub, exact: true }).first().click();
    await page.waitForTimeout(2500);
  };
  await go("Drawings"); await walk("Drawings");
  await go("Takeoff"); await walk("Takeoff > Measure");
  await go("Takeoff", "Quantities & components"); await walk("Takeoff > Quantities & components");
  await go("Design"); await walk("Design");
  await go("Visualise"); await walk("Visualise");
  await go("Estimate"); await walk("Estimate");
  await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(1000);
  await walk("Checks panel");
  await page.getByRole("button", { name: "Checks", exact: true }).first().click().catch(() => {});
  await page.getByRole("button", { name: "Settings", exact: true }).first().click(); await page.waitForTimeout(800);
  await walk("Settings panel", "aside.workspace-settings");
  await page.keyboard.press("Escape").catch(() => {});
  await page.locator("aside.live-assistant .live-assistant-launcher").click();
  await page.locator("aside.live-assistant.is-open").waitFor();
  await page.waitForTimeout(800);
  await walk("Live assistant (open)", "aside.live-assistant");
  await context.close();
}

for (const spec of RUNS) {
  try { await runOne(spec); }
  catch (error) {
    evidence.failures.push({ run: spec.name, error: String(error?.message ?? error).split("\n").slice(0, 8).join(" ") });
    await currentContext?.close().catch(() => {});
  }
}
evidence.result = expectRed ? (evidence.failures.length === RUNS.length ? "RED-AS-EXPECTED" : "NOT-RED")
  : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
writeFileSync(join(browserDir, "focus-walk-collect.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, screens: r.screens.map((s) => `${s.screen}: ${s.stops} stops, ${s.problems.length} problems`) })), browserErrors: evidence.browserErrors.length }, null, 2));
if (expectRed ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
