// B-14: what the real app does with OLDER SUPPORTED BACKUPS, measured. Real headless Chromium, a fresh profile per size, desktop 1280x800 and
// tablet 834x1112, real clicks, typing and the real file chooser; the stored state is read back from localStorage and IndexedDB.
//
//   node b14-older-backups.mjs <base url> [--expect-red=format-gate|journal-retention] [--viewport=desktop|tablet]
//
// The older packages are made from a package the app itself wrote (Backups > Save project backup > Download, format v4): a v3, a v2 and a v1
// package are that package with the record families those formats did not carry removed and the format name changed, exactly the shape
// projectBackup.test.ts holds the validator to. Everything after that is the real Backups screen: Import backup, Review restore impact, Restore.
//
// The checks are soft: each is recorded and the journey carries on, so a deliberate break (--expect-red) can be required to fail exactly the
// checks it should. The break is applied to the source file in place before the browser starts and the file is restored byte for byte afterwards.
//
// What the journey claims, each as a check below: older packages open and are reviewed; v1 cannot be restored; v3 can; a restore brings the
// package's project back, keeps what the package did not carry, leaves a recovery copy in the backup library and a retained journal entry;
// it adds NOTHING to the "Project record upgrades" history; the only way back is a second restore of the recovery copy; and the saved 3D view
// record's own upgrade (v1 key to v2 key) removes the v1 bytes with no kept original and no audit entry.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { makeEvidence, shotWriter, finish, clean, sha, selectedViewports, viewportFilter, bootPage } from "../../2026-10-27-lifecycle-lib/lib.mjs";

const baseUrl = process.argv[2] ?? "http://127.0.0.1:8123/";
const redArg = (process.argv.find((a) => a.startsWith("--expect-red=")) ?? "").slice(13);
const red = Boolean(redArg);
const packageDir = join(import.meta.dirname, ".."), repoRoot = join(packageDir, "..", "..", "..");
const vpSuffix = viewportFilter() ? "-" + viewportFilter() : "";
const resultPath = join(import.meta.dirname, `b14-older-backups${red ? "-red-" + redArg : ""}${vpSuffix}.json`);
const work = join(repoRoot, "node_modules", ".cache", "w-tmp", "b14-older-backups");
mkdirSync(work, { recursive: true });

const NAME_A = "Garden wall A", NAME_B = "Garden wall B";
const DASH = String.fromCharCode(0x2014); // the app writes "Before restore <em dash> <project>"; kept as a character code so this file stays ASCII
const BREAKS = {
  "format-gate": { file: "src/studio/projectBackup.ts", from: "format === BACKUP_FORMAT || format === BACKUP_PREVIOUS_FORMAT || format === BACKUP_PREVIOUS_V2_FORMAT;", to: "format === BACKUP_FORMAT || format === BACKUP_PREVIOUS_V2_FORMAT;",
    why: "v3 packages are no longer restorable", red: ["v3enabled", "restoredJob", "preserved", "recoveryCopy", "journal", "noUpgradeEntry", "reversal", "secondRestore"] },
  "journal-retention": { file: "src/studio/workspaceRestoreStorage.ts", from: 'store.delete("active"); done();', to: 'store.delete("active"); store.delete(previous.id); done();',
    why: "finishing a restore deletes its journal record instead of retaining it", red: ["journal", "noUpgradeEntry", "secondRestore"] },
  // noUpgradeEntry is only meaningful after a real restore, so it also requires the one retained journal operation; it goes red with the journal check.
};
const brk = red ? BREAKS[redArg] : null;
if (red && !brk) { console.error("unknown break; one of " + Object.keys(BREAKS).join(", ")); process.exit(2); }
const original = brk ? { path: join(repoRoot, brk.file), bytes: readFileSync(join(repoRoot, brk.file)), blob: execFileSync("git", ["hash-object", brk.file], { cwd: repoRoot, encoding: "utf8" }).trim() } : null;
if (brk) {
  const text = original.bytes.toString("utf8");
  if (!text.includes(brk.from)) { console.error("the line to break was not found in " + brk.file); process.exit(2); }
  writeFileSync(original.path, text.replace(brk.from, brk.to));
}
const SOURCE_PATHS = ["src/studio/projectBackup.ts", "src/studio/projectBackupStorage.ts", "src/studio/ProjectBackups.tsx", "src/studio/BackupRestoreReview.tsx", "src/studio/workspaceRestorePlan.ts",
  "src/studio/workspaceRestoreStorage.ts", "src/studio/workspaceRestore.ts", "src/studio/persistence/migrationAudit.ts", "src/studio/persistence/MigrationAuditPanel.tsx", "src/studio/modelViewSnapshot.ts"];
const evidence = makeEvidence({ schema: "xray.b14.older-backups/v1", baseUrl, mode: red ? "red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
evidence.break = redArg || null; evidence.breakWhy = brk?.why ?? null;
// Captures are for the green run; a red run's evidence is its JSON (which checks failed), so it writes no captures.
const shotReal = shotWriter({ packageDir, evidence, red: false });
const shot = async (...args) => { if (!red) await shotReal(...args); };

const NAMES = { v1opens: "an older v1 package opens and is reviewed", v3opens: "an older v3 package opens and is reviewed", v1blocked: "the v1 package cannot be restored (the restore button is disabled)",
  v3enabled: "the v3 package can be restored (the restore button is enabled after the review)", restoredJob: "after the restore the open project is the package's (name and stored record)",
  preserved: "a record the v3 package did not carry (a 3D model issue made after the backup) is still there, byte for byte",
  recoveryCopy: "a recovery copy 'Before restore - <project>' is in the backup library and holds the project as it was before the restore",
  journal: "the restore journal is retained: one operation, phase verified, package format v3, naming that recovery copy",
  noUpgradeEntry: "the restore left NO entry in the upgrade history (the panel says none yet, no migration audit record exists)",
  reversal: "the only way back is a second restore, of the recovery copy; it brings the earlier name back",
  secondRestore: "that second restore left a second recovery copy and a second journal operation, and still no upgrade-history entry",
  viewRecordUnaudited: "the saved 3D view record's own upgrade moves it to the per-drawing key and removes the v1 bytes, with no kept original and no audit entry" };

const jobNow = (page) => page.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); const j = useStudio.getState().job; return { id: j.id, name: j.name, revision: j.revision }; });
const ready = async (page) => { await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120000 }); await page.waitForTimeout(2000); };
async function closeDialog(page) { if (await page.locator("dialog[open]").count()) { await page.keyboard.press("Escape"); await page.waitForTimeout(400); } }
async function openBackups(page) {
  await closeDialog(page);
  const direct = page.locator("button.backup-trigger").first();
  if (!(await direct.isVisible().catch(() => false))) { await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(400); }
  await page.locator("button.backup-trigger").first().click();
  await page.getByText("Keep a named copy of this project").waitFor();
}
async function openLibrary(page) {
  await closeDialog(page);
  await page.getByRole("button", { name: "Project", exact: true }).first().click();
  await page.getByRole("button", { name: "Project library", exact: true }).click();
  await page.waitForSelector(".project-library");
}
async function renameProject(page, name) {
  await closeDialog(page);
  await page.locator(".project-name").click();
  await page.getByLabel("Project name", { exact: true }).fill(name);
  await page.getByRole("button", { name: "Save project name" }).click();
  await page.waitForFunction(async (n) => (await import("/src/studio/store.ts")).useStudio.getState().job.name === n, name, { timeout: 30000 });
  await closeDialog(page);
}
const journalOps = (page) => page.evaluate(() => new Promise((resolve) => {
  const open = indexedDB.open("xray-workspace-restore-v1");
  open.onerror = () => resolve({ error: String(open.error) });
  open.onsuccess = () => {
    const db = open.result;
    if (!db.objectStoreNames.contains("journal")) { db.close(); resolve({ ops: [], keys: [] }); return; }
    const tx = db.transaction("journal", "readonly"), store = tx.objectStore("journal"), keys = store.getAllKeys(), vals = store.getAll();
    tx.oncomplete = () => {
      db.close();
      const ops = keys.result.map((k, i) => ({ k, v: vals.result[i] })).filter((x) => x.v && typeof x.v === "object" && typeof x.v.serialized === "string").map((x) => {
        const op = JSON.parse(x.v.serialized);
        return { id: op.id, phase: op.phase, createdAt: op.createdAt, packageFormat: (op.backup.slice(0, 300).match(/"format":"([^"]+)"/) ?? [])[1] ?? null, recoveryBackupId: op.plan?.recoveryBackupId ?? null,
          targetName: op.plan?.targetName ?? null, mutations: op.plan?.mutations?.length ?? null, message: op.message };
      });
      resolve({ ops, keys: keys.result, active: keys.result.includes("active") });
    };
  };
}));
const backupLibrary = (page) => page.evaluate(async () => (await import("/src/studio/projectBackupStorage.ts")).listProjectBackups().then((l) => l.map((b) => ({ id: b.id, name: b.name, jobName: b.jobName, jobRevision: b.jobRevision, archived: b.archived }))));
const auditDoc = (page, id) => page.evaluate((jobId) => localStorage.getItem("xray:migration-audit:v1:" + encodeURIComponent(jobId)), id);
const slot = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);

const results = [];
const check = async (vp, id, fn) => {
  let ok = false, detail = null;
  try { const r = await fn(); ok = r === true || (r && r.ok === true); detail = r && typeof r === "object" ? r : null; } catch (e) { detail = { error: clean(e?.message ?? e).split("\n")[0].slice(0, 240) }; }
  results.push({ viewport: vp, id, name: NAMES[id], ok, detail });
  console.log(`[${vp}] ${ok ? "ok  " : "RED "} ${id}${ok ? "" : " " + JSON.stringify(detail).slice(0, 220)}`);
};
const older = (v4, format) => {
  const pkg = JSON.parse(JSON.stringify(v4));
  pkg.format = format;
  const drop = { "xray.workspace-backup/v3": ["modelIssues", "modelFederation"], "xray.workspace-backup/v2": ["modelViews", "modelIssues", "modelFederation"],
    "xray.workspace-backup/v1": ["sheetMetadata", "priceBooks", "industryDrafts", "modelViews", "modelIssues", "modelFederation"] }[format];
  for (const key of drop) delete pkg.records[key];
  return JSON.stringify(pkg);
};
const importAndReview = async (page, path, vp, label) => {
  await openBackups(page);
  await page.locator('input[aria-label="Import project backup file"]').setInputFiles(path);
  await page.getByRole("heading", { name: "Review imported backup" }).waitFor({ timeout: 60000 });
  const review = page.locator('[aria-label="Backup contents review"]');
  const contents = clean(await review.innerText()).replace(/\s+/g, " ");
  await page.getByRole("button", { name: "Review restore impact" }).click();
  await page.getByText(/Integrity review complete|Conflicts need attention/).waitFor({ timeout: 60000 });
  return { contents, restoreText: clean(await page.locator(".backup-restore-review").innerText()).replace(/\s+/g, " ") };
};

let browser = null;
try {
  browser = await chromium.launch({ headless: true });
  evidence.browser = { channel: "chromium", headless: true, version: browser.version() };
  for (const vp of selectedViewports()) {
    const errors = [], found = {}, size = vp.name.split("-")[0];
    const { context, page } = await bootPage(browser, vp, baseUrl, errors);
    const me = await jobNow(page);
    // ---- a package the app wrote itself (v4), and the older ones made from it
    await renameProject(page, NAME_A);
    await openBackups(page);
    await page.getByLabel("Backup name", { exact: true }).fill("Package P1");
    await page.getByRole("button", { name: "Save project backup" }).click();
    await page.getByText("saved and verified on this device").waitFor({ timeout: 90000 });
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download" }).first().click()]);
    const v4Path = join(work, `${size}-v4.json`);
    await download.saveAs(v4Path);
    const v4Text = readFileSync(v4Path, "utf8"), v4 = JSON.parse(v4Text);
    assert.equal(v4.format, "xray.workspace-backup/v4", "the app writes v4 today");
    const files = {};
    for (const [key, format] of [["v3", "xray.workspace-backup/v3"], ["v2", "xray.workspace-backup/v2"], ["v1", "xray.workspace-backup/v1"]]) {
      const text = older(v4, format), path = join(work, `${size}-${key}.json`);
      writeFileSync(path, text); files[key] = { path, bytes: text.length, sha256: sha(text) };
    }
    found.packages = { v4: { bytes: v4Text.length, sha256: sha(v4Text), records: Object.keys(v4.records).filter((k) => v4.records[k] !== null) }, v3: { bytes: files.v3.bytes, sha256: files.v3.sha256 }, v2: { bytes: files.v2.bytes, sha256: files.v2.sha256 }, v1: { bytes: files.v1.bytes, sha256: files.v1.sha256 } };
    // ---- the project moves on after the backup: a new name, and a model issue the packages know nothing about
    await closeDialog(page);
    await renameProject(page, NAME_B);
    const issueRaw = await page.evaluate(async (id) => {
      const snap = await import("/src/studio/modelViewSnapshot.ts"), issues = await import("/src/studio/modelIssues.ts");
      const input = { sceneId: "caroline", sceneSha256: "c".repeat(64), selection: null, view: { wireframe: false, roof: true, cutaway: false, explode: false, plan: false, level: "all" },
        camera: { projection: "perspective", position: [10, 20, 30], target: [0, 1, 2], up: [0, 1, 0], zoom: 1, near: 0.05, far: 400, projectionMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] },
        projectId: id, documentId: "plan-a", sourceSha256: "a".repeat(64) };
      snap.publishModelView(input); snap.markModelShown(true);
      const view = snap.recordModelView(id, "plan-a", "a".repeat(64), "note");
      const issue = issues.createModelIssue({ projectId: id, title: "Gate swing clash", author: "Synthetic reviewer", references: [], modelView: view }, { id: crypto.randomUUID(), now: new Date().toISOString() });
      if (!issues.writeModelIssues(localStorage, id, [issue])) throw Error("the issue was not written");
      return localStorage.getItem(issues.modelIssueStorageKey(id));
    }, me.id);
    const jobBefore = await slot(page, "xray:fencing-job:v2");

    // ---- v1: opens, reviewed, cannot be restored
    let v1 = null;
    await check(size, "v1opens", async () => { v1 = await importAndReview(page, files.v1.path, size, "v1"); return v1.contents.includes(NAME_A) && /Integrity review complete/.test(v1.restoreText); });
    await check(size, "v1blocked", async () => ({ ok: await page.getByRole("button", { name: "Restore this snapshot and reload" }).isDisabled(), restoreText: v1?.restoreText.slice(0, 400) }));
    await page.getByRole("button", { name: "Restore this snapshot and reload" }).scrollIntoViewIfNeeded();
    await shot(page, vp.name, "01-v1-reviewed-restore-disabled.png", "an older v1 package, imported and reviewed: the restore button is disabled");
    found.v1 = v1;
    await page.getByRole("button", { name: "Cancel import" }).click();

    // ---- v3: opens, reviewed, can be restored
    let v3 = null;
    await check(size, "v3opens", async () => { v3 = await importAndReview(page, files.v3.path, size, "v3"); return v3.contents.includes(NAME_A) && /Integrity review complete/.test(v3.restoreText); });
    found.v3 = v3;
    const restoreButton = page.getByRole("button", { name: "Restore this snapshot and reload" });
    let enabled = false;
    await check(size, "v3enabled", async () => { enabled = await restoreButton.isEnabled(); return enabled; });
    await page.getByRole("button", { name: "Restore this snapshot and reload" }).scrollIntoViewIfNeeded();
    await shot(page, vp.name, "02-v3-reviewed-before-restore.png", "an older v3 package, imported and reviewed, with the restore button");
    let startScreen = null;
    if (enabled) {
      await restoreButton.click();
      await page.waitForLoadState("domcontentloaded");
      const open = page.getByRole("button", { name: "Open workspace" });
      await open.waitFor({ timeout: 90000 });
      startScreen = clean(await page.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 420);
      await shot(page, vp.name, "03-after-restore-start-screen.png", "after the restore: the start screen, before the workspace opens");
      await open.click(); await ready(page);
    }
    found.startScreen = startScreen;
    const after = await jobNow(page);
    await check(size, "restoredJob", async () => {
      const stored = JSON.parse(await slot(page, "xray:fencing-job:v2"));
      const canon = (v) => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
      return { ok: after.name === NAME_A && stored.name === NAME_A && canon(stored) === canon(v4.job), name: after.name, storedEqualsPackageJob: canon(stored) === canon(v4.job), jobBeforeWasName: JSON.parse(jobBefore).name };
    });
    await check(size, "preserved", async () => ({ ok: after.name === NAME_A && (await slot(page, "xray:model-issues:v1:" + me.id)) === issueRaw && issueRaw !== null }));
    const library = await backupLibrary(page);
    found.libraryAfterFirst = library.map((b) => ({ ...b, name: clean(b.name) })); // the em dash in "Before restore - ..." is written as a plain hyphen so the evidence stays ASCII
    const recovery = library.find((b) => b.name === `Before restore ${DASH} ${NAME_B}`);
    await check(size, "recoveryCopy", async () => ({ ok: !!recovery && recovery.jobName === NAME_B, names: library.map((b) => clean(b.name)) }));
    const ops1 = await journalOps(page);
    found.journalAfterFirst = ops1;
    await check(size, "journal", async () => { const op = ops1.ops[0]; return { ok: ops1.ops.length === 1 && op.phase === "verified" && op.packageFormat === "xray.workspace-backup/v3" && !!recovery && op.recoveryBackupId === recovery.id, ops: ops1.ops.length, phase: op?.phase, format: op?.packageFormat }; });
    await openLibrary(page);
    const panelText = clean(await page.locator(".project-library").innerText()).replace(/\s+/g, " ");
    const hint = panelText.match(/Project record upgrades: none yet\.[^.]*\./)?.[0] ?? null;
    found.upgradeHint = hint;
    await check(size, "noUpgradeEntry", async () => ({ ok: ops1.ops.length === 1 && !!hint && (await page.locator('[aria-label="Project record upgrades"] li').count()) === 0 && (await auditDoc(page, me.id)) === null, hint }));
    await shot(page, vp.name, "04-library-no-upgrade-entry.png", "Project library after the restore: Project record upgrades says none yet", "[data-conditional-hint='upgrades']");
    await closeDialog(page);

    // ---- the only way back: restore the recovery copy
    await openBackups(page);
    const item = page.locator("article.backup-item").filter({ hasText: NAME_B }).first();
    await shot(page, vp.name, "05-recovery-copy-in-backups.png", "Backups: the recovery copy the restore saved first", "div.backup-list");
    let reversed = null;
    try {
      await item.getByRole("button", { name: "Inspect" }).click();
      await page.getByRole("button", { name: "Review restore impact" }).click();
      const again = page.getByRole("button", { name: "Restore this snapshot and reload" });
      await again.waitFor({ timeout: 60000 });
      await again.click(); await page.waitForLoadState("domcontentloaded");
      const open = page.getByRole("button", { name: "Open workspace" });
      await open.waitFor({ timeout: 90000 }); await open.click(); await ready(page);
      reversed = await jobNow(page);
    } catch (e) { found.reversalError = clean(e.message).split("\n")[0].slice(0, 200); }
    await check(size, "reversal", async () => ({ ok: !!reversed && reversed.name === NAME_B, name: reversed?.name ?? null, error: found.reversalError ?? null }));
    const library2 = await backupLibrary(page), ops2 = await journalOps(page);
    found.libraryAfterSecond = library2.map((b) => ({ ...b, name: clean(b.name) })); found.journalAfterSecond = ops2;
    await openLibrary(page);
    await check(size, "secondRestore", async () => ({ ok: ops2.ops.length === 2 && library2.some((b) => b.name === `Before restore ${DASH} ${NAME_A}`) && (await page.locator('[aria-label="Project record upgrades"] li').count()) === 0 && (await auditDoc(page, me.id)) === null, journalOps: ops2.ops.length, library: library2.map((b) => clean(b.name)) }));
    await closeDialog(page);

    // ---- the saved 3D view record's own upgrade (called from the page, said exactly)
    const view = await page.evaluate(async (id) => {
      const snap = await import("/src/studio/modelViewSnapshot.ts");
      const sha = "d".repeat(64), doc = "plan-legacy";
      const input = { sceneId: "caroline", sceneSha256: "c".repeat(64), selection: null, view: { wireframe: false, roof: true, cutaway: false, explode: false, plan: false, level: "all" },
        camera: { projection: "perspective", position: [10, 20, 30], target: [0, 1, 2], up: [0, 1, 0], zoom: 1, near: 0.05, far: 400, projectionMatrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1] },
        projectId: id, documentId: doc, sourceSha256: sha };
      snap.publishModelView(input); snap.markModelShown(true);
      snap.recordModelView(id, doc, sha, "legacy note");
      const v2Key = snap.modelViewRecordKey(id, doc, sha), text = localStorage.getItem(v2Key), legacyKey = "xray:model-view-record:v1:" + id;
      localStorage.setItem(legacyKey, text); localStorage.removeItem(v2Key);
      snap.invalidateModelViews(null, null, null);
      const loaded = snap.loadRecordedModelView(id, doc, sha);
      const audit = localStorage.getItem("xray:migration-audit:v1:" + encodeURIComponent(id));
      const auditKeys = Object.keys(localStorage).filter((k) => k.startsWith("xray:migration-audit:v1:"));
      return { loadedNote: loaded?.annotation ?? null, legacyAfter: localStorage.getItem(legacyKey), legacyBytesBefore: text.length, v2Equal: localStorage.getItem(v2Key) === text, auditDocHasViewEntry: !!audit && /model-view|model view/i.test(audit), auditKeys, originalCopyAnywhere: Object.keys(localStorage).filter((k) => localStorage.getItem(k) === text && k !== v2Key) };
    }, me.id);
    found.viewRecordUpgrade = view;
    await check(size, "viewRecordUnaudited", async () => ({ ok: view.loadedNote === "legacy note" && view.legacyAfter === null && view.v2Equal && !view.auditDocHasViewEntry && view.originalCopyAnywhere.length === 0, ...view }));
    await context.close();
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, found, browserErrors: errors.map(clean) });
    evidence.browserErrors.push(...errors.map((e) => vp.name + ": " + clean(e)));
  }
  evidence.checks = results;
  const failed = [...new Set(results.filter((r) => !r.ok).map((r) => r.id))].sort();
  const expectedRed = brk ? [...brk.red].sort() : [];
  const exact = failed.length === expectedRed.length && expectedRed.every((id, i) => failed[i] === id);
  // every size must fail exactly the same checks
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
if (red) { console.log(evidence.result === "RED AS EXPECTED" ? `B-14 red run (${redArg}): RED AS EXPECTED, failed exactly [${evidence.expectedRed.join(", ")}] at every size` : `B-14 red run UNEXPECTED: ${evidence.failure}`); process.exitCode = evidence.result === "RED AS EXPECTED" ? (process.exitCode ?? 0) : 1; }
else if (evidence.result === "FAIL") { console.error("B-14 FAIL: " + evidence.failure); process.exitCode = process.exitCode || 1; }
else console.log(`B-14 PASS: ${evidence.runs.length} viewports, ${evidence.screenshots.length} captures, ${results.length} checks`);
process.exit(process.exitCode ?? 0);
