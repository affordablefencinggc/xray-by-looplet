// D-10 acceptance: in the plan revision overlay, added and deleted geometry is inspectable with alignment controls.
// A synthetic design with two issued revisions (a wall added, one removed, one lengthened) is compared in the Sheets panel. Each
// element is looked up by its entity id inside the earlier (rose) and later (blue) layers; the alignment inputs (x, y, rotation) are
// typed with the real keyboard and the resulting transform and the measured shift of an unchanged wall are checked; stored issue
// records must stay byte-identical (the alignment is a preview only).
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the B-04, D-14 and D-15 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { seed } from "./d10-seed.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const ROSE = "rgb(179, 60, 104)", BLUE = "rgb(23, 106, 175)";
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.d10.revision-overlay/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/architect/RevisionOverlay.tsx", "src/studio/architect/revisionOverlayGeometry.ts", "src/studio/architect/revisionDelta.ts", "src/studio/architect/revisionClouding.ts", "src/studio/architect/DrawingPrimitives.tsx"]) },
  input: "Playwright locator clicks and real keyboard typing (CDP input, pointerType mouse); no touch tap", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-d10-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const panel = page.locator("section.arch-revision-delta-control");
  const overlay = panel.locator("details.revision-overlay");
  const shot = async (file, label) => {
    await overlay.evaluate(e => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(250);
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const open = async () => {
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Architectural workspace" }).click();
    await page.getByRole("button", { name: "sheets", exact: false }).first().click();
    await panel.waitFor();
    if (!(await panel.locator("details.arch-revision-delta-details").evaluate(d => d.open))) await panel.locator("details.arch-revision-delta-details > summary").click();
    const select = panel.locator("select.arch-delta-target-select"); await select.focus();
    for (let i = 0; i < 6 && !(await select.evaluate(s => s.selectedOptions[0].textContent)).startsWith("Rev B"); i++) await page.keyboard.press("ArrowDown");
    if (!(await overlay.evaluate(d => d.open))) await overlay.locator("summary").click();
    await overlay.locator("svg.revision-overlay-plan").waitFor();
  };
  /** Entity lookup in a layer: count of drawn parts, their stroke colour and width. */
  const entity = (id, layer) => page.evaluate(([id, layer]) => { const els = [...document.querySelectorAll(`g[data-overlay-layer="${layer}"] [data-entity-id="${id}"]`)]; const cs = els[0] ? getComputedStyle(els[0]) : null; return { parts: els.length, stroke: cs?.stroke ?? null, width: cs ? Number(cs.strokeWidth.replace("px", "")) : null }; }, [id, layer]);
  const transform = () => page.evaluate(() => document.querySelector('g[data-overlay-layer="earlier"]')?.getAttribute("transform") ?? null);
  const storedIssues = () => page.evaluate(() => { const k = Object.keys(localStorage).find(key => /^xray:architect:v1:[^:]+$/.test(key)); return JSON.stringify(JSON.parse(localStorage.getItem(k)).issues); });
  /** Centre of an entity in the overlay svg's own user space (model millimetres), including its layer transform. */
  const centre = (id, layer) => page.evaluate(([id, layer]) => { const svg = document.querySelector("svg.revision-overlay-plan"), el = document.querySelector(`g[data-overlay-layer="${layer}"] [data-entity-id="${id}"]`); const b = el.getBBox(), m = svg.getScreenCTM().inverse().multiply(el.getScreenCTM()); const p = new DOMPoint(b.x + b.width / 2, b.y + b.height / 2).matrixTransform(m); return { x: p.x, y: p.y }; }, [id, layer]);
  const type = async (label, value) => { const f = overlay.getByLabel(label.replace(" (°)", ""), { exact: true }); await f.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(String(value)); await page.keyboard.press("Tab"); await page.waitForTimeout(200); };

  await page.goto(baseUrl); await settle();
  const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
  const seeded = await page.evaluate(`(${seed.toString()})(${JSON.stringify(jobId)})`);
  await page.reload(); await settle(); await open();
  const issues = await storedIssues();
  const REMOVED = seeded.changed.dropped, ADDED = seeded.changed.added, CHANGED = seeded.changed.lengthened;
  // An unchanged wall: any wall id that is neither added, removed nor changed and is drawn in both layers.
  const wallIds = await page.evaluate(() => { const k = Object.keys(localStorage).find(key => /^xray:architect:v1:[^:]+$/.test(key)); return JSON.parse(localStorage.getItem(k)).issues[0].snapshot.walls.map(w => w.id); });
  let UNCHANGED = null;
  for (const id of wallIds) if (![REMOVED, ADDED, CHANGED, seeded.changed.draftHeight].includes(id) && (await entity(id, "earlier")).parts > 0 && (await entity(id, "later")).parts > 0) { UNCHANGED = id; break; }
  assert.ok(UNCHANGED, "an unchanged wall is drawn in both layers");

  // 1. Added and deleted geometry is told apart by layer and colour; changed geometry is in both, heavier.
  const removed = { earlier: await entity(REMOVED, "earlier"), later: await entity(REMOVED, "later") };
  const added = { earlier: await entity(ADDED, "earlier"), later: await entity(ADDED, "later") };
  const changed = { earlier: await entity(CHANGED, "earlier"), later: await entity(CHANGED, "later") };
  const same = { earlier: await entity(UNCHANGED, "earlier"), later: await entity(UNCHANGED, "later") };
  assert.ok(removed.earlier.parts > 0 && removed.later.parts === 0, "the removed wall is only in the earlier layer");
  assert.equal(removed.earlier.stroke, ROSE); assert.ok(removed.earlier.width >= 28);
  assert.ok(added.later.parts > 0 && added.earlier.parts === 0, "the added wall is only in the later layer");
  assert.equal(added.later.stroke, BLUE); assert.ok(added.later.width >= 28);
  assert.ok(changed.earlier.parts > 0 && changed.later.parts > 0, "the changed wall is in both layers");
  assert.ok(changed.earlier.width >= 28 && changed.later.width >= 28, "the changed wall has heavy outlines in both");
  assert.ok(same.earlier.parts > 0 && same.later.parts > 0 && same.earlier.width < 28 && same.later.width < 28, "an unchanged wall is in both layers with the ordinary outline");
  assert.equal(same.earlier.stroke, ROSE); assert.equal(same.later.stroke, BLUE);
  await shot("01-added-removed-changed.png", "Overlay of Rev A (rose) and Rev B (blue): the removed wall is rose only, the added wall blue only, the changed wall in both with heavy outlines");
  check("added-deleted-changed-by-layer", { removed, added, changed, unchanged: same, ids: { REMOVED, ADDED, CHANGED, UNCHANGED } });

  // 2. The detailed list beside it names the same elements.
  const cards = await panel.locator(".arch-delta-geometry-groups .arch-delta-card").evaluateAll(list => list.map(c => ({ badge: c.querySelector(".arch-delta-badge")?.textContent, text: c.textContent.replace(/\s+/g, " ").trim() })));
  assert.ok(cards.some(c => c.badge === "ADDED" && /Internal Partition/.test(c.text)) && cards.some(c => c.badge === "REMOVED" && /Temporary Screen/.test(c.text)) && cards.some(c => c.badge === "MODIFIED"));
  check("list-names-same-elements", { cards });

  // 3. Changed elements only hides everything unchanged in both layers.
  await overlay.getByLabel("Changed elements only", { exact: true }).click(); await page.waitForTimeout(200);
  assert.equal((await entity(UNCHANGED, "earlier")).parts + (await entity(UNCHANGED, "later")).parts, 0, "unchanged wall hidden");
  assert.ok((await entity(REMOVED, "earlier")).parts > 0 && (await entity(ADDED, "later")).parts > 0 && (await entity(CHANGED, "earlier")).parts > 0 && (await entity(CHANGED, "later")).parts > 0, "changed geometry stays");
  await shot("02-changed-only.png", "Changed elements only: just the removed, added and changed walls and what they carry");
  check("changed-only", { unchangedHidden: true });
  await overlay.getByLabel("Changed elements only", { exact: true }).click(); await page.waitForTimeout(200);

  // 4. Each layer can be hidden on its own.
  await overlay.getByLabel(/^Earlier . Rev A/).click(); await page.waitForTimeout(150);
  assert.equal(await page.locator('g[data-overlay-layer="earlier"]').count(), 0); assert.ok((await entity(ADDED, "later")).parts > 0);
  await overlay.getByLabel(/^Earlier . Rev A/).click(); await overlay.getByLabel(/^Later . Rev B/).click(); await page.waitForTimeout(150);
  assert.equal(await page.locator('g[data-overlay-layer="later"]').count(), 0); assert.ok((await entity(REMOVED, "earlier")).parts > 0);
  await overlay.getByLabel(/^Later . Rev B/).click(); await page.waitForTimeout(150);
  assert.equal(await page.locator("g[data-overlay-layer]").count() >= 2, true);
  check("layer-toggles", { ok: true });

  // 5. Alignment: x, y and rotation move only the earlier layer, by the amount typed, and nothing is saved.
  const before = await centre(UNCHANGED, "earlier"), laterCentre = await centre(UNCHANGED, "later");
  assert.ok(Math.hypot(before.x - laterCentre.x, before.y - laterCentre.y) < 1, "unaligned, an unchanged wall coincides in both layers");
  await type("Earlier x", 1500); await type("Earlier y", -800);
  assert.equal(await transform(), "translate(1500 -800) rotate(0)");
  const moved = await centre(UNCHANGED, "earlier"), later1 = await centre(UNCHANGED, "later");
  assert.ok(Math.abs(moved.x - before.x - 1500) < 1 && Math.abs(moved.y - before.y + 800) < 1, `earlier wall moved by (1500, -800): ${JSON.stringify([moved.x - before.x, moved.y - before.y])}`);
  assert.ok(Math.hypot(later1.x - laterCentre.x, later1.y - laterCentre.y) < 1, "the later layer did not move");
  await shot("03-aligned-x-y.png", "Earlier layer shifted 1500 mm right and 800 mm up: its copy of the unchanged wall no longer coincides");
  check("align-x-y", { transform: await transform(), shift: { x: moved.x - before.x, y: moved.y - before.y } });
  await type("Earlier rotation (°)", 15);
  assert.equal(await transform(), "translate(1500 -800) rotate(15)");
  await shot("04-aligned-rotated.png", "Earlier layer also rotated 15 degrees");
  check("align-rotation", { transform: await transform() });
  // Out-of-range input is clamped, not stored raw.
  await type("Earlier x", 5000000); await type("Earlier rotation (°)", 400);
  assert.equal(await transform(), "translate(1000000 -800) rotate(180)");
  check("alignment-is-clamped", { transform: await transform() });
  assert.equal(await storedIssues(), issues, "alignment is preview only: the stored issue records are byte-identical");
  const quantities = await panel.getByText("Total Wall Linear Run").first().evaluate(e => e.closest("tr")?.textContent.replace(/\s+/g, " ").trim() ?? e.parentElement.textContent);
  assert.match(quantities, /38\.00.*42\.00/);
  await overlay.getByRole("button", { name: "Reset alignment" }).click();
  assert.equal(await transform(), "translate(0 0) rotate(0)");
  const back = await centre(UNCHANGED, "earlier");
  assert.ok(Math.hypot(back.x - before.x, back.y - before.y) < 1, "reset puts the layers back in register");
  check("reset-and-records", { quantities, issuesSha256: sha(issues) });

  // 6. Reload: the overlay opens in register again and the stored issues are unchanged.
  await page.reload(); await settle(); await open();
  assert.equal(await transform(), "translate(0 0) rotate(0)");
  assert.equal(await storedIssues(), issues);
  assert.equal((await entity(ADDED, "later")).parts > 0 && (await entity(REMOVED, "earlier")).parts > 0, true);
  await shot("05-after-reload.png", "After reload the overlay is back in register and still tells added from removed");
  check("reload", { transform: await transform() });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "d10-revision-overlay.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`D-10 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
