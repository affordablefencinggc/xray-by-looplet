// F-14 conflicting field edits are reviewed without losing either copy.
// Two devices are two separate browser contexts (separate storage, nothing shared): the office and the site tablet. The office
// types a worksheet (RFI-1 and punch task T1), hands the project to the tablet as a downloaded backup (Backups, restored on the
// tablet), and saves a field copy of the worksheet as a file. The tablet opens that field copy, changes T1's assignee and adds a
// daily site report, and saves the field copy to return it. Meanwhile the office changes RFI-1's due date and T1's assignee. The
// office brings the return back: the daily site reports are taken from the field copy, the RFI register is kept from the office,
// and the punch list, changed differently on both, is shown side by side with both versions kept. The person uses the field
// copy's version; the office's own version stays in the kept copies, after a reload too.
// Headless Chromium, desktop 1280x800 and tablet 834x1112, Playwright locator clicks (trusted mouse events), typing, native
// select choices, the real download and the real file chooser input.
// Usage: node f14-field-copies.mjs [baseUrl] [outName]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8137/";
const outName = process.argv[3] ?? "f14-field-copies";
const runsRoot = outName === "f14-field-copies" ? "runs" : `runs-${outName}`;
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const flat = (s) => s.replace(/\s+/g, " ").trim();
const evidence = {
  schema: "xray.field.f14-field-copies/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  devices: "two separate browser contexts in one headless Chromium (separate cookies, localStorage and IndexedDB): the office and the site tablet",
  input: "Playwright locator clicks (trusted mouse events), typing, native select choices, real downloads and the file input",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(browser, spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const scratch = mkdtempSync(join(tmpdir(), "xray-f14-files-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], found: {} };
  evidence.runs.push(run);
  const check = (id, detail = {}) => run.checks.push({ id, pass: true, ...detail });
  const contexts = [];
  const device = async (label) => {
    const context = await browser.newContext({ viewport: spec.viewport, deviceScaleFactor: 1, acceptDownloads: true });
    contexts.push(context);
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);
    page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name} ${label}]: ${m.text()}`); });
    page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name} ${label}]: ${e.message}`));
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    return page;
  };
  const tools = (page) => {
    const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
    const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(60); };
    const choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await page.waitForTimeout(150); };
    const shot = async (file, label, target, block = "start") => {
      if (target) { await target.evaluate((e, b) => e.scrollIntoView({ block: b }), block); await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300); }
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
    const saved = () => page.getByText("Draft inputs saved on this device for this project.").waitFor({ timeout: 30_000 });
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
    return { press, fill, choose, shot, openWorksheet, section, copies, saved, download, projectId, storedForm, form: () => form };
  };

  try {
    // 1. The office: a worksheet typed with RFI-1 and punch task T1, then the project handed over as a backup file.
    const office = await device("office");
    const o = tools(office);
    let form = await o.openWorksheet();
    await o.fill(form.getByLabel("This device's name", { exact: true }), "Office laptop");
    await o.fill(form.getByLabel("RFI as-of date", { exact: true }), "2026-10-29");
    await o.press(form.getByRole("button", { name: "Add RFI", exact: true }));
    const rfi = o.section("RFI 1");
    for (const [label, value] of [["RFI", "RFI-1"], ["RFI subject", "Slab edge detail"], ["RFI raised by", "Site"], ["RFI raised date", "2026-10-20"], ["RFI drawing", "A-101"], ["RFI drawing revision", "P2"]]) await o.fill(rfi.getByLabel(label, { exact: true }), value);
    await o.fill(form.getByLabel("Punch list as-of date", { exact: true }), "2026-10-29");
    await o.press(form.getByRole("button", { name: "Add task", exact: true }));
    const task = o.section("Task 1");
    for (const [label, value] of [["Task", "T1"], ["Task title", "Patch wall"], ["Task area", "Level 1"], ["Task assigned to (optional)", "Lee"]]) await o.fill(task.getByLabel(label, { exact: true }), value);
    await o.saved();
    const projectId = await o.projectId();
    run.found.projectId = projectId;
    await o.press(office.getByRole("button", { name: "Project", exact: true }).first());
    await o.press(office.locator("button.backup-trigger").first());
    await office.getByText("Keep a named copy of this project").waitFor();
    await o.fill(office.getByLabel("Backup name", { exact: true }), "Handoff to the site tablet");
    await o.press(office.getByRole("button", { name: "Save project backup" }));
    await office.getByText("saved and verified on this device").waitFor({ timeout: 90_000 });
    const backup = await o.download(office.getByRole("button", { name: "Download" }).first(), "handoff.xray-backup.json");
    run.found.handoffBackup = { bytes: backup.bytes.length, sha256: sha(backup.bytes) };
    await office.keyboard.press("Escape");
    await office.waitForTimeout(400);
    if (await office.getByText("Keep a named copy of this project").isVisible().catch(() => false)) await o.press(office.getByRole("button", { name: /^Close/ }).first());
    form = await o.openWorksheet();

    // 2. The office saves a field copy of the worksheet as a file.
    const copyFile = await o.download(o.copies().getByRole("button", { name: "Save a field copy", exact: true }), "field-copy.json");
    const copyJson = JSON.parse(copyFile.bytes.toString("utf8"));
    assert.equal(copyJson.format, "xray.construction-field-copy/1");
    assert.equal(copyJson.kind, "field-copy");
    assert.equal(copyJson.projectId, projectId);
    assert.equal(copyJson.takenBy, "Office laptop");
    assert.equal(copyJson.base.length, 13);
    assert.match(flat(await o.copies().locator("[data-field-message]").innerText()), /Field copy saved as a file from Office laptop\./);
    writeFileSync(join(runDir, "field-copy.xray-field-copy.json"), copyFile.bytes);
    run.found.fieldCopy = { suggested: copyFile.suggested, bytes: copyFile.bytes.length, sha256: sha(copyFile.bytes), copyId: copyJson.copyId };
    check("office-field-copy-saved", { copyId: copyJson.copyId });
    await o.shot("01-office-field-copy-saved.png", "Office: the worksheet's field copy saved as a file", o.section("Offline synchronisation"));

    // 3. Meanwhile the office edits: RFI-1 gets a due date, T1 a different assignee.
    await o.fill(o.section("RFI 1").getByLabel("RFI due date (optional)", { exact: true }), "2026-11-05");
    await o.fill(o.section("Task 1").getByLabel("Task assigned to (optional)", { exact: true }), "Lee (office)");
    await o.saved();

    // 4. The site tablet: the project restored from the handoff backup, then the field copy opened.
    const tablet = await device("tablet");
    const t = tools(tablet);
    await t.press(tablet.getByRole("button", { name: "Project", exact: true }).first());
    await t.press(tablet.locator("button.backup-trigger").first());
    await tablet.getByText("Keep a named copy of this project").waitFor();
    await tablet.locator('input[aria-label="Import project backup file"]').setInputFiles(backup.path);
    await tablet.getByRole("heading", { name: "Review imported backup" }).waitFor({ timeout: 60_000 });
    await t.press(tablet.getByRole("button", { name: "Review restore impact" }));
    const restore = tablet.getByRole("button", { name: "Restore this snapshot and reload" });
    await restore.waitFor({ timeout: 60_000 });
    await t.press(restore);
    await tablet.waitForLoadState("domcontentloaded");
    const openWorkspace = tablet.getByRole("button", { name: "Open workspace" });
    await openWorkspace.waitFor({ timeout: 90_000 });
    await t.press(openWorkspace);
    await tablet.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    assert.equal(await t.projectId(), projectId, "the tablet holds the same project");
    let tform = await t.openWorksheet();
    await t.fill(tform.getByLabel("This device's name", { exact: true }), "Site tablet");
    await t.saved();
    await tform.getByLabel("Open a copy from another device", { exact: true }).setInputFiles(copyFile.path);
    await t.copies().locator("[data-field-copy-of]").waitFor();
    assert.match(flat(await t.copies().locator("[data-field-copy-of]").innerText()), /^This worksheet is a field copy from Office laptop, taken at /);
    assert.match(flat(await t.copies().locator("[data-field-message]").innerText()), /The field copy from Office laptop was opened at .*\. Taken from it: none\. Already the same: 13 sections\./);
    check("tablet-opened-field-copy");
    await t.shot("02-tablet-field-copy-opened.png", "Site tablet: the project restored from the handoff backup and the field copy opened", t.section("Offline synchronisation"));

    // 5. The tablet's own edits, then the field copy saved to return it.
    await t.fill(t.section("Task 1").getByLabel("Task assigned to (optional)", { exact: true }), "Sam (site)");
    await t.press(tform.getByRole("button", { name: "Add report", exact: true }));
    const report = t.section("Report 1");
    for (const [label, value] of [["Report", "DSR-1"], ["Report site", "SITE-A"], ["Report date", "2026-10-29"], ["Report author", "Foreman"], ["Report author role", "Site supervisor"], ["Report created at", "2026-10-29T16:00:00+10:00"]]) await t.fill(report.getByLabel(label, { exact: true }), value);
    await t.press(tform.getByRole("button", { name: "Add work record", exact: true }));
    await t.fill(t.section("Work record 1").getByLabel("Work record report", { exact: true }), "DSR-1");
    await t.fill(t.section("Work record 1").getByLabel("Work record description", { exact: true }), "Patched wall at grid C");
    await t.saved();
    const returnFile = await t.download(t.copies().getByRole("button", { name: "Save the field copy to return it", exact: true }), "field-return.json");
    const returnJson = JSON.parse(returnFile.bytes.toString("utf8"));
    assert.equal(returnJson.kind, "field-return");
    assert.equal(returnJson.copyId, copyJson.copyId);
    assert.equal(returnJson.returnedBy, "Site tablet");
    assert.deepEqual(returnJson.base, copyJson.base, "the return carries the base the copy was taken from");
    assert.match(flat(await t.copies().locator("[data-field-message]").innerText()), /Return saved as a file from Site tablet\. Bring it back on Office laptop/);
    writeFileSync(join(runDir, "field-return.xray-field-copy.json"), returnFile.bytes);
    run.found.fieldReturn = { suggested: returnFile.suggested, bytes: returnFile.bytes.length, sha256: sha(returnFile.bytes) };
    check("tablet-return-saved");
    await t.shot("03-tablet-return-saved.png", "Site tablet: T1 reassigned, a daily site report added, and the field copy saved to return it", t.section("Offline synchronisation"));

    // 6. The office brings the return back.
    form = o.form();
    await form.getByLabel("Open a copy from another device", { exact: true }).setInputFiles(returnFile.path);
    const conflict = o.copies().locator('[data-field-conflict="punch-list"]');
    await o.copies().locator("[data-field-message]", { hasText: "Site tablet was brought back" }).waitFor();
    await office.waitForTimeout(300);
    // Captured before any assertion, so an expected-red run shows what the office was left with.
    await o.shot("04a-office-brought-back-message.png", "Office: the return brought back; what was taken, kept, the same and changed on both", o.copies().locator("[data-field-message]"));
    const message = flat(await o.copies().locator("[data-field-message]").innerText());
    assert.match(message, /The field copy from Site tablet was brought back at .*\. Taken from the field copy: Daily site reports\. Kept from this device: RFI register\. Changed on both, both versions kept for your choice: Punch list\. The same on both: 10 sections\./, message);
    const rows = await conflict.locator("tbody tr").evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll("td")].map((td) => td.textContent.trim())));
    assert.deepEqual(rows, [["Task 1 assignee", "Lee (office)", "Sam (site)"]]);
    assert.equal(await o.section("Task 1").getByLabel("Task assigned to (optional)", { exact: true }).inputValue(), "Lee (office)", "this device's version stays until a person chooses");
    assert.equal(await o.section("Report 1").getByLabel("Report", { exact: true }).inputValue(), "DSR-1", "the field's new report is taken");
    assert.equal(await o.section("RFI 1").getByLabel("RFI due date (optional)", { exact: true }).inputValue(), "2026-11-05", "the office's RFI edit is kept");
    let stored = await o.storedForm();
    assert.equal(stored.punchTasks[0].assignee, "Lee (office)");
    assert.equal(JSON.parse(stored.fieldKept.find((k) => k.state === "awaiting-review").value).punchTasks[0].assignee, "Sam (site)", "the field copy's version is stored on the office device");
    check("brought-back-three-way", { rows });
    await o.shot("04-office-brought-back.png", "Office: the return brought back; the punch list changed on both devices, shown side by side", conflict, "center");

    // 7. Calculate: the section waiting for a choice is said.
    await o.press(form.getByRole("button", { name: "Calculate construction draft", exact: true }));
    const result = form.locator('[data-construction-section="field-copies"]');
    await result.waitFor();
    let resultText = flat(await result.innerText());
    assert.match(resultText, /1 section is waiting for your choice\. 1 kept copy on this device\./, resultText);
    assert.ok(resultText.includes("Punch list was changed differently on this device and in the field copy from Site tablet; both versions are kept until you choose one."), resultText);
    check("result-says-waiting");
    await o.shot("05-office-result.png", "Office: Calculate says the punch list waits for a choice, both versions kept", result);

    // 8. The person uses the field copy's version; the office's own stays in the kept copies.
    await o.press(conflict.getByRole("button", { name: "Use the field copy's version of Punch list", exact: true }));
    await conflict.waitFor({ state: "detached" });
    assert.equal(await o.section("Task 1").getByLabel("Task assigned to (optional)", { exact: true }).inputValue(), "Sam (site)");
    const kept = o.copies().locator("[data-field-kept]");
    await o.press(kept.locator("> summary"));
    const keptLines = (await kept.locator("li").allInnerTexts()).map(flat);
    assert.equal(keptLines.length, 2, JSON.stringify(keptLines));
    assert.match(keptLines[0], /^Punch list: the field copy's version, chosen, from Site tablet, kept \S+, decided \S+\.$/);
    assert.match(keptLines[1], /^Punch list: a version not chosen, kept, from Office laptop, kept \S+, decided \S+\.$/);
    assert.ok(!keptLines[1].includes(", chosen "), "a version not chosen is never said to be chosen: " + keptLines[1]);
    await o.saved();
    stored = await o.storedForm();
    assert.equal(JSON.parse(stored.fieldKept.find((k) => k.state === "not-chosen").value).punchTasks[0].assignee, "Lee (office)", "the office's version is kept, not lost");
    check("chosen-and-other-kept", { keptLines });
    await o.shot("06-office-chosen-kept.png", "Office: the field copy's version used; the office's own version kept", kept);

    // 9. After a reload both versions are still on the office device, and nothing waits for a choice.
    await office.reload({ waitUntil: "domcontentloaded" });
    await office.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    form = await o.openWorksheet();
    await o.press(o.copies().locator("[data-field-kept] > summary"));
    assert.equal(await o.copies().locator("[data-field-kept] li").count(), 2);
    await o.press(form.getByRole("button", { name: "Calculate construction draft", exact: true }));
    resultText = flat(await form.locator('[data-construction-section="field-copies"]').innerText());
    assert.match(resultText, /No section is waiting for a choice\. 2 kept copies on this device\./, resultText);
    stored = await o.storedForm();
    const keptValues = stored.fieldKept.map((k) => JSON.parse(k.value).punchTasks[0].assignee).sort();
    assert.deepEqual(keptValues, ["Lee (office)", "Sam (site)"]);
    run.found.keptAfterReload = stored.fieldKept.map((k) => ({ section: k.sectionId, state: k.state, from: k.from }));
    check("kept-after-reload", { keptValues });
    await o.shot("07-office-after-reload.png", "Office after a reload: both versions still kept, nothing waiting", form.locator('[data-construction-section="field-copies"]'));
  } finally {
    for (const context of contexts) await context.close().catch(() => {});
    try { rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); } catch { console.warn(`scratch folder not removed: ${scratch}`); }
  }
}

let failure = null;
const browser = await chromium.launch({ headless: true, args: ["--no-first-run"] });
try {
  for (const spec of RUNS) await runOne(browser, spec);
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
} catch (error) {
  failure = error;
} finally {
  await browser.close().catch(() => {});
}
evidence.completedAt = new Date().toISOString();
evidence.result = failure ? "FAIL" : "PASS";
if (failure) evidence.failure = String(failure.stack ?? failure).split("\n").slice(0, 6).join("\n");
writeFileSync(join(browserDir, `${outName}.json`), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${evidence.result}: ${evidence.runs.map((r) => `${r.name} ${r.checks.length} checks`).join("; ")}${failure ? `\n${evidence.failure}` : ""}`);
process.exit(failure ? 1 : 0);
