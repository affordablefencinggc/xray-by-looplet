// B-14 (wk-b12, 2026-11-07): older supported backups restored with REAL TYPED CONTENT, and the way back, measured. Headless Chromium, a fresh profile per size,
// desktop 1280x800 and tablet 834x1112, real pointer events (the wall is drawn with the pointer), real typing (project names, design name, address, revision and wall
// length are typed into their fields), the real file chooser and the real Backups screen. Expected values are computed from the typed inputs, not read off the app.
//
//   node b14-typed-restore.mjs <base url> [--expect-red=recovery-copy-without-design|restore-skips-design|journal-retention] [--viewport=desktop|tablet]
//
// Why this journey: the 2026-11-06 package measured an older v3 package with a project that held only a BOM and a component inventory, with no edit between the
// restore and the way back, and never drove a v2 package. Here the project holds a typed design, the project moves on (typed edits) between the backup, the restore, and
// the way back, a v3 and a v2 package made from one backup the app wrote are restored, and every typed state must still be in some stored record afterwards.
//
// States (typed): S1 = project "Garden wall A", design "Plan A", address "12 Test Street", revision "B", one wall typed to 4500 mm. The backup P1 is taken here.
//   S2 = project "Garden wall B", design "Plan B", address "99 Other Road", the wall typed to 6000 mm.   S3 = S1 values with the design renamed "Plan C" after the v3 restore.
// Older packages are made from P1 exactly as the 2026-11-06 harness made them (a v3 without modelIssues and modelFederation; a v2 also without modelViews).
//
// The checks are soft (each is recorded and the journey carries on) so a deliberate break can be required to fail exactly the checks predicted for it. The break is applied
// to the source file in place before the browser starts and restored byte for byte afterwards (blob hash and git diff recorded).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, shotWriter, finish, clean, sha, selectedViewports, viewportFilter, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8128/";
const redArg = (process.argv.find((a) => a.startsWith("--expect-red=")) ?? "").slice(13);
const red = Boolean(redArg);
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `b14-typed-restore${red ? "-red-" + redArg : ""}${vpSuffix}.json`);
const work = join(repoRoot, "node_modules", ".cache", "w-tmp", "b14-typed-restore");
mkdirSync(work, { recursive: true });

const DASH = String.fromCharCode(0x2014); // the app writes "Before restore <em dash> <project>"; kept as a character code so this file stays ASCII
// What is typed (the expected values are computed from these, never read from the app).
const T = {
  s1: { project: "Garden wall A", design: "Plan A", address: "12 Test Street", revision: "B", wallMm: 4500 },
  s2: { project: "Garden wall B", design: "Plan B", address: "99 Other Road", wallMm: 6000 },
  s3: { project: "Garden wall C", design: "Plan C" },
};
// PREDICTIONS: written before any red run (committed before the red runs, see README).
const BREAKS = {
  "recovery-copy-without-design": { file: "src/studio/workspaceRestoreStorage.ts", from: "{ ...ports, records: readBackupRecords }", to: "{ ...ports, records: async (a, b) => ({ ...(await readBackupRecords(a, b)), architecture: null }) }",
    why: "the recovery copy a restore saves first no longer carries the design", red: ["recoveryOneHoldsEdits", "reversalRestoresS2", "recoveryTwoHoldsEditAfterRestore", "recoveryThreeHoldsWhatWasThere"] },
  "restore-skips-design": { file: "src/studio/workspaceRestorePlan.ts", from: '[architectKey(target.id), "Architectural design", backup.records.architecture],', to: '[architectKey(target.id), "Architectural design", null],',
    why: "a restore never writes the design record",
    // FIRST PREDICTION (committed in d972c6135, MISSED): ["v3RestoreWritesPackageDesign", "reversalRestoresS2", "v2RestoreWritesPackageDesign"]. I read the null as "not carried, leave what is there"; the planner treats a null
    // record as "remove it", so each restore also DELETES the design: editAfterRestore (it needs the restored S1 values under the typed edit) and recoveryThreeHoldsWhatWasThere (it needs a non-null design to compare with) fail as well.
    // The set below is the corrected prediction, written after the first run showed the miss; the first run is kept as ...-FIRST-ATTEMPT-prediction-missed.json.
    red: ["editAfterRestore", "recoveryThreeHoldsWhatWasThere", "reversalRestoresS2", "v2RestoreWritesPackageDesign", "v3RestoreWritesPackageDesign"] },
  "journal-retention": { file: "src/studio/workspaceRestoreStorage.ts", from: 'store.delete("active"); done();', to: 'store.delete("active"); store.delete(previous.id); done();',
    why: "finishing a restore deletes its journal record instead of retaining it", red: ["journalKeepsThreeOperations"] },
};
const brk = red ? BREAKS[redArg] : null;
if (red && !brk) { console.error("unknown break; one of " + Object.keys(BREAKS).join(", ")); process.exit(2); }
const original = brk ? { path: join(repoRoot, brk.file), bytes: readFileSync(join(repoRoot, brk.file)), blob: execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() } : null;
if (brk) {
  const text = original.bytes.toString("utf8");
  if (text.split(brk.from).length !== 2) { console.error("the line to break must occur exactly once in " + brk.file); process.exit(2); }
  writeFileSync(original.path, text.replace(brk.from, () => brk.to));
}
const SOURCE_PATHS = ["src/studio/projectBackup.ts", "src/studio/projectBackupStorage.ts", "src/studio/ProjectBackups.tsx", "src/studio/BackupRestoreReview.tsx", "src/studio/workspaceRestorePlan.ts",
  "src/studio/workspaceRestoreStorage.ts", "src/studio/workspaceRestore.ts", "src/studio/persistence/migrationAudit.ts", "src/studio/persistence/MigrationAuditPanel.tsx", "src/studio/architect/ArchitectWorkspace.tsx"];
const evidence = makeEvidence({ schema: "xray.b14.typed-restore/v1", baseUrl, mode: red ? "red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
evidence.break = redArg || null; evidence.breakWhy = brk?.why ?? null; evidence.typed = T; evidence.gaps = [];
const shotReal = shotWriter({ packageDir, evidence, red: false });
const shot = async (...args) => { if (!red) await shotReal(...args); };

const NAMES = {
  typedOk: "what was typed is what is stored: design name, address, revision, and the wall's length (from its two end points) equal the typed 4500 mm",
  packageHoldsTyped: "the v4 package the app wrote holds exactly that stored design record, and the v3 and v2 packages made from it hold the same record",
  editedAfterBackup: "the typed edits made after the backup (project B, design B, address B, wall 6000 mm) are stored and differ from the package",
  v3RestoreWritesPackageDesign: "restoring the v3 package writes the package's design record verbatim (S1: Plan A, 12 Test Street, 4500 mm) and the project's name",
  recoveryOneHoldsEdits: "the recovery copy saved first holds the design exactly as it was just before the restore (S2)",
  editAfterRestore: "a further typed edit after the restore (design name Plan C, project name C) is stored",
  reversalRestoresS2: "the way back (restore the recovery copy) puts S2 back: the design record is byte for byte the one before the first restore, and the project name",
  recoveryTwoHoldsEditAfterRestore: "the way back saved a recovery copy that holds the edit made between the two restores (Plan C), exactly",
  v2RestoreWritesPackageDesign: "restoring the v2 package (never driven before) writes the package's design record verbatim and the project's name",
  recoveryThreeHoldsWhatWasThere: "the v2 restore saved a recovery copy that holds the design exactly as it was just before it",
  journalKeepsThreeOperations: "the restore journal retains three verified operations (formats v3, v4, v2), each naming its recovery copy",
};

const ready = async (page) => { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000); };
async function closeDialog(page) { for (let i = 0; i < 3; i++) { if (!(await page.locator("dialog[open]").count())) return; await page.keyboard.press("Escape"); await page.waitForTimeout(400); } }
async function openBackups(page) {
  await closeDialog(page);
  const direct = page.locator("button.backup-trigger").first();
  if (!(await direct.isVisible().catch(() => false))) { await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(400); }
  await page.locator("button.backup-trigger").first().click();
  await page.getByText("Keep a named copy of this project").waitFor();
}
async function renameProject(page, name) {
  await closeDialog(page);
  await page.locator(".project-name").click();
  await page.getByLabel("Project name", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Save project name" }).click();
  await page.waitForFunction(async (n) => (await import("/src/studio/store.ts")).useStudio.getState().job.name === n, name, { timeout: 30000 });
  await closeDialog(page);
}
const jobNow = (page) => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const j = useStudio.getState().job; return { id: j.id, name: j.name, revision: j.revision }; });
const MAIN = (page, name) => page.getByRole("button", { name, exact: true }).first();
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
/** Type a value into a field of the Inspector and leave it (Tab commits). */
async function typeInto(page, label, value) { const f = page.getByLabel(label, { exact: true }).first(); await f.fill(String(value)); await f.press("Tab"); await page.waitForTimeout(700); }
async function selectWall(page) {
  await MAIN(page, "Select").click();
  const el = page.locator("svg.architect-plan path[data-entity-id]").first();
  await el.scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
  const bb = await el.boundingBox();
  await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(150);
  await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.waitForTimeout(600);
}
const lsRaw = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);
const architectRaw = (page, id) => lsRaw(page, "xray:architect:v1:" + encodeURIComponent(id));
const wallLength = (raw) => { const p = JSON.parse(raw); const w = p.walls[0]; return Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]); };
const canon = (v) => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const older = (v4, format) => {
  const pkg = JSON.parse(JSON.stringify(v4));
  pkg.format = format;
  const drop = { "xray.workspace-backup/v3": ["modelIssues", "modelFederation"], "xray.workspace-backup/v2": ["modelViews", "modelIssues", "modelFederation"] }[format];
  for (const key of drop) delete pkg.records[key];
  return JSON.stringify(pkg);
};
const backupLibrary = (page) => page.evaluate(async () => (await (await import("/src/studio/projectBackupStorage.ts")).listProjectBackups()).map((b) => ({ id: b.id, name: b.name, jobName: b.jobName, jobRevision: b.jobRevision, createdAt: b.createdAt ?? null })));
const backupDesign = (page, id) => page.evaluate(async (i) => { const stored = await (await import("/src/studio/projectBackupStorage.ts")).readProjectBackup(i); return { architecture: stored.value.records.architecture ?? null, jobName: stored.value.job.name, format: stored.value.format }; }, id);
const journalOps = (page) => page.evaluate(() => new Promise((resolve) => {
  const open = indexedDB.open("xray-workspace-restore-v1");
  open.onerror = () => resolve({ error: String(open.error) });
  open.onsuccess = () => {
    const db = open.result;
    if (!db.objectStoreNames.contains("journal")) { db.close(); resolve({ ops: [] }); return; }
    const tx = db.transaction("journal", "readonly"), store = tx.objectStore("journal"), vals = store.getAll();
    tx.oncomplete = () => {
      db.close();
      const ops = vals.result.filter((v) => v && typeof v === "object" && typeof v.serialized === "string").map((v) => {
        const op = JSON.parse(v.serialized);
        return { id: op.id, phase: op.phase, createdAt: op.createdAt, packageFormat: (op.backup.slice(0, 300).match(/"format":"([^"]+)"/) ?? [])[1] ?? null, recoveryBackupId: op.plan?.recoveryBackupId ?? null, targetName: op.plan?.targetName ?? null };
      }).sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
      resolve({ ops });
    };
  };
}));
/** Import a package file through the real Backups screen and review it; leaves the restore button on screen. */
async function importAndReview(page, path) {
  await openBackups(page);
  await page.locator('input[aria-label="Import project backup file"]').setInputFiles(path);
  await page.getByRole("heading", { name: "Review imported backup" }).waitFor({ timeout: 60000 });
  await page.getByRole("button", { name: "Review restore impact" }).click();
  await page.getByText(/Integrity review complete|Conflicts need attention/).waitFor({ timeout: 60000 });
}
async function pressRestore(page) {
  const btn = page.getByRole("button", { name: "Restore this snapshot and reload" });
  await btn.scrollIntoViewIfNeeded(); await btn.click(); await page.waitForLoadState("domcontentloaded");
  const open = page.getByRole("button", { name: "Open workspace" });
  await open.waitFor({ timeout: 90000 }); await open.click(); await ready(page);
}
async function restoreCopyNamed(page, projectName, nth) {
  await openBackups(page);
  const items = page.locator("article.backup-item").filter({ hasText: `Before restore ${DASH} ${projectName}` });
  await items.nth(nth).getByRole("button", { name: "Inspect" }).click();
  await page.getByRole("button", { name: "Review restore impact" }).click();
  await page.getByRole("button", { name: "Restore this snapshot and reload" }).waitFor({ timeout: 60000 });
  await pressRestore(page);
}

const results = [];
const check = async (vp, id, fn) => {
  let ok = false, detail = null;
  try { const r = await fn(); ok = r === true || (r && r.ok === true); detail = r && typeof r === "object" ? r : null; } catch (e) { detail = { error: clean(e?.message ?? e).split("\n")[0].slice(0, 240) }; }
  results.push({ viewport: vp, id, name: NAMES[id], ok, detail });
  console.log(`[${vp}] ${ok ? "ok  " : "RED "} ${id}${ok ? "" : " " + JSON.stringify(detail).slice(0, 260)}`);
};

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of selectedViewports()) {
    const errors = [], found = {}, size = vp.name.split("-")[0];
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    page.setDefaultTimeout(30000);
    const me = await jobNow(page);
    // ---- S1: typed content (pointer for the wall, keyboard for everything else)
    await renameProject(page, T.s1.project);
    await openDesign(page);
    await drawWall(page);
    await typeInto(page, "Wall length mm", T.s1.wallMm);
    assert.ok(await deselect(page), "the Design name field did not appear after deselecting");
    await typeInto(page, "Design name", T.s1.design);
    await typeInto(page, "Project address", T.s1.address);
    await typeInto(page, "Drawing revision", T.s1.revision);
    const rawS1 = await architectRaw(page, me.id);
    await check(size, "typedOk", async () => { const p = JSON.parse(rawS1); const len = wallLength(rawS1); return { ok: p.name === T.s1.design && p.address === T.s1.address && p.designRevision === T.s1.revision && p.walls.length === 1 && Math.abs(len - T.s1.wallMm) < 0.001, name: p.name, address: p.address, revision: p.designRevision, walls: p.walls.length, lengthMm: len }; });
    await shot(page, vp.name, "01-s1-typed-design.png", "S1: the design typed into the Inspector (Plan A, 12 Test Street, revision B) with its 4500 mm wall", ".architect-header");
    // ---- the backup P1 (v4) and the older packages made from it
    await openBackups(page);
    await page.getByLabel("Backup name", { exact: true }).fill("Package P1");
    await page.getByRole("button", { name: "Save project backup" }).click();
    await page.getByText("saved and verified on this device").waitFor({ timeout: 90000 });
    const [download] = await Promise.all([page.waitForEvent("download"), page.locator("dialog[open]").getByRole("button", { name: "Download", exact: true }).first().click()]);
    const v4Path = join(work, `${size}-v4.json`);
    await download.saveAs(v4Path);
    const v4Text = readFileSync(v4Path, "utf8"), v4 = JSON.parse(v4Text);
    assert.equal(v4.format, "xray.workspace-backup/v4", "the app writes v4 today");
    const files = {};
    for (const [key, format] of [["v3", "xray.workspace-backup/v3"], ["v2", "xray.workspace-backup/v2"]]) { const text = older(v4, format), path = join(work, `${size}-${key}.json`); writeFileSync(path, text); files[key] = { path, bytes: text.length, sha256: sha(text), architecture: JSON.parse(text).records.architecture }; }
    found.packages = { v4: { bytes: v4Text.length, sha256: sha(v4Text) }, v3: { bytes: files.v3.bytes, sha256: files.v3.sha256 }, v2: { bytes: files.v2.bytes, sha256: files.v2.sha256 } };
    await check(size, "packageHoldsTyped", async () => ({ ok: v4.records.architecture === rawS1 && files.v3.architecture === rawS1 && files.v2.architecture === rawS1 && v4.job.name === T.s1.project }));
    await closeDialog(page);
    // ---- S2: the project moves on (typed)
    await renameProject(page, T.s2.project);
    await openDesign(page);
    assert.ok(await deselect(page), "the Design name field did not appear after deselecting (S2)");
    await typeInto(page, "Design name", T.s2.design);
    await typeInto(page, "Project address", T.s2.address);
    await selectWall(page);
    await typeInto(page, "Wall length mm", T.s2.wallMm);
    const rawS2 = await architectRaw(page, me.id);
    await check(size, "editedAfterBackup", async () => { const p = JSON.parse(rawS2); const len = wallLength(rawS2); return { ok: p.name === T.s2.design && p.address === T.s2.address && Math.abs(len - T.s2.wallMm) < 0.001 && rawS2 !== rawS1 && (await jobNow(page)).name === T.s2.project, name: p.name, address: p.address, lengthMm: len }; });
    // ---- the v3 package is restored
    await importAndReview(page, files.v3.path);
    await shot(page, vp.name, "02-v3-review-before-restore.png", "the older v3 package imported and reviewed, with the restore button");
    await pressRestore(page);
    const afterV3 = await jobNow(page), rawAfterV3 = await architectRaw(page, me.id);
    await openDesign(page);
    const hdrV3 = await designHeader(page);
    await check(size, "v3RestoreWritesPackageDesign", async () => ({ ok: rawAfterV3 === files.v3.architecture && afterV3.name === T.s1.project && hdrV3.includes("Design: " + T.s1.design), name: afterV3.name, header: hdrV3.slice(0, 160), recordEqualsPackage: rawAfterV3 === files.v3.architecture }));
    await shot(page, vp.name, "03-after-v3-restore-design.png", "after the v3 restore: the Design screen shows Plan A, the package's design", ".architect-header");
    const lib1 = await backupLibrary(page), rec1 = lib1.filter((b) => b.name === `Before restore ${DASH} ${T.s2.project}`);
    found.libraryAfterV3 = lib1.map((b) => clean(b.name));
    await check(size, "recoveryOneHoldsEdits", async () => { const d = rec1[0] ? await backupDesign(page, rec1[0].id) : null; return { ok: rec1.length === 1 && d?.architecture === rawS2 && d?.jobName === T.s2.project, copies: rec1.length, holdsS2: d?.architecture === rawS2 }; });
    // ---- a further typed edit between the restore and the way back (S3)
    await renameProject(page, T.s3.project);
    await openDesign(page);
    assert.ok(await deselect(page), "the Design name field did not appear after deselecting (S3)");
    await typeInto(page, "Design name", T.s3.design);
    const rawS3 = await architectRaw(page, me.id);
    await check(size, "editAfterRestore", async () => { const p = JSON.parse(rawS3); return { ok: p.name === T.s3.design && p.address === T.s1.address && Math.abs(wallLength(rawS3) - T.s1.wallMm) < 0.001 && (await jobNow(page)).name === T.s3.project, name: p.name }; });
    // ---- the way back: restore the recovery copy
    await restoreCopyNamed(page, T.s2.project, 0);
    const afterBack = await jobNow(page), rawAfterBack = await architectRaw(page, me.id);
    await check(size, "reversalRestoresS2", async () => ({ ok: rawAfterBack === rawS2 && afterBack.name === T.s2.project, name: afterBack.name, designEqualsS2: rawAfterBack === rawS2, designName: rawAfterBack ? JSON.parse(rawAfterBack).name : null }));
    const lib2 = await backupLibrary(page), rec2 = lib2.filter((b) => b.name === `Before restore ${DASH} ${T.s3.project}`);
    await check(size, "recoveryTwoHoldsEditAfterRestore", async () => { const d = rec2[0] ? await backupDesign(page, rec2[0].id) : null; return { ok: rec2.length === 1 && d?.architecture === rawS3 && d?.jobName === T.s3.project, copies: rec2.length, holdsS3: d?.architecture === rawS3, designName: d?.architecture ? JSON.parse(d.architecture).name : null }; });
    await openBackups(page);
    await shot(page, vp.name, "04-backups-after-way-back.png", "Backups after the way back: Package P1 and the recovery copies the two restores saved first", "div.backup-list");
    await closeDialog(page);
    // ---- the v2 package (never driven before) is restored
    const rawBeforeV2 = rawAfterBack;
    await importAndReview(page, files.v2.path);
    await pressRestore(page);
    const afterV2 = await jobNow(page), rawAfterV2 = await architectRaw(page, me.id);
    await check(size, "v2RestoreWritesPackageDesign", async () => ({ ok: rawAfterV2 === files.v2.architecture && afterV2.name === T.s1.project, name: afterV2.name, recordEqualsPackage: rawAfterV2 === files.v2.architecture }));
    const lib3 = await backupLibrary(page), rec3 = lib3.filter((b) => b.name === `Before restore ${DASH} ${T.s2.project}`).filter((b) => !rec1.some((r) => r.id === b.id));
    await check(size, "recoveryThreeHoldsWhatWasThere", async () => { const d = rec3[0] ? await backupDesign(page, rec3[0].id) : null; return { ok: rec3.length === 1 && d?.architecture === rawBeforeV2 && rawBeforeV2 !== null, newCopies: rec3.length, holdsWhatWasThere: d?.architecture === rawBeforeV2 }; });
    const ops = await journalOps(page);
    found.journal = ops;
    await check(size, "journalKeepsThreeOperations", async () => ({ ok: ops.ops.length === 3 && ops.ops.every((o) => o.phase === "verified") && JSON.stringify(ops.ops.map((o) => o.packageFormat)) === JSON.stringify(["xray.workspace-backup/v3", "xray.workspace-backup/v4", "xray.workspace-backup/v2"]), ops: ops.ops.map((o) => o.phase + " " + (o.packageFormat ?? "?")) }));
    // ---- known gap, recorded as a gap (never a pass): none of this is in the upgrade history
    await closeDialog(page);
    await page.getByRole("button", { name: "Project", exact: true }).first().click();
    await page.getByRole("button", { name: "Project library", exact: true }).click();
    await page.waitForSelector(".project-library");
    const entries = await page.locator('[aria-label="Project record upgrades"] li').count(), audit = await lsRaw(page, "xray:migration-audit:v1:" + encodeURIComponent(me.id));
    evidence.gaps.push({ viewport: size, id: "g1-restore-in-upgrade-history", status: entries > 0 || audit !== null ? "met" : "GAP", expected: "each restore of an older package is an entry in the Project record upgrades history with a way to reverse it",
      observed: { entriesListed: entries, auditRecord: audit === null ? null : "present", restoresDone: ops.ops.length } });
    await shot(page, vp.name, "05-library-upgrade-history-empty.png", "Project library after three restores: Project record upgrades still says none yet", "[data-conditional-hint='upgrades']");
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
  if (!brk) assert.deepEqual(failed, [], "every check holds: " + failed.join(", "));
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
if (red) { console.log(evidence.result === "RED AS EXPECTED" ? `B-14 typed red run (${redArg}): RED AS EXPECTED, failed exactly [${evidence.expectedRed.join(", ")}] at every size` : `B-14 typed red run UNEXPECTED: ${evidence.failure}`); process.exitCode = evidence.result === "RED AS EXPECTED" ? (process.exitCode ?? 0) : 1; }
else if (evidence.result === "FAIL") { console.error("B-14 typed FAIL: " + evidence.failure); process.exitCode = process.exitCode || 1; }
else console.log(`B-14 typed PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures, ${results.length} checks, gaps: ${evidence.gaps.map((g) => g.id + ":" + g.status).join(" ")}`);
process.exit(process.exitCode ?? 0);
