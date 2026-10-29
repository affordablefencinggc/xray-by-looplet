// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-reprove-D-03/browser/d03-add-duplicate.mjs. Outputs go to this package. Nothing else changed.
// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-22-d03-add-duplicate-sheets/browser/d03-add-duplicate.mjs. Changes: outputs go to this package; fixtures are read from the original package. Nothing else changed.
// D-03 acceptance: Add and Duplicate create sheets with their own identity and layout; editing the copy leaves the original alone; all of it survives a reload.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the B-04, D-14 and D-15 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), sourcePackage = resolve(dirname(browserDir), "..", "2026-10-22-d03-add-duplicate-sheets"), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.d03.add-duplicate/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/architect"]) },
  input: "Playwright locator clicks, typing and keyboard (CDP input, pointerType mouse); no touch tap", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-d03-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const panel = page.locator("fieldset.arch-sheet-layout");
  const shot = async (file, label) => {
    await panel.locator(".arch-sheet-register").evaluate(e => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(200);
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const openSheets = async () => {
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Architectural workspace" }).click();
    await page.getByRole("button", { name: "sheets", exact: false }).first().click();
    await panel.waitFor();
  };
  const stored = () => page.evaluate(() => {
    const k = Object.keys(localStorage).find(key => /^xray:architect:v1:[^:]+$/.test(key));
    const v = JSON.parse(localStorage.getItem(k));
    return v.sheetSet ?? null;
  });
  const status = () => panel.locator("[role=status]").first().innerText();

  await page.goto(baseUrl); await settle();
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace" }).click();
  await page.getByRole("button", { name: "Load demonstration" }).click();
  await openSheets();
  await page.waitForTimeout(500);
  assert.equal(await stored(), null, "a fresh design carries the implicit legacy sheet only");
  await shot("01-before.png", "Demonstration design, one implicit sheet A-101");

  await panel.getByRole("button", { name: "Add drawing sheet" }).click();
  await panel.locator("[role=status]", { hasText: "Drawing sheet added" }).waitFor();
  let set = await stored();
  assert.equal(set.sheets.length, 2, "add materialised the legacy sheet plus the new one");
  const [first, added] = set.sheets;
  assert.notEqual(first.id, added.id); assert.equal(set.activeId, added.id);
  assert.notEqual(first.layout.number, added.layout.number);
  assert.equal(added.layout.viewports.length, 1);
  assert.ok(!first.layout.viewports.some(v => v.id === added.layout.viewports[0].id), "new viewport identity");
  await shot("02-added.png", "After Add drawing sheet");
  check("add", { sheets: set.sheets.map(s => ({ id: s.id, name: s.name, number: s.layout.number, viewports: s.layout.viewports.map(v => v.id) })), status: await status() });

  await panel.getByRole("button", { name: "Duplicate sheet" }).click();
  await panel.locator("[role=status]", { hasText: "Independent copy saved" }).waitFor();
  set = await stored();
  assert.equal(set.sheets.length, 3);
  const source = set.sheets[1], copy = set.sheets[2];
  assert.equal(set.activeId, copy.id);
  assert.notEqual(copy.id, source.id);
  assert.equal(copy.name, `${source.name} copy`);
  assert.notEqual(copy.layout.number, source.layout.number);
  assert.equal(copy.layout.viewports.length, source.layout.viewports.length);
  assert.ok(copy.layout.viewports.every(v => !source.layout.viewports.some(o => o.id === v.id)), "every copied viewport has a new identity");
  assert.deepEqual(copy.layout.viewports.map(({ id, ...r }) => r), source.layout.viewports.map(({ id, ...r }) => r), "the copy starts with the same geometry");
  assert.equal(new Set(set.sheets.map(s => s.layout.number)).size, 3, "sheet numbers are unique");
  await shot("03-duplicated.png", "After Duplicate sheet; the copy is active");
  check("duplicate", { copy: { id: copy.id, name: copy.name, number: copy.layout.number }, source: { id: source.id, name: source.name, number: source.layout.number }, status: await status() });

  // Edit the copy: rename, change paper and default scale. The source must not move.
  const sourceBefore = JSON.stringify(set.sheets[1]);
  const name = panel.getByLabel("Drawing sheet name"); await name.click(); await page.keyboard.press("Control+A"); await page.keyboard.type("Copy edited"); await page.keyboard.press("Tab");
  await page.waitForTimeout(300);
  await panel.getByLabel("Paper size").focus(); await page.keyboard.press("ArrowDown"); await page.waitForTimeout(300);
  await panel.getByLabel("Sheet default scale").focus(); await page.keyboard.press("ArrowDown"); await page.waitForTimeout(300);
  set = await stored();
  assert.equal(set.sheets[2].name, "Copy edited", "the copy was renamed");
  assert.equal(JSON.stringify(set.sheets[1]), sourceBefore, "the source sheet is byte-identical after editing the copy");
  assert.ok(set.sheets[2].layout.size !== source.layout.size || set.sheets[2].layout.scale !== source.layout.scale, "the copy's paper or scale changed");
  await shot("04-copy-edited.png", "The copy renamed and re-scaled; the source unchanged");
  check("independent-edit", { copy: { name: set.sheets[2].name, size: set.sheets[2].layout.size, scale: set.sheets[2].layout.scale }, source: { name: source.name, size: source.layout.size, scale: source.layout.scale } });

  const final = JSON.stringify(set);
  await page.reload(); await settle(); await openSheets();
  assert.equal(JSON.stringify(await stored()), final, "stored sheets identical after reload");
  const options = await panel.getByLabel("Active drawing sheet").locator("option").allInnerTexts();
  assert.equal(options.length, 3, "three sheets listed after reload");
  assert.ok(options.some(o => o.includes("Copy edited")));
  await shot("05-after-reload.png", "After reload: three sheets, the copy keeps its edit");
  check("reload", { options, setSha256: sha(final) });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "d03-add-duplicate.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`D-03 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
