// F-14 Offline synchronization conflicts: "Conflicting field edits require review without losing either copy." (wk-ph01, 2026-11-09)
// Third journey: a conflict in a LARGE section. Both versions of a conflicting section are kept whole inside the worksheet's saved draft, and the saved draft of a project has a hard
// size limit (2,000,000 characters for the whole project's drafts). The punch list is seeded with 400 tasks whose text is as long as the worksheet allows (a stand-in for a list of a few
// thousand ordinary tasks: it is the size of the section that counts, see unit/accumulation-probe.mjs), the office issues a copy, a tablet changes every task's assignee, the office
// changes every task's assignee too, and the office brings the return back. The conflict is stored (two whole copies fit). Then the person chooses:
//   - "Use the field copy's version" needs a third whole copy, does not fit, and the worksheet says so (an observation: it is what the app does today);
//   - "Keep this device's version" fits.
// Things this journey looks at, none of them a replica of the rule: what the table shows of 400 differing tasks, the exact error, what "Download unsaved inputs" holds (both versions),
// what the saved draft holds after a reload (nothing lost, nothing chosen), and that keeping this device's version is saved.
// Two devices (office, tablet) are two separate browser contexts. The 400 tasks are seeded into each device's saved draft (typing them would test the keyboard); everything else is a real click.
// Usage: node f14-big-section.mjs [baseUrl] [outName] [--expect-red=variant] [--predict]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-11-09-f14-conflicts-analysis";
const argv = process.argv.slice(2);
const redFlag = argv.find((a) => a === "--expect-red" || a.startsWith("--expect-red="));
const positional = argv.filter((a) => !a.startsWith("--"));
const baseUrl = positional[0] ?? "http://127.0.0.1:8122/";
const redVariant = redFlag ? (redFlag.includes("=") ? redFlag.split("=")[1] : "draft-limit-raised") : null;
const outName = positional[1] ?? (redVariant ? `expect-red-${redVariant}` : "green");
const runsRoot = `runs-${outName}`;

// ---------------------------------------------------------------- the seeded inputs and what they must come to
const TASKS = 400;
const TEXT = "Synthetic punch task text. ".repeat(68); // 1,904 characters; a worksheet text field holds at most 2,000
const LIMIT = 2_000_000; // characters in one project's saved drafts (draftStorage.ts)
const task = (i, assignee) => ({ taskId: `T${i + 1}`, title: TEXT, area: "Level 1", planX: "", planY: "", assignee, dueDate: "", status: "open", closedBy: "", closedAt: "", sourceDocumentId: "", markupEntityKey: "" });
const tasksOf = (assignee) => Array.from({ length: TASKS }, (_, i) => task(i, assignee));
const SECTION_CHARS = JSON.stringify(tasksOf("Lee")).length;
assert.ok(2 * SECTION_CHARS < LIMIT - 100_000 && 3 * SECTION_CHARS > LIMIT, "the seeded section must fit twice and not three times");
const ERROR_TEXT = "Saved industry drafts exceed the supported size. Original data is preserved.";

// What each check must observe. These are literals from the journey's own inputs: the 50 is the table's limit (src fieldSectionDifferences, "at most 50 lines") restated from the README of
// 2026-10-29, the error text and the size limit are the app's own words, so a change to them fails a check on purpose.
const EXPECTED = {
  "large-conflict-is-brought-back-and-stored": { conflicts: ["punch-list"], awaiting: 1, storedFitsTheLimit: true, storedHoldsTwoWholeCopies: true },
  "observation-only-the-first-fifty-differences-are-shown": { rowsShown: 50, rowsDiffering: TASKS, saysThereAreMore: false },
  "observation-using-the-field-copy-s-version-cannot-be-saved": { alert: ERROR_TEXT, downloadButton: true, worksheetDisabled: true },
  "the-unsaved-inputs-file-holds-both-versions": { fieldVersionInWorksheet: "Sam (tablet)", keptStates: ["chosen", "not-chosen"], keptValues: ["Sam (tablet)", "Lee (office)"] },
  "after-a-reload-nothing-is-lost-and-nothing-is-chosen": { storedAwaiting: 1, storedKept: 1, storedAssignee: "Lee (office)", conflictShownAgain: true },
  "keeping-this-device-s-version-is-saved": { alert: false, storedStates: ["not-chosen"], storedKeptValue: "Sam (tablet)", storedAssignee: "Lee (office)", storedFitsTheLimit: true },
};
const BREAKS = {
  "draft-limit-raised": { layer: "the saved draft size limit (draftStorage.ts)", why: "the limit on a project's saved drafts is ten times larger",
    edits: [{ file: "src/studio/industries/draftStorage.ts", liveFind: "if (raw.length > 2e6) throw Error(\"Saved industry drafts exceed the supported size. Original data is preserved.\");", find: "if (raw.length > 2_000_000) throw Error('Saved industry drafts exceed the supported size. Original data is preserved.');", replace: "if (raw.length > 20_000_000) throw Error('Saved industry drafts exceed the supported size. Original data is preserved.');" }],
    predicted: ["after-a-reload-nothing-is-lost-and-nothing-is-chosen", "keeping-this-device-s-version-is-saved", "observation-using-the-field-copy-s-version-cannot-be-saved", "the-unsaved-inputs-file-holds-both-versions"] },
  "differences-limit-raised": { layer: "the side-by-side table (fieldCopies.ts)", why: "the table of differences shows up to 5000 lines, not 50",
    edits: [{ file: "src/studio/industries/construction/fieldCopies.ts", find: "return lines.slice(0, 50);", replace: "return lines.slice(0, 5000);" }],
    predicted: ["observation-only-the-first-fifty-differences-are-shown"] },
};
const predicted = (v) => BREAKS[v].predicted.slice().sort();
if (process.argv.includes("--predict")) { for (const v of Object.keys(BREAKS)) console.log(v.padEnd(28), predicted(v).join(", ")); console.log("section characters", SECTION_CHARS, "two copies", 2 * SECTION_CHARS, "three copies", 3 * SECTION_CHARS); process.exit(0); }
if (redVariant && !BREAKS[redVariant]) { console.error(`unknown --expect-red variant ${redVariant}; known: ${Object.keys(BREAKS).join(", ")}`); process.exit(2); }

const ALL_RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const only = argv.find((a) => a.startsWith("--only="))?.split("=")[1];
const RUNS = only ? ALL_RUNS.filter((r) => r.name.startsWith(only)) : ALL_RUNS;
const sha = (v) => createHash("sha256").update(v).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }).trim(); } catch (error) { return `git failed: ${error.message}`; } };
const gitChanges = () => git(["status", "--porcelain", "--untracked-files=all", "--", ".", `:(exclude)${packageRel}`]);
const flat = (s) => s.replace(/\s+/g, " ").trim();
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const evidence = {
  schema: "xray.f14.big-section/v1", mode: redVariant ? `expect-red:${redVariant}` : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), branch: git(["rev-parse", "--abbrev-ref", "HEAD"]), changes: gitChanges() },
  harness: { file: "browser/f14-big-section.mjs", sha256: sha(readFileSync(import.meta.filename)) },
  seeded: { tasks: TASKS, sectionCharacters: SECTION_CHARS, limit: LIMIT }, only: only ?? null,
  expected: EXPECTED, runs: [], browserErrors: [], measured: [],
};
if (redVariant) evidence.break = { variant: redVariant, layer: BREAKS[redVariant].layer, why: BREAKS[redVariant].why, predictedToFail: predicted(redVariant), edits: BREAKS[redVariant].edits.map((e) => ({ file: e.file, find: e.find, replace: e.replace })) };

const applied = [];
function applyBreak(name) {
  for (const edit of BREAKS[name].edits) {
    const abs = join(repoRoot, edit.file);
    let entry = applied.find((a) => a.abs === abs);
    if (!entry) { const original = readFileSync(abs); entry = { abs, file: edit.file, original, originalSha256: sha(original) }; applied.push(entry); }
    const text = readFileSync(abs, "utf8");
    assert.equal(text.split(edit.find).length - 1, 1, `break target must occur exactly once in ${edit.file}: ${edit.find}`);
    writeFileSync(abs, text.replace(edit.find, () => edit.replace));
  }
}
function restoreAll() {
  const out = [];
  for (const entry of applied) {
    writeFileSync(entry.abs, entry.original);
    const now = sha(readFileSync(entry.abs));
    out.push({ file: entry.file, originalSha256: entry.originalSha256, restoredSha256: now, identical: now === entry.originalSha256, blob: git(["hash-object", entry.file]), headBlob: git(["rev-parse", `HEAD:${entry.file}`]) });
  }
  applied.length = 0;
  return out;
}
process.on("exit", () => { if (applied.length > 0) restoreAll(); });
process.on("SIGINT", () => { restoreAll(); process.exit(130); });
process.on("SIGTERM", () => { restoreAll(); process.exit(143); });

const SHOTS_IN_RED = new Set(["02-office-table-of-fifty.png", "03-office-cannot-save-the-field-version.png"]);

async function runOne(browser, spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const scratch = mkdtempSync(join(tmpdir(), "xray-f14c-files-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], found: {}, failure: null };
  evidence.runs.push(run);
  const contexts = [];
  const device = async (label) => {
    const context = await browser.newContext({ viewport: spec.viewport, deviceScaleFactor: 1, acceptDownloads: true });
    contexts.push(context);
    await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
    const page = await context.newPage();
    page.setDefaultTimeout(120_000);
    page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name} ${label}]: ${m.text()}`); });
    page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name} ${label}]: ${e.message}`));
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    return page;
  };
  const verify = async (id, fn) => {
    try { const observed = await fn(); assert.deepEqual(observed, EXPECTED[id]); run.checks.push({ id, pass: true }); }
    catch (error) { run.checks.push({ id, pass: false, message: String(error.message ?? error).slice(0, 1800) }); }
  };
  const tools = (page) => {
    const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(250); };
    const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(60); };
    const choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await page.waitForTimeout(150); };
    const shot = async (file, label, target, block = "start") => {
      if (redVariant && (spec.name !== ALL_RUNS[0].name || !SHOTS_IN_RED.has(file))) return;
      if (target && (await target.count()) > 0) { await target.first().evaluate((e, b) => e.scrollIntoView({ block: b }), block); await page.waitForTimeout(400); }
      const bytes = await page.screenshot({ path: join(runDir, file) });
      run.screenshots.push({ file: `${runsRoot}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
    };
    let form;
    const openWorksheet = async () => {
      await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
      const workbench = page.locator(".industry-workbench");
      await workbench.waitFor({ timeout: 60_000 });
      if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) await press(workbench.locator("> summary"));
      await choose(workbench.getByLabel("Industry worksheet", { exact: true }), "construction");
      await page.keyboard.press("Escape");
      form = workbench.locator("form[data-construction-worksheet]");
      await form.waitFor({ timeout: 120_000 });
      return form;
    };
    const copies = () => form.locator("[data-field-copies]");
    const saved = async () => { await page.getByText("Draft inputs saved on this device for this project.").waitFor({ timeout: 30_000 }); await page.waitForTimeout(1200); };
    const download = async (button, name) => {
      const [file] = await Promise.all([page.waitForEvent("download"), press(button)]);
      const path = join(scratch, name);
      await file.saveAs(path);
      return { path, suggested: file.suggestedFilename(), bytes: readFileSync(path) };
    };
    const projectId = () => page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    const stored = async () => page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      const raw = localStorage.getItem(`xray.industry-drafts.v1:${useStudio.getState().job.id}`);
      if (raw === null) return null;
      const form = JSON.parse(raw).drafts.construction?.form ?? null;
      return { chars: raw.length, form: form && { punchAssignee: form.punchTasks[0]?.assignee ?? null, punchCount: form.punchTasks.length, fieldKept: form.fieldKept.map((k) => ({ state: k.state, from: k.from, assignee: JSON.parse(k.value).punchTasks[0]?.assignee ?? null })), exchanges: form.fieldExchanges.length } };
    });
    // The seed: every task of the punch list set to one assignee in the saved draft (a real save of the form came first, so the draft exists).
    const seed = async (assignee) => {
      await page.evaluate(async ({ assignee, tasks, text }) => {
        const { useStudio } = await import("/src/studio/store.ts");
        const key = `xray.industry-drafts.v1:${useStudio.getState().job.id}`;
        const lib = JSON.parse(localStorage.getItem(key));
        const f = lib.drafts.construction.form;
        f.punchAsOf = "2026-10-29";
        f.punchTasks = Array.from({ length: tasks }, (_, i) => ({ taskId: `T${i + 1}`, title: text, area: "Level 1", planX: "", planY: "", assignee, dueDate: "", status: "open", closedBy: "", closedAt: "", sourceDocumentId: "", markupEntityKey: "" }));
        localStorage.setItem(key, JSON.stringify(lib));
      }, { assignee, tasks: TASKS, text: TEXT });
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    };
    return { press, fill, choose, shot, openWorksheet, copies, saved, download, projectId, stored, seed, form: () => form };
  };
  const restoreBackup = async (page, t, backupPath, projectId) => {
    await t.press(page.getByRole("button", { name: "Project", exact: true }).first());
    await t.press(page.locator("button.backup-trigger").first());
    await page.getByText("Keep a named copy of this project").waitFor();
    await page.locator('input[aria-label="Import project backup file"]').setInputFiles(backupPath);
    await page.getByRole("heading", { name: "Review imported backup" }).waitFor({ timeout: 60_000 });
    await t.press(page.getByRole("button", { name: "Review restore impact" }));
    const restore = page.getByRole("button", { name: "Restore this snapshot and reload" });
    await restore.waitFor({ timeout: 60_000 });
    await t.press(restore);
    await page.waitForLoadState("domcontentloaded");
    const openWorkspace = page.getByRole("button", { name: "Open workspace" });
    await openWorkspace.waitFor({ timeout: 90_000 });
    await t.press(openWorkspace);
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    assert.equal(await t.projectId(), projectId, "the device holds the same project");
  };

  try {
    // ---- 1. The office: a real save of the worksheet (its name), then the 400 tasks (assignee Lee) seeded; the project is handed to the tablet as a backup.
    const office = await device("office");
    const o = tools(office);
    let form = await o.openWorksheet();
    await o.fill(form.getByLabel("This device's name", { exact: true }), "Office");
    await o.saved();
    await o.seed("Lee");
    form = await o.openWorksheet();
    const projectId = await o.projectId();
    const seeded = await o.stored();
    run.found.seededChars = seeded.chars;
    assert.equal(seeded.form.punchCount, TASKS);
    await o.press(office.getByRole("button", { name: "Project", exact: true }).first());
    await o.press(office.locator("button.backup-trigger").first());
    await office.getByText("Keep a named copy of this project").waitFor();
    await o.fill(office.getByLabel("Backup name", { exact: true }), "Handoff to the tablet");
    await o.press(office.getByRole("button", { name: "Save project backup" }));
    await office.getByText("saved and verified on this device").waitFor({ timeout: 90_000 });
    const handoff = await o.download(office.getByRole("button", { name: "Download" }).first(), "handoff.xray-backup.json");
    await office.keyboard.press("Escape");
    await office.waitForTimeout(400);
    if (await office.getByText("Keep a named copy of this project").isVisible().catch(() => false)) await o.press(office.getByRole("button", { name: /^Close/ }).first());
    form = await o.openWorksheet();

    // ---- 2. The office saves a field copy. The tablet restores the backup, opens the copy, changes every task's assignee (seeded), and saves the return.
    const copy = await o.download(o.copies().getByRole("button", { name: "Save a field copy", exact: true }), "copy.json");
    run.found.fieldCopyBytes = copy.bytes.length;
    const tabletPage = await device("tablet");
    const t = tools(tabletPage);
    await restoreBackup(tabletPage, t, handoff.path, projectId);
    let tform = await t.openWorksheet();
    await t.fill(tform.getByLabel("This device's name", { exact: true }), "Tablet");
    await t.saved();
    await tform.getByLabel("Open a copy from another device", { exact: true }).setInputFiles(copy.path);
    await t.copies().locator("[data-field-copy-of]").waitFor();
    await t.saved();
    await t.seed("Sam (tablet)");
    tform = await t.openWorksheet();
    const returned = await t.download(t.copies().getByRole("button", { name: "Save the field copy to return it", exact: true }), "return.json");
    run.found.returnBytes = returned.bytes.length;
    await tabletPage.context().close();

    // ---- 3. Meanwhile the office changed every task's assignee too (seeded), then brings the return back.
    await o.seed("Lee (office)");
    form = await o.openWorksheet();
    const before = await o.stored();
    await form.getByLabel("Open a copy from another device", { exact: true }).setInputFiles(returned.path);
    const messageBox = o.copies().locator("[data-field-message]");
    await messageBox.filter({ hasText: "was brought back" }).waitFor({ timeout: 120_000 }).catch(() => {});
    await office.waitForTimeout(1500);
    const message = (await messageBox.count()) > 0 ? flat(await messageBox.innerText()) : "";
    const conflict = o.copies().locator('[data-field-conflict="punch-list"]');
    const afterBack = await o.stored();
    run.found.chars = { beforeBringBack: before.chars, afterBringBack: afterBack?.chars ?? null, limit: LIMIT };
    await verify("large-conflict-is-brought-back-and-stored", async () => ({
      conflicts: /Changed on both, both versions kept for your choice: Punch list\./.test(message) ? ["punch-list"] : [message],
      awaiting: await o.copies().locator("[data-field-conflict]").count(),
      storedFitsTheLimit: afterBack !== null && afterBack.chars <= LIMIT && afterBack.form.fieldKept.length === 1,
      storedHoldsTwoWholeCopies: afterBack !== null && afterBack.chars >= 2 * SECTION_CHARS && afterBack.chars <= 2 * SECTION_CHARS + 100_000,
    }));
    await verify("observation-only-the-first-fifty-differences-are-shown", async () => {
      const rows = (await conflict.count()) > 0 ? await conflict.locator("tbody tr").count() : 0;
      const text = (await conflict.count()) > 0 ? await conflict.evaluate((el) => el.textContent) : "";
      return { rowsShown: rows, rowsDiffering: TASKS, saysThereAreMore: /\bmore\b|\bfurther\b|\bothers?\b|\b350\b|\b400\b|\bfirst 50\b|\bonly 50\b/i.test(text) };
    });
    await o.shot("02-office-table-of-fifty.png", "Office: 400 tasks differ on both devices; the table shows the first 50 and says nothing of the other 350", conflict, "start");

    // ---- 4. The person chooses the field copy's version: a third whole copy would not fit in the saved draft.
    const use = conflict.getByRole("button", { name: "Use the field copy's version of Punch list", exact: true });
    if ((await use.count()) > 0) await o.press(use);
    await office.waitForTimeout(2500);
    const hostAlert = office.locator(".industry-draft-host > .industry-error");
    const alertText = (await hostAlert.count()) > 0 ? flat(await hostAlert.locator("p").first().innerText()) : "";
    const downloadButton = hostAlert.getByRole("button", { name: "Download unsaved inputs", exact: true });
    await o.shot("03-office-cannot-save-the-field-version.png", "Office: using the field copy's version cannot be saved; the worksheet says so and offers the unsaved inputs", hostAlert, "start");
    await verify("observation-using-the-field-copy-s-version-cannot-be-saved", async () => ({
      alert: alertText,
      downloadButton: (await downloadButton.count()) > 0,
      worksheetDisabled: (await form.locator("fieldset[disabled]").count()) > 0,
    }));
    await verify("the-unsaved-inputs-file-holds-both-versions", async () => {
      if ((await downloadButton.count()) === 0) return { fieldVersionInWorksheet: null, keptStates: [], keptValues: [] };
      const file = await o.download(downloadButton, "unsaved-inputs.json");
      const parsed = JSON.parse(file.bytes.toString("utf8")).form;
      const kept = parsed.fieldKept.filter((k) => k.sectionId === "punch-list");
      return { fieldVersionInWorksheet: parsed.punchTasks[0].assignee, keptStates: kept.map((k) => k.state), keptValues: kept.map((k) => JSON.parse(k.value).punchTasks[0].assignee) };
    });

    // ---- 5. A reload: the saved draft is what it was after the bring-back: the conflict waits, nothing is lost, nothing is chosen.
    await office.reload({ waitUntil: "domcontentloaded" });
    await office.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    form = await o.openWorksheet();
    const afterReload = await o.stored();
    const again = o.copies().locator('[data-field-conflict="punch-list"]');
    await verify("after-a-reload-nothing-is-lost-and-nothing-is-chosen", async () => ({
      storedAwaiting: afterReload.form.fieldKept.filter((k) => k.state === "awaiting-review").length,
      storedKept: afterReload.form.fieldKept.length,
      storedAssignee: afterReload.form.punchAssignee,
      conflictShownAgain: (await again.count()) > 0,
    }));

    // ---- 6. Keeping this device's version needs no new copy and is saved.
    const keep = again.getByRole("button", { name: "Keep this device's version of Punch list", exact: true });
    if ((await keep.count()) > 0) await o.press(keep);
    await office.waitForTimeout(2500);
    const afterKeep = await o.stored();
    await verify("keeping-this-device-s-version-is-saved", async () => ({
      alert: (await office.locator(".industry-draft-host > .industry-error").count()) > 0,
      storedStates: afterKeep.form.fieldKept.map((k) => k.state),
      storedKeptValue: afterKeep.form.fieldKept[0]?.assignee ?? null,
      storedAssignee: afterKeep.form.punchAssignee,
      storedFitsTheLimit: afterKeep.chars <= LIMIT,
    }));
    run.found.chars.afterKeep = afterKeep.chars;
    evidence.measured.push({ run: spec.name, ...run.found });
  } catch (error) {
    run.failure = String(error.stack ?? error).split("\n").slice(0, 8).join("\n");
  } finally {
    for (const context of contexts) await context.close().catch(() => {});
    try { rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { console.warn(`scratch folder not removed: ${scratch}`); }
  }
}

const squash = (s) => s.replace(/\s+/g, "");
const servedHasOriginal = async (edit) => squash(await (await fetch(new URL(`/${edit.file}`, baseUrl))).text()).includes(squash(edit.liveFind ?? edit.find));
async function waitServed(edits, original, label) {
  for (let i = 0; i < 240; i += 1) {
    const now = await Promise.all(edits.map(servedHasOriginal));
    if (now.every((has) => has === original)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`the dev server did not serve the ${label} module within 120 s: ${edits.map((e) => e.file).join(", ")}`);
}
let restored = [];
let setupFailure = null;
const browser = await chromium.launch({ headless: true, channel: "chrome", args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
try {
  if (evidence.source.changes !== "") throw new Error(`the source is not clean before the run: ${evidence.source.changes}`);
  if (redVariant) {
    const edits = BREAKS[redVariant].edits;
    await waitServed(edits, true, "original");
    applyBreak(redVariant);
    await waitServed(edits, false, "broken");
    await new Promise((r) => setTimeout(r, 1000));
    evidence.break.diffWhileBroken = git(["diff", "--", "src"]);
  }
  for (const spec of RUNS) await runOne(browser, spec);
} catch (error) {
  setupFailure = error;
} finally {
  await browser.close().catch(() => {});
  restored = restoreAll();
  try { if (redVariant) await waitServed(BREAKS[redVariant].edits, true, "restored"); } catch (error) { setupFailure ??= error; }
  await new Promise((r) => setTimeout(r, 1000));
}
evidence.completedAt = new Date().toISOString();
evidence.source.changesAfterRun = gitChanges();
if (redVariant) evidence.break.restored = restored;
const failedIds = (r) => r.checks.filter((c) => !c.pass).map((c) => c.id);
const CHECKS = Object.keys(EXPECTED).length;
let result, ok;
if (setupFailure) { result = "FAIL"; evidence.failure = String(setupFailure.stack ?? setupFailure).split("\n").slice(0, 6).join("\n"); ok = false; }
else if (!redVariant) {
  ok = evidence.runs.length === RUNS.length && evidence.runs.every((r) => !r.failure && failedIds(r).length === 0 && r.checks.length === CHECKS) && evidence.browserErrors.length === 0 && evidence.source.changes === "" && evidence.source.changesAfterRun === "";
  result = ok ? "PASS" : "FAIL";
} else {
  const want = predicted(redVariant);
  evidence.break.perRun = evidence.runs.map((r) => {
    const failed = failedIds(r).sort();
    return { name: r.name, predictedToFail: want, failedChecks: failed, missing: want.filter((id) => !failed.includes(id)), unexpected: failed.filter((id) => !want.includes(id)), passedChecks: r.checks.filter((c) => c.pass).length, totalChecks: r.checks.length, threw: r.failure };
  });
  ok = evidence.runs.length === RUNS.length && evidence.break.perRun.every((p) => !p.threw && p.predictedToFail.length > 0 && p.missing.length === 0 && p.unexpected.length === 0 && p.totalChecks === CHECKS)
    && restored.length > 0 && restored.every((x) => x.identical && x.blob === x.headBlob) && evidence.source.changesAfterRun === "" && git(["diff", "--stat", "--", "src"]) === "";
  result = ok ? "EXPECTED-RED-CONFIRMED" : "EXPECTED-RED-NOT-CONFIRMED";
}
evidence.result = result;
writeFileSync(join(browserDir, `${outName}.json`), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${result} (${evidence.mode}): ${evidence.runs.map((r) => `${r.checks.filter((c) => c.pass).length}/${r.checks.length} checks passed${failedIds(r).length ? `, failed: ${failedIds(r).join(" ")}` : ""}${r.failure ? `, THREW: ${r.failure.split("\n")[0]}` : ""}`).join("; ")}`);
if (redVariant && evidence.break.perRun) console.log(JSON.stringify(evidence.break.perRun.map((p) => ({ name: p.name, missing: p.missing, unexpected: p.unexpected })), null, 0));
process.exit(ok ? 0 : 1);
