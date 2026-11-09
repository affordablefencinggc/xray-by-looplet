// F-14 Offline synchronization conflicts: "Conflicting field edits require review without losing either copy." (wk-ph01, 2026-11-09)
// Second journey (the 2026-10-29 one is proof/growth/2026-10-29-field-F-14/): TWO site tablets are given copies of the same worksheet (two copies, two ids, one base).
// Tablet 1 and tablet 2 both change the punch list and both change the same daily site report differently; tablet 2 also changes the RFI register.
// The office (nothing changed since it issued the copies) brings back tablet 1's return (everything is taken) and then tablet 2's return (the RFI register is taken; the
// punch list and the daily site report changed on both: both versions kept for a choice). The person keeps this device's punch list and uses the field copy's daily
// site report. Then the same two returns are brought back AGAIN (a repeated file must add nothing and raise no new conflict), the page is reloaded, and the project is
// restored from a backup on a fresh device: every version is still there.
// Five devices are five separate browser contexts (separate localStorage and IndexedDB): office, tablet 1, tablet 2, and a fresh device for the restore.
// Every expected sentence, table, list and stored value is computed in this file by simulate(): a replica of the three-way rule written from the register sentence and the
// 2026-10-29 README (same on both: same; this device still holds the base: take the field's; the field still holds the base: keep this device's; otherwise both are kept for a
// choice), from labelled versions of three sections. Nothing is read back from the app for the expectation. simulate() takes one toggle per break and wrote the predictions.
// Usage: node f14-fan-out.mjs [baseUrl] [outName] [--expect-red=variant] [--predict]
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
const redVariant = redFlag ? (redFlag.includes("=") ? redFlag.split("=")[1] : "return-takes-the-field-section") : null;
const outName = positional[1] ?? (redVariant ? `expect-red-${redVariant}` : "green");
const runsRoot = `runs-${outName}`;

// ---------------------------------------------------------------- the typed versions (inputs, not app outputs)
const ORDER = ["rfi", "dsr", "punch"]; // the plan order of the three sections among the worksheet's 13: RFI register, Daily site reports, Punch list
const SECTION_COUNT = 13;
const NAME = { rfi: "RFI register", dsr: "Daily site reports", punch: "Punch list" };
const SECTION_ID = { rfi: "rfi-register", dsr: "daily-site-reports", punch: "punch-list" };
// What each labelled version looks like on the page: the RFI-1 due date, the daily site report's site, the punch task T1's assignee.
const VALUE = { rfi: { r0: "", r2: "2026-11-05" }, dsr: { d0: null, d1: "SITE-A", d2: "SITE-B" }, punch: { p0: "Lee", p1: "Sam (tablet 1)", p2: "Kim (tablet 2)" } };
const ROW_LABEL = { rfi: "RFI 1 due date", dsr: "Report 1 site id", punch: "Task 1 assignee" };
const FROM = { A: "Tablet 1", B: "Tablet 2" };
const RETURN = { A: { rfi: "r0", dsr: "d1", punch: "p1" }, B: { rfi: "r2", dsr: "d2", punch: "p2" } };
const STATE_TEXT = { "awaiting-review": "the field copy's version, waiting for your choice", chosen: "the field copy's version, chosen", "not-chosen": "a version not chosen, kept" };
const TIME = /\d{4}-\d{2}-\d{2}T[\d:.]+Z/g;
const list = (ids) => (ids.length === 0 ? "none" : ids.map((s) => NAME[s]).join(", "));
const count = (n) => `${n} ${n === 1 ? "section" : "sections"}`;

// ---------------------------------------------------------------- the replica of the rule, with one toggle per break
function simulate(t = {}) {
  const office = { rfi: "r0", dsr: "d0", punch: "p0" };
  const issued = { A: { ...office }, B: { ...office } };
  const earlier = { A: { rfi: new Set(), dsr: new Set(), punch: new Set() }, B: { rfi: new Set(), dsr: new Set(), punch: new Set() } };
  const kept = []; // { s, state, version, from }
  const obs = {};
  const versions = (o = office) => ({ rfi: VALUE.rfi[o.rfi] ?? null, dsr: VALUE.dsr[o.dsr] ?? null, punch: VALUE.punch[o.punch] ?? null });
  const awaiting = () => kept.filter((k) => k.state === "awaiting-review");
  const keptLines = (k = kept) => k.map((e) => `${NAME[e.s]}: ${STATE_TEXT[e.state]}, from ${e.from}`);
  const stored = (k = kept) => (t.savedDraftDropsKept ? [] : k.map((e) => `${SECTION_ID[e.s]}:${e.state}:${VALUE[e.s][e.version]}`));
  const panels = () => awaiting().map((e) => ({ section: SECTION_ID[e.s], rows: [[ROW_LABEL[e.s], VALUE[e.s][office[e.s]] ?? "", VALUE[e.s][e.version] ?? ""]] }));
  const waiting = (k) => { const n = k.filter((e) => e.state === "awaiting-review").length; return `${n === 0 ? "No section is waiting for a choice." : `${n} ${n === 1 ? "section is" : "sections are"} waiting for your choice.`} ${k.length} kept ${k.length === 1 ? "copy" : "copies"} on this device.`; };
  const bring = (copy) => {
    const ret = RETURN[copy], taken = [], keptHere = [], conflicts = [];
    for (const s of ORDER) {
      const mine = office[s], theirs = ret[s];
      const bases = new Set([issued[copy][s], ...(t.noEarlier ? [] : [...earlier[copy][s]])]);
      if (mine === theirs) continue;
      if (t.takeAll || bases.has(mine)) { office[s] = theirs; taken.push(s); }
      else if (bases.has(theirs)) keptHere.push(s);
      else { conflicts.push(s); if (!t.noFieldKept) kept.push({ s, state: "awaiting-review", version: theirs, from: FROM[copy] }); }
    }
    for (const s of ORDER) earlier[copy][s].add(ret[s]);
    const same = SECTION_COUNT - taken.length - keptHere.length - conflicts.length;
    return `The field copy from ${FROM[copy]} was brought back at <TIME>. Taken from the field copy: ${list(taken)}. Kept from this device: ${list(keptHere)}. Changed on both, both versions kept for your choice: ${list(conflicts)}. The same on both: ${count(same)}.`;
  };
  const choose = (s, choice) => {
    const e = kept.find((k) => k.s === s && k.state === "awaiting-review");
    if (!e) return;
    if (choice === "this-device") { e.state = "not-chosen"; return; }
    const old = office[s];
    office[s] = e.version; e.state = "chosen";
    if (!t.dropsNotChosen) kept.push({ s, state: "not-chosen", version: old, from: "Office" });
  };
  const stateOf = () => ({ awaiting: awaiting().length, kept: kept.length });

  obs["two-copies-from-one-base"] = { distinctCopyIds: true, sameBase: true, prints: 13, kinds: ["field-copy", "field-copy"] };
  obs["tablet-returns-carry-the-issued-base"] = { baseEqualsCopy: [true, true], returnedBy: ["Tablet 1", "Tablet 2"] };
  const m1 = bring("A");
  obs["first-return-is-taken"] = { message: m1, versions: versions(), ...stateOf() };
  const m2 = bring("B");
  obs["second-return-sentence"] = { message: m2 };
  obs["second-return-tables"] = { panels: panels() };
  obs["second-return-office-worksheet"] = { versions: versions() };
  obs["result-says-both-waiting"] = { waiting: waiting(kept), issues: awaiting().map((e) => `${NAME[e.s]} was changed differently on this device and in the field copy from ${e.from}; both versions are kept until you choose one.`) };
  choose("punch", "this-device");
  choose("dsr", "field-copy");
  obs["choices-keep-every-version"] = { versions: versions(), keptLines: keptLines(), stored: stored() };
  // An observation, not a break: a kept copy has no control to open, show or restore it, and its list says nothing of what it holds. True with or without any break.
  obs["observation-the-kept-copies-cannot-be-opened-or-restored"] = { controlsInTheKeptList: 0, listShowsContent: false };
  const m3 = bring("B");
  obs["same-return-again-adds-nothing"] = { message: m3, ...stateOf() };
  const m4 = bring("A");
  obs["other-return-again-adds-nothing"] = { message: m4, ...stateOf() };
  const persisted = t.savedDraftDropsKept ? [] : kept;
  obs["reload-keeps-the-copies"] = { keptLines: keptLines(persisted), stored: stored(), waiting: waiting(persisted) };
  obs["restore-on-a-fresh-device-keeps-the-copies"] = t.backupDropsDrafts ? { versions: { rfi: null, dsr: null, punch: null }, keptLines: [] } : { versions: versions(), keptLines: keptLines(persisted) };
  return obs;
}
const EXPECTED = simulate();
const RULE_VARIANTS = {
  "return-takes-the-field-section": { takeAll: true },
  "conflict-does-not-keep-the-field-version": { noFieldKept: true },
  "earlier-returns-ignored": { noEarlier: true },
  "choice-drops-the-version-not-chosen": { dropsNotChosen: true },
  "saved-draft-drops-kept-copies": { savedDraftDropsKept: true },
  "backup-drops-drafts": { backupDropsDrafts: true },
};
const predicted = (variant) => Object.keys(EXPECTED).filter((id) => JSON.stringify(simulate(RULE_VARIANTS[variant])[id]) !== JSON.stringify(EXPECTED[id])).sort();

// ---------------------------------------------------------------- one deliberate one-line break per variant
const FC = "src/studio/industries/construction/fieldCopies.ts", DS = "src/studio/industries/draftStorage.ts", PB = "src/studio/projectBackupStorage.ts";
const BREAKS = {
  "return-takes-the-field-section": { layer: "bringing a return back (fieldCopies.ts)", why: "a section that differs is always taken from the field copy (last write wins)",
    edits: [{ file: FC, find: "else if (bases.has(mine)) {", replace: "else if (true) {" }] },
  "conflict-does-not-keep-the-field-version": { layer: "bringing a return back (fieldCopies.ts)", why: "a conflict is reported but the field copy's version is not stored",
    edits: [{ file: FC, find: 'kept.push({ keptId: newId(), sectionId: section.id, state: "awaiting-review", from: file.returnedBy,', replace: '[].push({ keptId: newId(), sectionId: section.id, state: "awaiting-review", from: file.returnedBy,' }] },
  "earlier-returns-ignored": { layer: "bringing a return back (fieldCopies.ts)", why: "what an earlier return of the same copy already brought back is forgotten",
    edits: [{ file: FC, find: 'const earlier = form.fieldExchanges.filter((entry) => entry.kind === "brought-back" && entry.copyId === file.copyId).flatMap((entry) => entry.prints);', replace: "const earlier: Print[] = [];" }] },
  "choice-drops-the-version-not-chosen": { layer: "choosing a version (fieldCopies.ts)", why: "using the field copy's version no longer keeps this device's version",
    edits: [{ file: FC, find: 'return { ...next, fieldKept: [...next.fieldKept.map(mark("chosen")), replaced] };', replace: 'return { ...next, fieldKept: next.fieldKept.map(mark("chosen")) };' }] },
  "saved-draft-drops-kept-copies": { layer: "the saved draft (draftStorage.ts)", why: "the saved worksheet draft stores the kept copies empty",
    edits: [{ file: DS, find: "localStorage.setItem(key, JSON.stringify(next));", replace: 'localStorage.setItem(key, JSON.stringify(next, (k, v) => k === "fieldKept" ? [] : v));' }] },
  "backup-drops-drafts": { layer: "the backup (projectBackupStorage.ts)", why: "a project backup no longer captures the industry drafts", edits: [{ file: PB, find: "industryDrafts: localStorage.getItem(industryDraftKey(jobId)),", replace: "industryDrafts: null," }] },
};
if (process.argv.includes("--predict")) { for (const v of Object.keys(BREAKS)) console.log(v.padEnd(42), predicted(v).join(", ")); process.exit(0); }
if (redVariant && !BREAKS[redVariant]) { console.error(`unknown --expect-red variant ${redVariant}; known: ${Object.keys(BREAKS).join(", ")}`); process.exit(2); }

const ALL_RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
// --only=desktop is for debugging the harness; an evidence run never uses it (the evidence JSON would say so).
const only = argv.find((a) => a.startsWith("--only="))?.split("=")[1];
const RUNS = only ? ALL_RUNS.filter((r) => r.name.startsWith(only)) : ALL_RUNS;
const sha = (v) => createHash("sha256").update(v).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }).trim(); } catch (error) { return `git failed: ${error.message}`; } };
const gitChanges = () => git(["status", "--porcelain", "--untracked-files=all", "--", ".", `:(exclude)${packageRel}`]);
const flat = (s) => s.replace(/\s+/g, " ").trim();
const norm = (s) => flat(s).replace(TIME, "<TIME>");
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const evidence = {
  schema: "xray.f14.fan-out/v1", mode: redVariant ? `expect-red:${redVariant}` : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), branch: git(["rev-parse", "--abbrev-ref", "HEAD"]), changes: gitChanges() },
  harness: { file: "browser/f14-fan-out.mjs", sha256: sha(readFileSync(import.meta.filename)) },
  devices: "five separate browser contexts in one headless installed Chrome (separate cookies, localStorage and IndexedDB): office, tablet 1, tablet 2, and a fresh device for the restore",
  input: "Playwright locator clicks (trusted mouse events), typing, native select choices, real downloads and the file input",
  only: only ?? null, expected: EXPECTED, runs: [], browserErrors: [],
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

const SHOTS_IN_RED = new Set(["02-office-second-return.png", "03-office-kept-after-choices.png"]);

async function runOne(browser, spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const scratch = mkdtempSync(join(tmpdir(), "xray-f14b-files-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], found: {}, failure: null };
  evidence.runs.push(run);
  const contexts = [];
  const device = async (label) => {
    const context = await browser.newContext({ viewport: spec.viewport, deviceScaleFactor: 1, acceptDownloads: true });
    contexts.push(context);
    await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
    const page = await context.newPage();
    page.setDefaultTimeout(90_000);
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
    const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
    const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(60); };
    const choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await page.waitForTimeout(150); };
    const shot = async (file, label, target, block = "start") => {
      if (redVariant && (spec.name !== RUNS[0].name || !SHOTS_IN_RED.has(file))) return;
      if (target && (await target.count()) > 0) { await target.first().evaluate((e, b) => e.scrollIntoView({ block: b }), block); await page.waitForTimeout(300); }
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
      await form.waitFor({ timeout: 60_000 });
      return form;
    };
    const section = (name) => form.locator("fieldset", { has: page.locator(`legend:text-is("${name}")`) }).last();
    const copies = () => form.locator("[data-field-copies]");
    const saved = async () => { await page.getByText("Draft inputs saved on this device for this project.").waitFor({ timeout: 30_000 }); await page.waitForTimeout(1200); };
    const download = async (button, name) => {
      const [file] = await Promise.all([page.waitForEvent("download"), press(button)]);
      const path = join(scratch, name);
      await file.saveAs(path);
      return { path, suggested: file.suggestedFilename(), bytes: readFileSync(path) };
    };
    const projectId = () => page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
    const storedForm = async () => page.evaluate(async () => {
      const { useStudio } = await import("/src/studio/store.ts");
      const raw = localStorage.getItem(`xray.industry-drafts.v1:${useStudio.getState().job.id}`);
      return raw === null ? null : JSON.parse(raw).drafts.construction?.form ?? null;
    });
    const value = async (sectionName, label) => { const loc = section(sectionName).getByLabel(label, { exact: true }); return (await loc.count()) > 0 ? await loc.first().inputValue() : null; };
    // What the worksheet shows now for the three sections: the RFI-1 due date, the daily site report's site, the punch task's assignee (null when the row is not there).
    const versions = async () => ({ rfi: await value("RFI 1", "RFI due date (optional)"), dsr: await value("Report 1", "Report site"), punch: await value("Task 1", "Task assigned to (optional)") });
    const keptLines = async () => (await copies().locator("[data-field-kept] li").evaluateAll((lis) => lis.map((li) => li.textContent))).map((s) => flat(s).replace(/, kept \S+(?:, decided \S+)?\.$/, ""));
    const keptCount = async () => (await copies().locator("[data-field-kept] li").count());
    const awaitingCount = async () => (await copies().locator("[data-field-conflict]").count());
    const panels = async () => copies().locator("[data-field-conflict]").evaluateAll((els) => els.map((el) => ({ section: el.getAttribute("data-field-conflict"), rows: [...el.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent.trim())) })));
    const message = async () => { const loc = copies().locator("[data-field-message]"); return (await loc.count()) > 0 ? norm(await loc.innerText()) : ""; };
    const bringBack = async (path, fromName) => {
      const before = await message();
      await form.getByLabel("Open a copy from another device", { exact: true }).setInputFiles(path);
      const started = Date.now();
      for (;;) {
        const now = await message();
        if (now !== before && now.includes("was brought back")) return now;
        const error = await copies().locator('[role="alert"]').count() > 0 ? flat(await copies().locator('[role="alert"]').first().innerText()) : "";
        if (error) return `ERROR: ${error}`;
        if (Date.now() - started > 30_000) return `TIMEOUT waiting for the sentence after bringing back ${fromName}'s return; last message: ${now}`;
        await page.waitForTimeout(250);
      }
    };
    const storedKept = async () => ((await storedForm())?.fieldKept ?? []).map((k) => { const v = JSON.parse(k.value); const x = k.sectionId === "punch-list" ? v.punchTasks[0]?.assignee : k.sectionId === "daily-site-reports" ? v.dsrReports[0]?.siteId : v.rfis[0]?.dueDate; return `${k.sectionId}:${k.state}:${x}`; });
    return { press, fill, choose, shot, openWorksheet, section, copies, saved, download, projectId, storedForm, form: () => form, value, versions, keptLines, keptCount, awaitingCount, panels, message, bringBack, storedKept };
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
  const saveBackup = async (page, t, label) => {
    await t.press(page.getByRole("button", { name: "Project", exact: true }).first());
    await t.press(page.locator("button.backup-trigger").first());
    await page.getByText("Keep a named copy of this project").waitFor();
    await t.fill(page.getByLabel("Backup name", { exact: true }), label);
    await t.press(page.getByRole("button", { name: "Save project backup" }));
    await page.getByText("saved and verified on this device").waitFor({ timeout: 90_000 });
    const file = await t.download(page.getByRole("button", { name: "Download" }).first(), `${label.replace(/\W+/g, "-")}.xray-backup.json`);
    await page.keyboard.press("Escape");
    await page.waitForTimeout(400);
    if (await page.getByText("Keep a named copy of this project").isVisible().catch(() => false)) await t.press(page.getByRole("button", { name: /^Close/ }).first());
    return file;
  };
  try {
    // ---- 1. The office types RFI-1 and punch task T1 (assignee Lee), and hands the project to the tablets as a backup.
    const office = await device("office");
    const o = tools(office);
    let form = await o.openWorksheet();
    await o.fill(form.getByLabel("This device's name", { exact: true }), "Office");
    await o.fill(form.getByLabel("RFI as-of date", { exact: true }), "2026-10-29");
    await o.press(form.getByRole("button", { name: "Add RFI", exact: true }));
    for (const [label, v] of [["RFI", "RFI-1"], ["RFI subject", "Slab edge detail"], ["RFI raised by", "Site"], ["RFI raised date", "2026-10-20"], ["RFI drawing", "A-101"], ["RFI drawing revision", "P2"]]) await o.fill(o.section("RFI 1").getByLabel(label, { exact: true }), v);
    await o.fill(form.getByLabel("Punch list as-of date", { exact: true }), "2026-10-29");
    await o.press(form.getByRole("button", { name: "Add task", exact: true }));
    for (const [label, v] of [["Task", "T1"], ["Task title", "Patch wall"], ["Task area", "Level 1"], ["Task assigned to (optional)", VALUE.punch.p0]]) await o.fill(o.section("Task 1").getByLabel(label, { exact: true }), v);
    await o.saved();
    const projectId = await o.projectId();
    const handoff = await saveBackup(office, o, "Handoff to the tablets");
    form = await o.openWorksheet();

    // ---- 2. The office saves TWO field copies of the same worksheet (nothing is changed between them).
    const copyA = await o.download(o.copies().getByRole("button", { name: "Save a field copy", exact: true }), "copy-A.json");
    const copyB = await o.download(o.copies().getByRole("button", { name: "Save a field copy", exact: true }), "copy-B.json");
    const ja = JSON.parse(copyA.bytes.toString("utf8")), jb = JSON.parse(copyB.bytes.toString("utf8"));
    writeFileSync(join(runDir, "copy-A.xray-field-copy.json"), copyA.bytes);
    writeFileSync(join(runDir, "copy-B.xray-field-copy.json"), copyB.bytes);
    await verify("two-copies-from-one-base", async () => ({ distinctCopyIds: ja.copyId !== jb.copyId, sameBase: JSON.stringify(ja.base) === JSON.stringify(jb.base), prints: ja.base.length, kinds: [ja.kind, jb.kind] }));

    // ---- 3. Tablet 1 (copy A): punch assignee Sam (tablet 1), a daily site report at SITE-A. Return saved.
    const typeReport = async (t, tform, site) => {
      await t.press(tform.getByRole("button", { name: "Add report", exact: true }));
      for (const [label, v] of [["Report", "DSR-1"], ["Report site", site], ["Report date", "2026-10-29"], ["Report author", "Foreman"], ["Report author role", "Site supervisor"], ["Report created at", "2026-10-29T16:00:00+10:00"]]) await t.fill(t.section("Report 1").getByLabel(label, { exact: true }), v);
      await t.press(tform.getByRole("button", { name: "Add work record", exact: true }));
      await t.fill(t.section("Work record 1").getByLabel("Work record report", { exact: true }), "DSR-1");
      await t.fill(t.section("Work record 1").getByLabel("Work record description", { exact: true }), "Patched wall at grid C");
    };
    const tablet = async (label, name, copy, assignee, site, rfiDue) => {
      const page = await device(label);
      const t = tools(page);
      await restoreBackup(page, t, handoff.path, projectId);
      const tform = await t.openWorksheet();
      await t.fill(tform.getByLabel("This device's name", { exact: true }), name);
      await t.saved();
      await tform.getByLabel("Open a copy from another device", { exact: true }).setInputFiles(copy.path);
      await t.copies().locator("[data-field-copy-of]").waitFor();
      await t.fill(t.section("Task 1").getByLabel("Task assigned to (optional)", { exact: true }), assignee);
      if (rfiDue) await t.fill(t.section("RFI 1").getByLabel("RFI due date (optional)", { exact: true }), rfiDue);
      await typeReport(t, tform, site);
      await t.saved();
      const returned = await t.download(t.copies().getByRole("button", { name: "Save the field copy to return it", exact: true }), `return-${label}.json`);
      writeFileSync(join(runDir, `return-${label}.xray-field-copy.json`), returned.bytes);
      await page.context().close();
      return { returned, json: JSON.parse(returned.bytes.toString("utf8")) };
    };
    const r1 = await tablet("tablet-1", "Tablet 1", copyA, VALUE.punch.p1, VALUE.dsr.d1, null);
    const r2 = await tablet("tablet-2", "Tablet 2", copyB, VALUE.punch.p2, VALUE.dsr.d2, VALUE.rfi.r2);
    await verify("tablet-returns-carry-the-issued-base", async () => ({ baseEqualsCopy: [JSON.stringify(r1.json.base) === JSON.stringify(ja.base), JSON.stringify(r2.json.base) === JSON.stringify(jb.base)], returnedBy: [r1.json.returnedBy, r2.json.returnedBy] }));

    // ---- 4. The office brings back tablet 1's return, then tablet 2's.
    form = o.form();
    const m1 = await o.bringBack(r1.returned.path, "Tablet 1");
    await verify("first-return-is-taken", async () => ({ message: m1, versions: await o.versions(), awaiting: await o.awaitingCount(), kept: await o.keptCount() }));
    const m2 = await o.bringBack(r2.returned.path, "Tablet 2");
    await o.shot("02-office-second-return.png", "Office: tablet 2's return brought back after tablet 1's; the daily site report and the punch list changed on both, side by side, both versions kept", o.copies().locator("[data-field-conflict]"), "start");
    await verify("second-return-sentence", async () => ({ message: m2 }));
    await verify("second-return-tables", async () => ({ panels: await o.panels() }));
    await verify("second-return-office-worksheet", async () => ({ versions: await o.versions() }));

    // ---- 5. Calculate says what waits.
    await o.press(form.getByRole("button", { name: "Calculate construction draft", exact: true }));
    const result = form.locator('[data-construction-section="field-copies"]');
    await result.waitFor({ timeout: 30_000 }).catch(() => {});
    await verify("result-says-both-waiting", async () => {
      const paragraphs = (await result.locator("> p").evaluateAll((ps) => ps.map((p) => p.textContent))).map(norm);
      const issues = (await result.locator("ul > li").evaluateAll((lis) => lis.map((li) => li.textContent))).map(norm);
      return { waiting: paragraphs.find((p) => /waiting for|No section is waiting/.test(p)) ?? "", issues };
    });

    // ---- 6. The person keeps this device's punch list and uses the field copy's daily site report.
    const keepButton = o.copies().locator('[data-field-conflict="punch-list"]').getByRole("button", { name: "Keep this device's version of Punch list", exact: true });
    if ((await keepButton.count()) > 0) await o.press(keepButton.first());
    const useButton = o.copies().locator('[data-field-conflict="daily-site-reports"]').getByRole("button", { name: "Use the field copy's version of Daily site reports", exact: true });
    if ((await useButton.count()) > 0) await o.press(useButton.first());
    if ((await o.copies().locator("[data-field-kept]").count()) > 0) await o.press(o.copies().locator("[data-field-kept] > summary"));
    await o.saved();
    await o.shot("03-office-kept-after-choices.png", "Office: the punch list kept as it was, the daily site report from tablet 2; the version not used in each case is in the kept copies", o.copies().locator("[data-field-kept]"), "start");
    await verify("choices-keep-every-version", async () => ({ versions: await o.versions(), keptLines: await o.keptLines(), stored: await o.storedKept() }));
    await verify("observation-the-kept-copies-cannot-be-opened-or-restored", async () => {
      const kept = o.copies().locator("[data-field-kept]");
      const controls = (await kept.count()) === 0 ? 0 : await kept.locator("button, a, input, select, textarea, [role=button], [tabindex]").count();
      const text = (await kept.count()) === 0 ? "" : await kept.evaluate((el) => el.textContent);
      return { controlsInTheKeptList: controls, listShowsContent: ["Kim", "Sam", "SITE-A", "SITE-B", "Lee"].some((word) => text.includes(word)) };
    });

    // ---- 7. The same two returns are brought back again: a repeated file must add nothing.
    const m3 = await o.bringBack(r2.returned.path, "Tablet 2");
    await verify("same-return-again-adds-nothing", async () => ({ message: m3, awaiting: await o.awaitingCount(), kept: await o.keptCount() }));
    const m4 = await o.bringBack(r1.returned.path, "Tablet 1");
    await verify("other-return-again-adds-nothing", async () => ({ message: m4, awaiting: await o.awaitingCount(), kept: await o.keptCount() }));
    await o.saved();

    // ---- 8. A reload: every kept copy is still there, and Calculate says what waits.
    await office.reload({ waitUntil: "domcontentloaded" });
    await office.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    form = await o.openWorksheet();
    await o.press(form.getByRole("button", { name: "Calculate construction draft", exact: true }));
    const result2 = form.locator('[data-construction-section="field-copies"]');
    await result2.waitFor({ timeout: 30_000 }).catch(() => {});
    await verify("reload-keeps-the-copies", async () => {
      const paragraphs = (await result2.locator("> p").evaluateAll((ps) => ps.map((p) => p.textContent))).map(norm);
      return { keptLines: await o.keptLines(), stored: await o.storedKept(), waiting: paragraphs.find((p) => /waiting for|No section is waiting/.test(p)) ?? "" };
    });

    // ---- 9. The project is backed up and restored on a fresh device: the kept copies come with it.
    const finalBackup = await saveBackup(office, o, "Office after the choices");
    const fresh = await device("fresh");
    const f = tools(fresh);
    await restoreBackup(fresh, f, finalBackup.path, projectId);
    await f.openWorksheet();
    await verify("restore-on-a-fresh-device-keeps-the-copies", async () => ({ versions: await f.versions(), keptLines: await f.keptLines() }));
    if ((await f.copies().locator("[data-field-kept]").count()) > 0) await f.press(f.copies().locator("[data-field-kept] > summary"));
    await f.shot("04-fresh-device-kept-copies.png", "A fresh device restored from the office's backup: the kept copies are listed", f.copies().locator("[data-field-kept]"), "start");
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
    evidence.break.servedModuleChangedBeforeFirstPageLoad = true;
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
