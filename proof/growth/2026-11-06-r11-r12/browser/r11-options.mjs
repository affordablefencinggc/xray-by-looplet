// R-11 "Design options and comparisons": "Alternative model changes are inspectable against baseline." (wk-r11, 2026-11-06)
// Extends the newest R-11 journey (proof/growth/2026-10-30-review3d-design-button-components/browser/r11-design-option-button.mjs, one option A -> B on the
// demonstration design) to THREE options on one design, compared against the baseline and against each other, with the comparison read after an
// edit, after a reload and after a backup restore.
//   Option A  the demonstration design as loaded (baseline), saved in the 3D viewer's "Model revision comparison".
//   Option B  A with Wall 3 raised to 3000 mm and a new wall drawn (two clicks on the plan).
//   (Undo in Design until the walls are A's again: compared with Option A there must be no change.)
//   Option C  A with Wall 2 deleted (its review dialog confirmed) and Wall 1 raised to 3300 mm.
//   Option C2 C with Wall 4 raised to 2900 mm (an edit made AFTER C was compared and saved).
// Every comparison is checked against an ORACLE the harness computes itself: the design saved on the device is read (read only), the app's scene
// function builds each option's objects, and the harness hashes label + category + material + evidence + note + vertices + indices per object id
// and works out added / removed / changed by plain equality. The app's list must equal that set exactly, row by row (id and label), with the counts.
// Reload: the page is reloaded and the saved options are compared again from the stored list. Backup: a project backup is taken and restored into a
// fresh browser profile; whether the options travel with it is READ and RECORDED as a boundary probe (it does not decide pass or fail).
// All checks are soft (the journey carries on after one fails) so an expected-red run can name exactly which checks go red.
//   node r11-options.mjs <base url> [--expect-red --red-name=<name> --expect-fail=<id,id,...>]
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, modelPixels, repoRootOf, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { showDesignWithButton, openDesignWithButton } from "./button-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((v) => v.startsWith("http")) ?? "http://127.0.0.1:8124/";
const red = process.argv.includes("--expect-red");
const redName = (process.argv.find((v) => v.startsWith("--red-name=")) ?? "--red-name=red").slice("--red-name=".length);
const expectFail = (process.argv.find((v) => v.startsWith("--expect-fail=")) ?? "--expect-fail=").slice("--expect-fail=".length).split(",").filter(Boolean).sort();
const runsName = red ? `runs-r11-red-${redName}` : "runs-r11";
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim(); } catch { return null; } };
const MID = String.fromCharCode(0xb7), EM = String.fromCharCode(0x2014);
const ascii = (s) => String(s ?? "").replace(/[^\x09\x0a\x0d\x20-\x7e]/g, (c) => (c === EM ? "-" : c === MID ? "|" : "?"));
const MODEL = 'canvas[aria-label="Interactive source building model"]';
const evidence = { schema: "xray.r11.three-options-against-baseline/v1", baseUrl, mode: red ? `expected-red:${redName}` : "green", expectedFailingChecks: red ? expectFail : null,
  startedAt: new Date().toISOString(), source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]), srcDiff: red ? git(["diff", "--", "src"]) : "" },
  input: "Playwright bundled Chromium headless, fresh context per viewport; real clicks, typing and two pointer clicks on the plan; the design is shown with the Show my design button; a download and a file chooser for the backup",
  runs: [], screenshots: [], failures: [], browserErrors: [] };

// ---------------------------------------------------------------- reading the app (read only)
/** The design saved on the device, and the objects the app's own scene function builds from it, each hashed by plain content. */
async function snapshot(page) {
  return page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const { buildDesignedScene } = await import("/src/studio/architect/designedScene.ts");
    const raw = localStorage.getItem("xray:architect:v1:" + encodeURIComponent(useStudio.getState().job.id));
    const stored = JSON.parse(raw), p = stored.walls ? stored : stored.project ?? stored.value ?? null;
    const scene = buildDesignedScene(p), enc = new TextEncoder(), objects = {};
    const hex = async (text) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(text))), (b) => b.toString(16).padStart(2, "0")).join("");
    for (const o of scene.objects) {
      // h: everything the app signs (label, category, material, evidence, note, vertices, indices); hp: the same without the geometry.
      const plain = JSON.stringify([o.label, o.category, o.material, o.evidenceState, o.note ?? ""]);
      const full = JSON.stringify([o.label, o.category, o.material, o.evidenceState, o.note ?? "", Array.from(o.positions), Array.from(o.indices)]);
      objects[o.id] = { label: o.label, h: await hex(full), hp: await hex(plain) };
    }
    return { revision: p.revision, walls: p.walls.map((w) => ({ id: w.id, name: w.name, height: w.height })), objects };
  });
}
const storedRevisions = (page) => page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("xray:model-revisions:v1:")).map((k) => {
  const a = JSON.parse(localStorage.getItem(k));
  return { key: k, format: a.format, revisions: a.revisions.map((r) => ({ id: r.id, label: r.label, sceneSha256: r.identity.sceneSha256, objectIds: r.objects.map((o) => o.id).sort() })) };
}));
function expectedDiff(base, cur) {
  const added = [], removed = [], changed = [];
  for (const [id, o] of Object.entries(cur.objects)) { const b = base.objects[id]; if (!b) added.push(id); else if (b.h !== o.h) changed.push(id); }
  for (const id of Object.keys(base.objects)) if (!cur.objects[id]) removed.push(id);
  // geometryOnly: changed objects whose label, category, material, evidence and note are the same: only their vertices or indices differ
  const geometryOnly = changed.filter((id) => base.objects[id].hp === cur.objects[id].hp).sort();
  return { added: added.sort(), removed: removed.sort(), changed: changed.sort(), geometryOnly, unchanged: Object.keys(cur.objects).length - added.length - changed.length };
}
const sortedEq = (a, b) => a.length === b.length && [...a].sort().every((v, i) => v === [...b].sort()[i]);
const wallSig = (walls) => [...walls].map((w) => `${w.id}:${w.height}`).sort().join("|");

// ---------------------------------------------------------------- the comparison panel
async function openRevisionPanel(page) {
  const panel = page.getByTestId("model-revision-comparison");
  await panel.waitFor({ state: "attached", timeout: 60000 });
  await panel.scrollIntoViewIfNeeded();
  if (!(await panel.evaluate((el) => el.open))) await panel.locator("summary").click();
  return panel;
}
const savedCount = async (page) => Number(((await page.getByTestId("model-revision-comparison").locator("summary").innerText()).match(/(\d+) saved/) ?? [])[1] ?? NaN);
async function saveRevision(page, label) {
  await openRevisionPanel(page);
  await page.getByTestId("model-revision-label").fill(label);
  await page.getByTestId("model-revision-save").click();
  await page.getByTestId("model-revision-baseline").waitFor({ state: "visible" });
  await page.waitForTimeout(400);
}
async function chooseBaseline(page, label) {
  const select = page.getByTestId("model-revision-baseline");
  const option = select.locator("option", { hasText: new RegExp(`^${label} ${MID} `) }).first();
  if (!(await option.count())) throw Error(`no saved option labelled "${label}" in the baseline list: ${ascii((await select.locator("option").allInnerTexts()).join(" / "))}`);
  await select.selectOption(await option.getAttribute("value"));
}
async function compareWith(page, label) {
  await openRevisionPanel(page);
  await chooseBaseline(page, label);
  await page.getByTestId("model-revision-compare").click();
  const diff = page.getByTestId("model-revision-diff");
  await diff.waitFor({ state: "visible", timeout: 20000 });
  await diff.scrollIntoViewIfNeeded();
  const counts = { added: Number(await diff.getAttribute("data-added-count")), removed: Number(await diff.getAttribute("data-removed-count")), changed: Number(await diff.getAttribute("data-changed-count")) };
  const rows = {};
  for (const kind of ["added", "removed", "changed"]) {
    const texts = (await diff.locator(`[data-change-kind="${kind}"]`).allInnerTexts()).map((t) => t.replace(/\s+/g, " ").trim());
    rows[kind] = texts.map((t) => { const parts = t.split(` ${MID} `); return { label: parts[1], id: (parts[2] ?? "").split(" ")[0] }; });
  }
  const header = (await diff.locator("p").first().innerText()).replace(/\s+/g, " ");
  const status = (await diff.locator('p[role="status"]').allInnerTexts()).map((t) => t.trim());
  return { counts, rows, header, status };
}
/** compareWith that hands back the failure instead of throwing, so a missing option fails its own check and the journey carries on. */
async function tryCompare(page, label) { try { return await compareWith(page, label); } catch (error) { return { error }; } }
/** The app's lists must be the oracle's, id for id and label for label, with the counts and the "unchanged" figure. Throws naming the first difference. */
function verifyDiff(read, base, cur, baselineLabel) {
  if (read.error) throw read.error;
  const want = expectedDiff(base, cur);
  if (!read.header.startsWith(`Compared with ${baselineLabel}:`)) throw Error(`the comparison names its baseline: want "Compared with ${baselineLabel}:", read "${ascii(read.header).slice(0, 80)}"`);
  const problems = [];
  for (const kind of ["added", "removed", "changed"]) {
    const ids = read.rows[kind].map((r) => r.id);
    if (read.counts[kind] !== ids.length) problems.push(`${kind}: count ${read.counts[kind]} but ${ids.length} rows`);
    if (!sortedEq(ids, want[kind])) problems.push(`${kind}: app lists [${ids.map((i) => i.replace(/-[0-9a-f]{8}-[0-9a-f-]{20,}/g, "-..").slice(0, 28)).join(", ")}] (${ids.length}), oracle [${want[kind].map((i) => i.replace(/-[0-9a-f]{8}-[0-9a-f-]{20,}/g, "-..").slice(0, 28)).join(", ")}] (${want[kind].length})`);
    for (const r of read.rows[kind]) {
      const object = kind === "removed" ? base.objects[r.id] : cur.objects[r.id];
      if (object && r.label !== object.label) problems.push(`${kind} ${r.id}: label "${ascii(r.label)}" is not "${ascii(object.label)}"`);
    }
  }
  const unchanged = Number((read.header.match(/(\d+) unchanged/) ?? [])[1]);
  if (unchanged !== want.unchanged) problems.push(`unchanged: app ${unchanged}, oracle ${want.unchanged}`);
  if (problems.length) throw Error(problems.join("; ").slice(0, 700));
  return { added: want.added.length, removed: want.removed.length, changed: want.changed.length, geometryOnly: want.geometryOnly.length, unchanged: want.unchanged, ids: { added: want.added, removed: want.removed, changed: want.changed } };
}

// ---------------------------------------------------------------- the Design workspace, with the UI
async function goDesign(page) {
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.waitForTimeout(1500);
  const tree = page.locator("details.arch-design-tree");
  await tree.waitFor({ timeout: 30000 });
  if (!(await tree.evaluate((el) => el.open))) await tree.locator("summary").click();
  return tree;
}
async function pickWall(page, tree, name) {
  if (!(await tree.evaluate((el) => el.open))) await tree.locator("summary").click();
  const button = tree.getByRole("button", { name, exact: true });
  await button.scrollIntoViewIfNeeded();
  await button.click({ timeout: 15000 });
}
async function typeHeight(page, mm) {
  const field = page.getByLabel("Wall height mm", { exact: true });
  await field.click();
  await page.keyboard.press("Control+A");
  await page.keyboard.type(String(mm));
  await page.keyboard.press("Enter");
  await page.waitForTimeout(800);
}
async function raiseWall(page, tree, name, mm) { await pickWall(page, tree, name); await typeHeight(page, mm); }
async function deleteWall(page, tree, name) {
  await pickWall(page, tree, name);
  await page.getByRole("button", { name: /^Delete selected wall/ }).click();
  const review = page.locator("dialog.workspace-dialog[open]");
  await review.waitFor();
  const words = (await review.innerText()).replace(/\s+/g, " ").slice(0, 300);
  await review.getByRole("button", { name: "Confirm design change" }).click();
  await page.waitForTimeout(800);
  return words;
}
async function drawWall(page) {
  const plan = page.locator("svg.architect-plan").first();
  await plan.waitFor({ timeout: 30000 });
  await plan.click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press("Escape");
  await page.keyboard.press("w");
  const box = await plan.boundingBox();
  await page.mouse.click(box.x + box.width * 0.30, box.y + box.height * 0.40);
  await page.mouse.click(box.x + box.width * 0.30, box.y + box.height * 0.62);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(800);
}
async function undoUntil(page, wantSig) {
  for (let presses = 0; presses < 8; presses++) {
    const now = await snapshot(page);
    if (wallSig(now.walls) === wantSig) return presses;
    await page.getByRole("button", { name: /^Undo/ }).first().click();
    await page.waitForTimeout(700);
  }
  throw Error("Undo did not bring the walls back to the baseline's");
}
async function showLatest(page) {
  const words = await showDesignWithButton(page);
  await page.locator(MODEL).first().waitFor({ state: "visible", timeout: 90000 });
  await page.waitForTimeout(2200);
  await openRevisionPanel(page);
  return words;
}

// ---------------------------------------------------------------- backup (as the R-12 backup journey does it)
async function openBackups(page) {
  const direct = page.locator("button.backup-trigger").first();
  if (!(await direct.isVisible().catch(() => false))) { await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(400); }
  await page.locator("button.backup-trigger").first().click();
  await page.getByText("Keep a named copy of this project").waitFor();
}

async function runOne(browser, vp) {
  const errors = [], run = { name: vp.name, checks: [], boundary: [], notes: {} };
  evidence.runs.push(run);
  const packagePath = join(packageDir, `.tmp-${vp.name}-package.json`);
  let P1 = null, P2 = null;
  const shot = async (page, file, label) => {
    mkdirSync(join(packageDir, runsName, vp.name), { recursive: true });
    const relative = `${runsName}/${vp.name}/${file}`, bytes = await page.screenshot({ path: join(packageDir, relative) });
    evidence.screenshots.push({ file: relative, label, bytes: bytes.length, sha256: sha(bytes) });
  };
  const check = async (id, fn) => {
    try { const detail = await fn(); run.checks.push({ id, pass: true, detail: detail ?? null }); return true; }
    catch (error) { run.checks.push({ id, pass: false, error: ascii(String(error?.message ?? error)).slice(0, 700) }); return false; }
  };
  try {
    // ---- Option A: the baseline
    P1 = await boot(browser, vp, baseUrl, errors);
    let page = P1.page;
    run.notes.firstButton = await openDesignWithButton(page);
    const snapA = await snapshot(page);
    run.notes.wallsA = snapA.walls.map((w) => `${w.name}:${w.height}`);
    const wall = (name) => snapA.walls.find((w) => w.name === name);
    await openRevisionPanel(page);
    await saveRevision(page, "Option A");
    await shot(page, "01-option-a-baseline-saved.png", "Option A saved as the baseline");
    await check("a-baseline-saved", async () => {
      const stored = await storedRevisions(page);
      if (stored.length !== 1 || stored[0].revisions.length !== 1) throw Error(`stored lists: ${JSON.stringify(stored.map((s) => s.revisions.length))}`);
      const [r] = stored[0].revisions;
      if (r.label !== "Option A") throw Error(`label ${r.label}`);
      if (!sortedEq(r.objectIds, Object.keys(snapA.objects))) throw Error("the stored baseline's object ids are not the design's objects");
      if ((await savedCount(page)) !== 1) throw Error("the panel does not say 1 saved");
      return { objects: r.objectIds.length, sceneSha256: r.sceneSha256.slice(0, 12) };
    });

    // ---- Option B: raise Wall 3, draw a new wall
    let tree = await goDesign(page);
    await raiseWall(page, tree, "Wall 3", 3000);
    await drawWall(page);
    const snapB = await snapshot(page);
    run.notes.wallsB = snapB.walls.map((w) => `${w.name}:${w.height}`);
    run.notes.designEditsB = { addedWalls: snapB.walls.filter((w) => !snapA.walls.some((a) => a.id === w.id)).map((w) => w.name), wall3: snapB.walls.find((w) => w.id === wall("Wall 3").id)?.height };
    await showLatest(page);
    run.notes.buttonB = "Show my latest design";
    let read = await tryCompare(page, "Option A");
    await shot(page, "02-option-b-compared-with-a.png", "Option B compared with Option A");
    await check("b-vs-a", async () => verifyDiff(read, snapA, snapB, "Option A"));
    await check("b-highlight-added-wall", async () => {
      await page.locator(MODEL).first().scrollIntoViewIfNeeded();
      await page.getByRole("button", { name: "Roof on", exact: true }).click();
      await page.getByRole("button", { name: "Roof off", exact: true }).waitFor();
      await page.waitForTimeout(1200);
      await page.locator(MODEL).first().scrollIntoViewIfNeeded();
      const before = await modelPixels(page, MODEL);
      const wantId = expectedDiff(snapA, snapB).added[0];
      if (!wantId) throw Error("the oracle has no added object");
      const row = page.getByTestId("model-revision-diff").locator('[data-change-kind="added"]', { hasText: wantId }).first();
      await row.scrollIntoViewIfNeeded();
      await row.getByRole("button", { name: "Highlight in model" }).click();
      await page.waitForFunction(({ sel, id }) => (document.querySelector(sel)?.getAttribute("data-selected-part") ?? "").includes(id), { sel: MODEL, id: wantId }, { timeout: 15000 });
      await page.waitForTimeout(900);
      await page.locator(MODEL).first().scrollIntoViewIfNeeded();
      const after = await modelPixels(page, MODEL);
      await shot(page, "02b-option-b-added-wall-highlighted.png", "Option B: the added wall highlighted in the model, roof off");
      if (!(before && after && before.hash !== after.hash)) throw Error("highlighting the added wall did not change the drawn model");
      return { selectedPart: await page.locator(MODEL).first().getAttribute("data-selected-part"), beforeHash: before.hash, afterHash: after.hash };
    });
    await saveRevision(page, "Option B");
    await check("b-saved-next-to-a", async () => {
      const [list] = await storedRevisions(page);
      const labels = list.revisions.map((r) => r.label);
      if (JSON.stringify(labels) !== JSON.stringify(["Option B", "Option A"])) throw Error(`stored labels ${JSON.stringify(labels)}`);
      if (!sortedEq(list.revisions[0].objectIds, Object.keys(snapB.objects)) || !sortedEq(list.revisions[1].objectIds, Object.keys(snapA.objects))) throw Error("a stored option's object ids are not that option's objects");
      if ((await savedCount(page)) !== 2) throw Error("the panel does not say 2 saved");
      return labels;
    });

    // ---- back to the baseline: nothing to report
    tree = await goDesign(page);
    run.notes.undoPresses = await undoUntil(page, wallSig(snapA.walls));
    const snapBack = await snapshot(page);
    await showLatest(page);
    read = await tryCompare(page, "Option A");
    await shot(page, "03-undone-design-compared-with-a.png", "Design undone to Option A's walls, compared with Option A");
    await check("back-to-baseline-shows-no-change", async () => {
      const detail = verifyDiff(read, snapA, snapBack, "Option A");
      if (detail.added || detail.removed || detail.changed) throw Error(`oracle says ${JSON.stringify(detail)}`);
      if (!read.status.some((t) => /No object changes were found by identity/.test(t))) throw Error(`status text: ${ascii(read.status.join(" / "))}`);
      return { ...detail, designRevisionA: snapA.revision, designRevisionNow: snapBack.revision };
    });

    // ---- Option C: delete Wall 2, raise Wall 1
    tree = await goDesign(page);
    run.notes.deleteReview = ascii(await deleteWall(page, tree, "Wall 2"));
    await raiseWall(page, tree, "Wall 1", 3300);
    const snapC = await snapshot(page);
    run.notes.wallsC = snapC.walls.map((w) => `${w.name}:${w.height}`);
    await showLatest(page);
    read = await tryCompare(page, "Option A");
    await shot(page, "04-option-c-compared-with-a.png", "Option C compared with Option A");
    await check("c-vs-a", async () => verifyDiff(read, snapA, snapC, "Option A"));
    read = await tryCompare(page, "Option B");
    await shot(page, "05-option-c-compared-with-b.png", "Option C compared with Option B (one option against another)");
    await check("c-vs-b", async () => verifyDiff(read, snapB, snapC, "Option B"));
    await saveRevision(page, "Option C");
    await check("c-saved-three-options", async () => {
      const [list] = await storedRevisions(page);
      const labels = list.revisions.map((r) => r.label);
      if (JSON.stringify(labels) !== JSON.stringify(["Option C", "Option B", "Option A"])) throw Error(`stored labels ${JSON.stringify(labels)}`);
      if (!sortedEq(list.revisions[0].objectIds, Object.keys(snapC.objects))) throw Error("Option C's stored object ids are not its objects");
      if ((await savedCount(page)) !== 3) throw Error("the panel does not say 3 saved");
      return labels;
    });

    // ---- an edit after the comparison: Option C2
    // a comparison is on screen (Option A if it can be chosen, else Option C) when the design is edited
    let preEdit = await tryCompare(page, "Option A");
    if (preEdit.error) preEdit = await tryCompare(page, "Option C");
    tree = await goDesign(page);
    await raiseWall(page, tree, "Wall 4", 2900);
    const snapC2 = await snapshot(page);
    run.notes.wallsC2 = snapC2.walls.map((w) => `${w.name}:${w.height}`);
    await showLatest(page);
    await check("edit-after-compare-clears-the-old-result", async () => {
      if (preEdit.error) throw Error("no comparison could be put on screen before the edit, so there was nothing to clear");
      const shown = await page.getByTestId("model-revision-diff").count();
      if (shown) throw Error(`the comparison made before the edit is still shown (${ascii(await page.getByTestId("model-revision-diff").locator("p").first().innerText())})`);
      return { diffShown: shown };
    });
    read = await tryCompare(page, "Option C");
    await shot(page, "06-edited-c2-compared-with-c.png", "Option C edited afterwards (Wall 4 raised), compared with Option C");
    await check("c2-vs-c", async () => {
      const detail = verifyDiff(read, snapC, snapC2, "Option C");
      if (detail.changed < 1) throw Error("the oracle found no change from the Wall 4 edit");
      return detail;
    });

    // ---- reload: the saved options are still there and compare the same
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 });
    await page.waitForTimeout(2200);
    run.notes.buttonAfterReload = await showDesignWithButton(page);
    await page.locator(MODEL).first().waitFor({ state: "visible", timeout: 90000 });
    await page.waitForTimeout(2200);
    await openRevisionPanel(page);
    await check("reload-keeps-the-three-options", async () => {
      const [list] = await storedRevisions(page);
      const labels = list.revisions.map((r) => r.label);
      if (JSON.stringify(labels) !== JSON.stringify(["Option C", "Option B", "Option A"])) throw Error(`stored labels after reload ${JSON.stringify(labels)}`);
      if ((await savedCount(page)) !== 3) throw Error(`the panel says ${await savedCount(page)} saved after the reload`);
      const listed = (await page.getByTestId("model-revision-baseline").locator("option").allInnerTexts()).map((t) => t.split(` ${MID} `)[0]);
      if (JSON.stringify(listed) !== JSON.stringify(["Option C", "Option B", "Option A"])) throw Error(`the baseline list reads ${JSON.stringify(listed)}`);
      return listed;
    });
    const snapNow = await snapshot(page);
    await check("reload-design-is-still-c2", async () => {
      if (wallSig(snapNow.walls) !== wallSig(snapC2.walls)) throw Error("the design after the reload is not Option C2");
      return snapNow.walls.map((w) => `${w.name}:${w.height}`);
    });
    read = await tryCompare(page, "Option B");
    await shot(page, "07-after-reload-c2-compared-with-b.png", "After a reload: the current design compared with Option B");
    await check("reload-current-vs-b", async () => verifyDiff(read, snapB, snapNow, "Option B"));
    read = await tryCompare(page, "Option A");
    await shot(page, "08-after-reload-c2-compared-with-a.png", "After a reload: the current design compared with Option A");
    await check("reload-current-vs-a", async () => verifyDiff(read, snapA, snapNow, "Option A"));

    // ---- backup: do the options travel? (a boundary probe, read and recorded; it does not decide pass or fail)
    await openBackups(page);
    await page.getByLabel("Backup name", { exact: true }).fill("Options handoff");
    await page.getByRole("button", { name: "Save project backup" }).click();
    await page.getByText("saved and verified on this device").waitFor({ timeout: 90000 });
    const downloadWait = page.waitForEvent("download", { timeout: 60000 });
    await page.locator(".backup-item").first().getByRole("button", { name: "Download", exact: true }).click();
    const download = await downloadWait;
    await download.saveAs(packagePath);
    const packageText = readFileSync(packagePath, "utf8"), pkg = JSON.parse(packageText);
    const sentRevisions = await storedRevisions(page);
    await P1.context.close(); P1 = null;
    P2 = await boot(browser, vp, baseUrl, errors);
    page = P2.page;
    await openBackups(page);
    await page.locator('input[aria-label="Import project backup file"]').setInputFiles(packagePath);
    await page.getByRole("heading", { name: "Review imported backup" }).waitFor({ timeout: 60000 });
    await page.getByRole("button", { name: "Review restore impact" }).click();
    const restore = page.getByRole("button", { name: "Restore this snapshot and reload" });
    await restore.waitFor({ timeout: 60000 });
    const reviewText = (await page.locator('section[aria-label="Restore impact review"]').innerText()).replace(/\s+/g, " ");
    await restore.click();
    await page.waitForLoadState("domcontentloaded");
    const open = page.getByRole("button", { name: "Open workspace" });
    await open.waitFor({ timeout: 90000 });
    await open.click();
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
    await page.waitForTimeout(2500);
    const received = await storedRevisions(page);
    const snapRestored = await snapshot(page);
    await showDesignWithButton(page);
    await page.locator(MODEL).first().waitFor({ state: "visible", timeout: 90000 });
    await page.waitForTimeout(2000);
    await openRevisionPanel(page);
    const summaryText = (await page.getByTestId("model-revision-comparison").locator("summary").innerText()).replace(/\s+/g, " ");
    await shot(page, "09-restored-profile-revision-panel.png", "A fresh profile after restoring the project backup: the revision panel");
    run.boundary.push({
      id: "backup-carries-the-saved-options",
      sentSavedLists: sentRevisions.map((s) => s.revisions.map((r) => r.label)),
      packageRecordKeys: Object.keys(pkg.records), packageMentionsRevisionFormat: packageText.includes("xray.model-revisions"),
      restoreReviewListsSavedOptions: /model revision|saved option|revision comparison/i.test(reviewText), restoreReviewText: ascii(reviewText).slice(0, 1600), restoredStoredLists: received.map((s) => s.revisions.map((r) => r.label)),
      restoredPanelSummary: ascii(summaryText), restoredDesignIsC2: wallSig(snapRestored.walls) === wallSig(snapC2.walls),
      carried: received.length > 0 || /[1-9]\d* saved/.test(summaryText),
    });
  } catch (error) {
    run.journeyError = ascii(String(error?.message ?? error)).split("\n").slice(0, 4).join(" ");
    evidence.failures.push({ viewport: vp.name, error: run.journeyError });
    if (!red) console.error(error);
  } finally {
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${ascii(e)}`));
    for (const p of [P1, P2]) await p?.context.close().catch(() => {});
    rmSync(packagePath, { force: true });
  }
}

const browser = await chromium.launch({ headless: true });
try { for (const vp of viewports) await runOne(browser, vp); } finally { await browser.close(); }
evidence.finishedAt = new Date().toISOString();
for (const run of evidence.runs) run.failedChecks = run.checks.filter((c) => !c.pass).map((c) => c.id).sort();
if (red) {
  const matches = evidence.runs.map((run) => !run.journeyError && JSON.stringify(run.failedChecks) === JSON.stringify(expectFail));
  evidence.result = matches.length === viewports.length && matches.every(Boolean) ? "RED-AS-EXPECTED" : "NOT-AS-EXPECTED";
} else {
  evidence.result = evidence.runs.length === viewports.length && evidence.runs.every((run) => !run.journeyError && run.failedChecks.length === 0) && evidence.browserErrors.length === 0 ? "PASS" : "FAIL";
}
const file = join(import.meta.dirname, red ? `r11-options-red-${redName}.json` : "r11-options-green.json");
writeFileSync(file, JSON.stringify(evidence, null, 2).replace(/[^\x00-\x7f]/g, (c) => "\\u" + c.charCodeAt(0).toString(16).padStart(4, "0")) + "\n");
console.log(JSON.stringify({ result: evidence.result, expectedFailing: red ? expectFail : undefined, perViewport: evidence.runs.map((r) => ({ name: r.name, passed: r.checks.filter((c) => c.pass).length, failed: r.failedChecks, journeyError: r.journeyError })), browserErrors: evidence.browserErrors.slice(0, 5) }, null, 2));
if (red ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exitCode = 1;
