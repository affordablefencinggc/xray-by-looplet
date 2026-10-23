// T-07 acceptance: an element's quantity decomposes into explicit materials and assumptions. The demonstration design is loaded
// in the architect workspace and the Materials & cost tab shows an Assembly breakdown. The harness checks, against the stored
// design and arithmetic on the displayed numbers, that every non-void layer, slab and roof appears with its assumptions, that
// unresolved items are listed (not invented), and that declaring density, waste, rate and supplier through the inspector with
// real clicks resolves them and moves the order area and weight exactly as the arithmetic says.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the C-04 proof.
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
const evidence = { schema: "xray.t07.assembly-breakdown/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/architect/assemblyBreakdown.ts", "src/studio/architect/ArchitectWorkspace.tsx", "src/studio/architect/geometry.ts"]) },
  input: "Playwright real mouse clicks on tabs, summaries, table rows and inspector fields; page.keyboard typing", runs: [], browserErrors: [] };
const EXPECTED_AREAS = { "Wall 1 / Brickwork": "21.075", "Wall 2 / Brickwork": "16.335", "Wall 3 / Brickwork": "20.115", "Wall 4 / Brickwork": "16.335", "Wall 5 / Internal lining": "13.941", "Ground slab / Concrete": "54.000", "Main roof / covering build-up unspecified": "73.938", "Main roof / fascia authored profile": "4.704", "Main roof / gutter authored profile": "10.343" };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const num = (text, re, label) => { const m = text.match(re); assert.ok(m, `${label}: no match in ${JSON.stringify(text)}`); return Number(m[1]); };
const near = (a, b, tol, label) => assert.ok(Math.abs(a - b) <= tol, `${label}: ${a} vs ${b}`);

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-t07-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const section = page.locator("section.arch-assembly");
  const shot = async (file, label, target) => {
    await target.evaluate(e => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const design = () => page.evaluate(() => { const k = Object.keys(localStorage).find(key => /^xray:architect:v1:[^:]+$/.test(key)); return k ? JSON.parse(localStorage.getItem(k)) : null; });
  const openAll = async () => { const sums = section.locator("details > summary"); for (let i = 0; i < await sums.count(); i++) { const d = section.locator("details").nth(i); if (!(await d.getAttribute("open") !== null)) await sums.nth(i).click(); } };
  const line = async name => section.locator("details > ul > li").filter({ has: page.locator("strong", { hasText: name }) }).first();

  await page.goto(baseUrl); await settle();
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace" }).click();
  await page.locator("svg.architect-plan").waitFor();
  await page.getByRole("button", { name: "Load demonstration" }).click();
  await page.getByRole("button", { name: "Materials & cost" }).click();
  await section.waitFor();

  // 1. The breakdown covers every authored element and every physical layer, with assumptions on each line.
  const stored = await design();
  const solidLayers = stored.walls.reduce((n, w) => n + w.layers.filter(l => l.kind !== "void").length, 0);
  const expectedLines = solidLayers + stored.slabs.length + stored.roofs.length;
  await openAll();
  const hostCount = await section.locator("details").count();
  const lineCount = await section.locator("details > ul > li").count();
  assert.ok(hostCount >= stored.walls.length, `elements listed ${hostCount} for ${stored.walls.length} walls`);
  assert.ok(lineCount >= expectedLines, `lines ${lineCount} for at least ${expectedLines} physical layers, slabs and roofs`);
  const status = await section.locator("p[role=status]").filter({ hasText: /material lines/ }).innerText();
  assert.equal(num(status, /(\d+) elements/, "elements"), hostCount);
  assert.equal(num(status, /(\d+) material lines/, "lines"), lineCount);
  const assumptionLists = await section.locator('ul[aria-label="Assumptions"]').count();
  assert.equal(assumptionLists, lineCount, "every line has an assumptions list");
  const brick = await line("Brickwork");
  const brickText = await brick.innerText();
  assert.match(brickText, /110 mm/);
  assert.match(brickText, /openings deducted and wall junction overlap removed/);
  assert.match(brickText, /No waste allowance is declared/);
  assert.match(brickText, /Unresolved: Weight unspecified/);
  assert.match(brickText, /Unresolved: Unpriced/);
  const unresolvedBefore = num(status, /(\d+) unresolved/, "unresolved");
  assert.ok(unresolvedBefore > 0);
  await shot("01-breakdown-unresolved.png", "Assembly breakdown of the demonstration: every element and layer with assumptions, unresolved items listed", section);
  const lineAreas = await section.locator("details > ul > li").evaluateAll(items => Object.fromEntries(items.map(li => [li.querySelector("strong").textContent, li.querySelector("div").textContent.match(/([\d.]+) m² net/)[1]])));
  const expectedAreas = EXPECTED_AREAS;
  assert.deepEqual(lineAreas, expectedAreas, "per-wall net areas are exactly the same on every load of the same plan");
  check("breakdown-covers-the-design", { elements: hostCount, lines: lineCount, physicalLayers: solidLayers, unresolved: unresolvedBefore, lineAreas });

  // 2. Declare density, waste, supplier, revision and rate on the first Brickwork layer through the inspector.
  await page.getByRole("button", { name: "Materials & cost" }).scrollIntoViewIfNeeded();
  const row = page.locator(".arch-table-scroll tbody tr").filter({ hasText: "Brickwork" }).first();
  await row.scrollIntoViewIfNeeded(); await row.click();
  await page.locator("summary", { hasText: "Wall layers & supplier rates" }).click();
  await page.getByLabel("Specified density kg/m³ (0 = unknown)").first().waitFor();
  const setField = async (label, value) => { const f = page.getByLabel(label).first(); await f.scrollIntoViewIfNeeded(); await f.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(value); await page.keyboard.press("Tab"); await page.waitForTimeout(250); };
  await setField("Specified density kg/m³ (0 = unknown)", "1800");
  await setField("Waste allowance %", "5");
  await setField("Specification / supplier reference", "Brick supplier quote 7");
  await setField("Rate revision", "R2");
  await setField("Rate per m² (0 = unknown)", "85");
  const edited = await design();
  const layer = edited.walls.flatMap(w => w.layers).find(l => l.name === "Brickwork" && l.densityKgM3 === 1800);
  assert.ok(layer, "the inspector stored the declared density");
  assert.equal(layer.wastePercent, 5); assert.equal(layer.supplierReference, "Brick supplier quote 7"); assert.equal(layer.rateRevision, "R2"); assert.equal(layer.rateM2, 85);

  // 3. The breakdown now shows the declared assumptions and the arithmetic holds.
  await page.getByRole("button", { name: "Materials & cost" }).click();
  await section.waitFor(); await openAll();
  const resolved = (await section.locator("details > ul > li").filter({ hasText: "Brick supplier quote 7" }).first());
  const text = await resolved.innerText();
  assert.match(text, /density 1800 kg\/m³/);
  assert.match(text, /waste 5%/);
  assert.match(text, /rate Brick supplier quote 7 R2/);
  assert.match(text, /Waste 5% is added for ordering and excluded from the net quantity/);
  assert.doesNotMatch(text, /Unresolved/);
  const net = num(text, /([\d.]+) m² net/, "net"), order = num(text, /([\d.]+) m² to order/, "order");
  const volume = num(text, /Volume ([\d.]+) m³/, "volume"), weight = num(text, /weight ([\d.]+) kg/, "weight");
  near(order, net * 1.05, 0.002, "order area is net plus the 5% waste");
  near(weight, volume * 1800, 0.0005 * 1800 + 0.05, "weight is volume times the declared density");
  const statusAfter = await section.locator("p[role=status]").filter({ hasText: /material lines/ }).innerText();
  const unresolvedAfter = num(statusAfter, /(\d+) unresolved/, "unresolved after");
  assert.equal(unresolvedAfter, unresolvedBefore - 2, "the weight and unpriced notes for that one line are cleared");
  await shot("02-breakdown-after-declaring.png", "The same layer after declaring density, waste, supplier, revision and rate: nothing unresolved, arithmetic consistent", section);
  check("declared-assumptions-resolve", { net, order, volume, weight, unresolvedBefore, unresolvedAfter });

  // 4. Reload keeps the declared assumptions.
  await page.reload(); await settle();
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace" }).click();
  await page.locator("svg.architect-plan").waitFor();
  await page.getByRole("button", { name: "Materials & cost" }).click();
  await section.waitFor(); await openAll();
  const again = await (await section.locator("details > ul > li").filter({ hasText: "Brick supplier quote 7" }).first()).innerText();
  assert.match(again, /density 1800 kg\/m³/); assert.match(again, /waste 5%/);
  await shot("03-after-reload.png", "After reload the breakdown still shows the declared assumptions", section);
  check("reload", { stillDeclared: true });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "t07-deterministic-walls.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`T-07 deterministic-walls acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
