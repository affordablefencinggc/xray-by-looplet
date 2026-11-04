// F-04 Daily site reports: one consolidated, commit-pinned journey. "Labour, plant, weather and work records retain author and attachments."
// Built from photo-bytes-baseline.mjs (an unchanged copy of proof/growth/2026-10-29-field-photo-bytes/browser/photo-bytes.mjs; it keeps
// that harness's drawing import, photo file picker and Remove button steps), the F-03 package journey (backup, download, a second browser
// context that imports and restores it) and the F-05 closure journey (the --expect-red machinery that applies a break, runs both sizes
// and restores the source byte for byte).
//
// Journey, per size, real headless Chrome, real pointer events, typing, native select choice, the photo file chooser, a real download:
//   Empty:  nothing entered says so; a labour line with no report is refused in words.
//   Typed:  two reports. DSR-1 (SITE-A): author and role, weather conditions and hours lost, labour 3 x 7.1 h + 1 x 0.2 h (21.5 h; floating
//           point gives 21.499999999999996), plant 0.1 h + 0.2 h (0.3 h), a work record, a TYPED attachment and a STORED-PHOTO attachment.
//           DSR-2 (SITE-B): another author and ONLY a work record.
//   Read:   the result table, the stored-photo line and the issue list are read from the page; the stored draft is read from localStorage;
//           every input is read back.
//   Live variations (each returns to the fixture): weather not stated reads Unknown; hours lost without conditions, a blank author, role or
//           attachment author, impossible hours and workers are refused in words; a report with only a work record is not "empty", and is
//           once the record is removed; an attachment from another day; a repeated attachment; a repeated report id; two reports for one site
//           and date; the largest labour figure; a 2000-character author.
//   Reload: every input, the stored draft and the result are the same.
//   Backup: Project > Backups > Save project backup > Download; the file's records.industryDrafts and its photo asset are read.
//   Over the limit: a 2000-character work description is kept, 2001 is refused and the last good draft survives a reload.
//   Recipient (a second browser context with nothing in it): Backups > Import backup > Review restore impact > Restore, twice; the stored
//           draft, every input, the result and the stored photo are compared with the fixture. Then the photo is removed with the app's own
//           Remove button: the typed attachment still counts, the photo is said to be gone and not counted; and a reload.
//
// Every check reads page text, an input value, stored state or the downloaded file, never only a picture. Checks are soft: a failed check is
// recorded and the journey goes on, so a deliberate break shows exactly which checks it turns red. Each check carries tags (what it asserts,
// where it reads it, live or after a load); the expected-red run requires the failing checks to be exactly the ones the break's rule
// selects from the tags.
//
// Usage: node f04-daily-record.mjs [baseUrl] [outName] [--expect-red[=variant]] [--viewport=desktop|tablet]
//   green (default): writes green.json and runs-green/; refuses to run if anything is changed outside this folder.
//   --expect-red=variant: applies ONE named deliberate break (one or a few edits), runs, restores the source byte for byte (hash and git).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-11-04-f04-daily-record";
const argv = process.argv.slice(2);
const redFlag = argv.find((a) => a === "--expect-red" || a.startsWith("--expect-red="));
const only = (argv.find((a) => a.startsWith("--viewport=")) ?? "").slice(11);
const positional = argv.filter((a) => !a.startsWith("--"));
const baseUrl = positional[0] ?? "http://127.0.0.1:8121/";
const redVariant = redFlag ? (redFlag.includes("=") ? redFlag.split("=")[1] : "author-dropped-everywhere") : null;
const outName = positional[1] ?? (redVariant ? `expect-red-${redVariant}` : "green");
const runsRoot = `runs-${outName}`;

// ---- check tags: what a check asserts (subjects), where it reads it (source) and when (live in the typed form, or after a reload/restore)
const T = (subjects, source, when) => ({ subjects, source, when });
const ALL = ["report-identity", "report-author", "report-role", "weather", "labour", "plant", "work", "attachments", "attachment-author"];
const hasAny = (c, ...names) => names.some((n) => c.subjects.includes(n));
const loadedField = (c) => c.source === "fields" && c.when === "loaded";

// ---- deliberate breaks. Each edit's find text must occur exactly once; the originals are restored byte for byte.
const CF = "src/studio/industries/construction/constructionForm.ts", DR = "src/studio/industries/construction/dailySiteReport.ts", DS = "src/studio/industries/draftStorage.ts";
const SAVE = "localStorage.setItem(key, JSON.stringify(next));";
const SAVE_NO_REPORT_AUTHOR = 'localStorage.setItem(key, JSON.stringify(next, function (k, v) { return (k === "authorName" || k === "authorRole") && Object.hasOwn(this, "siteId") ? "" : v; }));';
const SAVE_NO_ATTACHMENTS = 'localStorage.setItem(key, JSON.stringify(next, (k, v) => k === "dsrAttachments" ? [] : v));';
const FORM_AUTHOR = ["author: { name: requiredText(entry.authorName, `${label} author`), role: requiredText(entry.authorRole, `${label} author role`) },", 'author: { name: "(not kept)", role: "(not kept)" },'];
const FORM_ATTACHMENTS = ["attachments: dsrAttachmentRows.filter((line) => line.reportId.trim() === reportIds[index]).flatMap((line) => {", "attachments: dsrAttachmentRows.filter((line) => line.reportId.trim() === reportIds[index] && false).flatMap((line) => {"];
const ENGINE_AUTHOR = ["authorName: report.author.name,", 'authorName: "",'];
const authorSave = (c) => hasAny(c, "report-author", "report-role") && (c.source === "stored" || c.source === "package" || loadedField(c));
const attachmentSave = (c) => hasAny(c, "attachments", "attachment-author") && (c.source === "stored" || c.source === "package" || loadedField(c) || (c.source === "result" && c.when === "loaded"));
const BREAKS = {
  "author-blank-in-result": {
    why: "the engine hands the result a blank author (dailySiteReport.ts): the report's author is not in the result table. The form, the saved draft and the inputs are untouched.",
    edits: [{ file: DR, find: ENGINE_AUTHOR[0], replace: ENGINE_AUTHOR[1] }],
    expected: (c) => hasAny(c, "report-author") && c.source === "result",
  },
  "author-dropped-on-save": {
    why: "the saved worksheet draft drops each report's author and role (draftStorage.ts saves them blank). The live form is untouched, so nothing shows until the draft is read back; the form still refuses a report without an author, so a reloaded or restored worksheet refuses to produce a result at all.",
    edits: [{ file: DS, find: SAVE, replace: SAVE_NO_REPORT_AUTHOR }],
    expected: (c) => authorSave(c) || (c.source === "result" && c.when === "loaded"),
  },
  "author-dropped-everywhere": {
    why: "the author is dropped at every layer that would otherwise mask it: the form keeps a placeholder instead of the typed author and no longer refuses a blank one (constructionForm.ts), the engine hands the result a blank author (dailySiteReport.ts) and the saved draft drops each report's author and role (draftStorage.ts).",
    edits: [{ file: CF, find: FORM_AUTHOR[0], replace: FORM_AUTHOR[1] }, { file: DR, find: ENGINE_AUTHOR[0], replace: ENGINE_AUTHOR[1] }, { file: DS, find: SAVE, replace: SAVE_NO_REPORT_AUTHOR }],
    expected: (c) => hasAny(c, "report-author", "report-role") && (c.source === "result" || c.source === "refusal" || c.source === "stored" || c.source === "package" || loadedField(c)),
  },
  "attachments-dropped-in-form": {
    why: "the form hands the check no attachments (constructionForm.ts): no count, no stored-photo line, no attachment sentence, and a blank attachment author is no longer refused. The inputs and the saved draft are untouched.",
    edits: [{ file: CF, find: FORM_ATTACHMENTS[0], replace: FORM_ATTACHMENTS[1] }],
    expected: (c) => hasAny(c, "attachments", "attachment-author") && (c.source === "result" || c.source === "refusal"),
  },
  "attachments-dropped-on-save": {
    why: "the saved worksheet draft drops every attachment (draftStorage.ts saves an empty list). The live form is untouched; a reloaded or restored worksheet has no attachments and, having none, raises no refusal.",
    edits: [{ file: DS, find: SAVE, replace: SAVE_NO_ATTACHMENTS }],
    expected: attachmentSave,
  },
  "attachments-dropped-everywhere": {
    why: "the attachments are dropped at both layers: the form hands the check none (constructionForm.ts) and the saved draft drops them (draftStorage.ts).",
    edits: [{ file: CF, find: FORM_ATTACHMENTS[0], replace: FORM_ATTACHMENTS[1] }, { file: DS, find: SAVE, replace: SAVE_NO_ATTACHMENTS }],
    expected: (c) => hasAny(c, "attachments", "attachment-author") && (c.source === "result" || c.source === "refusal" || c.source === "stored" || c.source === "package" || loadedField(c)),
  },
};
if (redVariant && !BREAKS[redVariant]) { console.error(`unknown --expect-red variant ${redVariant}; known: ${Object.keys(BREAKS).join(", ")}`); process.exit(2); }

const sha = (v) => createHash("sha256").update(v).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }).trim(); } catch (error) { return `git failed: ${error.message}`; } };
const gitChanges = () => git(["status", "--porcelain", "--untracked-files=all", "--", ".", `:(exclude)${packageRel}`]);
const flat = (s) => s.replace(/\s+/g, " ").trim();
const chars = (...codes) => new RegExp("[" + codes.map((c) => String.fromCharCode(c)).join("") + "]", "g");
const clean = (t) => String(t ?? "").replace(chars(0x2013, 0x2014), "-").replace(chars(0xb7), "|").replace(chars(0x2026), "...").replace(chars(0x2018, 0x2019), "'").replace(chars(0x201c, 0x201d), '"').replace(/[^\t\n\r -~]/g, "?");
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

// The break machinery: originals are kept as Buffers and written back unchanged, whatever happens.
const applied = [];
function applyBreak(name) {
  for (const edit of BREAKS[name].edits) {
    const abs = join(repoRoot, edit.file);
    let entry = applied.find((a) => a.abs === abs);
    if (!entry) { const original = readFileSync(abs); entry = { abs, file: edit.file, original, originalSha256: sha(original), gitBlob: git(["rev-parse", `HEAD:${edit.file}`]) }; applied.push(entry); }
    const text = readFileSync(abs, "utf8");
    assert.equal(text.split(edit.find).length - 1, 1, `break target must occur exactly once in ${edit.file}: ${edit.find}`);
    writeFileSync(abs, text.replace(edit.find, () => edit.replace));
  }
}
function restoreAll() {
  const out = [];
  for (const entry of applied) {
    writeFileSync(entry.abs, entry.original);
    out.push({ file: entry.file, originalSha256: entry.originalSha256, restoredSha256: sha(readFileSync(entry.abs)), identical: sha(readFileSync(entry.abs)) === entry.originalSha256, gitBlobAtHead: entry.gitBlob, gitHashObjectNow: git(["hash-object", entry.file]) });
  }
  applied.length = 0;
  return out;
}
process.on("exit", () => { if (applied.length > 0) restoreAll(); });
process.on("SIGINT", () => { restoreAll(); process.exit(130); });
process.on("SIGTERM", () => { restoreAll(); process.exit(143); });

// ---- the synthetic fixture (no real project, plan, address or person)
const VIEWPORTS = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }].filter((v) => !only || v.name.startsWith(only));
const DRAWING = "Synthetic-site-plan.svg";
const DRAWING_TEXT = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect x="20" y="20" width="360" height="260" fill="none" stroke="black"/><text x="40" y="60">SYNTHETIC SITE PLAN - for proof only</text></svg>`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const PNG_NAME = "Synthetic-site-photo.png", PNG_SHA = sha(PNG);
const TYPED_SHA = sha("SYNTHETIC F-04 P1 WALL FRAME PHOTO");
const FIX = {
  reports: [
    { id: "DSR-1", site: "SITE-A", date: "2026-10-20", created: "2026-10-20T17:00:00+10:00", author: "Foreman", role: "Site supervisor", weather: "Light rain", lost: "1.5" },
    { id: "DSR-2", site: "SITE-B", date: "2026-10-20", created: "2026-10-20T16:30:00+10:00", author: "Leading hand", role: "Crew leader", weather: "", lost: "" },
  ],
  labour: [{ report: "DSR-1", trade: "Carpenter", workers: "3", hours: "7.1" }, { report: "DSR-1", trade: "Labourer", workers: "1", hours: "0.2" }],
  plant: [{ report: "DSR-1", item: "Excavator", hours: "0.1" }, { report: "DSR-1", item: "Roller", hours: "0.2" }],
  work: [{ report: "DSR-1", description: "Frame level 1 walls", location: "Level 1" }, { report: "DSR-2", description: "Clean up and secure materials", location: "" }],
  typedAttachment: { report: "DSR-1", id: "P1", file: "P1-wall-frame.jpg", author: "Foreman", captured: "2026-10-20T09:30:00+10:00", sha: TYPED_SHA },
  storedAttachment: { report: "DSR-1", author: "Apprentice", captured: "2026-10-20T14:50:00+10:00" },
};
const EXPECT_ROWS = [["DSR-1", "SITE-A", "2026-10-20", "Foreman", "21.5", "0.3", "1.5", "2"], ["DSR-2", "SITE-B", "2026-10-20", "Leading hand", "0", "0", "Unknown", "0"]];
const PHOTO_LINE = `Report DSR-1: stored photo ${PNG_NAME} (fingerprint ${PNG_SHA.slice(0, 12)}...), captured 2026-10-20T14:50:00+10:00.`;
const NO_CONTENT_2 = "Report DSR-2 has no labour, plant or work records.";

const changes = gitChanges();
const evidence = {
  schema: "xray.field.f04-daily-record/v1", mode: redVariant ? `expect-red:${redVariant}` : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), branch: git(["rev-parse", "--abbrev-ref", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes },
  harness: { file: "browser/f04-daily-record.mjs", sha256: sha(readFileSync(import.meta.filename)), baselineCopy: "browser/photo-bytes-baseline.mjs (byte-identical to proof/growth/2026-10-29-field-photo-bytes/browser/photo-bytes.mjs)", baselineSha256: sha(readFileSync(join(browserDir, "photo-bytes-baseline.mjs"))) },
  fixture: { drawing: DRAWING, photo: { name: PNG_NAME, bytes: PNG.length, sha256: PNG_SHA, note: "a 1 x 1 synthetic PNG added through the app's photo file picker" }, typedAttachmentSha256: TYPED_SHA, note: "synthetic names and values typed through the screen; the typed fingerprint is the SHA-256 of a fixed synthetic string", ...FIX },
  input: "Playwright locator clicks (trusted mouse events), typing, native select choice, the photo file chooser and the photo's Remove button; installed Chrome, headless, a fresh in-memory browser context per profile; the backup package is a real download.",
  runs: [], browserErrors: [],
};
if (redVariant) evidence.break = { variant: redVariant, why: BREAKS[redVariant].why, edits: BREAKS[redVariant].edits.map((e) => ({ file: e.file, find: e.find, replace: e.replace })) };

function makeUi(page, run, vpName) {
  const runDir = join(packageDir, runsRoot, vpName);
  mkdirSync(runDir, { recursive: true });
  const ui = { page, form: null };
  const workbench = page.locator(".industry-workbench");
  ui.settle = () => page.locator('[data-hydration-status="ready"]').first().waitFor({ timeout: 90_000 });
  ui.saved = async () => { await page.locator('[data-draft-industry="construction"][data-draft-save="saved"]').waitFor({ timeout: 30_000 }); await page.waitForTimeout(150); };
  ui.savedSoft = async () => { await page.locator('[data-draft-industry="construction"][data-draft-save="saved"]').waitFor({ timeout: 4000 }).catch(() => {}); await page.waitForTimeout(100); };
  ui.press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
  ui.fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(60); };
  ui.choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await page.waitForTimeout(150); };
  ui.pick = async (locator, value) => { await ui.choose(locator, value); await locator.press("Escape"); };
  ui.state = (body, arg) => page.evaluate(async ({ body, arg }) => { const { useStudio } = await import("/src/studio/store.ts"); return new Function("s", "arg", body)(useStudio.getState(), arg); }, { body, arg });
  ui.poll = async (body, arg, label) => { for (let i = 0; i < 150; i += 1) { if (await ui.state(body, arg)) return; await page.waitForTimeout(200); } throw new Error(`timed out: ${label}`); };
  ui.shot = async (file, label, target, block = "start") => {
    // An expected-red run keeps only the result captures.
    if (redVariant && !/^(05|07|15)-/.test(file)) return;
    // A target that is not on the screen (a result that a break replaced with a refusal) is replaced by the refusal; the capture is still taken.
    const shown = target && (await target.count()) > 0 ? target : ((await ui.errorBox().count()) > 0 ? ui.errorBox().first() : null);
    if (shown) { await shown.evaluate((e, b) => e.scrollIntoView({ block: b }), block); await page.waitForTimeout(300); }
    const bytes = await page.screenshot({ path: join(runDir, file) }), vp = page.viewportSize();
    const info = pngInfo(bytes);
    assert.equal(info.width, vp.width, "capture width"); assert.equal(info.height, vp.height, "capture height");
    run.screenshots.push({ file: `${runsRoot}/${vpName}/${file}`, label, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
  };
  ui.openEvidence = async () => {
    await ui.press(page.getByLabel("Main workflow").getByRole("button", { name: "Checks", exact: true }));
    await ui.press(page.getByLabel("Workspace tools").getByRole("button", { name: "Evidence & exports", exact: true }));
  };
  ui.openWorksheet = async () => {
    await ui.press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
    await workbench.waitFor({ timeout: 30_000 });
    if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) await ui.press(workbench.locator("> summary"));
    await ui.choose(workbench.getByLabel("Industry worksheet", { exact: true }), "construction");
    await page.keyboard.press("Escape");
    ui.form = workbench.locator("form[data-construction-worksheet]");
    await ui.form.waitFor({ timeout: 30_000 });
  };
  ui.section = (legend) => ui.form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
  ui.add = async (button, legend, fields) => {
    await ui.press(ui.form.getByRole("button", { name: button, exact: true }));
    const row = ui.section(legend);
    await row.waitFor();
    for (const [label, value] of fields) await ui.fill(row.getByLabel(label, { exact: true }), value);
    return row;
  };
  ui.calculate = async () => { await ui.press(ui.form.getByRole("button", { name: "Calculate construction draft", exact: true })); await page.waitForTimeout(250); };
  ui.dsrBlock = () => ui.form.locator('[data-construction-section="daily-site-reports"]');
  ui.errorBox = () => ui.form.locator("[data-construction-error]");
  /** What the screen shows after a Calculate or a load: the daily site reports result, or the refusal in its place. Never throws. */
  ui.dsr = async () => {
    await ui.form.locator("[data-construction-result], [data-construction-error]").first().waitFor({ timeout: 8000 }).catch(() => {});
    const error = (await ui.errorBox().count()) > 0 ? clean(flat(await ui.errorBox().first().innerText())) : null;
    const block = ui.dsrBlock();
    if ((await block.count()) === 0) return { present: false, error, rows: [], photos: [], issues: [], noIssues: false, text: "" };
    const rows = await block.locator("table tbody tr").evaluateAll((trs) => trs.map((tr) => [...tr.querySelectorAll("td")].map((td) => td.innerText.replace(/\s+/g, " ").trim())));
    const photos = (await block.locator("ul[data-dsr-photos] > li").allInnerTexts()).map((t) => clean(flat(t)));
    const issues = (await block.locator(":scope > ul:not([data-dsr-photos]) > li").allInnerTexts()).map((t) => clean(flat(t)));
    const noIssues = (await block.locator(":scope > p.industry-note", { hasText: "No issues reported by this check." }).count()) > 0;
    return { present: true, error, rows, photos, issues, noIssues, text: clean(flat(await block.innerText())) };
  };
  /** Press Calculate and read what the screen shows. */
  ui.recalc = async () => { await ui.calculate(); await ui.savedSoft(); return ui.dsr(); };
  ui.domSnapshot = () => ui.form.evaluate((f) => {
    const outer = [...f.querySelectorAll("fieldset")].find((fs) => (fs.querySelector(":scope > legend")?.textContent ?? "").trim() === "Daily site reports");
    return [...outer.querySelectorAll(":scope > fieldset")].map((fs) => {
      const fields = {};
      for (const label of fs.querySelectorAll("label")) {
        const key = (label.firstChild?.textContent ?? "").trim(), el = label.querySelector("input, select, textarea");
        if (el) fields[key] = el.value;
      }
      return { legend: (fs.querySelector(":scope > legend")?.textContent ?? "").trim(), fields };
    });
  });
  ui.stored = () => page.evaluate(async () => {
    const { useStudio } = await import("/src/studio/store.ts");
    const { industryDraftKey } = await import("/src/studio/industries/draftStorage.ts");
    const id = useStudio.getState().job.id, raw = localStorage.getItem(industryDraftKey(id));
    const library = raw ? JSON.parse(raw) : null;
    return { projectId: id, projectName: useStudio.getState().job.name, form: library?.drafts?.construction?.form ?? null };
  });
  ui.openBackups = async () => {
    const direct = page.locator("button.backup-trigger").first();
    if (!(await direct.isVisible().catch(() => false))) { await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(400); }
    await page.locator("button.backup-trigger").first().click();
    await page.getByText("Keep a named copy of this project").waitFor();
  };
  /** A soft check: a failure is recorded with its tags and the journey goes on. */
  ui.check = async (id, tags, fn) => {
    try { const detail = await fn(); run.checks.push({ id, pass: true, ...tags, ...(detail ?? {}) }); }
    catch (e) { run.checks.push({ id, pass: false, ...tags, error: clean(String(e?.message ?? e)).slice(0, 700) }); }
  };
  return ui;
}

let livePage = null;
async function newSession(browser, vp, who) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(30_000);
  livePage = page;
  page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${vp.name}/${who}]: ${clean(m.text())}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${vp.name}/${who}]: ${clean(e.message)}`));
  await page.goto(baseUrl, { timeout: 120_000 });
  return { context, page };
}

// ---- what the typed fixture looks like, as inputs, as the stored draft and as the downloaded package's draft
const reportFields = (r) => ({ "Report": r.id, "Report site": r.site, "Report date": r.date, "Report created at": r.created, "Report author": r.author, "Report author role": r.role, "Report weather conditions (optional)": r.weather, "Report weather hours lost (optional)": r.lost });
const subset = (fields, keys) => Object.fromEntries(keys.map((k) => [k, fields[k]]));
function expectedInputs(photoId) {
  const rows = [];
  FIX.reports.forEach((r, i) => rows.push({ legend: `Report ${i + 1}`, fields: reportFields(r) }));
  FIX.labour.forEach((l, i) => rows.push({ legend: `Labour line ${i + 1}`, fields: { "Labour line report": l.report, "Labour line trade": l.trade, "Labour line workers": l.workers, "Labour line hours each": l.hours } }));
  FIX.plant.forEach((p, i) => rows.push({ legend: `Plant line ${i + 1}`, fields: { "Plant line report": p.report, "Plant line item": p.item, "Plant line hours": p.hours } }));
  FIX.work.forEach((w, i) => rows.push({ legend: `Work record ${i + 1}`, fields: { "Work record report": w.report, "Work record description": w.description, "Work record location (optional)": w.location } }));
  const t = FIX.typedAttachment, s = FIX.storedAttachment;
  rows.push({ legend: "Attachment 1", fields: { "Attachment report": t.report, "Attachment": t.id, "Attachment stored photo": "", "Attachment file name": t.file, "Attachment author": t.author, "Attachment captured at": t.captured, "Attachment fingerprint (SHA-256)": t.sha } });
  rows.push({ legend: "Attachment 2", fields: { "Attachment report": s.report, "Attachment": PNG_NAME, "Attachment stored photo": photoId, "Attachment author": s.author, "Attachment captured at": s.captured } });
  return rows;
}
const expectedStored = (photoId) => ({
  dsrReports: FIX.reports.map((r) => ({ reportId: r.id, siteId: r.site, reportDate: r.date, authorName: r.author, authorRole: r.role, createdAt: r.created, weatherConditions: r.weather, weatherHoursLost: r.lost })),
  dsrLabour: FIX.labour.map((l) => ({ reportId: l.report, trade: l.trade, workers: l.workers, hoursEach: l.hours })),
  dsrPlant: FIX.plant.map((p) => ({ reportId: p.report, item: p.item, hours: p.hours })),
  dsrWork: FIX.work.map((w) => ({ reportId: w.report, description: w.description, locationRef: w.location })),
  dsrAttachments: [
    { reportId: "DSR-1", attachmentId: FIX.typedAttachment.id, fileName: FIX.typedAttachment.file, sha256: FIX.typedAttachment.sha, authorName: FIX.typedAttachment.author, capturedAt: FIX.typedAttachment.captured, photoId: "" },
    { reportId: "DSR-1", attachmentId: PNG_NAME, fileName: PNG_NAME, sha256: PNG_SHA, authorName: FIX.storedAttachment.author, capturedAt: FIX.storedAttachment.captured, photoId },
  ],
});
const only2 = (arr, keys) => arr.map((o) => Object.fromEntries(keys.map((k) => [k, o[k]])));

/** The input checks, by subject, against the snapshot of the screen. */
async function inputChecks(ui, prefix, when, photoId) {
  const snap = await ui.domSnapshot(), want = expectedInputs(photoId);
  const rowsOf = (re) => snap.filter((r) => re.test(r.legend)), wantOf = (re) => want.filter((r) => re.test(r.legend));
  const keysOf = (legendRe, keys) => ({ got: rowsOf(legendRe).map((r) => ({ legend: r.legend, ...subset(r.fields, keys) })), want: wantOf(legendRe).map((r) => ({ legend: r.legend, ...subset(r.fields, keys) })) });
  const cmp = (legendRe, keys) => { const { got, want: w } = keysOf(legendRe, keys); assert.deepEqual(got, w); };
  const src = "fields", at = (subjects) => T(subjects, src, when);
  await ui.check(`${prefix}-inputs-report-identity`, at(["report-identity"]), () => cmp(/^Report \d+$/, ["Report", "Report site", "Report date", "Report created at"]));
  await ui.check(`${prefix}-inputs-report-author-and-role`, at(["report-author", "report-role"]), () => cmp(/^Report \d+$/, ["Report author", "Report author role"]));
  await ui.check(`${prefix}-inputs-weather`, at(["weather"]), () => cmp(/^Report \d+$/, ["Report weather conditions (optional)", "Report weather hours lost (optional)"]));
  await ui.check(`${prefix}-inputs-labour`, at(["labour"]), () => assert.deepEqual(rowsOf(/^Labour line \d+$/), wantOf(/^Labour line \d+$/)));
  await ui.check(`${prefix}-inputs-plant`, at(["plant"]), () => assert.deepEqual(rowsOf(/^Plant line \d+$/), wantOf(/^Plant line \d+$/)));
  await ui.check(`${prefix}-inputs-work-records`, at(["work"]), () => assert.deepEqual(rowsOf(/^Work record \d+$/), wantOf(/^Work record \d+$/)));
  await ui.check(`${prefix}-inputs-attachments`, at(["attachments"]), () => {
    const drop = (rows) => rows.map((r) => ({ legend: r.legend, fields: Object.fromEntries(Object.entries(r.fields).filter(([k]) => k !== "Attachment author")) }));
    assert.deepEqual(drop(rowsOf(/^Attachment \d+$/)), drop(wantOf(/^Attachment \d+$/)));
  });
  await ui.check(`${prefix}-inputs-attachment-authors`, at(["attachment-author"]), () => cmp(/^Attachment \d+$/, ["Attachment author"]));
  return snap;
}
/** The stored draft checks, by subject. */
async function storedChecks(ui, prefix, when, stored, photoId) {
  const f = stored.form, want = expectedStored(photoId), at = (subjects, source = "stored") => T(subjects, source, when);
  {
    await ui.check(`${prefix}-draft-report-identity`, at(["report-identity"]), () => assert.deepEqual(only2(f.dsrReports, ["reportId", "siteId", "reportDate", "createdAt"]), only2(want.dsrReports, ["reportId", "siteId", "reportDate", "createdAt"])));
    await ui.check(`${prefix}-draft-report-author-and-role`, at(["report-author", "report-role"]), () => assert.deepEqual(only2(f.dsrReports, ["authorName", "authorRole"]), only2(want.dsrReports, ["authorName", "authorRole"])));
    await ui.check(`${prefix}-draft-weather`, at(["weather"]), () => assert.deepEqual(only2(f.dsrReports, ["weatherConditions", "weatherHoursLost"]), only2(want.dsrReports, ["weatherConditions", "weatherHoursLost"])));
    await ui.check(`${prefix}-draft-labour`, at(["labour"]), () => assert.deepEqual(f.dsrLabour, want.dsrLabour));
    await ui.check(`${prefix}-draft-plant`, at(["plant"]), () => assert.deepEqual(f.dsrPlant, want.dsrPlant));
    await ui.check(`${prefix}-draft-work-records`, at(["work"]), () => assert.deepEqual(f.dsrWork, want.dsrWork));
    await ui.check(`${prefix}-draft-attachments`, at(["attachments"]), () => assert.deepEqual(only2(f.dsrAttachments, ["reportId", "attachmentId", "fileName", "sha256", "capturedAt", "photoId"]), only2(want.dsrAttachments, ["reportId", "attachmentId", "fileName", "sha256", "capturedAt", "photoId"])));
    await ui.check(`${prefix}-draft-attachment-authors`, at(["attachment-author"]), () => assert.deepEqual(only2(f.dsrAttachments, ["authorName"]), only2(want.dsrAttachments, ["authorName"])));
  }
}
/** The result checks, by subject, against what the screen shows. */
async function resultChecks(ui, prefix, when, snap) {
  const at = (subjects) => T(subjects, "result", when), words = (s) => `${s.error ? `refusal: ${s.error}` : "no result on screen"}`;
  const need = (s) => { if (!s.present) throw new Error(words(s)); return s; };
  await ui.check(`${prefix}-result-lists-both-reports`, at([]), () => { need(snap); assert.deepEqual(snap.rows.map((r) => r.slice(0, 3)), EXPECT_ROWS.map((r) => r.slice(0, 3))); return { rows: snap.rows }; });
  await ui.check(`${prefix}-result-names-the-report-authors`, at(["report-author"]), () => { need(snap); assert.deepEqual(snap.rows.map((r) => r[3]), EXPECT_ROWS.map((r) => r[3])); });
  await ui.check(`${prefix}-result-labour-hours-exact`, at(["labour"]), () => { need(snap); assert.deepEqual(snap.rows.map((r) => r[4]), EXPECT_ROWS.map((r) => r[4])); });
  await ui.check(`${prefix}-result-plant-hours-exact`, at(["plant"]), () => { need(snap); assert.deepEqual(snap.rows.map((r) => r[5]), EXPECT_ROWS.map((r) => r[5])); });
  await ui.check(`${prefix}-result-weather-hours-lost-and-unknown`, at(["weather"]), () => { need(snap); assert.deepEqual(snap.rows.map((r) => r[6]), EXPECT_ROWS.map((r) => r[6])); });
  await ui.check(`${prefix}-result-work-record-keeps-a-report-from-being-empty`, at(["work"]), () => { need(snap); assert.equal(snap.rows.length, 2); assert.ok(!snap.issues.some((i) => i === NO_CONTENT_2), snap.issues.join(" | ")); });
  await ui.check(`${prefix}-result-attachment-counts`, at(["attachments"]), () => { need(snap); assert.deepEqual(snap.rows.map((r) => r[7]), EXPECT_ROWS.map((r) => r[7])); });
  await ui.check(`${prefix}-result-names-the-stored-photo`, at(["attachments"]), () => { need(snap); assert.deepEqual(snap.photos, [PHOTO_LINE]); });
  await ui.check(`${prefix}-result-reports-no-issue`, at([]), () => { need(snap); assert.ok(snap.noIssues && snap.issues.length === 0, JSON.stringify(snap.issues)); });
}

async function typeFixture(ui, photoId) {
  for (const [i, r] of FIX.reports.entries()) await ui.add("Add report", `Report ${i + 1}`, Object.entries(reportFields(r)).filter(([, v]) => v !== ""));
  for (const [i, l] of FIX.labour.entries()) await ui.add("Add labour line", `Labour line ${i + 1}`, [["Labour line report", l.report], ["Labour line trade", l.trade], ["Labour line workers", l.workers], ["Labour line hours each", l.hours]]);
  for (const [i, p] of FIX.plant.entries()) await ui.add("Add plant line", `Plant line ${i + 1}`, [["Plant line report", p.report], ["Plant line item", p.item], ["Plant line hours", p.hours]]);
  for (const [i, w] of FIX.work.entries()) await ui.add("Add work record", `Work record ${i + 1}`, [["Work record report", w.report], ["Work record description", w.description], ...(w.location ? [["Work record location (optional)", w.location]] : [])]);
  const t = FIX.typedAttachment;
  await ui.add("Add attachment", "Attachment 1", [["Attachment report", t.report], ["Attachment", t.id], ["Attachment file name", t.file], ["Attachment author", t.author], ["Attachment captured at", t.captured], ["Attachment fingerprint (SHA-256)", t.sha]]);
  const s = FIX.storedAttachment;
  const row = await ui.add("Add attachment", "Attachment 2", [["Attachment report", s.report]]);
  await ui.pick(row.getByLabel("Attachment stored photo", { exact: true }), photoId);
  await ui.fill(row.getByLabel("Attachment author", { exact: true }), s.author);
  await ui.fill(row.getByLabel("Attachment captured at", { exact: true }), s.captured);
}

async function runViewport(browser, vp) {
  const run = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [], screenshots: [], found: {}, fatal: null };
  evidence.runs.push(run);
  const packagePath = join(packageDir, `.tmp-${outName}-${vp.name}-package.json`);

  // ================================================================ A: the sender
  const A = await newSession(browser, vp, "A");
  let ui = makeUi(A.page, run, vp.name);
  const { page } = A;
  await ui.settle();
  await page.evaluate(async ([name, text]) => {
    const { useStudio } = await import("/src/studio/store.ts");
    const { inspectPlanBytes } = await import("/src/studio/documents.ts");
    await useStudio.getState().importPlan(await inspectPlanBytes({ name, bytes: new TextEncoder().encode(text), source: "web" }, "2026-11-04T00:00:00.000Z"));
  }, [DRAWING, DRAWING_TEXT]);
  await ui.poll("return s.job.documents.some((d) => d.name === arg)", DRAWING, "drawing imported");
  await ui.openEvidence();
  await page.getByLabel("Choose site evidence photos").setInputFiles({ name: PNG_NAME, mimeType: "image/png", buffer: PNG });
  await ui.poll("return s.job.photos.length === 1", null, "photo stored");
  const photo = await ui.state("const p = s.job.photos[0]; return { id: p.id, name: p.name, sha256: p.sha256 };");
  run.found.photo = photo;
  await ui.check("photo-stored-in-the-project-with-its-fingerprint", T([], "readiness", "live"), () => { assert.equal(photo.sha256, PNG_SHA); assert.equal(photo.name, PNG_NAME); return { photo }; });
  await ui.openWorksheet();
  const photoId = photo.id;

  // ---- Empty
  await ui.check("empty-worksheet-says-nothing-entered", T([], "result", "live"), async () => {
    await ui.calculate();
    await ui.form.locator("[data-construction-result]").waitFor();
    assert.equal(await ui.dsrBlock().count(), 0, "no daily site reports section when nothing is entered");
    assert.match(flat(await ui.form.locator("[data-construction-result]").innerText()), /Nothing entered yet/);
  });
  await ui.add("Add labour line", "Labour line 1", [["Labour line trade", "Carpenter"]]);
  await ui.calculate();
  await ui.check("labour-with-no-report-is-refused-in-words", T(["labour"], "refusal", "live"), async () => {
    const s = await ui.dsr();
    assert.equal(s.error, "Daily site reports: enter at least one report before listing labour, plant, work or attachments.");
    assert.equal(s.present, false);
  });
  await ui.press(ui.section("Labour line 1").getByRole("button", { name: "Remove labour line 1", exact: true }));

  // ---- Typed fixture
  await typeFixture(ui, photoId);
  await ui.saved();
  await ui.shot("01-reports.png", "Report 1 and Report 2 as typed: site, date, author and role, weather conditions and hours lost", ui.section("Report 1"), "start");
  await ui.shot("02-labour-and-plant.png", "Labour lines (Carpenter 3 x 7.1, Labourer 1 x 0.2) and plant lines (Excavator 0.1, Roller 0.2) for DSR-1", ui.section("Labour line 1"), "start");
  await ui.shot("03-work-records.png", "Work record 1 (DSR-1) and Work record 2 (DSR-2, the only content of that report)", ui.section("Work record 1"), "start");
  await ui.shot("04-attachments.png", "Attachment 1 typed with its fingerprint and Attachment 2 chosen from the project's stored photos, each with its own author", ui.section("Attachment 1"), "start");
  await ui.calculate();
  await ui.saved();
  let snap = await ui.dsr();
  run.found.resultAtTyping = { rows: snap.rows, photos: snap.photos, issues: snap.issues, noIssues: snap.noIssues };
  await resultChecks(ui, "typed", "live", snap);
  await ui.shot("05-result.png", "Result: DSR-1 and DSR-2 with author, labour 21.5, plant 0.3, weather hours lost 1.5 and Unknown, attachments 2 and 0, the stored photo line and no issue", ui.dsrBlock(), "start");
  let storedA = await ui.stored();
  run.found.projectId = storedA.projectId;
  await storedChecks(ui, "typed", "live", storedA, photoId);
  await ui.check("typed-draft-is-marked-calculated", T([], "stored", "live"), () => assert.equal(storedA.form.calculated, true));
  await inputChecks(ui, "typed", "live", photoId);

  // ---- Live variations. Each returns to the fixture. Reports are numbered by their position; DSR-1 is Report 1.
  const rep1 = () => ui.section("Report 1");
  const lbl = (section, label) => section.getByLabel(label, { exact: true });
  const setThenRestore = async (locator, wrong, right) => { await ui.fill(locator, wrong); const s = await ui.recalc(); return { s, restore: async () => { await ui.fill(locator, right); } }; };
  const refused = async (id, tags, locator, wrong, right, sentence, capture) => {
    const r = await setThenRestore(locator, wrong, right);
    await ui.check(id, tags, () => { assert.equal(r.s.error, sentence); assert.equal(r.s.present, false, "no result beside a refusal"); return { message: r.s.error }; });
    if (capture) await ui.shot(capture[0], capture[1], ui.errorBox().first(), "center");
    await r.restore();
  };
  // weather not stated reads Unknown, not zero
  {
    const conditions = lbl(rep1(), "Report weather conditions (optional)"), lost = lbl(rep1(), "Report weather hours lost (optional)");
    await ui.fill(conditions, ""); await ui.fill(lost, "");
    const s = await ui.recalc();
    await ui.check("weather-not-stated-reads-unknown-not-zero", T(["weather"], "result", "live"), () => { assert.equal(s.present, true, s.error ?? "no result"); assert.equal(s.rows[0][6], "Unknown"); assert.equal(s.rows[0][4], "21.5"); return { row: s.rows[0] }; });
    await ui.shot("09-weather-unknown.png", "Weather conditions and hours lost cleared: DSR-1 weather hours lost reads Unknown, not zero", ui.dsrBlock(), "start");
    await ui.fill(conditions, "Light rain"); await ui.fill(lost, "1.5");
    // hours lost without conditions is refused in words
    await refused("weather-hours-lost-without-conditions-is-refused-in-words", T(["weather"], "refusal", "live"), conditions, "", "Light rain", "Report 1 weather: enter the conditions to go with the hours lost, or clear the hours lost.");
    await refused("weather-hours-lost-over-24-is-refused-in-words", T(["weather"], "refusal", "live"), lost, "24.5", "1.5", "Report 1 weather hours lost: more than the 24 hours in a day.");
  }
  // the author and the role are required; so is each attachment's author
  await refused("blank-report-author-is-refused-in-words", T(["report-author"], "refusal", "live"), lbl(rep1(), "Report author"), "", "Foreman", "Report 1 author: enter the identifier.", ["10-blank-author-refused.png", "A report with its author cleared is refused in words and no result is shown"]);
  await refused("blank-report-role-is-refused-in-words", T(["report-role"], "refusal", "live"), lbl(rep1(), "Report author role"), "", "Site supervisor", "Report 1 author role: enter the identifier.");
  await refused("blank-typed-attachment-author-is-refused-in-words", T(["attachment-author"], "refusal", "live"), lbl(ui.section("Attachment 1"), "Attachment author"), "", "Foreman", "Attachment 1 author: enter the identifier.");
  await refused("blank-stored-photo-attachment-author-is-refused-in-words", T(["attachment-author"], "refusal", "live"), lbl(ui.section("Attachment 2"), "Attachment author"), "", "Apprentice", "Attachment 2 author: enter the identifier.");
  // the author is only what is typed: a role title instead of a person's name is accepted as it stands (there is no sign-in)
  {
    const author = lbl(rep1(), "Report author");
    await ui.fill(author, "Somebody Else");
    const s = await ui.recalc();
    await ui.check("author-is-whatever-name-is-typed-no-sign-in-check", T(["report-author"], "result", "live"), () => { assert.equal(s.present, true, s.error ?? "no result"); assert.equal(s.rows[0][3], "Somebody Else"); return { row: s.rows[0] }; });
    await ui.fill(author, "Foreman");
  }
  // hours: exact in hundredths, bounded
  await refused("labour-hours-with-three-decimals-are-refused-in-words", T(["labour"], "refusal", "live"), lbl(ui.section("Labour line 1"), "Labour line hours each"), "7.123", "7.1", "Labour line 1 hours each: enter at most 2 decimal places.");
  await refused("labour-hours-over-24-are-refused-in-words", T(["labour"], "refusal", "live"), lbl(ui.section("Labour line 1"), "Labour line hours each"), "24.5", "7.1", "Labour line 1 hours each: one entry cannot be more than 24 hours.");
  await refused("plant-hours-with-three-decimals-are-refused-in-words", T(["plant"], "refusal", "live"), lbl(ui.section("Plant line 1"), "Plant line hours"), "0.123", "0.1", "Plant line 1 hours: enter at most 2 decimal places.");
  await refused("zero-workers-are-refused-in-words", T(["labour"], "refusal", "live"), lbl(ui.section("Labour line 1"), "Labour line workers"), "0", "3", "Labour line 1 workers: enter a number greater than zero.");
  // a report belongs to a listed report
  await refused("a-line-for-an-unlisted-report-is-refused-in-words", T(["plant"], "refusal", "live"), lbl(ui.section("Plant line 2"), "Plant line report"), "DSR-9", "DSR-1", "Plant line 2 report: DSR-9 is not in the list of reports.");
  // a report with only a work record is not empty; once the record is removed, it is
  {
    await ui.press(ui.section("Work record 2").getByRole("button", { name: "Remove work record 2", exact: true }));
    const s = await ui.recalc();
    await ui.check("report-with-its-work-record-removed-is-reported-empty", T(["work"], "result", "live"), () => { assert.equal(s.present, true, s.error ?? "no result"); assert.deepEqual(s.issues, [NO_CONTENT_2]); return { issues: s.issues }; });
    await ui.shot("11-empty-report-reported.png", "DSR-2 with its work record removed: the report is empty and the result says so", ui.dsrBlock(), "start");
    await ui.add("Add work record", "Work record 2", [["Work record report", FIX.work[1].report], ["Work record description", FIX.work[1].description]]);
    const back = await ui.recalc();
    await ui.check("work-record-added-back-the-empty-report-sentence-is-gone", T(["work"], "result", "live"), () => { assert.ok(back.noIssues && back.issues.length === 0, JSON.stringify(back.issues)); });
  }
  // an attachment from another day
  {
    const captured = lbl(ui.section("Attachment 1"), "Attachment captured at");
    await ui.fill(captured, "2026-10-19T09:30:00+10:00");
    const s = await ui.recalc();
    await ui.check("typed-attachment-from-another-day-is-reported-in-words", T(["attachments"], "result", "live"), () => { assert.equal(s.present, true, s.error ?? "no result"); assert.deepEqual(s.issues, ["Report DSR-1: attachment P1 was captured at 2026-10-19T09:30:00+10:00, which is not on the report's date."]); return { issues: s.issues }; });
    await ui.shot("12-attachment-from-another-day.png", "The typed attachment captured the day before: the result names it and its capture time", ui.dsrBlock(), "start");
    await ui.fill(captured, FIX.typedAttachment.captured);
  }
  // a repeated attachment
  {
    const id = lbl(ui.section("Attachment 2"), "Attachment");
    await ui.fill(id, "P1");
    const s = await ui.recalc();
    await ui.check("repeated-attachment-id-is-reported-in-words", T(["attachments"], "result", "live"), () => { assert.equal(s.present, true, s.error ?? "no result"); assert.deepEqual(s.issues, ["Report DSR-1 lists attachment P1 more than once."]); return { issues: s.issues }; });
    await ui.fill(id, PNG_NAME);
  }
  // a repeated report id is refused; two reports for one site and date are reported
  {
    await ui.add("Add report", "Report 3", [["Report", "DSR-1"]]);
    await ui.calculate();
    const dup = await ui.dsr();
    await ui.check("repeated-report-id-is-refused-in-words", T(["report-identity"], "refusal", "live"), () => { assert.equal(dup.error, "Report 3: DSR-1 is listed more than once."); assert.equal(dup.present, false); return { message: dup.error }; });
    await ui.fill(lbl(ui.section("Report 3"), "Report"), "DSR-3");
    for (const [label, value] of [["Report site", "SITE-A"], ["Report date", "2026-10-20"], ["Report created at", "2026-10-20T18:00:00+10:00"], ["Report author", "Night watch"], ["Report author role", "Security"]]) await ui.fill(lbl(ui.section("Report 3"), label), value);
    await ui.add("Add work record", "Work record 3", [["Work record report", "DSR-3"], ["Work record description", "Lock up"]]);
    const same = await ui.recalc();
    await ui.check("two-reports-for-one-site-and-date-are-reported-in-words", T(["report-identity"], "result", "live"), () => { assert.equal(same.present, true, same.error ?? "no result"); assert.deepEqual(same.issues, ["Site SITE-A has more than one report for 2026-10-20 (DSR-1, DSR-3)."]); assert.equal(same.rows.length, 3); return { issues: same.issues }; });
    await ui.shot("13-same-site-and-date.png", "A third report for SITE-A on the same date: the result names both reports", ui.dsrBlock(), "start");
    await ui.press(ui.section("Work record 3").getByRole("button", { name: "Remove work record 3", exact: true }));
    await ui.press(ui.section("Report 3").getByRole("button", { name: "Remove report 3", exact: true }));
  }
  // the largest labour figure, and one more worker than the limit
  {
    const workers = lbl(ui.section("Labour line 1"), "Labour line workers"), hours = lbl(ui.section("Labour line 1"), "Labour line hours each");
    await ui.fill(workers, "100000"); await ui.fill(hours, "24");
    const big = await ui.recalc();
    await ui.check("huge-labour-figure-is-added-exactly", T(["labour"], "result", "live"), () => { assert.equal(big.present, true, big.error ?? "no result"); assert.equal(big.rows[0][4], "2400000.2"); return { row: big.rows[0] }; });
    await ui.fill(workers, "100001");
    const over = await ui.recalc();
    run.found.workersOverLimit = { present: over.present, error: over.error };
    await ui.check("workers-over-the-limit-are-refused-and-no-result-is-shown", T(["labour"], "refusal", "live"), () => { assert.equal(over.present, false); assert.ok(over.error && over.error.length > 0, "an error is shown"); return { message: (over.error ?? "").slice(0, 300) }; });
    await ui.fill(workers, "3"); await ui.fill(hours, "7.1");
  }
  // a 2000-character author is kept whole in the result
  {
    const longAuthor = "Crew leader " + "x".repeat(1988);
    const author2 = lbl(ui.section("Report 2"), "Report author");
    await ui.fill(author2, longAuthor);
    const s = await ui.recalc();
    await ui.check("huge-author-of-2000-characters-is-kept-whole-in-the-result", T(["report-author"], "result", "live"), () => { assert.equal(longAuthor.length, 2000); assert.equal(s.present, true, s.error ?? "no result"); assert.equal(s.rows[1][3].length, 2000); assert.equal(s.rows[1][3], longAuthor); });
    await ui.fill(author2, FIX.reports[1].author);
  }
  // back to the fixture
  snap = await ui.recalc();
  await ui.check("after-the-variations-every-input-is-the-fixture-again", T(ALL, "fields", "live"), async () => {
    const got = await ui.domSnapshot();
    assert.deepEqual(got, expectedInputs(photoId));
  });
  await ui.check("after-the-variations-the-result-is-the-fixture-again", T(["report-author", "labour", "plant", "weather", "work", "attachments"], "result", "live"), () => { assert.equal(snap.present, true, snap.error ?? "no result"); assert.deepEqual(snap.rows, EXPECT_ROWS); assert.deepEqual(snap.photos, [PHOTO_LINE]); assert.ok(snap.noIssues); });
  await ui.saved();
  storedA = await ui.stored();

  // ---- Reload: every input, the stored draft and the result are the same.
  await page.reload();
  await ui.settle();
  await ui.openWorksheet();
  await ui.saved();
  await page.waitForTimeout(800);
  let afterReload = await ui.dsr();
  if (!afterReload.present && !afterReload.error) { await ui.calculate(); afterReload = await ui.dsr(); run.found.reloadNeededCalculate = true; }
  await ui.shot("06-after-reload-form.png", "After a reload: Report 1 still holds author, role, weather and hours lost", ui.section("Report 1"), "start");
  await ui.shot("07-after-reload-result.png", "After a reload: the same result table, the stored photo line and no issue", ui.dsrBlock(), "start");
  await inputChecks(ui, "reload", "loaded", photoId);
  const storedReload = await ui.stored();
  await storedChecks(ui, "reload", "loaded", storedReload, photoId);
  await ui.check("reload-stored-draft-unchanged", T([], "stored", "loaded"), () => assert.deepEqual(storedReload.form, storedA.form));
  await resultChecks(ui, "reload", "loaded", afterReload);

  // ---- Backup > Save project backup > Download
  await ui.openBackups();
  await page.getByLabel("Backup name", { exact: true }).fill("F-04 daily record package");
  await page.getByRole("button", { name: "Save project backup" }).click();
  await page.getByText("saved and verified on this device").waitFor({ timeout: 90_000 });
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download" }).first().click()]);
  await download.saveAs(packagePath);
  const packageBytes = readFileSync(packagePath);
  run.found.package = { file: clean(download.suggestedFilename()), bytes: packageBytes.length, sha256: sha(packageBytes) };
  await ui.shot("08-backup-saved-and-downloaded.png", "Backups: the project backup saved, verified and downloaded as a package", page.locator(".backup-item").first(), "center");
  const pkg = JSON.parse(packageBytes.toString("utf8"));
  const pkgForm = (() => { const raw = pkg?.records?.industryDrafts; const library = typeof raw === "string" ? JSON.parse(raw) : raw; return library?.drafts?.construction?.form ?? null; })();
  await ui.check("package-file-holds-the-construction-draft-as-stored", T([], "package", "loaded"), () => { assert.ok(pkgForm, "the package holds the construction draft"); assert.deepEqual(pkgForm, storedReload.form); });
  await storedChecks(ui, "package", "loaded", { form: pkgForm ?? {} }, photoId);
  await ui.check("package-file-carries-the-stored-photo-bytes", T([], "readiness", "loaded"), () => {
    const asset = (pkg.assets ?? []).find((a) => a.kind === "photo");
    assert.ok(asset, "a photo asset is in the package"); assert.equal(asset.sha256, PNG_SHA); assert.equal(asset.id, photoId);
    assert.equal(sha(Buffer.from(asset.bytesBase64, "base64")), PNG_SHA, "the photo bytes in the package hash to the fingerprint");
    return { asset: { id: asset.id, name: asset.name, sha256: asset.sha256, bytes: Buffer.from(asset.bytesBase64, "base64").length } };
  });
  await ui.press(page.getByRole("button", { name: "Close Project backups", exact: false }).first());
  if (await page.getByRole("button", { name: "Close Project", exact: true }).count()) await ui.press(page.getByRole("button", { name: "Close Project", exact: true }));

  // ---- Over the limit (sender, after the package was taken): 2000 characters kept, 2001 refused, the last good draft survives a reload.
  await ui.openWorksheet();
  {
    const longWork = "Clean up " + "y".repeat(1991);
    const description = lbl(ui.section("Work record 2"), "Work record description");
    await ui.fill(description, longWork);
    await ui.saved();
    await ui.check("huge-work-description-of-2000-characters-is-kept", T(["work"], "stored", "live"), async () => { assert.equal(longWork.length, 2000); assert.equal((await ui.stored()).form.dsrWork[1].description, longWork); });
    await ui.fill(description, longWork + "y");
    await page.waitForTimeout(600);
    const hostAlert = page.locator('[data-draft-industry="construction"] > .industry-error[role="alert"]');
    await ui.check("work-description-of-2001-characters-is-refused-and-the-worksheet-locks", T(["work"], "refusal", "live"), async () => {
      await hostAlert.waitFor({ timeout: 10_000 });
      const message = clean(flat(await hostAlert.first().innerText()));
      assert.match(message, /2000/, message);
      assert.equal(await page.locator('[data-draft-industry="construction"]').getAttribute("data-draft-save"), "error");
      assert.equal(await ui.form.getByRole("button", { name: "Calculate construction draft", exact: true }).isDisabled(), true);
      run.found.overLimitRefusal = message.slice(0, 500);
      return { message: message.slice(0, 300) };
    });
    await page.reload();
    await ui.settle();
    await ui.openWorksheet();
    await ui.saved();
    await ui.check("after-the-refusal-and-a-reload-the-last-good-draft-persists", T(["work"], "fields", "loaded"), async () => {
      const got = await ui.domSnapshot();
      assert.equal(got.find((r) => r.legend === "Work record 2").fields["Work record description"], longWork);
      assert.equal(got.filter((r) => /^Report \d+$/.test(r.legend)).length, 2);
      assert.equal(got.filter((r) => /^Labour line \d+$/.test(r.legend)).length, 2);
      assert.equal((await ui.stored()).form.dsrWork[1].description, longWork);
    });
  }
  await A.context.close();

  // ================================================================ B: the recipient, a fresh browser context
  const B = await newSession(browser, vp, "B");
  ui = makeUi(B.page, run, vp.name);
  const pageB = B.page;
  await ui.settle();
  await pageB.waitForTimeout(1500);
  const bOwn = await pageB.evaluate(async () => { const { useStudio } = await import("/src/studio/store.ts"); return useStudio.getState().job.id; });
  run.found.recipientOwnProjectBeforeRestore = bOwn;
  const restoreFromPackage = async (label) => {
    await ui.openBackups();
    await pageB.locator('input[aria-label="Import project backup file"]').setInputFiles(packagePath);
    await pageB.getByRole("heading", { name: "Review imported backup" }).waitFor({ timeout: 60_000 });
    const contents = (await pageB.locator('[aria-label="Backup contents review"] > ul > li').allInnerTexts()).map((t) => flat(clean(t)));
    run.found[`contents-${label}`] = contents;
    await pageB.getByRole("button", { name: "Review restore impact" }).click();
    const restore = pageB.getByRole("button", { name: "Restore this snapshot and reload" });
    await restore.waitFor({ timeout: 60_000 });
    return { restore, contents };
  };
  const afterRestore = async () => {
    await pageB.waitForLoadState("domcontentloaded");
    const open = pageB.getByRole("button", { name: "Open workspace" });
    await open.waitFor({ timeout: 90_000 });
    await open.click();
    await pageB.locator('[data-hydration-status="ready"]').first().waitFor({ timeout: 90_000 });
    await ui.poll("return Object.values(s.assetReadiness.photos).length === 1 && !['idle', 'loading'].includes(Object.values(s.assetReadiness.photos)[0].state)", null, "restored photo checked").catch(() => {});
    await pageB.waitForTimeout(1500);
    await ui.openWorksheet();
    await ui.saved();
  };
  const compareWithFixture = async (label, formFile, resultFile) => {
    const storedB = await ui.stored();
    await ui.check(`${label}-same-project-id-as-the-sender`, T([], "stored", "loaded"), () => assert.equal(storedB.projectId, run.found.projectId));
    await ui.check(`${label}-stored-draft-equals-the-package-draft`, T([], "stored", "loaded"), () => assert.deepEqual(storedB.form, pkgForm));
    const photoState = await ui.state("return Object.values(s.assetReadiness.photos)[0]?.state ?? null");
    await ui.check(`${label}-stored-photo-bytes-are-held-and-verified-on-this-device`, T([], "readiness", "loaded"), () => { assert.equal(photoState, "ready"); return { photoState }; });
    let s = await ui.dsr();
    if (!s.present && !s.error) { await ui.calculate(); s = await ui.dsr(); run.found[`${label}NeededCalculate`] = true; }
    await inputChecks(ui, label, "loaded", photoId);
    await storedChecks(ui, label, "loaded", storedB, photoId);
    await resultChecks(ui, label, "loaded", s);
    if (formFile) await ui.shot(formFile, `${label}: Report 1 as restored from the package`, ui.section("Report 1"), "start");
    await ui.shot(resultFile, `${label}: the result as restored from the package`, ui.dsrBlock(), "start");
    return s;
  };
  let { restore, contents } = await restoreFromPackage("first");
  await ui.check("package-review-names-industry-drafts", T([], "package", "loaded"), () => { assert.ok(contents.includes("Industry drafts"), JSON.stringify(contents)); return { contents }; });
  await restore.click();
  await afterRestore();
  await compareWithFixture("restore-1", "14-restored-form.png", "15-restored-result.png");

  // import twice: the same package restored again leaves the same project, not a doubled one
  ({ restore } = await restoreFromPackage("second"));
  await restore.click();
  await afterRestore();
  const storedB2 = await ui.stored();
  const s2 = await (async () => { let s = await ui.dsr(); if (!s.present && !s.error) { await ui.calculate(); s = await ui.dsr(); } return s; })();
  const inputs2 = await ui.domSnapshot();
  await ui.check("restore-2-everything-is-the-same-as-the-first-restore", T(ALL, "fields", "loaded"), () => { assert.equal(storedB2.projectId, run.found.projectId); assert.deepEqual(storedB2.form, pkgForm); assert.deepEqual(inputs2, expectedInputs(photoId)); });
  await ui.check("restore-2-result-is-the-same", T(["report-author", "labour", "plant", "weather", "work", "attachments"], "result", "loaded"), () => { assert.equal(s2.present, true, s2.error ?? "no result"); assert.deepEqual(s2.rows, EXPECT_ROWS); assert.deepEqual(s2.photos, [PHOTO_LINE]); assert.ok(s2.noIssues); });
  await ui.check("import-twice-no-doubled-reports-or-attachments", T(["report-identity", "attachments"], "fields", "loaded"), () => {
    assert.equal(inputs2.filter((r) => /^Report \d+$/.test(r.legend)).length, 2); assert.equal(inputs2.filter((r) => /^Attachment \d+$/.test(r.legend)).length, 2);
    assert.equal(inputs2.filter((r) => /^Labour line \d+$/.test(r.legend)).length, 2); assert.equal(inputs2.filter((r) => /^Work record \d+$/.test(r.legend)).length, 2);
  });
  await ui.shot("16-restored-again-result.png", "restore-2: the result after the same package is restored a second time", ui.dsrBlock(), "start");
  await ui.check("recipient-library-keeps-own-project", T([], "readiness", "loaded"), async () => { assert.equal(await pageB.evaluate((own) => (localStorage.getItem("xray:projects:v1") ?? "").includes(own), bOwn), true); });

  // the recipient removes the photo with the app's own Remove button: the typed attachment still counts, the photo is not counted and is said to be gone
  await ui.openEvidence();
  await ui.press(pageB.getByRole("button", { name: `Remove ${PNG_NAME}`, exact: true }));
  await ui.poll("return s.job.photos.length === 0", null, "photo removed");
  await ui.openWorksheet();
  const gone = await ui.recalc();
  const goneRows = [["DSR-1", "SITE-A", "2026-10-20", "Foreman", "21.5", "0.3", "1.5", "1"], EXPECT_ROWS[1]];
  const goneSentence = `Report DSR-1's attachment ${PNG_NAME} is no longer in the project, so it is not counted as an attachment.`;
  const removedChecks = async (when, s) => {
    await ui.check(`${when}-photo-removed-typed-attachment-still-counts`, T(["attachments"], "result", "loaded"), () => { assert.equal(s.present, true, s.error ?? "no result"); assert.deepEqual(s.rows.map((r) => r[7]), goneRows.map((r) => r[7])); return { rows: s.rows }; });
    await ui.check(`${when}-photo-removed-is-said-and-not-counted`, T(["attachments"], "result", "loaded"), () => { assert.equal(s.present, true, s.error ?? "no result"); assert.deepEqual(s.issues, [goneSentence]); assert.deepEqual(s.photos, []); return { issues: s.issues }; });
  };
  await removedChecks("restored-then-removed", gone);
  await ui.shot("17-restored-photo-removed.png", "On the recipient, after the photo is removed: DSR-1 counts 1 attachment (the typed one) and the result says the photo is gone", ui.dsrBlock(), "start");
  await ui.check("restored-then-removed-typed-attachment-is-still-in-the-draft", T(["attachments"], "stored", "loaded"), async () => { const f = (await ui.stored()).form; assert.deepEqual(f.dsrAttachments.map((a) => a.attachmentId), [FIX.typedAttachment.id, PNG_NAME]); });
  await pageB.reload();
  await ui.settle();
  await ui.openWorksheet();
  await ui.saved();
  await pageB.waitForTimeout(800);
  let goneReload = await ui.dsr();
  if (!goneReload.present && !goneReload.error) { await ui.calculate(); goneReload = await ui.dsr(); }
  await removedChecks("restored-then-removed-after-reload", goneReload);
  await B.context.close();
  rmSync(packagePath, { force: true });
}

let browser = null, failure = null;
let restored = [];
try {
  if (evidence.source.changes !== "") throw new Error(`the source is not clean before the run: ${evidence.source.changes}`);
  if (redVariant) { applyBreak(redVariant); await new Promise((r) => setTimeout(r, 2500)); evidence.break.diffWhileBroken = git(["diff", "--", "src"]); }
  browser = await chromium.launch({ headless: true, channel: "chrome" });
  evidence.browser = { channel: "chrome", headless: true, version: browser.version() };
  for (const vp of VIEWPORTS) {
    try { await runViewport(browser, vp); }
    catch (error) {
      const run = evidence.runs.find((r) => r.name === vp.name);
      const detail = clean(String(error?.stack ?? error)).split("\n").slice(0, 14).join(" | ");
      try { await livePage?.screenshot({ path: join(packageDir, `.fatal-${outName}-${vp.name}.png`) }); } catch { /* the page may be gone */ }
      if (run) run.fatal = detail; else evidence.runs.push({ name: vp.name, fatal: detail, checks: [], screenshots: [] });
    }
  }
} catch (error) { failure = error; }
finally {
  if (browser) await browser.close().catch(() => {});
  restored = restoreAll();
  await new Promise((r) => setTimeout(r, 1500));
}
evidence.completedAt = new Date().toISOString();
evidence.source.changesAfterRun = gitChanges();
evidence.source.srcDiffAfterRun = git(["diff", "--stat", "--", "src"]);
if (redVariant) evidence.break.restored = restored;

const failedChecks = (r) => (r.checks ?? []).filter((c) => !c.pass);
const noisy = (e) => !/Failed to load resource/.test(e);
evidence.summary = {
  checksPerRun: Object.fromEntries(evidence.runs.map((r) => [r.name, { total: (r.checks ?? []).length, passed: (r.checks ?? []).filter((c) => c.pass).length, failed: failedChecks(r).length }])),
  screenshots: evidence.runs.reduce((n, r) => n + (r.screenshots?.length ?? 0), 0),
};
let ok, result;
if (failure) { result = "FAIL"; ok = false; evidence.failure = clean(String(failure.stack ?? failure)).split("\n").slice(0, 6).join(" | "); }
else if (!redVariant) {
  ok = evidence.runs.length === VIEWPORTS.length && evidence.runs.every((r) => !r.fatal && failedChecks(r).length === 0 && r.checks.length >= 100) && evidence.browserErrors.filter(noisy).length === 0 && evidence.source.changes === "" && evidence.source.changesAfterRun === "" && evidence.source.srcDiffAfterRun === "";
  result = ok ? "PASS" : "FAIL";
  evidence.summary.failedChecks = evidence.runs.flatMap((r) => failedChecks(r).map((c) => ({ run: r.name, id: c.id, error: c.error })));
} else {
  const { expected } = BREAKS[redVariant];
  evidence.break.rule = String(expected);
  evidence.break.perRun = evidence.runs.map((r) => {
    const mustFail = (r.checks ?? []).filter((c) => expected(c)).map((c) => c.id), failed = failedChecks(r).map((c) => c.id);
    return { name: r.name, fatal: r.fatal, checks: (r.checks ?? []).length, passedChecks: (r.checks ?? []).filter((c) => c.pass).length, expectedToFail: mustFail, failedChecks: failed, missingFromFailed: mustFail.filter((id) => !failed.includes(id)), unexpectedlyFailed: failed.filter((id) => !mustFail.includes(id)), failures: failedChecks(r).map((c) => ({ id: c.id, error: c.error })) };
  });
  ok = evidence.runs.length === VIEWPORTS.length && evidence.break.perRun.every((p) => !p.fatal && p.expectedToFail.length > 0 && p.missingFromFailed.length === 0 && p.unexpectedlyFailed.length === 0)
    && restored.length > 0 && restored.every((x) => x.identical && x.gitBlobAtHead === x.gitHashObjectNow) && evidence.source.changesAfterRun === "" && evidence.source.srcDiffAfterRun === "";
  result = ok ? "EXPECTED-RED-CONFIRMED" : "EXPECTED-RED-NOT-CONFIRMED";
}
evidence.browserErrorCount = evidence.browserErrors.length;
evidence.result = result;
writeFileSync(join(browserDir, `${outName}.json`), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${result} (${evidence.mode}): ${Object.entries(evidence.summary.checksPerRun).map(([n, c]) => `${n} ${c.passed}/${c.total} passed`).join("; ")}; ${evidence.summary.screenshots} captures; ${evidence.browserErrors.length} browser errors; source clean after: ${evidence.source.changesAfterRun === "" && evidence.source.srcDiffAfterRun === ""}`);
if (!redVariant) { for (const f of evidence.summary.failedChecks ?? []) console.log(`  failed [${f.run}] ${f.id}: ${String(f.error).slice(0, 240)}`); }
else { for (const p of evidence.break.perRun) { console.log(`  [${p.name}] expected ${p.expectedToFail.length}, failed ${p.failedChecks.length}; missing: ${p.missingFromFailed.join(", ") || "-"}; unexpected: ${p.unexpectedlyFailed.join(", ") || "-"}`); } }
for (const r of evidence.runs) if (r.fatal) console.log(`  FATAL [${r.name}]: ${r.fatal.slice(0, 600)}`);
if (evidence.failure) console.log(evidence.failure);
process.exit(ok ? 0 : 1);
