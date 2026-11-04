// F-05 Tasks and punch lists: one clean closure journey, pinned to the commit it runs on.
// Built from f05-f04-photos-baseline.mjs (an unchanged copy of proof/growth/2026-10-29-field-F-05/browser/f05-f04-photos.mjs), keeping
// its first two steps (a drawing registered as A-201 P1, a marker placed in Measure, a synthetic photo stored in the project) and its
// photo-removed step, dropping the F-04 daily-site-report half (not F-05's acceptance), and adding:
//   (a) a task marked closed with NO evidence is refused in a sentence, and is never counted closed; a task closed with a photo that is
//       then removed from the project is counted open; a task closed with a typed fingerprint counts as closed;
//   (b) an unassigned open task is reported, and only that one;
//   (c) located tasks (marks drawn on the drawing) keep their location after a reload, read from the stored draft, the stored mark and
//       the recalculated result.
// Also kept as part of the same journey: an overdue open task is reported and a task due on the as-of date is not (the row's own
// sentence), a task closed without who and when is refused, and a self-walk: empty, duplicate, huge, reload.
// Every check reads page text or stored state, never only a picture. Checks are soft: a failed check is recorded and the journey
// goes on, so one deliberate break shows exactly which checks it turns red.
// Usage: node f05-closure.mjs [baseUrl] [outName] [--expect-red[=variant]]
//   green (default): writes green.json and runs-green/
//   --expect-red[=variant]: applies ONE named deliberate break to the source, runs the journey at both sizes, requires the named checks
//   to FAIL, and restores the source byte for byte (verified by hash and by git) before it writes expect-red-<variant>.json.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-11-04-f05-closure";
const argv = process.argv.slice(2);
const redFlag = argv.find((a) => a === "--expect-red" || a.startsWith("--expect-red="));
const positional = argv.filter((a) => !a.startsWith("--"));
const baseUrl = positional[0] ?? "http://127.0.0.1:8121/";
const redVariant = redFlag ? (redFlag.includes("=") ? redFlag.split("=")[1] : "no-evidence-closure") : null;
const outName = positional[1] ?? (redVariant ? `expect-red-${redVariant}` : "green");
const runsRoot = `runs-${outName}`;

// One deliberate break per variant. Each edit's find text must occur exactly once; the originals are restored byte for byte.
const CF = "src/studio/industries/construction/constructionForm.ts", PL = "src/studio/industries/construction/punchList.ts", DS = "src/studio/industries/draftStorage.ts";
const BREAKS = {
  "no-evidence-closure": {
    why: "the closure rule is removed at all three layers: the form no longer refuses a closed task with no evidence, no longer counts it open, and the schema accepts an empty evidence list",
    edits: [
      { file: CF, find: 'if (entry.status === "closed" && evidence.length === 0) throw Error(', replace: 'if (false && entry.status === "closed" && evidence.length === 0) throw Error(' },
      { file: CF, find: 'if (counted.length === 0) punchIssues.push({ kind: "closed-task-without-counted-evidence", taskId: taskIds[index] });', replace: 'if (false) punchIssues.push({ kind: "closed-task-without-counted-evidence", taskId: taskIds[index] });' },
      { file: PL, find: "evidence: z.array(evidenceSchema).min(1),", replace: "evidence: z.array(evidenceSchema)," },
    ],
    mustFail: ["closed-without-evidence-refused", "closed-without-evidence-never-counted-closed", "photo-removed-counted-open"], mayFail: [], // the third also goes red by construction: with the counted-open rule removed, a task whose only photo was removed stays closed
  },
  "no-evidence-refusal": {
    why: "only the first layer is removed: the form no longer refuses a closed task with no evidence (the later guard that counts it open stays)",
    edits: [{ file: CF, find: 'if (entry.status === "closed" && evidence.length === 0) throw Error(', replace: 'if (false && entry.status === "closed" && evidence.length === 0) throw Error(' }],
    mustFail: ["closed-without-evidence-refused"], mayFail: [],
  },
  "unassigned-not-reported": {
    why: "punchList.ts no longer reports an open task that has no assignee",
    edits: [{ file: PL, find: 'if (!task.assignee) issues.push({ kind: "unassigned-open-task", taskId: task.taskId });', replace: 'if (false) issues.push({ kind: "unassigned-open-task", taskId: task.taskId });' }],
    mustFail: ["unassigned-open-task-reported"], mayFail: [],
  },
  "mark-dropped-on-save": {
    why: "the saved worksheet draft drops each task's location mark (the mark key is saved blank)",
    edits: [{ file: DS, find: "localStorage.setItem(key, JSON.stringify(next));", replace: 'localStorage.setItem(key, JSON.stringify(next, (k, v) => k === "markupEntityKey" ? "" : v));' }],
    mustFail: ["located-survives-reload"], mayFail: [],
  },
};
if (redVariant && !BREAKS[redVariant]) { console.error(`unknown --expect-red variant ${redVariant}; known: ${Object.keys(BREAKS).join(", ")}`); process.exit(2); }

const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const PAGE = { w: 600, h: 400 }, BAR = [[100, 60], [500, 60]], BAR_M = 10, DEFECT = [260, 240];
const SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE.w}" height="${PAGE.h}" viewBox="0 0 ${PAGE.w} ${PAGE.h}"><rect width="${PAGE.w}" height="${PAGE.h}" fill="white"/><line x1="100" y1="60" x2="500" y2="60" stroke="black" stroke-width="2"/><text x="100" y="50" font-size="12">Scale bar: 400 units = 10 m</text><rect x="150" y="120" width="300" height="200" fill="none" stroke="black" stroke-width="3"/><rect x="240" y="316" width="40" height="8" fill="black"/><text x="20" y="380" font-size="14">SYNTHETIC A-201 LEVEL 1 P1</text></svg>`;
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
const PNG_NAME = "Synthetic-door-fixed.png";
const sha = (v) => createHash("sha256").update(v).digest("hex");
const PNG_SHA = sha(PNG);
const TYPED_NOTE = "synthetic grout inspection note, typed fingerprint", TYPED_SHA = sha(TYPED_NOTE);
const FIELD_LIMIT = 2000; // the worksheet form refuses any text field longer than this (constructionForm.ts: const text = z.string().max(2000))
const HUGE_TITLE = `Patch wall ${"very-long-description-".repeat(100)}`.slice(0, FIELD_LIMIT);
const FAR_DUE = "9999-12-31";
const AS_OF = "2026-10-22";
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }).trim(); } catch (error) { return `git failed: ${error.message}`; } };
const gitChanges = () => git(["status", "--porcelain", "--untracked-files=all", "--", ".", `:(exclude)${packageRel}`]);
const flat = (s) => s.replace(/\s+/g, " ").trim();
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

// The break machinery: originals are kept as Buffers and written back unchanged, whatever happens.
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
    out.push({ file: entry.file, originalSha256: entry.originalSha256, restoredSha256: sha(readFileSync(entry.abs)), identical: sha(readFileSync(entry.abs)) === entry.originalSha256 });
  }
  applied.length = 0;
  return out;
}
process.on("exit", () => { if (applied.length > 0) restoreAll(); });
process.on("SIGINT", () => { restoreAll(); process.exit(130); });
process.on("SIGTERM", () => { restoreAll(); process.exit(143); });

const evidence = {
  schema: "xray.f05.closure/v1", mode: redVariant ? `expect-red:${redVariant}` : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), branch: git(["rev-parse", "--abbrev-ref", "HEAD"]), changes: gitChanges() },
  harness: { file: "browser/f05-closure.mjs", sha256: sha(readFileSync(import.meta.filename)), baselineCopy: "browser/f05-f04-photos-baseline.mjs (byte-identical to proof/growth/2026-10-29-field-F-05/browser/f05-f04-photos.mjs)", baselineSha256: sha(readFileSync(join(browserDir, "f05-f04-photos-baseline.mjs"))) },
  fixture: {
    drawing: "Synthetic-L1-Plan.svg, written by this script and imported through the app's own import function",
    photo: { name: PNG_NAME, bytes: PNG.length, sha256: PNG_SHA, note: "a 1 x 1 synthetic PNG added through the app's photo file picker" },
    typedEvidence: { note: TYPED_NOTE, sha256: TYPED_SHA }, asOf: AS_OF, hugeTitleLength: HUGE_TITLE.length, farDueDate: FAR_DUE,
  },
  input: "Playwright page.mouse (trusted pointer events) on the drawing; locator clicks, typing, native select choice and the photo file chooser; installed Chrome, headless, a fresh on-disk profile per run.",
  runs: [], browserErrors: [],
};
if (redVariant) evidence.break = { variant: redVariant, why: BREAKS[redVariant].why, edits: BREAKS[redVariant].edits.map((e) => ({ file: e.file, find: e.find, replace: e.replace })), mustFail: BREAKS[redVariant].mustFail, mayFail: BREAKS[redVariant].mayFail };

async function runOne(spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-f05-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], failure: null };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  try {
    const page = context.pages()[0] ?? await context.newPage();
    page.setDefaultTimeout(20_000);
    page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
    page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
    // A soft check: an assertion that fails is recorded and the journey goes on; any other failure (a timeout, a missing control) ends the run.
    const verify = async (id, fn) => {
      try { const detail = await fn(); run.checks.push({ id, pass: true, ...(detail ?? {}) }); }
      catch (error) { if (error instanceof assert.AssertionError) run.checks.push({ id, pass: false, message: String(error.message).slice(0, 900) }); else throw error; }
    };
    const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
    const shot = async (file, label, target, block = "start") => {
      if (target) { await target.evaluate((e, b) => e.scrollIntoView({ block: b }), block); await page.waitForTimeout(250); }
      const bytes = await page.screenshot({ path: join(runDir, file) });
      run.screenshots.push({ file: `${runsRoot}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
    };
    const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
    const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(60); };
    const choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await page.waitForTimeout(150); };
    const state = (body, arg) => page.evaluate(async ({ body, arg }) => { const { useStudio } = await import("/src/studio/store.ts"); return new Function("s", "arg", body)(useStudio.getState(), arg); }, { body, arg });
    const poll = async (body, arg, label) => { for (let i = 0; i < 100; i += 1) { if (await state(body, arg)) return; await page.waitForTimeout(200); } throw new Error(`timed out: ${label}`); };
    const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, PAGE.w, PAGE.h]);
    const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };
    const tap = async (pt) => { const p = await toScreen(pt); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(220); };
    const tapAll = async (pts) => { await focusSheet(); for (const pt of pts) await tap(pt); };
    // The worksheet draft as the app saved it in this browser (localStorage), read without going through the page's own components.
    const storedForm = () => page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("xray.industry-drafts.v1:"));
      if (!key) return null;
      const form = JSON.parse(localStorage.getItem(key)).drafts.construction?.form;
      return form ? { punchAsOf: form.punchAsOf, punchTasks: form.punchTasks, punchEvidence: form.punchEvidence } : null;
    });
    const waitStored = async (count, label) => { for (let i = 0; i < 60; i += 1) { const f = await storedForm(); if (f && f.punchTasks.length === count) return f; await page.waitForTimeout(250); } throw new Error(`timed out: ${label}`); };

    await page.goto(baseUrl, { timeout: 90_000 });
    await settle();
    const docId = await page.evaluate(async (text) => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { inspectPlanBytes } = await import("/src/studio/documents.ts");
      await useStudio.getState().importPlan(await inspectPlanBytes({ name: "Synthetic-L1-Plan.svg", bytes: new TextEncoder().encode(text), source: "web" }, "2026-10-29T00:00:00.000Z"));
      return useStudio.getState().job.documents.find((d) => d.name === "Synthetic-L1-Plan.svg")?.id ?? null;
    }, SVG);
    assert.ok(docId);

    // 1. Register A-201 P1, confirm it, open it in Measure, lock the scale and mark the defect.
    await press(page.getByRole("button", { name: "Project", exact: true }));
    const register = page.locator('dialog[aria-label="Project"] section[aria-label="Project source drawing register"]');
    await register.waitFor();
    const field = (label) => register.locator(`.sdr-source-form label.sdr-field:has(> span:text-matches("^${label}", "i"))`).locator("input, select").first();
    await choose(field("Source file name"), docId);
    await press(register.getByRole("radio", { name: "Register as a new drawing" }));
    await fill(field("Drawing title"), "Level 1 plan");
    await fill(field("Drawing number"), "A-201");
    await fill(field("Revision label"), "P1");
    await fill(field("Issue date"), "2026-10-01");
    await press(register.getByRole("button", { name: "Register source drawing", exact: true }));
    const issue = register.locator(".sdr-issue").first();
    await issue.waitFor();
    await press(issue.getByRole("button", { name: "Confirm source metadata", exact: true }));
    await issue.getByRole("button", { name: "Reopen metadata review", exact: true }).waitFor();
    assert.equal(await issue.locator(".sdr-status").getAttribute("aria-label"), "Revision status: Current");
    await press(issue.getByRole("button", { name: "Review this issue in Measure", exact: true }));
    await poll("return s.pane === 'measure' && s.job.activeDocumentId === arg", docId, "A-201 P1 open in Measure");
    await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor({ timeout: 30_000 });
    await focusSheet();
    await fill(page.getByPlaceholder("e.g. 5.4"), String(BAR_M));
    await press(page.getByRole("button", { name: "Pick two points", exact: true }));
    await tapAll(BAR);
    await press(page.getByRole("button", { name: "Lock scale", exact: true }));
    await poll("return s.currentCalibration.locked", null, "scale locked");
    await press(page.getByRole("button", { name: /^Marker/ }).first());
    await tapAll([DEFECT]);
    await poll("return (s.job.annotations ?? []).some((a) => a.kind === 'marker')", null, "defect marked");
    const marker = await state("const m = s.job.annotations.find((a) => a.kind === 'marker'); return { id: m.id, label: m.label, first: m.points[0] };");
    await verify("defect-marked-on-a201-p1", async () => {
      assert.ok(Math.abs(marker.first.x - DEFECT[0]) <= 3 && Math.abs(marker.first.y - DEFECT[1]) <= 3, JSON.stringify(marker.first));
      return { marker };
    });
    await shot("01-defect-marked.png", "A-201 P1 in Measure: scale locked and a marker placed in the room where the defect is", page.locator(".measure-document-preview").first(), "center");

    // 2. Add the synthetic photo through the photo file picker under Checks > Evidence & exports.
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Checks", exact: true }));
    await press(page.getByLabel("Workspace tools").getByRole("button", { name: "Evidence & exports", exact: true }));
    await page.getByLabel("Choose site evidence photos").setInputFiles({ name: PNG_NAME, mimeType: "image/png", buffer: PNG });
    await poll("return s.job.photos.length === 1", null, "photo stored");
    const stored = await state("const p = s.job.photos[0]; return { id: p.id, name: p.name, sha256: p.sha256, capturedAt: p.capturedAt };");
    await verify("photo-stored-in-project", async () => {
      assert.equal(stored.sha256, PNG_SHA, "the stored photo's fingerprint is the SHA-256 of the bytes chosen");
      return { name: stored.name, sha256: stored.sha256, capturedAt: stored.capturedAt };
    });
    await page.locator(".photo-evidence-panel").evaluate((e) => e.scrollIntoView({ block: "start" }));
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot("02-photo-stored.png", "Checks > Evidence & exports: the synthetic photo stored in the project, its SHA-256 shown");

    // 3. The worksheet.
    let form;
    const openWorksheet = async () => {
      await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
      const workbench = page.locator(".industry-workbench");
      await workbench.waitFor({ timeout: 20_000 });
      if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) await press(workbench.locator("> summary"));
      await choose(workbench.getByLabel("Industry worksheet", { exact: true }), "construction");
      await page.keyboard.press("Escape");
      form = workbench.locator("form[data-construction-worksheet]");
      await form.waitFor();
    };
    const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
    const pick = async (locator, value) => { await choose(locator, value); await locator.press("Escape"); };
    // Press Calculate and read what the page then says: the error sentence (or null) and whether a result is on screen.
    const calculate = async () => {
      await press(form.getByRole("button", { name: "Calculate construction draft", exact: true }));
      await page.waitForTimeout(450);
      const err = form.locator('[data-construction-error="true"]');
      return { errorText: (await err.count()) > 0 ? flat(await err.first().innerText()) : null, resultShown: (await form.locator("[data-construction-result]").count()) > 0 };
    };
    const punchBox = () => form.locator('[data-construction-section="punch-list"]');
    const punchCounts = async () => flat(await punchBox().locator("> p").first().innerText());
    const punchIssues = async () => (await punchBox().locator("ul:not([data-punch-records]) > li").allInnerTexts()).map(flat);
    const locationLine = async (taskId) => { const l = punchBox().locator(`li[data-punch-location="${taskId}"]`); return (await l.count()) > 0 ? flat(await l.innerText()) : null; };
    const photoLine = async (taskId) => { const l = punchBox().locator(`li[data-punch-photo="${taskId}"]`); return (await l.count()) > 0 ? flat(await l.innerText()) : null; };
    const addTask = async (n, t) => {
      await press(form.getByRole("button", { name: "Add task", exact: true }));
      const row = section(`Task ${n}`);
      for (const [label, value] of [["Task", t.id], ["Task title", t.title], ["Task area", t.area], ["Task assigned to (optional)", t.who], ["Task due date (optional)", t.due]]) if (value) await fill(row.getByLabel(label, { exact: true }), value);
      if (t.drawing) { await pick(row.getByLabel("Task drawing issue", { exact: true }), t.drawing); await pick(row.getByLabel("Task location mark", { exact: true }), t.mark); }
      if (t.status) await pick(row.getByLabel("Task status", { exact: true }), t.status);
      if (t.by) await fill(row.getByLabel("Task closed by", { exact: true }), t.by);
      if (t.at) await fill(row.getByLabel("Task closed at", { exact: true }), t.at);
      return row;
    };
    const markValue = `marker:${marker.id}`;
    const whereOf = (taskId) => `Task ${taskId} is on drawing A-201 revision P1 (Synthetic-L1-Plan.svg) at (${Number(marker.first.x.toFixed(1))}, ${Number(marker.first.y.toFixed(1))}), as marked by ${marker.label}.`;
    const closedWith = `Task T9 was closed with stored photo ${PNG_NAME} (fingerprint ${PNG_SHA.slice(0, 12)}...), captured 2026-10-20T14:50:00+10:00.`;
    const UNASSIGNED_T10 = "Task T10 is still open and has no one assigned.";
    const OVERDUE_T11 = "Task T11 was due on 2026-10-20 and is still open, 2 days overdue.";
    const T9_PHOTO_GONE = `Task T9's evidence photo ${PNG_NAME} is no longer in the project, so it is not counted as evidence.`;
    const T9_COUNTED_OPEN = "Task T9 is marked closed, but none of its evidence counts, so it is counted as open.";

    await openWorksheet();
    await fill(form.getByLabel("Punch list as-of date", { exact: true }), AS_OF);

    // Self-walk, empty: an as-of date and no task at all.
    let out = await calculate();
    await verify("empty-punch-list-refused", async () => {
      assert.equal(out.errorText, "Punch list: enter at least one task.", JSON.stringify(out));
      assert.equal(out.resultShown, false, "no result is shown for an empty list");
      return { errorText: out.errorText };
    });
    await shot("03-empty-refused.png", "Self-walk, empty: an as-of date and no task is refused in a sentence", form.locator('[data-construction-error="true"]'), "end");

    // Five tasks: T9 located, assigned, closed with the stored photo; T10 unassigned (huge title, far due date); T11 located, assigned, overdue;
    // T12 assigned and due on the as-of date; T13 assigned and marked closed with nothing else yet.
    const row1 = await addTask(1, { id: "T9", title: "Fix door", area: "Level 1", who: "Sam", drawing: docId, mark: markValue, status: "closed", by: "Foreman", at: "2026-10-20T15:00:00+10:00" });
    assert.equal(await row1.getByLabel("Task plan x (optional)", { exact: true }).count(), 0, "the typed plan point is replaced once located on a drawing");
    await addTask(2, { id: "T10", title: HUGE_TITLE, area: "Level 2", due: FAR_DUE });
    await addTask(3, { id: "T11", title: "Seal window", area: "Level 1", who: "Alex", due: "2026-10-20", drawing: docId, mark: markValue });
    await addTask(4, { id: "T12", title: "Clean site", area: "Level 1", who: "Alex", due: AS_OF });
    await addTask(5, { id: "T13", title: "Grout tiles", area: "Level 2", who: "Sam", status: "closed" });
    await press(form.getByRole("button", { name: "Add evidence", exact: true }));
    const ev1 = section("Evidence 1");
    await fill(ev1.getByLabel("Evidence task", { exact: true }), "T9");
    const photoOptions = (await ev1.getByLabel("Evidence stored photo", { exact: true }).locator("option").allInnerTexts()).map(flat);
    assert.deepEqual(photoOptions, ["Typed (no photo stored in the project)", PNG_NAME], JSON.stringify(photoOptions));
    await pick(ev1.getByLabel("Evidence stored photo", { exact: true }), stored.id);
    assert.equal(await ev1.getByLabel("Evidence", { exact: true }).inputValue(), PNG_NAME, "the evidence takes the photo's name");
    assert.equal(await ev1.getByLabel("Evidence fingerprint (SHA-256)", { exact: true }).count(), 0, "the typed fingerprint is replaced by the stored photo");
    await fill(ev1.getByLabel("Evidence author", { exact: true }), "Foreman");
    await fill(ev1.getByLabel("Evidence captured at", { exact: true }), "2026-10-20T14:50:00+10:00");

    // (a) 1. Task 5 (T13) marked closed with no who, no when and no evidence.
    out = await calculate();
    await verify("closed-without-who-and-when-refused", async () => {
      assert.equal(out.errorText, "Task 5: a closed task needs who closed it and when.", JSON.stringify(out));
      assert.equal(out.resultShown, false, "no result is shown");
      return { errorText: out.errorText };
    });
    await shot("04-refused-no-closer.png", "A task marked closed with nobody named and no time is refused in a sentence", form.locator('[data-construction-error="true"]'), "end");

    // (a) 2. The same task with who and when, but still no evidence.
    await fill(section("Task 5").getByLabel("Task closed by", { exact: true }), "Foreman");
    await fill(section("Task 5").getByLabel("Task closed at", { exact: true }), "2026-10-21T09:30:00+10:00");
    out = await calculate();
    const noEvidence = out;
    let noEvidenceCounts = null, noEvidenceIssues = null;
    if (out.resultShown) { noEvidenceCounts = await punchCounts(); noEvidenceIssues = await punchIssues(); }
    await verify("closed-without-evidence-refused", async () => {
      assert.equal(noEvidence.errorText, "Task 5: a closed task needs at least one piece of evidence. Add it, or set the status back to open.", JSON.stringify({ ...noEvidence, noEvidenceCounts, noEvidenceIssues }));
      assert.equal(noEvidence.resultShown, false, "no result is shown");
      return { errorText: noEvidence.errorText };
    });
    await verify("closed-without-evidence-never-counted-closed", async () => {
      // Refused (no result at all) is enough. If a result is shown, T9 (with its photo) is the only closed task and T13 is said to be counted open.
      if (!noEvidence.resultShown) return { how: "refused: no result is shown, so nothing counts T13 as closed" };
      assert.match(noEvidenceCounts, /0 in progress, 1 closed\./, `T13 must not be counted closed: ${noEvidenceCounts}`);
      assert.ok(noEvidenceIssues.includes("Task T13 is marked closed, but none of its evidence counts, so it is counted as open."), JSON.stringify(noEvidenceIssues));
      return { how: "counted open", noEvidenceCounts };
    });
    await shot("05-refused-no-evidence.png", "A task marked closed with who and when but no evidence is refused in a sentence (nothing counts it closed)", noEvidence.errorText ? form.locator('[data-construction-error="true"]') : punchBox(), "end");

    // Close T13 properly: a typed fingerprint (no photo stored for it), author and capture time.
    await press(form.getByRole("button", { name: "Add evidence", exact: true }));
    const ev2 = section("Evidence 2");
    await fill(ev2.getByLabel("Evidence task", { exact: true }), "T13");
    await fill(ev2.getByLabel("Evidence", { exact: true }), "Grout-inspection-note");
    await fill(ev2.getByLabel("Evidence fingerprint (SHA-256)", { exact: true }), TYPED_SHA);
    await fill(ev2.getByLabel("Evidence author", { exact: true }), "Foreman");
    await fill(ev2.getByLabel("Evidence captured at", { exact: true }), "2026-10-21T09:20:00+10:00");
    out = await calculate();
    assert.equal(out.errorText, null, `the worksheet should calculate now: ${out.errorText}`);
    assert.equal(out.resultShown, true);
    const counts1 = await punchCounts(), issues1 = await punchIssues(), locT9 = await locationLine("T9"), locT11 = await locationLine("T11"), photoT9 = await photoLine("T9"), photoT13 = await photoLine("T13");
    await verify("t9-located-and-closed-with-stored-photo", async () => {
      assert.equal(locT9, whereOf("T9"), `location of T9: ${locT9}`);
      assert.equal(locT11, whereOf("T11"), `location of T11: ${locT11}`);
      assert.equal(photoT9, closedWith, `photo line of T9: ${photoT9}`);
      return { locT9, locT11, photoT9 };
    });
    await verify("typed-fingerprint-closure-counts", async () => {
      assert.equal(counts1, `As of ${AS_OF}: 3 open, 0 in progress, 2 closed.`, counts1);
      assert.equal(photoT13, null, "T13 is closed with a typed fingerprint, so it has no stored-photo line");
      assert.ok(!issues1.some((s) => /T13|marked closed/.test(s)), JSON.stringify(issues1));
      return { counts1 };
    });
    await verify("unassigned-open-task-reported", async () => {
      const said = issues1.filter((s) => /has no one assigned/.test(s));
      assert.deepEqual(said, [UNASSIGNED_T10], JSON.stringify(issues1));
      return { said };
    });
    await verify("overdue-reported-and-due-on-as-of-date-not", async () => {
      const said = issues1.filter((s) => /overdue/.test(s));
      assert.deepEqual(said, [OVERDUE_T11], JSON.stringify(issues1));
      assert.ok(!issues1.some((s) => /T12/.test(s)), "T12 is due on the as-of date and is not overdue");
      assert.ok(!issues1.some((s) => /T10 was due/.test(s)), "T10 is due 9999-12-31 and is not overdue");
      return { said };
    });
    await verify("huge-input-handled", async () => {
      const overflow = await form.evaluate((el) => el.scrollWidth - el.clientWidth);
      assert.ok(overflow <= 1, `the worksheet grew ${overflow}px wider than its box`);
      const f = await storedForm();
      assert.equal(f.punchTasks[1].title.length, HUGE_TITLE.length, "the huge title is stored whole");
      return { titleLength: HUGE_TITLE.length, overflowPx: overflow };
    });
    await shot("06-punch-result.png", "Punch result: T9 and T11 located on A-201 P1, T9 closed with the stored photo, 3 open and 2 closed, T10 unassigned and T11 two days overdue reported, T12 (due on the as-of date) not", punchBox());

    // Self-walk, duplicate: a sixth task row reusing T9.
    await press(form.getByRole("button", { name: "Add task", exact: true }));
    await fill(section("Task 6").getByLabel("Task", { exact: true }), "T9");
    out = await calculate();
    await verify("duplicate-task-id-refused", async () => {
      assert.equal(out.errorText, "Task 6: T9 is listed more than once.", JSON.stringify(out));
      assert.equal(out.resultShown, false);
      return { errorText: out.errorText };
    });
    await shot("07-duplicate-refused.png", "Self-walk, duplicate: a sixth task named T9 is refused in a sentence", form.locator('[data-construction-error="true"]'), "end");
    await press(form.getByRole("button", { name: "Remove task 6", exact: true }));

    // The photo is removed from the project; nothing in the worksheet is retyped. T9, left with no evidence that counts, is counted open.
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Checks", exact: true }));
    await press(page.getByLabel("Workspace tools").getByRole("button", { name: "Evidence & exports", exact: true }));
    await press(page.getByRole("button", { name: `Remove ${PNG_NAME}`, exact: true }));
    await poll("return s.job.photos.length === 0", null, "photo removed");
    await openWorksheet();
    out = await calculate();
    assert.equal(out.errorText, null, `the worksheet should calculate after the photo is removed: ${out.errorText}`);
    const counts2 = await punchCounts(), issues2 = await punchIssues(), photoT9b = await photoLine("T9");
    await verify("photo-removed-counted-open", async () => {
      assert.ok(issues2.includes(T9_PHOTO_GONE), JSON.stringify(issues2));
      assert.ok(issues2.includes(T9_COUNTED_OPEN), JSON.stringify(issues2));
      assert.equal(counts2, `As of ${AS_OF}: 4 open, 0 in progress, 1 closed.`, counts2);
      assert.equal(photoT9b, null, "the photo line is gone once the photo is not in the project");
      return { counts2, issues2 };
    });
    await shot("08-photo-removed.png", "After the photo is removed from the project: T9 is counted open (4 open, 1 closed) and the two sentences say why, nothing retyped", punchBox());

    // 4. (c) Reload: the located tasks keep their location. Read the saved draft before and after, the stored mark, the control and the recalculated result.
    const before = await waitStored(5, "worksheet draft saved with five tasks");
    const beforeTasks = before.punchTasks.map((t) => ({ taskId: t.taskId, sourceDocumentId: t.sourceDocumentId, markupEntityKey: t.markupEntityKey, assignee: t.assignee, status: t.status }));
    await page.reload();
    await settle();
    await openWorksheet();
    const after = await storedForm();
    const markers = await state("return (s.job.annotations ?? []).filter((a) => a.kind === 'marker').map((a) => a.id);");
    const sel1 = await section("Task 1").getByLabel("Task location mark", { exact: true }).inputValue();
    const sel3 = await section("Task 3").getByLabel("Task location mark", { exact: true }).inputValue();
    out = await calculate();
    assert.equal(out.errorText, null, `the worksheet should calculate after the reload: ${out.errorText}`);
    const counts3 = await punchCounts(), issues3 = await punchIssues(), locT9c = await locationLine("T9"), locT11c = await locationLine("T11");
    await verify("located-survives-reload", async () => {
      const keep = (f) => f.punchTasks.map((t) => ({ taskId: t.taskId, sourceDocumentId: t.sourceDocumentId, markupEntityKey: t.markupEntityKey }));
      assert.deepEqual(beforeTasks.filter((t) => t.taskId === "T9" || t.taskId === "T11").map(({ taskId, sourceDocumentId, markupEntityKey }) => ({ taskId, sourceDocumentId, markupEntityKey })),
        [{ taskId: "T9", sourceDocumentId: docId, markupEntityKey: markValue }, { taskId: "T11", sourceDocumentId: docId, markupEntityKey: markValue }], `saved before the reload: ${JSON.stringify(beforeTasks)}`);
      assert.deepEqual(keep(after), keep(before), `saved after the reload: ${JSON.stringify(keep(after))}`);
      assert.ok(markers.includes(marker.id), `the marker is still stored: ${JSON.stringify(markers)}`);
      assert.equal(sel1, markValue, `Task 1 location control after the reload: ${sel1}`);
      assert.equal(sel3, markValue, `Task 3 location control after the reload: ${sel3}`);
      assert.equal(locT9c, whereOf("T9"), `T9 location after the reload: ${locT9c}`);
      assert.equal(locT11c, whereOf("T11"), `T11 location after the reload: ${locT11c}`);
      assert.deepEqual(issues3, issues2, `the reported issues are the same after the reload: ${JSON.stringify(issues3)}`);
      assert.equal(counts3, counts2, counts3);
      assert.equal(after.punchTasks[1].title.length, HUGE_TITLE.length, "the huge title is stored whole after the reload");
      return { beforeTasks, markers, sel1, sel3, locT9c, locT11c, counts3 };
    });
    await shot("09-after-reload.png", "After a reload: T9 and T11 are still located by the mark on A-201 P1, and the counts and reported issues are the same", punchBox());

    // Self-walk, huge (past the limit): one character more than the field limit is refused in an alert with a way to keep the inputs; nothing
    // is truncated or saved, and a reload brings back the last saved draft with the form usable again. This ends the journey (the form is
    // locked until the page is reloaded).
    await fill(section("Task 2").getByLabel("Task title", { exact: true }), `${HUGE_TITLE}x`);
    await page.waitForTimeout(500);
    const hostAlert = page.locator('.industry-draft-host > div.industry-error[role="alert"]');
    const alertShown = (await hostAlert.count()) > 0;
    const alertText = alertShown ? flat(await hostAlert.first().innerText()) : "";
    const lockedTitle = await section("Task 2").getByLabel("Task title", { exact: true }).isDisabled();
    const saveState = await page.locator(".industry-draft-host").getAttribute("data-draft-save");
    const downloadOffered = (await page.locator('.industry-draft-host button:text-is("Download unsaved inputs")').count()) > 0;
    const afterLimit = await storedForm();
    await shot("10-over-limit-refused.png", "Self-walk, huge: a task title one character past the 2000-character limit is refused in an alert, the worksheet is locked and the inputs can be downloaded", hostAlert);
    await page.reload();
    await settle();
    await openWorksheet();
    const reTitle = section("Task 2").getByLabel("Task title", { exact: true });
    const reTitleLength = (await reTitle.inputValue()).length, reTitleLocked = await reTitle.isDisabled();
    await verify("over-limit-input-refused-not-saved", async () => {
      assert.ok(alertShown, "an alert is shown for an over-limit field");
      assert.match(alertText, /2000/, `the alert names the limit: ${alertText.slice(0, 300)}`);
      assert.ok(downloadOffered, "a way to keep the unsaved inputs is offered");
      assert.equal(lockedTitle, true, "the worksheet is locked while the draft is not saved");
      assert.equal(saveState, "error");
      assert.equal(afterLimit.punchTasks[1].title.length, HUGE_TITLE.length, `the saved title is not changed or truncated: ${afterLimit.punchTasks[1].title.length}`);
      assert.equal(reTitleLength, HUGE_TITLE.length, "after a reload the last saved title is back, whole");
      assert.equal(reTitleLocked, false, "after a reload the worksheet is usable again");
      return { alertText: alertText.slice(0, 300), savedLength: afterLimit.punchTasks[1].title.length, reTitleLength };
    });
  } catch (error) {
    run.failure = String(error.stack ?? error).split("\n").slice(0, 8).join("\n");
  } finally {
    await context.close();
    rmSync(profile, { recursive: true, force: true });
  }
}

let restored = [];
let setupFailure = null;
try {
  if (evidence.source.changes !== "") throw new Error(`the source is not clean before the run: ${evidence.source.changes}`);
  if (redVariant) { applyBreak(redVariant); await new Promise((r) => setTimeout(r, 2500)); evidence.break.diffWhileBroken = git(["diff", "--", "src"]); }
  for (const spec of RUNS) await runOne(spec);
} catch (error) {
  setupFailure = error;
} finally {
  restored = restoreAll();
  await new Promise((r) => setTimeout(r, 1500));
}
evidence.completedAt = new Date().toISOString();
evidence.source.changesAfterRun = gitChanges();
if (redVariant) evidence.break.restored = restored;
const failedIds = (r) => r.checks.filter((c) => !c.pass).map((c) => c.id);
let result, ok;
if (setupFailure) { result = "FAIL"; evidence.failure = String(setupFailure.stack ?? setupFailure).split("\n").slice(0, 6).join("\n"); ok = false; }
else if (!redVariant) {
  ok = evidence.runs.length === RUNS.length && evidence.runs.every((r) => !r.failure && failedIds(r).length === 0 && r.checks.length >= 15) && evidence.browserErrors.length === 0 && evidence.source.changes === "" && evidence.source.changesAfterRun === "";
  result = ok ? "PASS" : "FAIL";
} else {
  const { mustFail, mayFail } = BREAKS[redVariant];
  evidence.break.perRun = evidence.runs.map((r) => ({ name: r.name, failedChecks: failedIds(r), passedChecks: r.checks.filter((c) => c.pass).length, threw: r.failure }));
  ok = evidence.runs.length === RUNS.length && evidence.runs.every((r) => !r.failure && mustFail.every((id) => failedIds(r).includes(id)) && failedIds(r).every((id) => mustFail.includes(id) || mayFail.includes(id)))
    && restored.length > 0 && restored.every((x) => x.identical) && evidence.source.changesAfterRun === "" && git(["diff", "--stat", "--", "src"]) === "";
  result = ok ? "EXPECTED-RED-CONFIRMED" : "EXPECTED-RED-NOT-CONFIRMED";
}
evidence.result = result;
writeFileSync(join(browserDir, `${outName}.json`), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${result} (${evidence.mode}): ${evidence.runs.map((r) => `${r.name} ${r.checks.filter((c) => c.pass).length}/${r.checks.length} checks passed${failedIds(r).length ? `, failed: ${failedIds(r).join(" ")}` : ""}${r.failure ? `, THREW: ${r.failure.split("\n")[0]}` : ""}`).join("; ")}; browser errors ${evidence.browserErrors.length}; source clean after: ${evidence.source.changesAfterRun === "" && git(["diff", "--stat", "--", "src"]) === ""}${evidence.failure ? `\n${evidence.failure}` : ""}`);
process.exit(ok ? 0 : 1);
