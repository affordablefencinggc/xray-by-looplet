import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "drawings-resizable-plan.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.drawings.resizable-plan/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/sheetsLayout.ts",
  "src/studio/SheetsResize.tsx",
  "src/studio/sheetsLayout.css",
  "src/studio/sheetsLayout.test.ts",
  "src/studio/SheetManager.tsx",
  "src/studio/Studio.tsx"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind, selector) {
  if (selector) await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), selector);
  await page.waitForTimeout(250);
  const relative = "runs/" + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}


const KEY = "xray:sheets-layout:v1";
const fixture = readFileSync(join(packageDir, "fixture", "Synthetic-14-Sheet-Set.pdf"));
evidence.fixtures = { "Synthetic-14-Sheet-Set.pdf": { path: "proof/growth/2026-10-25-drawings-resizable-plan/fixture/Synthetic-14-Sheet-Set.pdf", sha256: sha(fixture) } };
// Measured on this fixture before the change, in the same browser: the sheet list was 480 px and the plan a small thumbnail.
const WAS = { "desktop-1280x800": { img: "465x329", imgWidth: 465, list: 480 }, "tablet-834x1112": { img: "454x321", imgWidth: 454, list: 480 } };

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    const found = {};
    const settle = async () => {
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
      await page.waitForTimeout(2000);
    };
    const showDrawings = async () => {
      await page.getByRole("button", { name: "Drawings", exact: true }).first().click();
      await page.waitForSelector("img.document-source-page");
      await page.waitForTimeout(1200);
    };
    const measure = () => page.evaluate(() => {
      const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
      const q = (s) => document.querySelector(s);
      const plan = q(".sheets-document-preview"), list = q(".sheet-manager-list"), img = q("img.document-source-page"), viewport = q(".document-preview-viewport");
      const scroller = q(".workspace-central-content");
      return {
        planBox: plan ? Math.round(plan.getBoundingClientRect().height) : null, list: list ? Math.round(list.getBoundingClientRect().height) : null,
        viewport: box(viewport), img: box(img), planTop: plan ? Math.round(plan.getBoundingClientRect().top + (scroller?.scrollTop ?? 0)) : null,
        planNow: q('[role="separator"][aria-label="Resize the plan"]')?.getAttribute("aria-valuenow") ?? null,
        planMax: Number(q('[role="separator"][aria-label="Resize the plan"]')?.getAttribute("aria-valuemax") ?? "0"),
        registerBottom: q(".drawing-sheet-manager") ? Math.round(q(".drawing-sheet-manager").getBoundingClientRect().bottom + (scroller?.scrollTop ?? 0)) : null,
        listNow: q('[role="separator"][aria-label="Resize the sheet list"]')?.getAttribute("aria-valuenow") ?? null,
      };
    });
    const handle = (label) => page.locator('[role="separator"][aria-label="' + label + '"]');
    /** A real mouse drag on a handle, in small steps, with the handle brought to the middle of the window first. */
    const drag = async (label, dy) => {
      const h = handle(label);
      await h.evaluate((el) => el.scrollIntoView({ block: "center" }));
      await page.waitForTimeout(250);
      const b = await h.boundingBox();
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      for (let i = 1; i <= 12; i++) await page.mouse.move(x, y + (dy * i) / 12);
      await page.mouse.up();
      await page.waitForTimeout(450);
    };
    const focusHandle = async (label) => { const h = handle(label); await h.evaluate((el) => el.scrollIntoView({ block: "center" })); await h.focus(); };
    const near = (actual, expected, tolerance, what) => assert.ok(Math.abs(actual - expected) <= tolerance, what + ": " + actual + " is not within " + tolerance + " of " + expected);

    // 1. The plan opens large by default, not as a thumbnail, and the list is shorter than it was.
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await settle();
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).first().click()]);
    await chooser.setFiles({ name: "Synthetic-14-Sheet-Set.pdf", mimeType: "application/pdf", buffer: fixture });
    await page.waitForTimeout(3500);
    await showDrawings();
    let m = await measure();
    assert.ok(m.img.w >= 700, "the plan is wider than the old 465 px thumbnail: " + JSON.stringify(m));
    assert.ok(m.img.h >= 480, "and taller than the old 329 px: " + JSON.stringify(m));
    assert.ok(m.list <= 300, "the sheet list is shorter than the old 480 px: " + JSON.stringify(m));
    assert.equal(m.planNow, "640");
    assert.equal(m.listNow, "300");
    await handle("Resize the plan").evaluate((el) => el.scrollIntoView({ block: "center" }));
    await shot(page, vp.name, "01-plan-default-size.png", "the plan at its new default size on Sheets & files, with its resize bar and hint underneath");
    const was = WAS[vp.name];
    assert.ok(m.img.w > was.imgWidth * 1.5, "the plan is at least half as wide again as before: " + m.img.w + " vs " + was.imgWidth);
    found["default"] = "plan " + m.img.w + "x" + m.img.h + " (was " + was.img + "), list " + m.list + " px (was " + was.list + ")";
    const defaultPlan = m;

    // 2. Dragging the plan's bar with a real mouse makes its box taller by the distance dragged.
    const before = await measure();
    await drag("Resize the plan", 200);
    m = await measure();
    const growth = Math.min(200, before.planMax - before.planBox);
    near(m.planBox - before.planBox, growth, 3, "the plan box grew by the drag distance, or up to the most the plan can use (" + before.planMax + ")");
    assert.ok(m.viewport.h - before.viewport.h >= growth - 5, "the plan area grew with it: " + JSON.stringify({ before: before.viewport, after: m.viewport }));
    assert.ok(m.img.w >= before.img.w, "the plan did not shrink when its box grew");
    if (vp.name.startsWith("desktop")) assert.ok(m.img.w > before.img.w + 100, "at desktop a taller box shows a visibly larger plan: " + before.img.w + " -> " + m.img.w);
    await shot(page, vp.name, "02-plan-dragged-taller.png", "after dragging the plan's resize bar down the plan area is taller and the plan larger, up to what the plan can use (top of the plan)", ".sheets-plan-box");
    found["drag taller"] = "box " + before.planBox + " -> " + m.planBox + "; plan " + before.img.w + " -> " + m.img.w + " wide";

    // 3. Dragging far up stops at the minimum, and a double-click puts the default back.
    for (let i = 0; i < 3; i++) await drag("Resize the plan", -300);
    m = await measure();
    assert.equal(m.planNow, "240", "dragged to the top it stops at the minimum: " + JSON.stringify(m));
    near(m.planBox, 240, 2, "the box is at the minimum");
    await handle("Resize the plan").dblclick();
    await page.waitForTimeout(400);
    m = await measure();
    assert.equal(m.planNow, String(Math.min(640, m.planMax)));
    near(m.planBox, Math.min(640, m.planMax), 2, "double-click restores the default");
    found["minimum and reset"] = "stops at 240 px; double-click returns to 640 px";

    // 4. The keyboard does the same: arrows, Shift for bigger steps, Home and End.
    await focusHandle("Resize the plan");
    await page.keyboard.press("ArrowDown"); await page.keyboard.press("ArrowDown");
    const top = (await measure()).planMax, clamp = (v) => Math.min(Math.max(v, 240), top);
    let expected = clamp(640 + 48);
    m = await measure(); assert.equal(m.planNow, String(expected)); near(m.planBox, expected, 2, "two ArrowDown presses");
    await page.keyboard.press("Shift+ArrowDown");
    expected = clamp(expected + 96);
    m = await measure(); assert.equal(m.planNow, String(expected)); near(m.planBox, expected, 2, "Shift+ArrowDown");
    await page.keyboard.press("ArrowUp");
    expected = clamp(expected - 24);
    m = await measure(); assert.equal(m.planNow, String(expected));
    await page.keyboard.press("Home");
    m = await measure(); assert.equal(m.planNow, "240");
    await page.keyboard.press("End");
    m = await measure(); assert.equal(m.planNow, String(top), "End goes to the most the plan can use");
    await page.keyboard.press("Tab");
    await focusHandle("Resize the plan");
    await page.keyboard.press("Home"); await page.keyboard.press("Enter");
    m = await measure(); assert.equal(m.planNow, "240", "an unrelated key changes nothing");
    await handle("Resize the plan").dblclick();
    await page.waitForTimeout(300);
    found["keyboard"] = "ArrowDown +24, Shift +96, ArrowUp -24, Home 240, End the most the plan can use (" + top + "), other keys ignored";

    // 5. The sheet list has its own bar: dragging it up shortens the list and pulls the plan up by the same amount.
    const listBefore = await measure();
    await drag("Resize the sheet list", -200);
    m = await measure();
    near(listBefore.list - m.list, 200, 3, "the list got shorter by the drag distance");
    near(listBefore.registerBottom - m.registerBottom, 200, 3, "and the register ends 200 px higher");
    assert.equal(m.planTop, listBefore.planTop, "the plan, which sits above the register, did not move");
    assert.equal(m.listNow, "100");
    await focusHandle("Resize the sheet list");
    await page.keyboard.press("Shift+ArrowDown");
    m = await measure();
    assert.equal(m.listNow, "196"); near(m.list, 196, 2, "Shift+ArrowDown on the list bar");
    await handle("Resize the sheet list").evaluate((el) => el.scrollIntoView({ block: "center" }));
    await shot(page, vp.name, "03-sheet-list-shortened.png", "the sheet list dragged shorter: the list is compact, its resize bar sits under it and the plan starts right after");
    found["list bar"] = "list " + listBefore.list + " -> 100 by drag, then 196 by Shift+ArrowDown; plan moved up by " + (listBefore.planTop - (await measure()).planTop + 96);
    const chosen = await measure();

    // 6. The sizes are remembered: after a reload the same sizes come back.
    await page.reload({ waitUntil: "domcontentloaded" });
    await settle();
    await showDrawings();
    m = await measure();
    assert.equal(m.listNow, "196");
    assert.equal(m.planNow, "640");
    assert.deepEqual(JSON.parse(await page.evaluate((k) => localStorage.getItem(k), KEY)), { listHeight: 196, planHeight: 640 });
    near(m.list, chosen.list, 2, "the list height came back after a reload");
    found["remembered"] = "list 196 and plan 640 survive a reload";

    // 7. Damaged stored bytes never break the screen: the defaults come back.
    await page.evaluate((k) => localStorage.setItem(k, "not json {"), KEY);
    await page.reload({ waitUntil: "domcontentloaded" });
    await settle();
    await showDrawings();
    m = await measure();
    assert.equal(m.listNow, "300");
    assert.equal(m.planNow, "640");
    assert.equal(await page.evaluate((k) => localStorage.getItem(k), KEY), "not json {", "reading damaged bytes writes nothing");
    await page.evaluate((k) => localStorage.setItem(k, JSON.stringify({ listHeight: "tall", planHeight: 1e12 })), KEY);
    await page.reload({ waitUntil: "domcontentloaded" });
    await settle();
    await showDrawings();
    m = await measure();
    assert.equal(m.listNow, "300", "a non-number is the default");
    assert.equal(m.planNow, String(m.planMax), "an absurd number is shown at the most the plan can use, not as a 2400 px blank box");
    assert.ok(m.planMax < 2400, "the plan bar's maximum is what the plan can use: " + m.planMax);
    await page.evaluate((k) => localStorage.removeItem(k), KEY);
    found["damaged storage"] = "not JSON gives defaults and is left alone; a non-number gives the default; 1e12 is shown at the most the plan can use";

    evidence.checks.push({ viewport: vp.name, found, defaultPlan: { img: defaultPlan.img, list: defaultPlan.list }, was: WAS[vp.name] });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 700));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.source.changes = evidence.source.changes ?? "";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("Drawings resizable plan PASS");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
