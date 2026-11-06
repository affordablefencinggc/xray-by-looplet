// F-03 (submittals): review route, due date, overdue and a multi-step resubmission history persist.
// Real headless Chrome, desktop 1280x800 and tablet 834x1112, real clicks, typing and native select choice, the real download.
//
//   node f03-route-due-history.mjs <base url> [--expect-red] [--viewport=desktop|tablet] [--tag=name]
//
// Journey, per viewport:
//   A (the sender): the construction worksheet gets one submittal SUB-1 with a two-reviewer route (Architect, Engineer) and a review
//   due date (2026-10-17), three submissions (revision 0, 1, 2, each with its own typed fingerprint) and four reviews, with a failed
//   review between each pair of submissions (revision 0: revise and resubmit; revision 1: Engineer rejects). As of 2026-10-20 the
//   submittal is In review with the Engineer still to review revision 2, so it is 3 days overdue. The words the app prints are
//   checked, then the page is reloaded and every field and the result are checked again, then Backups > Save project backup >
//   Download.
//   B (the recipient, a fresh browser context with nothing in it): Backups > Import backup > Review restore impact > Restore, open
//   the workspace; the route, due date, history and result are compared with A's, field by field and as stored; the package is
//   restored a second time (import twice) and compared again.
//   Back in A (after the package was taken): the due date and as-of date are moved across the boundary (same day = not overdue, one
//   day = singular), the due date is cleared (optional), the route is changed (a third reviewer; reversed order), the Engineer's
//   approval is added (Approved), then a duplicate submittal id, a due date in 1900 and a 5000-character title, and a final reload.
//
// Checks are soft: a failed check is recorded and the journey carries on, so an expected-red run shows exactly which checks the
// deliberate break fails and which stay green. Checks tagged expectRed are the ones that assert the overdue words.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv.find((a, i) => i >= 2 && !a.startsWith("--")) ?? "http://127.0.0.1:8122/";
const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--viewport=")) ?? "").slice(11);
const tag = (process.argv.find((a) => a.startsWith("--tag=")) ?? "").slice(6);
const VIEWPORTS = [{ name: "desktop-1280x800", width: 1280, height: 800 }, { name: "tablet-834x1112", width: 834, height: 1112 }].filter((v) => !only || v.name.startsWith(only));
const runsRoot = red ? "runs-red" : "runs";
const resultName = `f03-route-due-history${red ? "-red" : ""}${tag ? "-" + tag : ""}${only ? "-" + only : ""}.json`;

const sha = (v) => createHash("sha256").update(v).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const flat = (s) => s.replace(/\s+/g, " ").trim();
const chars = (...codes) => new RegExp("[" + codes.map((c) => String.fromCharCode(c)).join("") + "]", "g");
const clean = (t) => String(t ?? "").replace(chars(0x2013, 0x2014), "-").replace(chars(0xb7), "|").replace(chars(0x2026), "...").replace(chars(0x2018, 0x2019), "'").replace(chars(0x201c, 0x201d), '"').replace(/[^\t\n\r -~]/g, "?");
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const dayNumber = (d) => Math.floor(Date.parse(`${d}T00:00:00Z`) / 86_400_000);

// ---- the synthetic fixture (no real project, plan, address or person)
const fingerprint = (n) => sha(`SYNTHETIC F-03 SUB-1 WINDOW SHOP DRAWINGS REVISION ${n}`);
const FIX = {
  asOf: "2026-10-20",
  submittal: { id: "SUB-1", title: "Window shop drawings", route: "Architect, Engineer", due: "2026-10-17" },
  submissions: [{ rev: "0", on: "2026-10-01" }, { rev: "1", on: "2026-10-08" }, { rev: "2", on: "2026-10-14" }].map((s) => ({ ...s, fp: fingerprint(s.rev) })),
  reviews: [
    { rev: "0", who: "Architect", on: "2026-10-03", outcome: "revise-and-resubmit" },
    { rev: "1", who: "Architect", on: "2026-10-09", outcome: "approved-as-noted" },
    { rev: "1", who: "Engineer", on: "2026-10-10", outcome: "rejected" },
    { rev: "2", who: "Architect", on: "2026-10-15", outcome: "approved" },
  ],
};
const expectedDom = () => ({
  asOf: FIX.asOf,
  submittals: [{ id: "SUB-1", title: FIX.submittal.title, route: FIX.submittal.route, due: FIX.submittal.due }],
  submissions: FIX.submissions.map((s) => ({ submittal: "SUB-1", revision: s.rev, on: s.on, fingerprint: s.fp })),
  reviews: FIX.reviews.map((r) => ({ submittal: "SUB-1", revision: r.rev, who: r.who, on: r.on, outcome: r.outcome })),
});
const overdueSentence = (due, days) => `Submittal SUB-1 had its review due on ${due} and is still in review, ${days} ${days === 1 ? "day" : "days"} overdue.`;
const OVERDUE_3 = overdueSentence(FIX.submittal.due, 3);
const ROW_IN_REVIEW = /SUB-1 3 In review/;

const changes = git(["status", "--porcelain", "--", "src"]) ?? "";
const evidence = {
  schema: "xray.field.f03-route-due-history/v1", mode: red ? "expected-red" : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes, ...(changes ? { diff: git(["diff", "--", "src"]) } : {}) },
  fixture: { asOf: FIX.asOf, submittal: FIX.submittal, submissions: FIX.submissions, reviews: FIX.reviews, note: "synthetic values typed through the screen; fingerprints are SHA-256 of fixed synthetic strings" },
  input: "Playwright locator clicks (trusted mouse events), typing and native select choice; installed Chrome, headless, a fresh browser context per profile; the backup package is a real download.",
  runs: [], browserErrors: [], result: "RUNNING",
};
if (!red) assert.equal(changes, "", "a green run needs an untouched src tree: " + changes);
else assert.notEqual(changes, "", "an expected-red run needs the deliberate break in src");

function makeUi(page, run, vpName) {
  const runDir = join(packageDir, runsRoot, vpName);
  mkdirSync(runDir, { recursive: true });
  const ui = { page, form: null };
  const workbench = page.locator(".industry-workbench");
  ui.settle = () => page.locator('[data-hydration-status="ready"]').first().waitFor({ timeout: 90_000 });
  ui.saved = async () => { await page.locator('[data-draft-industry="construction"][data-draft-save="saved"]').waitFor({ timeout: 30_000 }); await page.waitForTimeout(150); };
  ui.press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
  ui.fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(60); };
  ui.choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await page.waitForTimeout(150); };
  ui.pick = async (locator, value) => { await ui.choose(locator, value); await locator.press("Escape"); };
  ui.shot = async (file, label, target, block = "start") => {
    // An expected-red run keeps only the result captures: the ones that show the overdue words missing.
    if (red && !/^(06|08|14)-/.test(file)) return;
    if (target) { await target.evaluate((e, b) => e.scrollIntoView({ block: b }), block); await page.waitForTimeout(300); }
    const bytes = await page.screenshot({ path: join(runDir, file) }), vp = page.viewportSize();
    const info = pngInfo(bytes);
    assert.equal(info.width, vp.width, "capture width"); assert.equal(info.height, vp.height, "capture height");
    run.screenshots.push({ file: `${runsRoot}/${vpName}/${file}`, label, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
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
  ui.submittalBlock = () => ui.form.locator('[data-construction-section="submittal-register"]');
  ui.submittalText = async () => { await ui.submittalBlock().waitFor({ timeout: 20_000 }); return flat(await ui.submittalBlock().innerText()); };
  ui.issueTexts = async () => (await ui.submittalBlock().locator(":scope > ul > li").allInnerTexts()).map(flat);
  ui.domSnapshot = () => ui.form.evaluate((f) => {
    const reg = [...f.querySelectorAll("fieldset")].find((fs) => (fs.querySelector(":scope > legend")?.textContent ?? "").trim() === "Submittal register");
    const sets = [...reg.querySelectorAll("fieldset")].map((fs) => ({ fs, legend: (fs.querySelector(":scope > legend")?.textContent ?? "").trim() }));
    const inputOf = (root, label) => { const l = [...root.querySelectorAll("label")].find((x) => (x.firstChild?.textContent ?? "") === label); return l?.querySelector("input")?.value ?? null; };
    const rows = (re) => sets.filter((x) => re.test(x.legend)).map((x) => x.fs);
    return {
      asOf: inputOf(reg, "Submittal as-of date"),
      submittals: rows(/^Submittal \d+$/).map((fs) => ({ id: inputOf(fs, "Submittal"), title: inputOf(fs, "Submittal title"), route: inputOf(fs, "Submittal review route"), due: inputOf(fs, "Submittal review due date (optional)") })),
      submissions: rows(/^Submission \d+$/).map((fs) => ({ submittal: inputOf(fs, "Submission submittal"), revision: inputOf(fs, "Submission revision"), on: inputOf(fs, "Submission submitted date"), fingerprint: inputOf(fs, "Submission file fingerprint (SHA-256)") })),
      reviews: rows(/^Review \d+$/).map((fs) => ({ submittal: inputOf(fs, "Review submittal"), revision: inputOf(fs, "Review revision"), who: inputOf(fs, "Reviewer"), on: inputOf(fs, "Review date"), outcome: fs.querySelector('select[aria-label="Review outcome"]')?.value ?? null })),
    };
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
  ui.check = async (id, fn, opts = {}) => {
    try { const detail = await fn(); run.checks.push({ id, pass: true, ...opts, ...(detail ?? {}) }); }
    catch (e) { run.checks.push({ id, pass: false, ...opts, error: clean(String(e?.message ?? e)).slice(0, 700) }); }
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

/** The construction draft form inside a downloaded package: records.industryDrafts is the stored draft library as a JSON string. */
function findConstructionForm(pkg) {
  const raw = pkg?.records?.industryDrafts;
  const library = typeof raw === "string" ? JSON.parse(raw) : raw;
  return library?.drafts?.construction?.form ?? null;
}

async function runViewport(browser, vp) {
  const run = { name: vp.name, viewport: { width: vp.width, height: vp.height }, checks: [], screenshots: [], found: {} };
  evidence.runs.push(run);
  const packagePath = join(packageDir, `.tmp-${vp.name}-package.json`);

  // ================================================================ A: the sender
  const A = await newSession(browser, vp, "A");
  let ui = makeUi(A.page, run, vp.name);
  const { page } = A;
  await ui.settle();
  await ui.openWorksheet();

  // Self-walk, empty: nothing entered, Calculate says so and shows no submittal register.
  await ui.check("empty-worksheet-says-nothing-entered", async () => {
    await ui.calculate();
    await ui.form.locator("[data-construction-result]").waitFor();
    assert.equal(await ui.submittalBlock().count(), 0, "no submittal register section when nothing is entered");
    assert.match(flat(await ui.form.locator("[data-construction-result]").innerText()), /Nothing entered yet/);
  });

  // 1. The submittal with its route and due date, then three submissions and four reviews.
  await ui.fill(ui.form.getByLabel("Submittal as-of date", { exact: true }), FIX.asOf);
  const s1 = await ui.add("Add submittal", "Submittal 1", [["Submittal", FIX.submittal.id], ["Submittal title", FIX.submittal.title], ["Submittal review route", FIX.submittal.route], ["Submittal review due date (optional)", FIX.submittal.due]]);
  for (const [i, s] of FIX.submissions.entries()) await ui.add("Add submission", `Submission ${i + 1}`, [["Submission submittal", "SUB-1"], ["Submission revision", s.rev], ["Submission submitted date", s.on], ["Submission file fingerprint (SHA-256)", s.fp]]);
  for (const [i, r] of FIX.reviews.entries()) {
    const row = await ui.add("Add review", `Review ${i + 1}`, [["Review submittal", "SUB-1"], ["Review revision", r.rev], ["Reviewer", r.who], ["Review date", r.on]]);
    await ui.pick(row.getByLabel("Review outcome", { exact: true }), r.outcome);
  }
  await ui.saved();
  await ui.shot("01-route-and-due-date.png", "Submittal 1 as typed: review route Architect, Engineer and review due date 2026-10-17", s1, "center");
  await ui.shot("02-submissions-1-and-2.png", "Submissions 1 and 2 (revisions 0 and 1), each with its own fingerprint", ui.section("Submission 1"), "start");
  await ui.shot("03-submission-3.png", "Submission 3 (revision 2) with its own fingerprint", ui.section("Submission 3"), "start");
  await ui.shot("04-reviews-1-and-2.png", "Reviews 1 and 2: revision 0 revise and resubmit by the Architect; revision 1 approved as noted by the Architect", ui.section("Review 1"), "start");
  await ui.shot("05-reviews-3-and-4.png", "Reviews 3 and 4: revision 1 rejected by the Engineer; revision 2 approved by the Architect", ui.section("Review 3"), "start");

  await ui.calculate();
  await ui.form.locator("[data-construction-result]").waitFor();
  await ui.saved();
  let text = await ui.submittalText();
  await ui.check("result-in-review-three-submissions", async () => { assert.match(text, ROW_IN_REVIEW, text); assert.ok(text.includes("Where each submittal stands as of 2026-10-20"), text); return { row: "SUB-1 3 In review" }; });
  await ui.check("result-overdue-3-days", async () => { assert.ok(text.includes(OVERDUE_3), text); }, { expectRed: true, words: OVERDUE_3 });
  await ui.check("result-no-issue-but-the-overdue-one-history-is-clean", async () => { const issues = await ui.issueTexts(); const others = issues.filter((i) => i !== OVERDUE_3); assert.deepEqual(others, [], JSON.stringify(issues)); return { issues }; });
  await ui.shot("06-result-overdue.png", "Result as of 2026-10-20: SUB-1, 3 submissions, In review, and the overdue sentence", ui.submittalBlock(), "start");
  const storedA = await ui.stored();
  run.found.projectId = storedA.projectId;
  await ui.check("stored-draft-holds-route-due-history", async () => {
    const f = storedA.form;
    assert.equal(f.submittals[0].reviewRoute, FIX.submittal.route); assert.equal(f.submittals[0].reviewDueOn, FIX.submittal.due);
    assert.deepEqual(f.submissions.map((s) => [s.revisionNumber, s.submittedOn, s.fileSha256]), FIX.submissions.map((s) => [s.rev, s.on, s.fp]));
    assert.deepEqual(f.reviews.map((r) => [r.revisionNumber, r.reviewer, r.reviewedOn, r.outcome]), FIX.reviews.map((r) => [r.rev, r.who, r.on, r.outcome]));
    assert.equal(f.calculated, true);
  });

  // 2. Reload: every field and the result are the same.
  await page.reload();
  await ui.settle();
  await ui.openWorksheet();
  await ui.saved();
  await ui.check("reload-every-field-is-the-same", async () => { assert.deepEqual(await ui.domSnapshot(), expectedDom()); });
  text = await ui.submittalText();
  await ui.check("reload-result-in-review", async () => { assert.match(text, ROW_IN_REVIEW, text); });
  await ui.check("reload-result-overdue-3-days", async () => { assert.ok(text.includes(OVERDUE_3), text); }, { expectRed: true, words: OVERDUE_3 });
  await ui.shot("07-after-reload-form.png", "After a reload: Submittal 1 still holds the route and the due date", ui.section("Submittal 1"), "center");
  await ui.shot("08-after-reload-result.png", "After a reload: the same result and the same overdue sentence", ui.submittalBlock(), "start");
  const storedReload = await ui.stored();
  await ui.check("reload-stored-draft-unchanged", async () => { assert.deepEqual(storedReload.form, storedA.form); });

  // 3. Backups > Save project backup > Download.
  await ui.openBackups();
  const backupName = "F-03 route and history package";
  await page.getByLabel("Backup name", { exact: true }).fill(backupName);
  await page.getByRole("button", { name: "Save project backup" }).click();
  await page.getByText("saved and verified on this device").waitFor({ timeout: 90_000 });
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download" }).first().click()]);
  await download.saveAs(packagePath);
  const packageBytes = readFileSync(packagePath);
  run.found.package = { file: clean(download.suggestedFilename()), bytes: packageBytes.length, sha256: sha(packageBytes) };
  await ui.shot("09-backup-saved-and-downloaded.png", "Backups: the project backup saved, verified and downloaded as a package", page.locator(".backup-item").first(), "center");
  await ui.check("package-file-holds-the-construction-draft", async () => {
    const pkg = JSON.parse(packageBytes.toString("utf8"));
    const form = findConstructionForm(pkg);
    assert.ok(form, "the package holds the construction draft");
    assert.deepEqual(form, storedA.form, "the package's construction draft equals the stored draft");
    assert.equal(form.submittals[0].reviewRoute, FIX.submittal.route); assert.equal(form.submittals[0].reviewDueOn, FIX.submittal.due);
    assert.equal(form.submissions.length, 3); assert.equal(form.reviews.length, 4);
  });
  await ui.press(page.getByRole("button", { name: "Close Project backups", exact: false }).first());
  // The Backups dialog was opened from the Project dialog, which is still open underneath: close it too.
  if (await page.getByRole("button", { name: "Close Project", exact: true }).count()) await ui.press(page.getByRole("button", { name: "Close Project", exact: true }));

  // 4. Variations in A after the package was taken (the package keeps the state above).
  await ui.openWorksheet();
  const asOfInput = ui.form.getByLabel("Submittal as-of date", { exact: true });
  const dueInput = () => ui.section("Submittal 1").getByLabel("Submittal review due date (optional)", { exact: true });
  const routeInput = () => ui.section("Submittal 1").getByLabel("Submittal review route", { exact: true });
  const recalc = async () => { await ui.calculate(); await ui.saved(); return ui.submittalText(); };
  await ui.fill(asOfInput, FIX.submittal.due);
  text = await recalc();
  await ui.check("boundary-as-of-equals-due-is-not-overdue", async () => { assert.match(text, ROW_IN_REVIEW, text); assert.ok(!/overdue/.test(text.replace(/The date used for overdue is the as-of date you entered\./, "")), text); });
  await ui.fill(asOfInput, "2026-10-18");
  text = await recalc();
  await ui.check("boundary-one-day-after-due-reads-1-day-singular", async () => { assert.ok(text.includes(overdueSentence(FIX.submittal.due, 1)), text); }, { expectRed: true, words: overdueSentence(FIX.submittal.due, 1) });
  await ui.fill(asOfInput, FIX.asOf);
  await ui.fill(dueInput(), "");
  text = await recalc();
  await ui.check("empty-due-date-is-optional-no-overdue", async () => { assert.match(text, ROW_IN_REVIEW, text); assert.ok(!/had its review due/.test(text), text); });
  await ui.fill(dueInput(), FIX.submittal.due);
  // Route: a third reviewer on the route who has not reviewed keeps it In review even once the Engineer approves revision 2.
  const engineer2 = await ui.add("Add review", "Review 5", [["Review submittal", "SUB-1"], ["Review revision", "2"], ["Reviewer", "Engineer"], ["Review date", "2026-10-16"]]);
  await ui.pick(engineer2.getByLabel("Review outcome", { exact: true }), "approved");
  text = await recalc();
  await ui.check("route-both-reviewers-approved-reads-approved", async () => { assert.match(text, /SUB-1 3 Approved by every reviewer/, text); assert.ok(!/had its review due/.test(text), "an approved submittal is not overdue: " + text); });
  await ui.shot("10-route-both-approved.png", "Engineer approves revision 2: Approved by every reviewer, and the due date no longer matters", ui.submittalBlock(), "start");
  await ui.fill(routeInput(), "Architect, Engineer, Contractor");
  text = await recalc();
  await ui.check("route-third-reviewer-keeps-it-in-review", async () => { assert.match(text, ROW_IN_REVIEW, text); });
  await ui.check("route-third-reviewer-is-overdue-again", async () => { assert.ok(text.includes(OVERDUE_3), text); }, { expectRed: true, words: OVERDUE_3 });
  await ui.fill(routeInput(), "Engineer, Architect");
  text = await recalc();
  await ui.check("route-order-reversed-reports-out-of-order", async () => {
    assert.ok(text.includes("Submittal SUB-1 revision 1: Engineer reviewed out of the route order."), text);
    assert.ok(text.includes("Submittal SUB-1 revision 2: Engineer reviewed out of the route order."), text);
    assert.match(text, /SUB-1 3 Approved by every reviewer/, text);
  });
  await ui.shot("11-route-order-reversed.png", "Route reversed to Engineer, Architect: the reviews are reported out of the route order", ui.submittalBlock(), "start");
  await ui.fill(routeInput(), FIX.submittal.route);
  await ui.press(ui.section("Review 5").getByRole("button", { name: "Remove review 5", exact: true }));
  text = await recalc();
  await ui.check("route-restored-and-review-removed-back-to-overdue-state", async () => { assert.match(text, ROW_IN_REVIEW, text); assert.deepEqual(await ui.domSnapshot(), expectedDom()); });

  // Self-walk, duplicate: a second submittal with the same id is refused in plain words; removing it brings the result back.
  await ui.add("Add submittal", "Submittal 2", [["Submittal", "SUB-1"]]);
  await ui.calculate();
  await ui.check("duplicate-submittal-id-is-refused-in-words", async () => {
    const message = flat(await ui.form.locator("[data-construction-error]").innerText());
    assert.match(message, /Submittal 2: SUB-1 is listed more than once\./, message);
    return { message };
  });
  await ui.press(ui.section("Submittal 2").getByRole("button", { name: "Remove submittal 2", exact: true }));
  text = await recalc();
  await ui.check("duplicate-removed-result-is-back", async () => { assert.equal(await ui.form.locator("[data-construction-error]").count(), 0); assert.match(text, ROW_IN_REVIEW, text); });

  // Self-walk, huge: a due date in 1900 (whole days from the as-of date); a 2000-character title (the field limit) is kept; one
  // character more is refused in words, locks the worksheet and the last saved draft survives a reload.
  const hugeDays = dayNumber(FIX.asOf) - dayNumber("1900-01-01");
  await ui.fill(dueInput(), "1900-01-01");
  const longTitle = "Window shop drawings " + "x".repeat(1979);
  await ui.fill(ui.section("Submittal 1").getByLabel("Submittal title", { exact: true }), longTitle);
  text = await recalc();
  await ui.check("huge-due-date-in-1900-counts-whole-days", async () => { assert.ok(text.includes(overdueSentence("1900-01-01", hugeDays)), `expected ${hugeDays} days: ` + text.slice(0, 600)); return { hugeDays }; }, { expectRed: true, words: overdueSentence("1900-01-01", hugeDays) });
  await ui.check("huge-title-of-2000-characters-is-kept", async () => { assert.equal(longTitle.length, 2000); assert.equal((await ui.domSnapshot()).submittals[0].title.length, 2000); assert.equal((await ui.stored()).form.submittals[0].title.length, 2000); });
  await ui.fill(ui.section("Submittal 1").getByLabel("Submittal title", { exact: true }), longTitle + "x");
  await page.waitForTimeout(600);
  const hostAlert = page.locator('[data-draft-industry="construction"] > .industry-error[role="alert"]');
  await ui.check("huge-title-of-2001-characters-is-refused-and-the-worksheet-locks", async () => {
    await hostAlert.waitFor({ timeout: 10_000 });
    const message = clean(flat(await hostAlert.first().innerText()));
    assert.match(message, /2000/, message);
    assert.equal(await page.locator('[data-draft-industry="construction"]').getAttribute("data-draft-save"), "error");
    assert.equal(await ui.form.getByRole("button", { name: "Calculate construction draft", exact: true }).isDisabled(), true);
    run.found.hugeRefusal = message.slice(0, 700);
    return { message: message.slice(0, 400) };
  });
  await ui.shot("12-huge-title-refused.png", "A 2001-character title: the draft is refused, the worksheet is locked and the message says what went wrong", hostAlert.first(), "start");
  await page.reload();
  await ui.settle();
  await ui.openWorksheet();
  await ui.saved();
  text = await ui.submittalText();
  await ui.check("final-reload-last-good-draft-persists", async () => {
    const snap = await ui.domSnapshot();
    assert.equal(snap.submittals[0].title, longTitle, "the 2000-character title, not the refused 2001"); assert.equal(snap.submittals[0].due, "1900-01-01");
    assert.equal(snap.submissions.length, 3); assert.equal(snap.reviews.length, 4);
    assert.equal(snap.submittals[0].route, FIX.submittal.route);
  });
  await ui.check("final-reload-huge-overdue-words", async () => { assert.ok(text.includes(overdueSentence("1900-01-01", hugeDays)), text.slice(0, 600)); }, { expectRed: true, words: overdueSentence("1900-01-01", hugeDays) });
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
    await pageB.waitForTimeout(1500);
    await ui.openWorksheet();
    await ui.saved();
  };
  const compareWithA = async (label, formFile, resultFile) => {
    const storedB = await ui.stored();
    await ui.check(`${label}-same-project-id`, async () => { assert.equal(storedB.projectId, storedA.projectId); });
    await ui.check(`${label}-stored-draft-equals-the-senders`, async () => { assert.deepEqual(storedB.form, storedA.form); });
    await ui.check(`${label}-every-field-is-the-same`, async () => { assert.deepEqual(await ui.domSnapshot(), expectedDom()); });
    const t = await ui.submittalText();
    await ui.check(`${label}-result-in-review-three-submissions`, async () => { assert.match(t, ROW_IN_REVIEW, t); });
    await ui.check(`${label}-result-overdue-3-days`, async () => { assert.ok(t.includes(OVERDUE_3), t); }, { expectRed: true, words: OVERDUE_3 });
    if (formFile) await ui.shot(formFile, `${label}: Submittal 1 holds the route and due date`, ui.section("Submittal 1"), "center");
    await ui.shot(resultFile, `${label}: the result and the overdue sentence`, ui.submittalBlock(), "start");
  };

  let { restore, contents } = await restoreFromPackage("first");
  await ui.check("package-review-names-industry-drafts", async () => { assert.ok(contents.includes("Industry drafts"), JSON.stringify(contents)); return { contents }; });
  await restore.click();
  await afterRestore();
  await compareWithA("restore-1", "13-restored-form.png", "14-restored-result.png");

  // Self-walk, import twice: the same package restored again leaves the same project, not a doubled history.
  ({ restore } = await restoreFromPackage("second"));
  await restore.click();
  await afterRestore();
  await compareWithA("restore-2", null, "15-restored-again-result.png");
  await ui.check("import-twice-no-doubled-history", async () => {
    const snap = await ui.domSnapshot();
    assert.equal(snap.submittals.length, 1); assert.equal(snap.submissions.length, 3); assert.equal(snap.reviews.length, 4);
    assert.equal(await ui.section("Submission 4").count(), 0);
  });
  await ui.check("recipient-library-keeps-own-project", async () => {
    const kept = await pageB.evaluate((own) => (localStorage.getItem("xray:projects:v1") ?? "").includes(own), bOwn);
    assert.equal(kept, true);
  });
  await B.context.close();
}

let browser = null, failure = null;
try {
  browser = await chromium.launch({ headless: true, channel: "chrome" });
  evidence.browser = { channel: "chrome", headless: true, version: browser.version() };
  for (const vp of VIEWPORTS) {
    try { await runViewport(browser, vp); }
    catch (error) {
      const run = evidence.runs.find((r) => r.name === vp.name);
      const detail = clean(String(error?.stack ?? error)).split("\n").slice(0, 14).join(" | ");
      try { await livePage?.screenshot({ path: join(packageDir, `.fatal-${vp.name}.png`) }); } catch { /* the page may be gone */ }
      if (run) run.fatal = detail; else evidence.runs.push({ name: vp.name, fatal: detail });
    }
  }
} catch (error) { failure = error; }
finally { if (browser) await browser.close(); }

// ---- the verdict
const failedChecks = evidence.runs.flatMap((r) => (r.checks ?? []).filter((c) => !c.pass).map((c) => ({ run: r.name, id: c.id, expectRed: !!c.expectRed, error: c.error })));
const fatal = evidence.runs.filter((r) => r.fatal).map((r) => ({ run: r.name, fatal: r.fatal }));
evidence.summary = {
  checksPerRun: Object.fromEntries(evidence.runs.map((r) => [r.name, { total: (r.checks ?? []).length, passed: (r.checks ?? []).filter((c) => c.pass).length, failed: (r.checks ?? []).filter((c) => !c.pass).length }])),
  failedChecks, fatal, screenshots: evidence.runs.reduce((n, r) => n + (r.screenshots?.length ?? 0), 0),
};
const unexpected = failedChecks.filter((c) => !c.expectRed);
evidence.completedAt = new Date().toISOString();
if (red) {
  const perRunMatched = VIEWPORTS.map((vp) => failedChecks.some((c) => c.run === vp.name && c.expectRed));
  evidence.redAsExpected = !failure && fatal.length === 0 && unexpected.length === 0 && perRunMatched.every(Boolean);
  evidence.result = evidence.redAsExpected ? "RED-AS-EXPECTED" : "RED-NOT-AS-EXPECTED";
} else {
  evidence.result = !failure && fatal.length === 0 && failedChecks.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL";
}
if (failure) evidence.failure = clean(String(failure.stack ?? failure)).split("\n").slice(0, 6).join(" | ");
evidence.browserErrorCount = evidence.browserErrors.length;
writeFileSync(join(browserDir, resultName), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${evidence.result}: ${Object.entries(evidence.summary.checksPerRun).map(([n, c]) => `${n} ${c.passed}/${c.total} passed`).join("; ")}; ${evidence.summary.screenshots} captures; ${evidence.browserErrors.length} browser errors`);
for (const c of failedChecks) console.log(`  failed [${c.run}] ${c.id}${c.expectRed ? " (expected under the break)" : ""}: ${String(c.error).slice(0, 220)}`);
for (const f of fatal) console.log(`  FATAL [${f.run}]: ${f.fatal.slice(0, 500)}`);
process.exit(red ? (evidence.redAsExpected ? 0 : 1) : evidence.result === "PASS" ? 0 : 1);
