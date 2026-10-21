// C-04 acceptance: typed distance, angle and coordinates yield the expected measured geometry. On an empty design the Wall tool is
// used with the exact-entry field: an absolute start point, a length and angle, an offset from the last point, a bare length along a
// polar-tracked mouse aim, and refused entries. Each wall's stored endpoints are measured and compared with the typed values;
// the design is reloaded and compared again.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the B-04, D-14 and D-15 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const rad = d => d * Math.PI / 180;
const evidence = { schema: "xray.c04.typed-entry/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/architect/precision.ts", "src/studio/architect/ArchitectWorkspace.tsx"]) },
  input: "Playwright page.mouse (CDP Input.dispatchMouseEvent) for clicks and aiming; page.keyboard typing for the entry field", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-c04-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const entry = page.getByLabel("Exact drawing length mm", { exact: true });
  const plan = page.locator("svg.architect-plan");
  const shot = async (file, label) => {
    await plan.evaluate(e => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(250);
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const walls = () => page.evaluate(() => { const k = Object.keys(localStorage).find(key => /^xray:architect:v1:[^:]+$/.test(key)); if (!k) return []; const v = JSON.parse(localStorage.getItem(k)); return (v.walls ?? []).map(w => ({ a: w.a, b: w.b })); });
  const type = async text => { await entry.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(text); await page.keyboard.press("Enter"); await page.waitForTimeout(350); };
  const len = w => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  const angle = w => Math.atan2(w.b[1] - w.a[1], w.b[0] - w.a[0]) * 180 / Math.PI;
  const near = (a, b, tol, label) => assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} vs ${b}`);
  const alert = () => page.locator(".arch-error[role=alert]");

  await page.goto(baseUrl); await settle();
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace" }).click();
  await plan.waitFor();
  assert.deepEqual(await walls(), [], "an empty design to start from");
  await page.getByRole("button", { name: "Wall", exact: true }).click();

  // 1. Absolute start point, then a length and angle: exactly 4500 mm at 30 degrees from the X axis toward +Y.
  await type("0,0");
  await type("4500<30");
  let w = await walls();
  assert.equal(w.length, 1);
  near(len(w[0]), 4500, 0.01, "length of the typed 4500<30 wall"); near(angle(w[0]), 30, 1e-4, "angle");
  near(w[0].a[0], 0, 1e-6, "start x"); near(w[0].a[1], 0, 1e-6, "start y");
  near(w[0].b[0], 4500 * Math.cos(rad(30)), 0.001, "end x"); near(w[0].b[1], 4500 * Math.sin(rad(30)), 0.001, "end y");
  await shot("01-length-and-angle.png", "Wall typed as 0,0 then 4500<30: 4500 mm at 30 degrees");
  check("length-and-angle", { wall: w[0], length: len(w[0]), angle: angle(w[0]) });

  // 2. Offset from the last point, with a negative sign typed.
  await type("@-800,600");
  w = await walls();
  assert.equal(w.length, 2);
  near(w[1].b[0] - w[1].a[0], -800, 0.001, "relative dx"); near(w[1].b[1] - w[1].a[1], 600, 0.001, "relative dy"); near(len(w[1]), 1000, 0.001, "relative length");
  assert.deepEqual(w[1].a, w[0].b, "the new wall starts where the last one ended");
  await shot("02-relative-offset.png", "Wall typed as @-800,600: 800 left and 600 down, 1000 mm long, joined to the last wall");
  check("relative-offset", { wall: w[1], length: len(w[1]) });

  // 3. Length and angle with a negative angle, then an absolute point.
  await type("3000<-90");
  w = await walls();
  near(len(w[2]), 3000, 0.01, "3000<-90 length"); near(angle(w[2]), -90, 1e-4, "-90 angle");
  await type("1200,3400");
  w = await walls();
  assert.deepEqual(w[3].b, [1200, 3400], "an absolute point is placed exactly");
  check("negative-angle-and-absolute", { walls: w.slice(2) });

  // 4. Refused entries explain themselves and place nothing.
  const count = (await walls()).length;
  await type("abc");
  await alert().waitFor(); const refusal = await alert().innerText();
  assert.match(refusal, /Type a length/);
  await type("@0,0");
  assert.match(await alert().innerText(), /places nothing/);
  await type("0");
  assert.match(await alert().innerText(), /greater than 0/);
  assert.equal((await walls()).length, count, "refused entries add no wall");
  await alert().evaluate(e => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(250);
  { const bytes = await page.screenshot({ path: join(runDir, "03-refused-entry.png") }); run.screenshots.push({ file: `runs/${spec.name}/03-refused-entry.png`, label: "A refused entry shows what to type and adds no wall", viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) }); }
  check("refusals", { message: refusal, walls: count });
  await alert().getByRole("button", { name: "Dismiss drafting error" }).click();

  // 5. The earlier feature still works: a bare length along a polar-tracked mouse aim.
  await page.locator(".arch-precision select").first().selectOption("polar");
  await page.locator(".arch-precision input[type=number]").first().fill("30"); await page.keyboard.press("Tab");
  await plan.evaluate(e => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
  const box = await plan.boundingBox();
  const last = (await walls()).at(-1).b;
  const toScreen = point => plan.evaluate((svg, pt) => { const p = new DOMPoint(pt[0], pt[1]).matrixTransform(svg.getScreenCTM()); return { x: p.x, y: p.y }; }, point);
  const toModel = scr => plan.evaluate((svg, pt) => { const p = new DOMPoint(pt.x, pt.y).matrixTransform(svg.getScreenCTM().inverse()); return [p.x, p.y]; }, scr);
  const m = await toScreen(last);
  // Aim about 40 degrees off the X axis on screen, 200 px from the last point; the model angle follows from the plan's own mapping.
  const aim = { x: m.x + 200 * Math.cos(rad(40)), y: m.y + 200 * Math.sin(rad(40)) };
  const vp = page.viewportSize();
  assert.ok(aim.x > box.x && aim.x < box.x + box.width && aim.y > box.y && aim.y < box.y + box.height && aim.y < vp.height && m.y > 0, "the aim point is on the canvas and in the viewport: " + JSON.stringify({ aim, box }));
  const aimModel = await toModel(aim);
  const aimAngle = Math.atan2(aimModel[1] - last[1], aimModel[0] - last[0]) * 180 / Math.PI;
  const expected = Math.round(aimAngle / 30) * 30;
  await page.mouse.move(m.x, m.y); await page.mouse.move(aim.x, aim.y, { steps: 6 }); await page.waitForTimeout(200);
  await type("2500");
  w = await walls();
  const added = w.at(-1);
  assert.equal(w.length, count + 1);
  assert.deepEqual(added.a, last, "the aimed wall starts at the last point");
  near(len(added), 2500, 0.01, "aimed length"); near(angle(added), expected, 1e-3, `aim at ${aimAngle.toFixed(2)} degrees snaps to ${expected}`);
  await shot("04-aimed-length.png", "Bare length 2500 along the mouse aim snapped to the 30 degree polar step");
  check("length-along-polar-aim", { wall: added, length: len(added), angle: angle(added), aimAngle, snappedTo: expected });

  // 6. Reload: the walls are exactly as typed.
  const before = await walls();
  await page.reload(); await settle();
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace" }).click();
  await plan.waitFor();
  assert.deepEqual(await walls(), before);
  await shot("05-after-reload.png", "After reload the typed walls are unchanged");
  check("reload", { walls: before.length });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "c04-typed-entry.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`C-04 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
