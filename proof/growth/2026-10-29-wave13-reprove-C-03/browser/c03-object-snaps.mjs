// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-reprove-C-03/browser/c03-object-snaps.mjs. Outputs go to this package. Nothing else changed.
// C-03 re-proof (2026-10-28, w-reprove): endpoint, midpoint, perpendicular and intersection picks are correct.
// Playwright port of the 2026-10-21 fast-CDP scenario (proof/growth/2026-10-21-c03-live-object-snaps/runs/*/scenario.json),
// same synthetic fixture and the same four snaps, with real mouse moves, presses and releases at 1280x800 and 834x1112.
// The pointer is put a few pixels off each snap target so the snap, not the aim, produces the exact point. Seeding and the
// Design/Architectural workspace opening follow the C-14 harness.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const fixtureRel = "proof/growth/2026-10-21-c03-live-object-snaps/fixture/c03-synthetic-project.template.json";
const fixtureText = readFileSync(join(repoRoot, fixtureRel), "utf8"), fixture = JSON.parse(fixtureText);
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const sha = v => createHash("sha256").update(v).digest("hex");
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const OFF = { dx: 3, dy: 2 }; // screen pixels off target for snap picks
// [model point, pick kind or null for a free pick, expected snapped model point]
const PICKS = [
  { model: [0, 0], snap: "midpoint", expect: [0, 0], shot: "01-midpoint.png" },
  { model: [0, 1500], snap: null, expect: [0, 1500] },
  { model: [1000, 1000], snap: null, expect: [1000, 1000] },
  { model: [1500, 0], snap: "intersection", expect: [1500, 0], shot: "02-intersection.png" },
  { model: [-3000, 0], snap: "endpoint", expect: [-3000, 0], shot: "03-endpoint.png" },
  { model: [-3000, 1500], snap: null, expect: [-3000, 1500] },
  { model: [2500, 1000], snap: null, expect: [2500, 1000] },
  { model: [2500, 0], snap: "perpendicular", expect: [2500, 0], shot: "04-perpendicular.png" },
];
const EXPECTED_LINES = [[[0, 0], [0, 1500]], [[1000, 1000], [1500, 0]], [[-3000, 0], [-3000, 1500]], [[2500, 1000], [2500, 0]]];
const evidence = { schema: "xray.c03.object-snaps-reprove/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  fixture: { path: fixtureRel, bytes: Buffer.byteLength(fixtureText), sha256: sha(Buffer.from(fixtureText)) },
  input: "Playwright page.mouse move/down/up (CDP Input.dispatchMouseEvent), locator clicks", pickOffsetPx: OFF, runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const near = (a, b, tol = 1.5) => Math.abs(a[0] - b[0]) <= tol && Math.abs(a[1] - b[1]) <= tol;

async function runOne(browser, spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, picks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await browser.newContext({ viewport: spec.viewport });
  const page = await context.newPage(); page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const shot = async (file, label) => { const bytes = await page.screenshot({ path: join(runDir, file) }); run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) }); };
  try {
    await page.goto(baseUrl, { waitUntil: "domcontentloaded" });
    await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 }); await page.waitForTimeout(800);
    const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    const project = { ...structuredClone(fixture), id: jobId };
    await page.evaluate(({ id, text }) => { localStorage.setItem("xray:architect:v1:" + encodeURIComponent(id), text); localStorage.removeItem("xray:architect:history:v1:" + encodeURIComponent(id)); }, { id: jobId, text: JSON.stringify(project) });
    await page.getByRole("button", { name: "Design", exact: true }).click(); await page.waitForTimeout(500);
    const open = page.getByRole("button", { name: "Architectural workspace", exact: true });
    if (await open.count()) await open.first().click({ timeout: 5_000 }).catch(() => {});
    const plan = page.locator('svg[aria-label="Editable architectural plan"]').first(); await plan.waitFor({ timeout: 30_000 });
    const live3d = page.getByRole("checkbox", { name: "Live 3D" });
    if (await live3d.isVisible().catch(() => false) && await live3d.isChecked()) await live3d.click();
    await page.getByRole("button", { name: "Line", exact: true }).click();
    await page.getByRole("button", { name: "Fit", exact: true }).click(); await page.waitForTimeout(400);
    await plan.evaluate(svg => svg.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    const toScreen = m => plan.evaluate((svg, [x, y]) => { const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()); return { x: p.x, y: p.y }; }, m);
    for (const pick of PICKS) {
      const exact = await toScreen(pick.model);
      const at = pick.snap ? { x: exact.x + OFF.dx, y: exact.y + OFF.dy } : exact;
      await page.mouse.move(at.x - 6, at.y - 6); await page.mouse.move(at.x, at.y); await page.waitForTimeout(250);
      let status = await page.locator(".arch-status").first().innerText().catch(() => "");
      const entry = { model: pick.model, snap: pick.snap, screen: at, status };
      if (pick.snap) {
        await page.waitForFunction(k => (document.querySelector(".arch-status")?.innerText ?? "").includes(k), pick.snap, { timeout: 3_000 });
        status = await page.locator(".arch-status").first().innerText();
        const m = status.match(/X (-?\d+(?:\.\d+)?)\D+Y (-?\d+(?:\.\d+)?)/);
        assert.ok(m, `status shows coordinates: ${status}`);
        const shown = [Number(m[1]), Number(m[2])];
        assert.ok(near(shown, pick.expect), `${pick.snap} snap shows ${shown}, expected ${pick.expect}`);
        Object.assign(entry, { status, shown });
        await shot(pick.shot, `${pick.snap} snap shown with exact coordinates while the pointer is ${OFF.dx},${OFF.dy} px off`);
      }
      await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(200);
      run.picks.push(entry);
    }
    const saved = await page.evaluate(id => JSON.parse(localStorage.getItem("xray:architect:v1:" + encodeURIComponent(id))), jobId);
    const drawn = saved.lines.slice(-4).map(l => [l.a, l.b]);
    assert.equal(saved.lines.length, 6, "two fixture lines plus four drawn lines");
    EXPECTED_LINES.forEach((line, i) => { assert.ok(near(drawn[i][0], line[0]) && near(drawn[i][1], line[1]), `line ${i + 1} is ${JSON.stringify(drawn[i])}, expected ${JSON.stringify(line)}`); });
    run.saved = { revision: saved.revision, lineCount: saved.lines.length, drawn };
    await shot("05-saved.png", "Four lines drawn; the stored endpoints are the snapped points");
  } finally { await context.close(); }
}
const browser = await chromium.launch({ headless: true, channel: "chrome" });
try { for (const spec of RUNS) await runOne(browser, spec); }
finally { await browser.close(); evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "c03-object-snaps.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`C-03 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
