// B-08 (wk-b12, 2026-11-07): "Accidental removal is recoverable with links and history intact" measured for a project that holds REAL TYPED CONTENT. Headless Chromium,
// a fresh profile per size, desktop 1280x800 and tablet 834x1112, real pointer events (the walls are drawn and selected with the pointer), real typing (project names, design
// name, address, revision and wall length), the real file chooser (a synthetic SVG drawing) and the real Backups and Project library screens. Expected values are computed from
// the typed inputs.  Storage is measured with the Z-09 / I-13 technique (storage-lib.mjs, verbatim copy of 2026-11-06-i13-i14/browser/lib.mjs): SHA-256 of every IndexedDB
// record and every localStorage record, before and after.
//
//   node b08-typed-bin.mjs <base url> [--expect-red=bin-forgets-history|restore-changes-registry|active-list-shows-binned] [--viewport=desktop|tablet]
//
// What the older B-08 packages did not measure: that the project's UNDO HISTORY and its saved BACKUPS survive the bin and the restore, that the registry comes back to its exact
// bytes for a project that holds a drawing and a typed design, that the assistant's tab for the project comes back (a link), and that the removal of a design object by accident
// (a wall) is recoverable with its typed length. Project 1 "Kept project": a drawing, a design typed in this order: wall length 4200 mm, design name "Plan K", address
// "7 Sample Lane", revision "C"; a saved backup "K1". Project 2 "Other project" beside it, with its own typed design.
//
// The checks are soft (recorded, the journey carries on) so a deliberate break can be required to fail exactly the checks predicted for it; the break is applied in place before
// the browser starts and restored byte for byte afterwards (blob hash and git diff recorded).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, shotWriter, finish, clean, sha, selectedViewports, viewportFilter, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";
import { snapshotStorage } from "./storage-lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8128/";
const redArg = (process.argv.find((a) => a.startsWith("--expect-red=")) ?? "").slice(13);
const red = Boolean(redArg);
// --before-tab-fix: the run on the code BEFORE the assistant-tab fix; its prediction (written first) is that exactly assistantTabBack fails at both sizes.
const beforeTabFix = process.argv.includes("--before-tab-fix");
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `b08-typed-bin${red ? "-red-" + redArg : ""}${beforeTabFix ? "-before-tab-fix" : ""}${vpSuffix}.json`);

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><title>Synthetic B-08 source</title><rect x="8" y="8" width="224" height="104" fill="none" stroke="#173b38" stroke-width="2"/></svg>';
const DRAWING = "b08-source-drawing.svg";
// What is typed (expected values are computed from these).
const T = { p1: { project: "Kept project", wallMm: 4200, design: "Plan K", address: "7 Sample Lane", revision: "C" }, p2: { project: "Other project", wallMm: 3000, design: "Plan O" } };
const UNTYPED = { design: "Untitled architectural design", address: "", revision: "A" }; // what the fields held before they were typed (the app's defaults)
// PREDICTIONS: written before any red run (committed before the red runs, see README).
const BREAKS = {
  // The line below was edited once, after the assistant-tab fix changed the text of the line it breaks (the function now keeps the written registry in a constant); the break and its prediction are the same.
  "bin-forgets-history": { file: "src/studio/projectRecycleBin.ts", from: 'const written = writeRegistry(storage, next, expectedRegistryRaw, "The move was not confirmed saved. Refresh the library to check its state.");',
    to: 'storage.removeItem("xray:architect:history:v1:" + encodeURIComponent(id)); const written = writeRegistry(storage, next, expectedRegistryRaw, "The move was not confirmed saved. Refresh the library to check its state.");',
    why: "moving a project to the bin also deletes its design's undo history", red: ["binLeavesEveryRecord", "everyRecordBack", "undoHistoryIntact"] },
  "restore-changes-registry": { file: "src/studio/projectRecycleBin.ts", from: "const { deletedAt: _gone, ...rest } = item; return rest;", to: "const { deletedAt: _gone, ...rest } = item; return { ...rest, archived: true };",
    why: "a restore from the bin sends the project to Archived and so does not put the registry back",
    // FIRST PREDICTION (committed in d972c6135, MISSED by the second attempt): ["restoredToActive", "registryBytesBack", "everyRecordBack"]. After the assistant-tab check was added, assistantTabBack fails too: the assistant keeps no tab for an
    // ARCHIVED project, so the tab the fix writes back is pruned again at once. Corrected prediction below, written after that run; the second attempt is kept as ...-SECOND-ATTEMPT-prediction-missed.json.
    red: ["assistantTabBack", "everyRecordBack", "registryBytesBack", "restoredToActive"] },
  // Added after the assistant-tab fix (commit 9f28a304d); PREDICTION written before its run: exactly assistantTabBack fails, at both sizes.
  "tab-restore-off": { file: "src/studio/projectRecycleBin.ts", from: "  restoreBinnedTab(storage, id);", to: "  /* restoreBinnedTab(storage, id); */",
    why: "Restore no longer puts the project's assistant tab back", red: ["assistantTabBack"] },
  "active-list-shows-binned": { file: "src/studio/projectRecycleBin.ts", from: ': !entry.deletedAt && Boolean(entry.archived) === (view === "archived"));', to: ': Boolean(entry.archived) === (view === "archived"));',
    why: "a binned project is still listed under Active", red: ["binnedGoneFromActive"] },
};
const brk = red ? BREAKS[redArg] : null;
if (red && !brk) { console.error("unknown break; one of " + Object.keys(BREAKS).join(", ")); process.exit(2); }
const original = brk ? { path: join(repoRoot, brk.file), bytes: readFileSync(join(repoRoot, brk.file)), blob: execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() } : null;
if (brk) {
  const text = original.bytes.toString("utf8");
  if (text.split(brk.from).length !== 2) { console.error("the line to break must occur exactly once in " + brk.file); process.exit(2); }
  writeFileSync(original.path, text.replace(brk.from, () => brk.to));
}
const SOURCE_PATHS = ["src/studio/projectRecycleBin.ts", "src/studio/projectRegistry.ts", "src/studio/ProjectLibrary.tsx", "src/studio/projectFailureText.ts", "src/studio/assistant/projectSwitch.ts", "src/studio/projectData.ts", "src/studio/architect/ArchitectWorkspace.tsx"];
const evidence = makeEvidence({ schema: "xray.b08.typed-bin/v1", baseUrl, mode: red ? "red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
evidence.break = redArg || null; evidence.breakWhy = brk?.why ?? null; evidence.typed = T; evidence.gaps = []; evidence.observations = [];
evidence.fixtures = { "synthetic drawing (inline SVG)": { name: DRAWING, sha256: sha(SVG) } };
const shotReal = shotWriter({ packageDir, evidence, red: false });
const shot = async (...args) => { if (!red) await shotReal(...args); };

const NAMES = {
  typedProject: "project 1 holds what was typed: drawing opened, design name, address, revision, and a wall whose two end points are 4200 mm apart",
  backupSaved: "the saved backup K1 is in the backup library with project 1's name",
  binnedGoneFromActive: "after Move to bin the project is not listed under Active or Archived and is listed in the Recycle bin with a 30 day period",
  binLeavesEveryRecord: "binning changes only the registry and the assistant's project tabs: every record of project 1 (design, design history, drawing rows) and of project 2 is byte for byte unchanged",
  backupsKeptWhileBinned: "the saved backup K1 is still in the backup library while the project is in the bin",
  restoredToActive: "Restore puts the project back under Active",
  registryBytesBack: "the registry is back to its exact bytes from before the bin",
  everyRecordBack: "after the restore every stored record is what it was before the bin, apart from the assistant's project tabs and the place remembered for them",
  assistantTabBack: "after Restore the assistant's project tabs are exactly what they were before the bin: the project's tab is back where it was",
  openedAfterRestore: "opened from the library the project is project 1: its name, the typed design, the typed wall length and the drawing's SHA-256 are what was typed and opened",
  undoHistoryIntact: "the design's undo history survived: three Undo steps give revision A, then no address, then the default design name, and three Redo steps give back C, 7 Sample Lane and Plan K",
  wallRemovalUndoable: "a wall removed by accident comes back with Undo, with its typed length of 4200 mm",
};

const ready = async (page) => { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000); };
const MAIN = (page, name) => page.getByRole("button", { name, exact: true }).first();
const DIALOGS = 'dialog[open], [role="dialog"]';
async function closeDialogs(page) {
  for (let i = 0; i < 6; i++) {
    const open = page.locator(DIALOGS);
    if (!(await open.count())) return;
    const closer = open.last().getByRole("button", { name: /^Close/ }).first();
    if (await closer.count()) await closer.click().catch(() => {}); else await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
  }
}
const jobIdOf = (page) => page.evaluate(() => { try { return JSON.parse(localStorage.getItem("xray:fencing-job:v2")).id; } catch { return null; } });
const lsRaw = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const snap = async (page) => { await page.waitForTimeout(1300); return snapshotStorage(page); };
const UI_MEMORY = /^(xray:(last-pane|top-row):v\d+:|xray\.(model-section|model-visibility)\/v\d+:|xray\.rail-layout\.v\d+$|xray:assistant-(panel|rail):v\d+$|loglevel$)/;
const TABS_KEY = "xray:assistant-project-tabs:v1", REGISTRY_KEY = "xray:projects:v1", MEMORY_KEY = "xray:assistant-project-tabs:binned:v1";
const ownedBy = (key, id) => key.includes(id) || key.includes(encodeURIComponent(id));
function diffStorage(a, b) {
  const d = { added: [], removed: [], changed: [] };
  for (const part of ["idb", "ls"]) {
    const x = a[part], y = b[part], skip = (k) => part === "ls" && UI_MEMORY.test(k);
    for (const k of Object.keys(y)) { if (skip(k)) continue; if (!(k in x)) d.added.push(part + ":" + k); else if (x[k] !== y[k]) d.changed.push(part + ":" + k); }
    for (const k of Object.keys(x)) { if (skip(k)) continue; if (!(k in y)) d.removed.push(part + ":" + k); }
  }
  d.same = !d.added.length && !d.removed.length && !d.changed.length;
  return d;
}
const allDiff = (d) => [...d.added, ...d.removed, ...d.changed];
const designHeader = async (page) => clean(await page.locator(".architect-header").first().innerText()).replace(/\s+/g, " ").replace(/ Load demonstration Backup Restore$/, "").trim();
async function openDesign(page) {
  await MAIN(page, "Design").click(); await page.waitForTimeout(900);
  if (!(await page.locator(".architect-header").first().isVisible().catch(() => false))) { await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click(); await page.waitForTimeout(900); }
  await page.locator(".architect-header").first().waitFor({ timeout: 30000 }); await page.waitForTimeout(700);
}
async function planBox(page) { const svg = page.locator("svg.architect-plan").first(); await svg.scrollIntoViewIfNeeded(); await page.waitForTimeout(250); return svg.boundingBox(); }
async function drawWall(page) {
  await MAIN(page, "Wall").click();
  const b = await planBox(page), y = b.y + b.height * 0.4;
  for (const fx of [0.3, 0.5]) { await page.mouse.move(b.x + b.width * fx, y); await page.waitForTimeout(150); await page.mouse.click(b.x + b.width * fx, y); await page.waitForTimeout(350); }
  await page.keyboard.press("Escape"); await page.waitForTimeout(600);
}
async function deselect(page) {
  await MAIN(page, "Select").click();
  const b = await planBox(page);
  for (const [fx, fy] of [[0.15, 0.8], [0.8, 0.85], [0.85, 0.15], [0.5, 0.92], [0.92, 0.5], [0.08, 0.08]]) {
    if (await page.getByLabel("Design name").count()) return true;
    await page.mouse.move(b.x + b.width * fx, b.y + b.height * fy); await page.waitForTimeout(150);
    await page.mouse.click(b.x + b.width * fx, b.y + b.height * fy); await page.waitForTimeout(500);
  }
  return (await page.getByLabel("Design name").count()) > 0;
}
async function typeInto(page, label, value) { const f = page.getByLabel(label, { exact: true }).first(); await f.fill(String(value)); await f.press("Tab"); await page.waitForTimeout(700); }
async function selectWall(page) {
  await MAIN(page, "Select").click();
  const el = page.locator("svg.architect-plan path[data-entity-id]").first();
  await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
  const bb = await el.boundingBox();
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(150);
  await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(600);
}
const architect = async (page, id) => { const raw = await lsRaw(page, "xray:architect:v1:" + encodeURIComponent(id)); return raw === null ? null : { raw, json: JSON.parse(raw) }; };
const wallLength = (json) => { const w = json.walls[0]; return Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); };
async function renameProject(page, name) {
  await closeDialogs(page);
  await page.locator(".project-name").click();
  await page.getByLabel("Project name", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Save project name" }).click();
  await page.waitForFunction(async (n) => (await import("/src/studio/store.ts")).useStudio.getState().job.name === n, name, { timeout: 30000 });
  await closeDialogs(page);
}
async function openProjectDialog(page) { await closeDialogs(page); await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(700); }
async function openLibrary(page) { await openProjectDialog(page); await page.getByRole("dialog").getByRole("button", { name: "Project library", exact: true }).first().click(); await page.waitForSelector(".project-library"); await page.waitForTimeout(900); }
const libraryEntry = (page, id) => page.locator("li, article, div").filter({ hasText: id }).filter({ has: page.getByRole("button", { name: /^(Open|Restore|Move to bin)/ }) }).last();
const libraryText = async (page) => clean(await page.locator(".project-library").innerText()).replace(/\s+/g, " ");
async function newProject(page) {
  await openProjectDialog(page);
  await page.getByRole("dialog").getByRole("button", { name: /^New/ }).first().click(); await page.waitForTimeout(700);
  await page.getByRole("button", { name: /Save and start new project/ }).first().click(); await page.waitForTimeout(2500);
  await closeDialogs(page);
  return jobIdOf(page);
}
async function waitJob(page, id) { await page.waitForFunction((want) => { try { return JSON.parse(localStorage.getItem("xray:fencing-job:v2")).id === want; } catch { return false; } }, id, { timeout: 30000 }); await page.waitForTimeout(1500); }
const backupLibrary = (page) => page.evaluate(async () => (await (await import("/src/studio/projectBackupStorage.ts")).listProjectBackups()).map((b) => ({ id: b.id, name: b.name, jobName: b.jobName })));
const undoLabel = (page) => page.getByRole("button", { name: /^Undo/ }).first();
async function undoOnce(page) { const b = undoLabel(page); if (!(await b.isEnabled())) return false; await b.click(); await page.waitForTimeout(900); return true; }
async function redoOnce(page) { const b = page.getByRole("button", { name: /^Redo/ }).first(); if (!(await b.isEnabled())) return false; await b.click(); await page.waitForTimeout(900); return true; }

const results = [];
const check = async (vp, id, fn) => {
  let ok = false, detail = null;
  try { const r = await fn(); ok = r === true || (r && r.ok === true); detail = r && typeof r === "object" ? r : null; } catch (e) { detail = { error: clean(e?.message ?? e).split("\n")[0].slice(0, 240) }; }
  results.push({ viewport: vp, id, name: NAMES[id], ok, detail });
  console.log(`[${vp}] ${ok ? "ok  " : "RED "} ${id}${ok ? "" : " " + JSON.stringify(detail).slice(0, 300)}`);
};

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of selectedViewports()) {
    const errors = [], found = {}, size = vp.name.split("-")[0];
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    page.setDefaultTimeout(30000);
    const job1 = await jobIdOf(page);
    // ---- project 1: a drawing and a typed design
    await MAIN(page, "Drawings").click(); await page.waitForTimeout(900);
    await openSyntheticDrawing(page, DRAWING, SVG); await page.waitForTimeout(1200);
    await renameProject(page, T.p1.project);
    await openDesign(page);
    await drawWall(page);
    await typeInto(page, "Wall length mm", T.p1.wallMm);
    assert.ok(await deselect(page), "the Design name field did not appear");
    await typeInto(page, "Design name", T.p1.design);
    await typeInto(page, "Project address", T.p1.address);
    await typeInto(page, "Drawing revision", T.p1.revision);
    const a1 = await architect(page, job1), jobRaw1 = JSON.parse(await lsRaw(page, "xray:fencing-job:v2"));
    const docSha = jobRaw1.documents.find((d) => d.name === DRAWING)?.sha256 ?? null;
    await check(size, "typedProject", async () => ({ ok: a1.json.name === T.p1.design && a1.json.address === T.p1.address && a1.json.designRevision === T.p1.revision && a1.json.walls.length === 1 && Math.abs(wallLength(a1.json) - T.p1.wallMm) < 0.001 && jobRaw1.name === T.p1.project && docSha === sha(SVG), name: a1.json.name, lengthMm: wallLength(a1.json), project: jobRaw1.name, drawingSha: docSha ? docSha.slice(0, 12) : null, expectedSha: sha(SVG).slice(0, 12) }));
    await shot(page, vp.name, "01-project-1-typed.png", "project 1 after typing: Plan K, 7 Sample Lane, revision C, one 4200 mm wall", ".architect-header");
    // a saved backup of project 1
    await closeDialogs(page);
    await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(500);
    await page.locator("button.backup-trigger").first().click();
    await page.getByText("Keep a named copy of this project").waitFor();
    await page.getByLabel("Backup name", { exact: true }).fill("K1");
    await page.getByRole("button", { name: "Save project backup" }).click();
    await page.getByText("saved and verified on this device").waitFor({ timeout: 90000 });
    const lib0 = await backupLibrary(page);
    await check(size, "backupSaved", async () => ({ ok: lib0.some((b) => b.name === "K1" && b.jobName === T.p1.project), library: lib0.map((b) => b.name) }));
    await closeDialogs(page);
    // ---- project 2 beside it
    const job2 = await newProject(page);
    await renameProject(page, T.p2.project);
    await openDesign(page);
    await drawWall(page);
    await typeInto(page, "Wall length mm", T.p2.wallMm);
    assert.ok(await deselect(page), "the Design name field did not appear (project 2)");
    await typeInto(page, "Design name", T.p2.design);
    // a person who works in two projects switches between them: project 1 becomes one of the assistant's project tabs (the link the restore has to keep)
    await openLibrary(page);
    await libraryEntry(page, job1).getByRole("button", { name: "Open", exact: true }).click(); await waitJob(page, job1); await closeDialogs(page);
    await openLibrary(page);
    await libraryEntry(page, job2).getByRole("button", { name: "Open", exact: true }).click(); await waitJob(page, job2); await closeDialogs(page);
    const sPre = await snap(page), registryPre = await lsRaw(page, REGISTRY_KEY), tabsPre = await lsRaw(page, TABS_KEY);
    // ---- Move to bin
    await openLibrary(page);
    await libraryEntry(page, job1).getByRole("button", { name: "Move to bin" }).click(); await page.waitForTimeout(1500);
    const activeText = await libraryText(page);
    await page.getByRole("button", { name: "Archived", exact: true }).last().click(); await page.waitForTimeout(700);
    const archivedText = await libraryText(page);
    await page.getByRole("button", { name: "Recycle bin", exact: true }).last().click(); await page.waitForTimeout(900);
    const binText = await libraryText(page);
    await shot(page, vp.name, "02-in-the-recycle-bin.png", "the Recycle bin lists Kept project with its 30 day period; Active no longer does");
    await check(size, "binnedGoneFromActive", async () => ({ ok: !activeText.includes(job1) && !archivedText.includes(job1) && binText.includes(job1) && /Kept until .*30 days left/.test(binText), inActive: activeText.includes(job1), inArchived: archivedText.includes(job1), inBin: binText.includes(job1), retention: (binText.match(/Kept until[^.]*\./) ?? [null])[0] }));
    const sBin = await snap(page), dBin = diffStorage(sPre, sBin), tabsBin = await lsRaw(page, TABS_KEY);
    const touchedProjectRecords = allDiff(dBin).filter((k) => ownedBy(k, job1) || ownedBy(k, job2));
    await check(size, "binLeavesEveryRecord", async () => ({ ok: touchedProjectRecords.length === 0 && allDiff(dBin).every((k) => k === "ls:" + REGISTRY_KEY || k === "ls:" + TABS_KEY || k === "ls:" + MEMORY_KEY) && dBin.changed.includes("ls:" + REGISTRY_KEY), diff: dBin, touchedProjectRecords }));
    const lib1 = await backupLibrary(page);
    await check(size, "backupsKeptWhileBinned", async () => ({ ok: lib1.some((b) => b.name === "K1" && b.jobName === T.p1.project), library: lib1.map((b) => b.name) }));
    // ---- Restore from the bin
    await page.getByRole("button", { name: "Restore", exact: true }).first().click(); await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Active", exact: true }).last().click(); await page.waitForTimeout(800);
    const activeAfter = await libraryText(page);
    await page.getByRole("button", { name: "Archived", exact: true }).last().click(); await page.waitForTimeout(700);
    const archivedAfter = await libraryText(page);
    await check(size, "restoredToActive", async () => ({ ok: activeAfter.includes(job1) && !archivedAfter.includes(job1), inActive: activeAfter.includes(job1), inArchived: archivedAfter.includes(job1) }));
    const sRest = await snap(page), dRest = diffStorage(sPre, sRest), registryRest = await lsRaw(page, REGISTRY_KEY), tabsRest = await lsRaw(page, TABS_KEY);
    await check(size, "registryBytesBack", async () => ({ ok: registryRest === registryPre, equal: registryRest === registryPre }));
    await check(size, "everyRecordBack", async () => ({ ok: allDiff(dRest).every((k) => k === "ls:" + TABS_KEY || k === "ls:" + MEMORY_KEY), diff: dRest }));
    // the link: the assistant's tab list (recorded, not a pass): the person's own project tabs
    const tabsOf = (raw) => { try { const v = JSON.parse(raw); return Array.isArray(v) ? v : (v?.tabs ?? v); } catch { return raw; } };
    found.tabs = { beforeBin: tabsOf(tabsPre), whileBinned: tabsOf(tabsBin), afterRestore: tabsOf(tabsRest) };
    // The first version of this journey recorded this as a gap (g1); the chief's GO turned it into a check, red on the code before the fix (--before-tab-fix) and green after.
    const named = (raw) => JSON.stringify(tabsOf(raw)).replace(new RegExp(job1, "g"), "<project 1>").replace(new RegExp(job2, "g"), "<project 2>");
    await check(size, "assistantTabBack", async () => ({ ok: tabsRest === tabsPre, beforeBin: named(tabsPre), whileBinned: named(tabsBin), afterRestore: named(tabsRest) }));
    await shot(page, vp.name, "03-restored-to-active.png", "after Restore: Kept project is listed under Active again");
    // ---- open it again
    let entryTab = "Active";
    await page.getByRole("button", { name: "Active", exact: true }).last().click(); await page.waitForTimeout(800);
    if (!(await libraryEntry(page, job1).count())) {
      // a project that is not under Active (a break sends it to Archived): a person would press Restore there to unarchive it, then Open it
      await page.getByRole("button", { name: "Archived", exact: true }).last().click(); await page.waitForTimeout(800); entryTab = "Archived";
      await libraryEntry(page, job1).getByRole("button", { name: "Restore", exact: true }).click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Active", exact: true }).last().click(); await page.waitForTimeout(800);
    }
    await libraryEntry(page, job1).getByRole("button", { name: "Open", exact: true }).click(); await waitJob(page, job1); await closeDialogs(page);
    found.openedFrom = entryTab;
    await openDesign(page);
    const hdrOpen = await designHeader(page), a2 = await architect(page, job1), jobRaw2 = JSON.parse(await lsRaw(page, "xray:fencing-job:v2"));
    const docNow = jobRaw2.documents.find((d) => d.name === DRAWING);
    await check(size, "openedAfterRestore", async () => ({ ok: jobRaw2.id === job1 && jobRaw2.name === T.p1.project && hdrOpen.includes("Design: " + T.p1.design) && a2.json.address === T.p1.address && a2.json.designRevision === T.p1.revision && Math.abs(wallLength(a2.json) - T.p1.wallMm) < 0.001 && docNow?.sha256 === docSha && a2.raw === a1.raw,
      header: hdrOpen.slice(0, 140), lengthMm: wallLength(a2.json), drawingShaEqual: docNow?.sha256 === docSha, designRecordByteEqual: a2.raw === a1.raw }));
    await shot(page, vp.name, "04-reopened-design.png", "Kept project reopened from the library: Plan K, 7 Sample Lane, 4200 mm", ".architect-header");
    // ---- the undo history (typed order: length, name, address, revision)
    const steps = [];
    const stateNow = async () => { const a = await architect(page, job1); return { name: a.json.name, address: a.json.address, revision: a.json.designRevision, lengthMm: wallLength(a.json) }; };
    const expectUndo = [{ revision: UNTYPED.revision, address: T.p1.address, name: T.p1.design }, { revision: UNTYPED.revision, address: UNTYPED.address, name: T.p1.design }, { revision: UNTYPED.revision, address: UNTYPED.address, name: UNTYPED.design }];
    let historyOk = true;
    for (let i = 0; i < 3; i++) { const did = await undoOnce(page); const s = await stateNow(); const e = expectUndo[i]; const ok = did && s.revision === e.revision && s.address === e.address && s.name === e.name && Math.abs(s.lengthMm - T.p1.wallMm) < 0.001; steps.push({ step: "undo " + (i + 1), did, ...s, expected: e, ok }); if (!ok) historyOk = false; }
    for (let i = 0; i < 3; i++) { const did = await redoOnce(page); steps.push({ step: "redo " + (i + 1), did }); if (!did) historyOk = false; }
    const sBack = await stateNow();
    const backOk = sBack.revision === T.p1.revision && sBack.address === T.p1.address && sBack.name === T.p1.design && Math.abs(sBack.lengthMm - T.p1.wallMm) < 0.001;
    await check(size, "undoHistoryIntact", async () => ({ ok: historyOk && backOk, steps, afterRedo: sBack }));
    await shot(page, vp.name, "05-after-undo-and-redo.png", "after three Undo and three Redo steps the typed values are back", ".architect-header");
    // ---- a wall removed by accident
    await selectWall(page);
    const del = page.getByRole("button", { name: /^Delete selected/ }).first();
    let removed = false, back = null, wallsAfterDelete = null;
    if (await del.count()) {
      await del.click(); await page.waitForTimeout(900);
      if (await page.locator(DIALOGS).filter({ has: page.getByRole("button", { name: "Confirm design change" }) }).count()) { await page.getByRole("button", { name: "Confirm design change" }).click(); await page.waitForTimeout(900); }
      wallsAfterDelete = (await architect(page, job1)).json.walls.length; removed = wallsAfterDelete === 0;
      await undoOnce(page);
      const a3 = await architect(page, job1); back = { walls: a3.json.walls.length, lengthMm: a3.json.walls.length ? wallLength(a3.json) : null };
    }
    await check(size, "wallRemovalUndoable", async () => ({ ok: removed && back?.walls === 1 && Math.abs((back?.lengthMm ?? 0) - T.p1.wallMm) < 0.001, wallsAfterDelete, back }));
    await context.close();
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
  }
  evidence.checks = results;
  const failed = [...new Set(results.filter((r) => !r.ok).map((r) => r.id))].sort();
  const expectedRed = brk ? [...brk.red].sort() : [];
  const exact = failed.length === expectedRed.length && expectedRed.every((id, i) => failed[i] === id);
  const perSize = Object.fromEntries(["desktop", "tablet"].filter((s) => results.some((r) => r.viewport === s)).map((s) => [s, results.filter((r) => r.viewport === s && !r.ok).map((r) => r.id).sort()]));
  evidence.failedChecks = failed; evidence.expectedRed = expectedRed; evidence.failedPerSize = perSize;
  if (!brk) assert.deepEqual(failed, beforeTabFix ? ["assistantTabBack"] : [], (beforeTabFix ? "only assistantTabBack fails before the fix: " : "every check holds: ") + failed.join(", "));
  else assert.ok(exact && Object.values(perSize).every((ids) => JSON.stringify(ids) === JSON.stringify(expectedRed)), `the break failed exactly its checks; failed ${JSON.stringify(perSize)} expected ${JSON.stringify(expectedRed)}`);
  assert.deepEqual(evidence.browserErrors.filter((e) => !/quota/i.test(e)), [], "no browser errors");
  finish(evidence, resultPath, null);
} catch (error) { evidence.checks = results; finish(evidence, resultPath, error); }
finally {
  await browser?.close();
  if (original) {
    writeFileSync(original.path, original.bytes);
    const restored = execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() === original.blob && execFileSync("git", ["diff", "--stat", "--", brk.file], { cwd: repoRoot, encoding: "utf8" }) === "";
    evidence.restored = { [brk.file]: restored };
    evidence.result = evidence.result === "PASS" && restored ? "RED AS EXPECTED" : "UNEXPECTED";
    writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + "\n");
    if (!restored) { console.error("THE BREAK WAS NOT RESTORED: " + brk.file); process.exitCode = 3; }
  }
}
if (red) { console.log(evidence.result === "RED AS EXPECTED" ? `B-08 typed red run (${redArg}): RED AS EXPECTED, failed exactly [${evidence.expectedRed.join(", ")}] at every size` : `B-08 typed red run UNEXPECTED: ${evidence.failure}`); process.exitCode = evidence.result === "RED AS EXPECTED" ? (process.exitCode ?? 0) : 1; }
else if (evidence.result === "FAIL") { console.error("B-08 typed FAIL: " + evidence.failure); process.exitCode = process.exitCode || 1; }
else console.log(`B-08 typed PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures, ${results.length} checks, gaps: ${evidence.gaps.map((g) => g.id + ":" + g.status).join(" ")}`);
process.exit(process.exitCode ?? 0);
