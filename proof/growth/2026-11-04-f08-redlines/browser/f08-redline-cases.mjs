// F-08 as-built redlines: the register's three refusals and a deleted plan object, driven through the screen.
// The 2026-10-29 journey (f08-redlines.mjs, copied unchanged beside this file) links a redline to the CURRENT issue only. This
// journey adds, with the same fixture style and real pointer events on the drawing:
//   - a redline on a SUPERSEDED issue (S-101 P1, replaced by P2): said in a sentence, not linked, not counted;
//   - a redline on a drawing with NO CONFIRMED CURRENT issue (S-102, metadata not confirmed): said in a sentence, not linked;
//     confirming the issue in the register flips it to linked, reopening the review flips it back;
//   - a redline whose OBJECT is then deleted from the plan in Measure (and, later, whose MARK is deleted): said in a sentence;
//   - a reload that keeps every link, before and after the deletions;
//   - self-walk: empty worksheet, a linked redline with no id, a duplicate redline id, a 2000-character note.
// Checks are SOFT (recorded pass/fail, the journey goes on) so --expect-red can run the same journey against one deliberate
// break of the source and require exactly the checks tagged for that break to fail. Setup steps are hard asserts.
// Order of work (the app only lets an issue be measured while it is the confirmed CURRENT one): S-101 P1 is registered, confirmed and
// drawn on; S-102 A is registered, confirmed and drawn on, then its metadata review is reopened; P2 is added as the revision that
// supersedes P1, confirmed and set current, and drawn on (two runs and a marker). The register then reads P2 Current, P1 Superseded,
// S-102 A Needs review, and every object recorded earlier is still on its own issue.
// Usage: node f08-redline-cases.mjs [baseUrl] [--viewport=desktop|tablet] [--tag=name] [--expect-red[=superseded|unconfirmed|removed]]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const args = process.argv.slice(2);
const opt = (name) => { const hit = args.find((a) => a === `--${name}` || a.startsWith(`--${name}=`)); return hit === undefined ? undefined : hit.includes("=") ? hit.split("=")[1] : true; };
const baseUrl = args.find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:8124/";
const AREAS = ["superseded", "unconfirmed", "removed", "superseded-layer1-only"];
const redOpt = opt("expect-red");
const redAreas = redOpt === undefined ? [] : redOpt === true ? AREAS : [redOpt];
assert.ok(redAreas.every((a) => AREAS.includes(a)), `--expect-red takes ${AREAS.join("|")}`);
const tag = opt("tag");
const ALL_RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const RUNS = opt("viewport") === "desktop" ? [ALL_RUNS[0]] : opt("viewport") === "tablet" ? [ALL_RUNS[1]] : ALL_RUNS;

// Synthetic sheet in its own units: a 400-unit scale bar marked 10 m, and a 300 x 200 room. Expected positions come from here.
const PAGE = { w: 600, h: 400 }, BAR = [[100, 60], [500, 60]], BAR_M = 10;
const WALL = [[150, 120], [450, 120]], WALL2 = [[150, 320], [450, 320]], MARK = [300, 200];
const svg = (label) => `<svg xmlns="http://www.w3.org/2000/svg" width="${PAGE.w}" height="${PAGE.h}" viewBox="0 0 ${PAGE.w} ${PAGE.h}"><rect width="${PAGE.w}" height="${PAGE.h}" fill="white"/><line x1="${BAR[0][0]}" y1="${BAR[0][1]}" x2="${BAR[1][0]}" y2="${BAR[1][1]}" stroke="black" stroke-width="2"/><text x="100" y="50" font-size="12">Scale bar: 400 units = 10 m</text><rect x="150" y="120" width="300" height="200" fill="none" stroke="black" stroke-width="3"/><text x="20" y="380" font-size="14">SYNTHETIC ${label}</text></svg>`;
const FILES = [["Synthetic-S101-P1.svg", svg("S-101 P1")], ["Synthetic-S101-P2.svg", svg("S-101 P2")], ["Synthetic-S102-A.svg", svg("S-102 A")]];
const FILE = { p1: FILES[0][0], p2: FILES[1][0], s102: FILES[2][0] };

// The deliberate breaks. Each is the set of edits that makes the app treat that case as an ordinary linked redline, so a break at
// one layer is not hidden by a refusal at the next layer.
const AS_BUILT = "src/studio/industries/construction/asBuiltMarkup.ts";
const FORM = "src/studio/industries/construction/constructionForm.ts";
const SUPERSEDED_CHECK = { file: AS_BUILT, from: "if (source.revision !== redline.source.revision) {", to: "if (false && source.revision !== redline.source.revision) {" };
const TARGET_CHECK = { file: AS_BUILT, from: "if (!source.objects.has(redline.targetObjectId)) {", to: "if (false && !source.objects.has(redline.targetObjectId)) {" };
const BREAKS = {
  superseded: {
    note: "asBuiltMarkup.ts: the superseded-revision check never fires (layer 1) and the target-in-drawing check never fires (layer 2, which would otherwise still refuse a superseded issue's object, with a different sentence).",
    edits: [SUPERSEDED_CHECK, TARGET_CHECK],
  },
  // Not a full break: only the first layer. Shows the next layer still refuses the redline, in other words with the internal key in it.
  "superseded-layer1-only": {
    note: "asBuiltMarkup.ts: only the superseded-revision check never fires. The target-in-drawing check still refuses the redline, so it stays unlinked, but with a different sentence that names the app's internal object key.",
    edits: [SUPERSEDED_CHECK],
  },
  unconfirmed: {
    note: "asBuiltMarkup.ts: a redline on a drawing with no confirmed current issue is counted as linked instead of reported.",
    edits: [{ file: AS_BUILT, from: 'issues.push({ kind: "current-revision-unconfirmed", redlineId: redline.redlineId, drawingId: redline.source.drawingId });', to: "accepted += 1;" }],
  },
  removed: {
    note: "constructionForm.ts: neither the missing-object (layer 1) nor the missing-mark (layer 2) binding check fires; asBuiltMarkup.ts: the target-in-drawing check (layer 3) and the move-needs-from-and-to rule (layer 4) never fire, so nothing downstream refuses the unresolved redline either.",
    edits: [
      { file: FORM, from: 'if (targetKey !== "" && (!target || (entry.change === "move" && !target.first))) {', to: "if (false) {" },
      { file: FORM, from: 'if (markKey !== "" && (!mark || !mark.first)) {', to: "if (false) {" },
      TARGET_CHECK,
      { file: AS_BUILT, from: 'if (redline.change === "move" && (!redline.from || !redline.to)) {', to: "if (false) {" },
    ],
  },
};

const git = (gitArgs) => { try { return execFileSync("git", gitArgs, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const flat = (s) => s.replace(/\s+/g, " ").trim();
const fmt = (p) => `(${Number(p.x.toFixed(1))}, ${Number(p.y.toFixed(1))})`;

async function servedHash(path) {
  const response = await fetch(new URL(path, baseUrl).href, { headers: { accept: "application/javascript" } });
  // Vite adds ?t=<timestamp> to an import of a module it has hot-updated; that suffix is not source, so it is not hashed.
  return sha((await response.text()).replace(/([?&])t=\d+/g, "$1t=0"));
}
async function waitServed(path, predicate, label) {
  for (let i = 0; i < 60; i += 1) { if (predicate(await servedHash(path))) return; await new Promise((r) => setTimeout(r, 500)); }
  throw new Error(`the dev server did not serve the expected ${label} of ${path}`);
}

async function runOne(spec, evidence, area) {
  const red = area !== null;
  const dirName = red ? `runs-red-${area}` : tag ? `runs-${tag}` : "runs";
  const runDir = join(packageDir, dirName, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-f08c-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], found: {} };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  try {
    const page = context.pages()[0] ?? await context.newPage();
    page.setDefaultTimeout(20_000);
    let inDuplicateStep = false;
    page.on("console", (m) => {
      if (m.type() !== "error") return;
      // Two linked redlines sharing one id log a React duplicate-key warning from the result list; it is recorded apart (see the check).
      if (inDuplicateStep) run.found.duplicateStepConsoleErrors = [...(run.found.duplicateStepConsoleErrors ?? []), m.text()];
      else evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`);
    });
    page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
    // The only dialog this journey expects is the app's own "Remove <label>?" confirmation; it is accepted and recorded.
    page.on("dialog", async (dialog) => {
      run.found.dialogs = [...(run.found.dialogs ?? []), dialog.message()];
      if (/^Remove /.test(dialog.message())) await dialog.accept(); else { evidence.browserErrors.push(`unexpected dialog[${spec.name}]: ${dialog.message()}`); await dialog.dismiss(); }
    });
    const check = (id, ok, detail = {}, tags = []) => run.checks.push({ id, pass: Boolean(ok), tags, ...detail });
    const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
    const shot = async (file, label, target, block = "start", keepInRed = false) => {
      if (red && !keepInRed) return;
      if (target) { await target.evaluate((e, b) => e.scrollIntoView({ block: b }), block); await page.waitForTimeout(250); }
      const bytes = await page.screenshot({ path: join(runDir, file) });
      run.screenshots.push({ file: `${dirName}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
    };
    const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
    const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(80); };
    const choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await page.waitForTimeout(150); };
    const state = (body, arg) => page.evaluate(async ({ body, arg }) => { const { useStudio } = await import("/src/studio/store.ts"); return new Function("s", "arg", body)(useStudio.getState(), arg); }, { body, arg });
    const poll = async (body, arg, label) => { for (let i = 0; i < 100; i += 1) { if (await state(body, arg)) return; await page.waitForTimeout(200); } throw new Error(`timed out: ${label}`); };
    const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, PAGE.w, PAGE.h]);
    const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };
    const tap = async (pt) => { const p = await toScreen(pt); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(220); };
    const tapAll = async (pts) => { await focusSheet(); for (const pt of pts) await tap(pt); };

    await page.goto(baseUrl);
    await settle();
    const ids = await page.evaluate(async (files) => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { inspectPlanBytes } = await import("/src/studio/documents.ts");
      for (const [name, text] of files) await useStudio.getState().importPlan(await inspectPlanBytes({ name, bytes: new TextEncoder().encode(text), source: "web" }, "2026-10-29T00:00:00.000Z"));
      const docs = useStudio.getState().job.documents;
      return Object.fromEntries(files.map(([name], i) => [["p1", "p2", "s102"][i], docs.find((d) => d.name === name)?.id]));
    }, FILES);
    assert.ok(ids.p1 && ids.p2 && ids.s102);
    run.found.documentIds = ids;

    // ---- The worksheet helpers (the worksheet is re-opened after Measure and after a reload).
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
    const calculate = async () => { await press(form.getByRole("button", { name: "Calculate construction draft", exact: true })); await page.waitForTimeout(250); };
    const resultBox = () => form.locator("[data-construction-result]");
    const asBuilt = () => form.locator('[data-construction-section="as-built-markup"]');
    const summary = async () => flat(await asBuilt().locator("> p").first().innerText());
    const linkLines = async () => (await asBuilt().locator("[data-redline-link]").allInnerTexts()).map(flat);
    const issueLines = async () => (await asBuilt().locator("ul:not([data-redline-links]) > li").allInnerTexts()).map(flat);
    const pick = async (locator, value) => { await choose(locator, value); await locator.press("Escape"); };
    const addRedline = async (n, id, docId, change, target, mark) => {
      await press(form.getByRole("button", { name: "Add redline", exact: true }));
      const row = section(`Redline ${n}`);
      await fill(row.getByLabel("Redline", { exact: true }), id);
      await pick(row.getByLabel("Redline project drawing issue", { exact: true }), docId);
      await pick(row.getByLabel("Redline change", { exact: true }), change);
      if (target) await pick(row.getByLabel("Redline object on the drawing", { exact: true }), target);
      if (mark) await pick(row.getByLabel("Redline position mark", { exact: true }), mark);
      await fill(row.getByLabel("Redline captured by", { exact: true }), "Site");
      await fill(row.getByLabel("Redline captured at", { exact: true }), "2026-10-20T08:00:00+10:00");
      return row;
    };
    const calcAndRead = async () => {
      await calculate();
      await resultBox().waitFor();
      await asBuilt().waitFor();
      return { summary: await summary(), links: await linkLines(), issues: await issueLines(), text: flat(await asBuilt().innerText()) };
    };

    // ---- 0. Empty: nothing entered says so; a blank redline row is ignored; a linked redline with no id is refused in words.
    await openWorksheet();
    await calculate();
    const emptyText = flat(await form.innerText());
    check("empty-worksheet-says-nothing-entered", emptyText.includes("Nothing entered yet.") && (await form.locator('[data-construction-section="as-built-markup"]').count()) === 0, {}, []);
    await press(form.getByRole("button", { name: "Add redline", exact: true }));
    await calculate();
    check("blank-redline-row-is-ignored", flat(await form.innerText()).includes("Nothing entered yet.") && (await form.locator('[data-construction-section="as-built-markup"]').count()) === 0, {}, []);
    await press(section("Redline 1").getByRole("button", { name: "Remove redline 1", exact: true }));

    // ---- 1. The register and Measure, in the order the app allows. Measure only lets a drawing be measured while its issue is
    //         the confirmed CURRENT one, so each issue is drawn on first and only then superseded (P1) or left unconfirmed (S-102).
    const register = page.locator('dialog[aria-label="Project"] section[aria-label="Project source drawing register"]');
    const openRegister = async () => {
      if (await register.isVisible().catch(() => false)) return;
      await press(page.getByRole("button", { name: "Project", exact: true }));
      await register.waitFor();
    };
    const field = (label) => register.locator(`.sdr-source-form label.sdr-field:has(> span:text-matches("^${label}", "i"))`).locator("input, select").first();
    const issue = (fileName) => register.locator(".sdr-issue", { has: page.locator(`.sdr-issue-file strong:text-is("${fileName}")`) });
    const statusOf = (name) => issue(name).locator(".sdr-status").getAttribute("aria-label");
    const issueCount = (n) => page.waitForFunction((count) => document.querySelectorAll('section[aria-label="Project source drawing register"] .sdr-issue').length === count, n);
    const registerNew = async (documentId, title, number, revision, date, count) => {
      await openRegister();
      await choose(field("Source file name"), documentId);
      await press(register.getByRole("radio", { name: "Register as a new drawing" }));
      await fill(field("Drawing title"), title);
      await fill(field("Drawing number"), number);
      await fill(field("Revision label"), revision);
      await fill(field("Issue date"), date);
      await press(register.getByRole("button", { name: "Register source drawing", exact: true }));
      await issueCount(count);
    };
    const confirmIssue = async (name) => {
      await openRegister();
      await press(issue(name).getByRole("button", { name: "Confirm source metadata", exact: true }));
      await issue(name).getByRole("button", { name: "Reopen metadata review", exact: true }).waitFor();
    };
    const openInMeasure = async (name, documentId) => {
      await openRegister();
      await press(issue(name).getByRole("button", { name: "Review this issue in Measure", exact: true }));
      await poll("return s.pane === 'measure' && s.job.activeDocumentId === arg", documentId, `${name} open in Measure`);
      await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor({ timeout: 30_000 });
      await focusSheet();
    };
    const lockScale = async () => {
      await fill(page.getByPlaceholder("e.g. 5.4"), String(BAR_M));
      await press(page.getByRole("button", { name: "Pick two points", exact: true }));
      await tapAll(BAR);
      await press(page.getByRole("button", { name: "Lock scale", exact: true }));
      await poll("return s.currentCalibration.locked", null, "scale locked");
    };
    const drawRun = async (pts, expectedRuns) => {
      await press(page.getByRole("button", { name: /^Run/ }).first());
      await tapAll(pts);
      await press(page.getByRole("button", { name: "Finish trace", exact: true }));
      await poll("return s.job.runs.length === arg", expectedRuns, `run ${expectedRuns} traced`);
    };
    const drawMarker = async () => {
      await press(page.getByRole("button", { name: /^Marker/ }).first());
      await tapAll([MARK]);
      await poll("return (s.job.annotations ?? []).some((a) => a.kind === 'marker')", null, "marker placed");
    };
    const near = (a, b, tol = 3) => Math.abs(a.x - b[0]) <= tol && Math.abs(a.y - b[1]) <= tol;
    const readDrawn = () => state("return { runs: s.job.runs.map((r) => ({ id: r.id, label: r.label, first: r.points[0], documentId: r.sourceRef && r.sourceRef.documentId })), markers: (s.job.annotations ?? []).filter((a) => a.kind === 'marker').map((m) => ({ id: m.id, label: m.label, first: m.points[0], documentId: m.documentId })) };");

    // 1a. S-101 P1 is registered, confirmed (the only issue, so current) and drawn on: one run along the top wall.
    await registerNew(ids.p1, "Ground floor services", "S-101", "P1", "2026-10-01", 1);
    await confirmIssue(FILE.p1);
    check("p1-is-current-while-it-is-the-only-issue", (await statusOf(FILE.p1)) === "Revision status: Current", { status: await statusOf(FILE.p1) });
    await openInMeasure(FILE.p1, ids.p1);
    await lockScale();
    await drawRun(WALL, 1);
    const p1 = await readDrawn();
    assert.equal(p1.runs.length, 1); assert.equal(p1.runs[0].documentId, ids.p1);
    assert.ok(near(p1.runs[0].first, WALL[0]), `P1 run starts at the wall corner: ${JSON.stringify(p1.runs[0].first)}`);
    await shot("01-measure-p1-run-while-current.png", "S-101 P1 in Measure while it is the current issue: scale locked, one run along the top wall", page.locator(".measure-document-preview").first(), "center");

    // 1b. S-102 A is registered, confirmed and drawn on; its metadata review is then reopened, so the drawing has no confirmed current issue.
    await registerNew(ids.s102, "Ground floor lighting", "S-102", "A", "2026-10-02", 2);
    await confirmIssue(FILE.s102);
    await openInMeasure(FILE.s102, ids.s102);
    await lockScale();
    await drawRun(WALL, 1);
    const s102 = await readDrawn();
    assert.equal(s102.runs.length, 1); assert.equal(s102.runs[0].documentId, ids.s102);
    await shot("02-measure-s102-run-while-confirmed.png", "S-102 A in Measure while its metadata is confirmed: scale locked, one run", page.locator(".measure-document-preview").first(), "center");
    await openRegister();
    await press(issue(FILE.s102).getByRole("button", { name: "Reopen metadata review", exact: true }));
    await issue(FILE.s102).getByRole("button", { name: "Confirm source metadata", exact: true }).waitFor();

    // 1c. P2 is added as a revision superseding P1, both confirmed, P2 set current: P1 is now Superseded. Draw on P2: two runs and a marker.
    await openRegister();
    await choose(field("Source file name"), ids.p2);
    await press(register.getByRole("radio", { name: "Add as a revision to an existing drawing" }));
    await choose(field("Drawing family"), await state("return s.job.sourceDrawingRegister.drawings.find((d) => d.drawingNumber === 'S-101').id"));
    await choose(field("Existing issue this source supersedes"), ids.p1);
    await fill(field("New revision label"), "P2");
    await fill(field("Issue date"), "2026-10-15");
    await press(register.getByRole("button", { name: "Add linked revision", exact: true }));
    await issueCount(3);
    for (const name of [FILE.p1, FILE.p2]) {
      if ((await issue(name).getByRole("button", { name: "Reopen metadata review", exact: true }).count()) === 0) await confirmIssue(name);
    }
    await press(issue(FILE.p2).getByRole("button", { name: "Set as current issue", exact: true }));
    await issue(FILE.p2).getByRole("button", { name: "Selected as current issue", exact: true }).waitFor();
    const statuses = { p1: await statusOf(FILE.p1), p2: await statusOf(FILE.p2), s102: await statusOf(FILE.s102) };
    run.found.registerStatuses = statuses;
    check("register-p2-current-p1-superseded-s102-needs-review", statuses.p2 === "Revision status: Current" && statuses.p1 === "Revision status: Superseded" && statuses.s102 === "Revision status: Needs review", { statuses });
    assert.equal(statuses.p2, "Revision status: Current");
    assert.equal(statuses.p1, "Revision status: Superseded");
    await shot("03a-register-p1-superseded.png", "The project's drawing register: the S-101 P1 issue card reads Superseded", issue(FILE.p1).locator(".sdr-status"), "center");
    await shot("03b-register-s102-needs-review.png", "The project's drawing register: the S-102 A issue card reads Needs review (metadata not confirmed)", issue(FILE.s102).locator(".sdr-status"), "center");
    await openInMeasure(FILE.p2, ids.p2);
    await lockScale();
    await drawRun(WALL, 1);
    await drawRun(WALL2, 2);
    await drawMarker();
    const p2 = await readDrawn();
    assert.equal(p2.runs.length, 2); assert.equal(p2.markers.length, 1);
    assert.ok(p2.runs.every((r) => r.documentId === ids.p2) && p2.markers[0].documentId === ids.p2, "everything drawn is recorded on P2");
    assert.ok(near(p2.runs[0].first, WALL[0]) && near(p2.runs[1].first, WALL2[0]) && near(p2.markers[0].first, MARK), `P2 points: ${JSON.stringify(p2)}`);
    await shot("03-measure-p2-two-runs-and-marker.png", "S-101 P2 (current) in Measure: scale locked, two runs along the walls and a marker where the wall was built", page.locator(".measure-document-preview").first(), "center");
    run.found.drawn = { p2, p1, s102 };
    const L = { p2run1: p2.runs[0].label, p2run2: p2.runs[1].label, mark: p2.markers[0].label || "Marker", p1run: p1.runs[0].label, s102run: s102.runs[0].label };
    run.found.labels = L;
    check("objects-recorded-on-each-issue", true, { labels: L });


    const storedRedlines = async () => {
      let last = null;
      for (let i = 0; i < 25; i += 1) {
        last = await page.evaluate(() => {
          const out = [];
          for (const [k, v] of Object.entries(localStorage)) {
            if (!k.startsWith("xray.industry-drafts.v1:")) continue;
            const form = JSON.parse(v).drafts?.construction?.form;
            for (const r of form?.asBuiltRedlines ?? []) out.push({ id: r.redlineId, issue: r.sourceDocumentId, change: r.change, object: r.targetEntityKey, mark: r.markupEntityKey });
          }
          return out;
        });
        if (last.length > 0) return last;
        await page.waitForTimeout(200);
      }
      return last;
    };
    // ---- 3. The worksheet: R1 (current P2, move run -> marker), R3 (superseded P1), R4 (S-102, unconfirmed), R5 (current P2, remove run 2).
    await openWorksheet();
    const r1 = await addRedline(1, "R1", ids.p2, "move", `run:${p2.runs[0].id}`, `marker:${p2.markers[0].id}`);
    const r3 = await addRedline(2, "R3", ids.p1, "remove", `run:${p1.runs[0].id}`, null);
    const r4 = await addRedline(3, "R4", ids.s102, "remove", `run:${s102.runs[0].id}`, null);
    const r5 = await addRedline(4, "R5", ids.p2, "remove", `run:${p2.runs[1].id}`, null);
    const options = async (row) => (await row.getByLabel("Redline project drawing issue", { exact: true }).locator("option").allInnerTexts()).map(flat);
    const issueOptions = await options(r1);
    run.found.issueOptions = issueOptions;
    check("issue-picker-names-status-of-each-issue", issueOptions.includes(`S-101 revision P2 (current) - ${FILE.p2}`) && issueOptions.includes(`S-101 revision P1 (superseded) - ${FILE.p1}`) && issueOptions.includes(`S-102 revision A (needs review) - ${FILE.s102}`), { issueOptions });
    const r3Objects = (await r3.getByLabel("Redline object on the drawing", { exact: true }).locator("option").allInnerTexts()).map(flat);
    check("superseded-issue-offers-only-its-own-objects", JSON.stringify(r3Objects) === JSON.stringify(["None (a new object)", `${L.p1run} (run, sheet 1)`]), { r3Objects });
    await shot("04a-redline-r3-on-the-superseded-issue.png", "Redline R3 linked to S-101 revision P1 (superseded), the object chosen from what is recorded on P1", r3.getByLabel("Redline project drawing issue", { exact: true }), "center");
    await shot("04b-redline-r4-on-the-needs-review-issue.png", "Redline R4 linked to S-102 revision A (needs review), the object chosen from what is recorded on it", r4.getByLabel("Redline project drawing issue", { exact: true }), "center");

    const expected = {
      r1: `Redline R1 on drawing S-101 revision P2 (${FILE.p2}), the current issue: moves ${L.p2run1} from ${fmt(p2.runs[0].first)} to ${fmt(p2.markers[0].first)}, as marked by ${L.mark}.`,
      r3: `Redline R3 on drawing S-101 revision P1 (${FILE.p1}), superseded in the register: removes ${L.p1run}.`,
      r4: `Redline R4 on drawing S-102 revision A (${FILE.s102}), not confirmed in the register: removes ${L.s102run}.`,
      r5: `Redline R5 on drawing S-101 revision P2 (${FILE.p2}), the current issue: removes ${L.p2run2}.`,
      supersededSentence: "Redline R3 marks up drawing S-101 revision P1, but the current revision is P2. It is not linked.",
      unconfirmedSentence: "Redline R4 marks up drawing S-102, which has no confirmed current issue in the project's drawing register, so it is not linked.",
      objectSentence: "Redline R5 changes an object that is no longer recorded on that drawing issue, so it is not linked.",
      markSentence: "Redline R1 takes its position from a mark that is no longer on that drawing issue, so it is not linked.",
      duplicateSentence: "Redline R3 is listed more than once. Only the first entry is counted.",
    };
    const noRawInternals = (text) => !/run:run-|marker:|gate:|area:|sketch:|\{|undefined|NaN|\[object/.test(text);
    // The checks every result is read through, with the tags of the breaks that change them.
    const readState1 = async (prefix, shotName) => {
      const r = await calcAndRead();
      check(`${prefix}r1-moves-run-to-marker-on-current-issue`, r.links.includes(expected.r1), { got: r.links });
      check(`${prefix}r5-removes-second-run-on-current-issue`, r.links.includes(expected.r5), { got: r.links });
      check(`${prefix}r3-superseded-issue-is-named-superseded`, r.links.includes(expected.r3), { got: r.links });
      check(`${prefix}r4-unconfirmed-issue-is-named-not-confirmed`, r.links.includes(expected.r4), { got: r.links });
      check(`${prefix}r3-sentence-superseded-revision-not-linked`, r.issues.includes(expected.supersededSentence), { got: r.issues }, ["superseded", "superseded-layer1-only"]);
      check(`${prefix}r4-sentence-no-confirmed-current-issue-not-linked`, r.issues.includes(expected.unconfirmedSentence), { got: r.issues }, ["unconfirmed"]);
      check(`${prefix}only-those-two-sentences-are-reported`, JSON.stringify(r.issues) === JSON.stringify([expected.supersededSentence, expected.unconfirmedSentence]), { got: r.issues }, ["superseded", "unconfirmed", "superseded-layer1-only"]);
      check(`${prefix}count-4-redlines-2-linked`, r.summary === "4 redlines, 2 linked to a current drawing and object.", { got: r.summary }, ["superseded", "unconfirmed"]);
      check(`${prefix}no-internal-key-or-json-in-result`, noRawInternals(r.text), { text: r.text }, ["superseded-layer1-only"]);
      if (shotName) await shot(shotName.file, shotName.label, asBuilt(), "start", Boolean(shotName.keep));
      return r;
    };
    const stored1 = await storedRedlines();
    run.found.storedRedlinesBeforeReload = stored1;
    check("stored-draft-holds-every-link-before-reload", JSON.stringify(stored1) === JSON.stringify([
      { id: "R1", issue: ids.p2, change: "move", object: `run:${p2.runs[0].id}`, mark: `marker:${p2.markers[0].id}` },
      { id: "R3", issue: ids.p1, change: "remove", object: `run:${p1.runs[0].id}`, mark: "" },
      { id: "R4", issue: ids.s102, change: "remove", object: `run:${s102.runs[0].id}`, mark: "" },
      { id: "R5", issue: ids.p2, change: "remove", object: `run:${p2.runs[1].id}`, mark: "" },
    ]), { stored1 });
    const first = await readState1("", { keep: true, file: "05-result-superseded-and-unconfirmed.png", label: "Result: R1 and R5 linked on the current issue; R3 (superseded) and R4 (no confirmed current issue) each said in a sentence and not linked; 2 of 4 linked" });
    run.found.firstResult = first;

    // ---- 4. Reload: every choice survives and the same sentences come back.
    await page.reload();
    await settle();
    await openWorksheet();
    const choices = async () => {
      const out = {};
      for (const [n, key] of [[1, "r1"], [2, "r3"], [3, "r4"], [4, "r5"]]) {
        const row = section(`Redline ${n}`);
        out[key] = { id: await row.getByLabel("Redline", { exact: true }).inputValue(), issue: await row.getByLabel("Redline project drawing issue", { exact: true }).inputValue(), change: await row.getByLabel("Redline change", { exact: true }).inputValue(), object: await row.getByLabel("Redline object on the drawing", { exact: true }).inputValue(), mark: await row.getByLabel("Redline position mark", { exact: true }).inputValue() };
      }
      return out;
    };
    const wanted = {
      r1: { id: "R1", issue: ids.p2, change: "move", object: `run:${p2.runs[0].id}`, mark: `marker:${p2.markers[0].id}` },
      r3: { id: "R3", issue: ids.p1, change: "remove", object: `run:${p1.runs[0].id}`, mark: "" },
      r4: { id: "R4", issue: ids.s102, change: "remove", object: `run:${s102.runs[0].id}`, mark: "" },
      r5: { id: "R5", issue: ids.p2, change: "remove", object: `run:${p2.runs[1].id}`, mark: "" },
    };
    const gotChoices = await choices();
    check("reload-every-link-is-kept", JSON.stringify(gotChoices) === JSON.stringify(wanted), { gotChoices });
    const storedBefore = await page.evaluate(() => Object.entries(localStorage).filter(([k]) => k.startsWith("xray.industry-drafts.v1:")).map(([k, v]) => [k, v.length]));
    run.found.storedDrafts = storedBefore;
    await readState1("reload-", { file: "06-result-after-reload.png", label: "After a reload: the same links and the same two sentences" });

    // ---- 5. The register decides: confirming S-102's issue makes R4 linked; reopening the review puts the sentence back.
    await press(page.getByRole("button", { name: "Project", exact: true }));
    await register.waitFor();
    await press(issue(FILE.s102).getByRole("button", { name: "Confirm source metadata", exact: true }));
    await issue(FILE.s102).getByRole("button", { name: "Reopen metadata review", exact: true }).waitFor();
    run.found.s102StatusConfirmed = await statusOf(FILE.s102);
    await page.keyboard.press("Escape");
    await openWorksheet();
    const confirmed = await calcAndRead();
    run.found.confirmedResult = confirmed;
    check("confirming-s102-makes-r4-linked", run.found.s102StatusConfirmed === "Revision status: Current" && confirmed.links.includes(`Redline R4 on drawing S-102 revision A (${FILE.s102}), the current issue: removes ${L.s102run}.`) && !confirmed.issues.includes(expected.unconfirmedSentence) && confirmed.summary === "4 redlines, 3 linked to a current drawing and object.", { status: run.found.s102StatusConfirmed, got: confirmed }, ["superseded"]);
    await shot("07-s102-confirmed-r4-linked.png", "S-102 A confirmed in the register: R4 is now linked on the current issue (3 of 4 linked); R3 still superseded", asBuilt());
    await press(page.getByRole("button", { name: "Project", exact: true }));
    await register.waitFor();
    await press(issue(FILE.s102).getByRole("button", { name: "Reopen metadata review", exact: true }));
    await issue(FILE.s102).getByRole("button", { name: "Confirm source metadata", exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await openWorksheet();
    const reopened = await calcAndRead();
    check("reopening-review-puts-r4-back-to-unconfirmed", reopened.issues.includes(expected.unconfirmedSentence) && reopened.summary === "4 redlines, 2 linked to a current drawing and object." && !reopened.links.some((l) => l.startsWith("Redline R4") && l.includes("the current issue")), { got: reopened }, ["unconfirmed", "superseded"]);

    // ---- 6. Delete R5's object (the second run on P2) from the plan, in Measure, through the app's own Remove button.
    await press(page.getByRole("button", { name: "Project", exact: true }));
    await register.waitFor();
    await openInMeasure(FILE.p2, ids.p2);
    const before = await readDrawn();
    check("p2-still-has-both-runs-and-the-marker-before-deleting", before.runs.length === 2 && before.markers.length === 1, { before });
    await press(page.getByRole("button", { name: `Remove ${L.p2run2}`, exact: true }));
    await poll("return s.job.runs.length === 1", null, "second run removed");
    const afterRun = await readDrawn();
    check("run-2-is-gone-from-the-plan", afterRun.runs.length === 1 && afterRun.runs[0].id === p2.runs[0].id && !afterRun.runs.some((r) => r.id === p2.runs[1].id), { afterRun });
    await shot("08-measure-run-2-removed.png", "P2 in Measure after Run 02 was removed with its Remove button", page.locator(".measure-document-preview").first(), "center");
    await openWorksheet();
    const removedOptionText = (await section("Redline 4").getByLabel("Redline object on the drawing", { exact: true }).evaluate((s) => s.options[s.selectedIndex]?.text ?? null));
    const removed = await calcAndRead();
    run.found.removedResult = removed;
    check("object-removed-select-says-no-longer-on-this-issue", removedOptionText === "An object no longer on this issue", { removedOptionText });
    check("object-removed-r5-sentence-not-linked", removed.issues.includes(expected.objectSentence), { got: removed.issues }, ["removed"]);
    check("object-removed-r5-has-no-link-line", !removed.links.some((l) => l.startsWith("Redline R5")), { got: removed.links }, ["removed"]);
    check("object-removed-r1-stays-linked", removed.links.includes(expected.r1), { got: removed.links });
    check("object-removed-the-three-sentences-only", JSON.stringify(removed.issues) === JSON.stringify([expected.objectSentence, expected.supersededSentence, expected.unconfirmedSentence]), { got: removed.issues }, ["removed", "superseded", "unconfirmed", "superseded-layer1-only"]);
    check("object-removed-count-4-redlines-1-linked", removed.summary === "4 redlines, 1 linked to a current drawing and object.", { got: removed.summary }, ["removed", "superseded", "unconfirmed"]);
    check("object-removed-no-internal-key-or-json", noRawInternals(removed.text), { text: removed.text }, ["superseded-layer1-only"]);
    await shot("09-result-object-removed.png", "Result after Run 02 was deleted from the plan: R5 is said to change an object no longer on the issue and is not linked; 1 of 4 linked", asBuilt(), "start", true);

    await page.reload();
    await settle();
    await openWorksheet();
    const afterReload2 = await calcAndRead();
    const optionAfterReload = await section("Redline 4").getByLabel("Redline object on the drawing", { exact: true }).evaluate((s) => s.options[s.selectedIndex]?.text ?? null);
    check("reload-after-removal-link-and-sentence-kept", optionAfterReload === "An object no longer on this issue" && afterReload2.issues.includes(expected.objectSentence) && afterReload2.summary === "4 redlines, 1 linked to a current drawing and object." && (await section("Redline 4").getByLabel("Redline object on the drawing", { exact: true }).inputValue()) === `run:${p2.runs[1].id}`, { optionAfterReload, got: afterReload2 }, ["removed", "superseded", "unconfirmed"]);
    const stored2 = await storedRedlines();
    check("stored-draft-still-points-at-the-deleted-run", stored2.find((r) => r.id === "R5")?.object === `run:${p2.runs[1].id}` && stored2.find((r) => r.id === "R1")?.mark === `marker:${p2.markers[0].id}`, { stored2 });
    await shot("10-after-reload-object-removed.png", "After a reload: R5 still points at the deleted run and is still said not to be linked", asBuilt());

    // ---- 7. Delete the marker R1 takes its position from.
    await press(page.getByRole("button", { name: "Project", exact: true }));
    await register.waitFor();
    await openInMeasure(FILE.p2, ids.p2);
    await press(page.getByRole("button", { name: `Remove ${L.mark}`, exact: true }));
    await poll("return (s.job.annotations ?? []).filter((a) => a.kind === 'marker').length === 0", null, "marker removed");
    await openWorksheet();
    const markGone = await calcAndRead();
    run.found.markResult = markGone;
    check("mark-removed-r1-sentence-not-linked", markGone.issues.includes(expected.markSentence), { got: markGone.issues }, ["removed"]);
    check("mark-removed-r1-has-no-link-line", !markGone.links.some((l) => l.startsWith("Redline R1")), { got: markGone.links }, ["removed"]);
    check("mark-removed-count-4-redlines-0-linked", markGone.summary === "4 redlines, 0 linked to a current drawing and object.", { got: markGone.summary }, ["removed", "superseded", "unconfirmed"]);
    await shot("11-result-mark-removed.png", "Result after the marker was deleted: R1 is said to take its position from a mark no longer on the issue; 0 of 4 linked", asBuilt(), "start", true);

    // ---- 8. Self-walk on the same worksheet: a duplicate id, a linked redline with no id, a 2000-character note, a final reload.
    inDuplicateStep = true;
    const r6 = await addRedline(5, "R3", ids.p2, "remove", `run:${p2.runs[0].id}`, null);
    const dup = await calcAndRead();
    inDuplicateStep = false;
    check("duplicate-id-logs-only-a-duplicate-key-warning", (run.found.duplicateStepConsoleErrors ?? []).every((m) => /two children with the same key/.test(m)), { messages: run.found.duplicateStepConsoleErrors ?? [] });
    check("duplicate-redline-id-is-reported", dup.issues.includes(expected.duplicateSentence), { got: dup.issues });
    check("duplicate-redline-id-is-not-counted-twice", dup.summary === "4 redlines, 0 linked to a current drawing and object.", { got: dup.summary }, ["superseded", "unconfirmed", "removed"]);
    await fill(r6.getByLabel("Redline", { exact: true }), "");
    await calculate();
    const noIdBox = form.locator('[data-construction-error="true"]');
    await noIdBox.waitFor();
    const noIdMessage = flat(await noIdBox.innerText());
    check("linked-redline-with-no-id-is-refused-in-words", noIdMessage === "Redline 5 id: enter the identifier.", { noIdMessage });
    await shot("13-linked-redline-with-no-id-refused.png", "A linked redline with no id is refused in words: Redline 5 id: enter the identifier.", noIdBox, "center");
    await fill(r6.getByLabel("Redline", { exact: true }), "R6");
    const longNote = "x".repeat(2000);
    await fill(r6.getByLabel("Redline note (optional)", { exact: true }), longNote);
    await calculate();
    const huge = await calcAndRead();
    check("note-of-2000-characters-is-accepted", huge.issues.includes(expected.objectSentence) && huge.links.includes(`Redline R6 on drawing S-101 revision P2 (${FILE.p2}), the current issue: removes ${L.p2run1}.`) && !huge.issues.includes(expected.duplicateSentence), { got: huge.links }, ["removed"]);
    await page.reload();
    await settle();
    await openWorksheet();
    const noteBack = await section("Redline 5").getByLabel("Redline note (optional)", { exact: true }).inputValue();
    check("reload-2000-character-note-is-kept", noteBack === longNote, { length: noteBack.length });
    const finalR = await calcAndRead();
    check("final-reload-sentences-kept", finalR.issues.includes(expected.markSentence) && finalR.issues.includes(expected.objectSentence) && finalR.issues.includes(expected.supersededSentence) && finalR.issues.includes(expected.unconfirmedSentence), { got: finalR.issues }, ["removed", "superseded", "unconfirmed", "superseded-layer1-only"]);
    await shot("12-final-reload-all-four-sentences.png", "Final reload: the superseded, unconfirmed, object-removed and mark-removed sentences are all still there", asBuilt());
  } catch (error) {
    try { await (context.pages()[0]?.screenshot({ path: join(runDir, "FAILURE.png") })); } catch { /* the page may be gone */ }
    throw error;
  } finally {
    await context.close();
    try { rmSync(profile, { recursive: true, force: true }); } catch { /* the profile is a throwaway */ }
  }
}

function applyBreak(area) {
  const originals = new Map(), edited = new Map();
  for (const edit of BREAKS[area].edits) {
    const path = join(repoRoot, edit.file);
    if (!originals.has(path)) { originals.set(path, readFileSync(path)); edited.set(path, originals.get(path).toString("utf8")); }
    const parts = edited.get(path).split(edit.from);
    assert.equal(parts.length, 2, `break text must match exactly once in ${edit.file}: ${edit.from}`);
    edited.set(path, parts.join(edit.to));
  }
  const restore = () => { for (const [path, bytes] of originals) writeFileSync(path, bytes); };
  try { for (const [path, text] of edited) writeFileSync(path, text); } catch (error) { restore(); throw error; }
  return restore;
}

async function main() {
  const evidenceBase = (label) => ({
    schema: "xray.field.f08-redline-cases/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version, label,
    source: { commit: git(["rev-parse", "HEAD"]), changes: git(["status", "--porcelain", "--", "src"]) },
    harness: { file: "proof/growth/2026-11-04-f08-redlines/browser/f08-redline-cases.mjs", sha256: sha(readFileSync(import.meta.filename)) },
    fixture: "Three synthetic SVG issues written by this script (S-101 P1, S-101 P2, S-102 A: a scale bar and a room outline each), imported through the app's own import function; no customer plan.",
    input: "Playwright page.mouse (trusted pointer events) on the drawing for the scale, runs and marker; locator clicks, typing and native select choice for the forms; the app's own Remove button (and its confirmation) to delete drawn items; installed Chrome, headless, a fresh on-disk profile per run.",
    runs: [], browserErrors: [],
  });
  const finish = (evidence, outFile, verdict, extra = {}) => {
    evidence.completedAt = new Date().toISOString();
    evidence.result = verdict;
    Object.assign(evidence, extra);
    writeFileSync(join(browserDir, outFile), `${JSON.stringify(evidence, null, 2)}\n`);
  };
  if (redAreas.length === 0) {
    const evidence = evidenceBase("green");
    let failure = null;
    try {
      assert.equal(evidence.source.changes, "", "green runs need an unchanged src");
      for (const spec of RUNS) await runOne(spec, evidence, null);
    } catch (error) { failure = error; }
    const failing = evidence.runs.flatMap((r) => r.checks.filter((c) => !c.pass).map((c) => `${r.name}: ${c.id}`));
    const verdict = failure || failing.length || evidence.browserErrors.length ? "FAIL" : "PASS";
    finish(evidence, `f08-redline-cases${tag ? `-${tag}` : ""}.json`, verdict, { failure: failure ? String(failure.stack ?? failure).split("\n").slice(0, 8).join("\n") : undefined, failing });
    console.log(`${verdict}: ${evidence.runs.map((r) => `${r.name} ${r.checks.filter((c) => c.pass).length}/${r.checks.length} checks, ${r.screenshots.length} captures`).join("; ")}; browser errors ${evidence.browserErrors.length}${failing.length ? `\nfailing: ${failing.join(", ")}` : ""}${failure ? `\n${failure.stack}` : ""}`);
    process.exit(verdict === "PASS" ? 0 : 1);
  }
  let allOk = true;
  for (const area of redAreas) {
    const evidence = evidenceBase(`expect-red:${area}`);
    const files = [...new Set(BREAKS[area].edits.map((e) => e.file))];
    const served = (file) => `/${file}`;
    const baselineHash = new Map();
    for (const file of files) baselineHash.set(file, await servedHash(served(file)));
    let restore = null, failure = null, diff = null;
    try {
      assert.equal(evidence.source.changes, "", "a red run starts from an unchanged src");
      restore = applyBreak(area);
      process.on("exit", () => { try { restore?.(); } catch { /* best effort */ } });
      for (const file of files) await waitServed(served(file), (h) => h !== baselineHash.get(file), "broken module");
      diff = git(["diff", "--", "src"]);
      evidence.break = { area, note: BREAKS[area].note, edits: BREAKS[area].edits.map((e) => ({ file: e.file, from: e.from, to: e.to })), gitStatus: git(["status", "--porcelain", "--", "src"]), diff };
      for (const spec of RUNS) await runOne(spec, evidence, area);
    } catch (error) { failure = error; }
    finally { restore?.(); }
    let restored = true;
    try { for (const file of files) await waitServed(served(file), (h) => h === baselineHash.get(file), "restored module"); } catch { restored = false; }
    const hashes = Object.fromEntries(files.map((file) => [file, { working: git(["hash-object", file]), head: git(["rev-parse", `HEAD:${file}`]) }]));
    evidence.restore = { gitDiffSrcBytes: (git(["diff", "--", "src"]) ?? "x").length, gitStatusSrc: git(["status", "--porcelain", "--", "src"]), hashes, servedModuleIsOriginalAgain: restored };
    const restoredOk = evidence.restore.gitDiffSrcBytes === 0 && evidence.restore.gitStatusSrc === "" && Object.values(hashes).every((h) => h.working === h.head) && restored;
    const perRun = evidence.runs.map((r) => {
      const expectedFail = r.checks.filter((c) => c.tags.includes(area)).map((c) => c.id).sort();
      const actualFail = r.checks.filter((c) => !c.pass).map((c) => c.id).sort();
      return { name: r.name, passed: r.checks.filter((c) => c.pass).length, total: r.checks.length, expectedFail, actualFail, exact: JSON.stringify(expectedFail) === JSON.stringify(actualFail) && expectedFail.length > 0 };
    });
    evidence.expectation = perRun;
    const ok = !failure && restoredOk && perRun.length === RUNS.length && perRun.every((r) => r.exact) && evidence.browserErrors.length === 0;
    allOk = allOk && ok;
    finish(evidence, `f08-redline-cases-red-${area}${tag ? `-${tag}` : ""}.json`, ok ? "RED-AS-EXPECTED" : "RED-UNEXPECTED", { failure: failure ? String(failure.stack ?? failure).split("\n").slice(0, 8).join("\n") : undefined });
    console.log(`${ok ? "RED-AS-EXPECTED" : "RED-UNEXPECTED"} [${area}]: ${perRun.map((r) => `${r.name} ${r.passed}/${r.total} pass, failing ${r.actualFail.length} (expected ${r.expectedFail.length}, exact ${r.exact})`).join("; ")}; restored ${restoredOk}; browser errors ${evidence.browserErrors.length}${failure ? `\n${failure.stack}` : ""}`);
    if (!ok) for (const r of perRun) if (!r.exact) console.log(`  ${r.name}: expected-only ${r.expectedFail.filter((x) => !r.actualFail.includes(x)).join(", ") || "-"}; unexpected ${r.actualFail.filter((x) => !r.expectedFail.includes(x)).join(", ") || "-"}`);
  }
  process.exit(allOk ? 0 : 1);
}
await main();
