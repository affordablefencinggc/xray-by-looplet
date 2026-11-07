// F-06 Inspection and test plans: "Hold points prevent progression until authorized release." (wk-ph01, 2026-11-07; re-run on the fixed code 2026-11-08)
// 2026-11-08: the two defects this journey found (the early-work sentence without a hold id; a later released hold clearing the block of an earlier
// unreleased one) were fixed in inspectionTestPlan.ts. The two observation checks became ordinary checks that assert the right behaviour, the plan of 500
// steps has a second never-released hold (HB401), and three breaks put the old behaviour back one line at a time. The pre-fix run is under before-fix/.
// One journey on the construction worksheet's Inspection test plan section, typed with real clicks and keys at desktop 1280x800 and tablet 834x1112.
// The 2026-10-29 journeys proved a release resting on an inspection record. This one walks the base rules over a longer plan, with times in three
// time zones, and the stored-data cases. Every expected sentence and summary is computed in this file by a replica of the rule written from the
// register sentence (not the app's function) from the typed inputs. A failed check is recorded and the journey goes on. An --expect-red variant
// puts one one-line break into application source; the checks that must fail are those whose observable the replica says the break changes
// (rule breaks) or those named for it (layer breaks), and exactly those must fail.
//   Plan ITP-7, people who may release a hold: Engineer, Surveyor.
//   S1 surveillance, W0 witness (never done), H1 hold, W2 witness, H3 hold, S4 surveillance.
// Usage: node f06-itp-rules.mjs [baseUrl] [outName] [--expect-red[=variant]] [--predict]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-11-07-f06-itp-rules";
const argv = process.argv.slice(2);
const redFlag = argv.find((a) => a === "--expect-red" || a.startsWith("--expect-red="));
const positional = argv.filter((a) => !a.startsWith("--"));
const baseUrl = positional[0] ?? "http://127.0.0.1:8122/";
const redVariant = redFlag ? (redFlag.includes("=") ? redFlag.split("=")[1] : "unauthorised-release-lifts-hold") : null;
const outName = positional[1] ?? (redVariant ? `expect-red-${redVariant}` : "green");
const runsRoot = `runs-${outName}`;

// ---------------------------------------------------------------- the plan, written out here (inputs, not app outputs)
const PLAN = "ITP-7", RELEASERS = "Engineer, Surveyor";
const S = (id, desc, kind, done = "", by = "", relBy = "", relAt = "") => ({ id, desc, kind, done, by, relBy, relAt });
// Times in three zones: +10:00, Z and -05:00 and +13:00. H1: completed 22:00Z on the 19th, released 23:30Z on the 19th. As text the release (2026-10-19T23:30:00Z)
// sorts BEFORE the completion (2026-10-20T08:00:00+10:00); as moments it is 1.5 hours after.
const STATE1 = [
  S("S1", "Set out", "surveillance", "2026-10-20T07:00:00+10:00", "Foreman"),
  S("W0", "Witness reo not yet done", "witness"),
  S("H1", "Pre-pour hold", "hold", "2026-10-20T08:00:00+10:00", "Foreman", "Engineer", "2026-10-19T23:30:00Z"),
  S("W2", "Witness pour", "witness", "2026-10-20T00:45:00Z", "Foreman"),
  S("H3", "Post-pour hold", "hold", "2026-10-20T11:30:00+10:00", "Foreman", "Surveyor", "2026-10-19T21:00:00-05:00"),     // completed 01:30Z, released 02:00Z on the 20th
  S("S4", "Cure", "surveillance", "2026-10-20T03:00:00Z", "Foreman"),                                                   // after the release
];
const withStep = (state, index, patch) => state.map((s, i) => (i === index ? { ...s, ...patch } : s));
const STATE2 = withStep(STATE1, 4, { relBy: "surveyor" });                                                                // a name in another case
const STATE3 = withStep(STATE1, 4, { relAt: "2026-10-20T12:00:00+13:00" });                                               // 23:00Z on the 19th: before the completion, yet later as text
const STATE4 = withStep(withStep(STATE1, 4, { relAt: "2026-10-20T13:00:00+10:00" }), 5, { done: "2026-10-20T12:30:00+10:00" });   // release 03:00Z, the cure done at 02:30Z
const STATE5 = [...withStep(withStep(STATE1, 4, { relAt: "2026-10-20T13:00:00+10:00" }), 5, { done: "2026-10-20T14:00:00+10:00" }), S("S4", "Cure again", "surveillance", "2026-10-20T15:00:00+10:00", "Foreman")];
const STATE6 = [...STATE5, S("H5", "Final hold", "hold"), S("S6", "Handover", "surveillance", "2026-10-21T09:00:00+10:00", "Foreman")];
// Five hundred steps seeded into the saved draft: odd ones are holds (released by Engineer a minute after), even ones surveillance; holds HB277 and HB401 are never released.
const BULK_N = 500;
const bulkTime = (i, plus = 0) => new Date(Date.UTC(2026, 9, 20, 0, 0, 0) + (i * 3 + plus) * 60_000).toISOString().replace(".000Z", "Z");
const BULK = Array.from({ length: BULK_N }, (_, k) => {
  const i = k + 1, hold = i % 2 === 1;
  return hold ? S(`HB${i}`, `Bulk hold ${i}`, "hold", bulkTime(i), "Foreman", i === 277 || i === 401 ? "" : "Engineer", i === 277 || i === 401 ? "" : bulkTime(i, 1)) : S(`SB${i}`, `Bulk step ${i}`, "surveillance", bulkTime(i, 2), "Foreman");
});

// ---------------------------------------------------------------- the replica of the rule (from the register sentence), with one toggle per break
const sentences = {
  duplicate: (i) => `Step ${i.stepId} is listed more than once. Only the first entry is counted.`,
  past: (i) => `Step ${i.stepId} is recorded as done while hold point ${i.hold} before it has not been released.`,
  unauthorised: (i) => `Hold point ${i.stepId} was released by ${i.by}, who is not on the list of people who may release a hold. The hold stays in force.`,
  early: (i) => `Hold point ${i.stepId} is dated as released before it was completed. The hold stays in force.`,
  noCompletion: (i) => `Hold point ${i.stepId} has a release recorded but no completion time. The hold stays in force.`,
  beforeRelease: (i) => `Step ${i.stepId} was completed before hold point ${i.hold} was released.`,
};
function replica(steps, t = {}) {
  const allowed = new Set(t.allowedWhole ? [RELEASERS] : RELEASERS.split(",").map((n) => n.trim()));
  const at = (x) => (t.text ? x : Date.parse(x));
  const issues = [], seen = new Set();
  // open: the first hold that is not effectively released (its release is on the hold itself, so no later step lifts it); rel/relAt: the most recent hold whose release counted.
  let open = null, rel = null, relAt = null, count = 0;
  for (const s of steps) {
    if (!t.dupCounted && seen.has(s.id)) { issues.push({ kind: "duplicate", stepId: s.id }); continue; }
    seen.add(s.id); count += 1;
    const released = s.relBy !== "" || s.relAt !== "";
    if (!t.noPast && s.done && open !== null) issues.push({ kind: "past", stepId: s.id, hold: open });
    else if (s.done && rel !== null && at(s.done) < at(relAt)) issues.push({ kind: "beforeRelease", stepId: s.id, hold: t.noHoldId ? "" : rel });
    const holdLike = t.witnessBlocks ? s.kind !== "surveillance" : s.kind === "hold";
    if (holdLike) {
      const ok = released && !!s.done && (t.noAuth || allowed.has(s.relBy)) && (t.noOrder || at(s.relAt) >= at(s.done));
      if (released && !allowed.has(s.relBy)) issues.push({ kind: "unauthorised", stepId: s.id, by: s.relBy });
      if (released && !s.done) issues.push({ kind: "noCompletion", stepId: s.id });
      if (released && s.done && at(s.relAt) < at(s.done)) issues.push({ kind: "early", stepId: s.id });
      if (ok) { rel = s.id; relAt = s.relAt; if (t.laterReleaseClears) open = null; } else if (open === null || t.laterUnreleasedTakesOver) open = s.id;
    }
  }
  const holds = steps.filter((s) => s.kind === "hold").length;
  const blocked = t.blockedNull ? null : open;
  return {
    summary: `${count} steps, ${holds} hold ${holds === 1 ? "point" : "points"}. ${blocked === null ? "No hold point is blocking later work." : `Work after hold point ${blocked} is blocked until it is completed and released.`}`,
    lines: issues.map((i) => sentences[i.kind](i)).sort(),
  };
}
const observe = (steps, t) => { const r = replica(steps, t); return r.summary + "|" + r.lines.join("|"); };
// Which checks look at which state, and what a rule break does to what they see.
const STATE_CHECKS = {
  "state1-clean-plan-release-times-compared-as-moments": STATE1,
  "state2-release-by-a-name-in-another-case-keeps-the-hold": STATE2,
  "state3-release-before-completion-in-another-zone-keeps-the-hold": STATE3,
  "state4-work-before-the-release-is-reported-and-the-hold-lifts": STATE4,
  "state4-the-early-work-sentence-names-the-hold": STATE4,
  "state5-duplicate-step-counted-once": STATE5,
  "state6-an-unreleased-hold-blocks-later-work": STATE6,
  "after-the-refusals-the-same-result": STATE6,
  "reload-keeps-the-plan-and-the-result": STATE6,
  "five-hundred-step-plan-matches-the-rule": BULK,
  "five-hundred-step-headline-names-the-first-unreleased-hold": BULK,
  "removing-three-steps-changes-the-result": BULK.slice(3),
  "restore-brings-back-the-plan-and-the-result": BULK,
};
const RULE_VARIANTS = {
  "unauthorised-release-lifts-hold": { noAuth: true },
  "early-release-lifts-hold": { noOrder: true },
  "times-compared-as-text": { text: true },
  "work-past-a-hold-not-reported": { noPast: true },
  "blocked-hold-never-named": { blockedNull: true },
  "duplicate-step-counted": { dupCounted: true },
  "witness-blocks-like-a-hold": { witnessBlocks: true },
  "releasers-split-on-semicolon": { allowedWhole: true },
  "later-release-clears-the-block": { laterReleaseClears: true },
  "later-unreleased-hold-takes-over": { laterUnreleasedTakesOver: true },
  "early-work-issue-loses-the-hold": { noHoldId: true },
};
const predictRule = (variant) => Object.entries(STATE_CHECKS).filter(([, steps]) => observe(steps, RULE_VARIANTS[variant]) !== observe(steps)).map(([id]) => id).sort();
// Layer breaks: the result panel stops listing issues; the backup drops the drafts; the saved draft drops every releaser.
const LAYER_PREDICTED = {
  "result-hides-issues": Object.keys(STATE_CHECKS).filter((id) => replica(STATE_CHECKS[id]).lines.length > 0 || id === "state1-clean-plan-release-times-compared-as-moments"),
  "backup-drops-drafts": ["restore-brings-back-the-plan-and-the-result"],
  "draft-save-drops-releasers": ["reload-keeps-the-plan-and-the-result", "restore-brings-back-the-plan-and-the-result"],
};
const predicted = (variant) => (RULE_VARIANTS[variant] ? predictRule(variant) : LAYER_PREDICTED[variant]).slice().sort();

// ---------------------------------------------------------------- one deliberate one-line break per variant
const IT = "src/studio/industries/construction/inspectionTestPlan.ts", CF = "src/studio/industries/construction/constructionForm.ts";
const CR = "src/studio/industries/construction/ConstructionDraftResult.tsx", PB = "src/studio/projectBackupStorage.ts", DS = "src/studio/industries/draftStorage.ts";
const BREAKS = {
  "unauthorised-release-lifts-hold": { layer: "the release rule (inspectionTestPlan.ts)", why: "a release by someone not on the list lifts the hold",
    edits: [{ file: IT, liveFind: "const effective = released && !!step.completedAt && allowed.has(step.release.releasedBy) &&", find: "const effective = released && !!step.completedAt && allowed.has(step.release!.releasedBy) &&", replace: "const effective = released && !!step.completedAt && true &&" }] },
  "early-release-lifts-hold": { layer: "the release order (inspectionTestPlan.ts)", why: "a release dated before the completion lifts the hold",
    edits: [{ file: IT, liveFind: "allowed.has(step.release.releasedBy) && moment(step.release.releasedAt) >= moment(step.completedAt);", find: "allowed.has(step.release!.releasedBy) && moment(step.release!.releasedAt) >= moment(step.completedAt);", replace: "allowed.has(step.release!.releasedBy);" }] },
  "times-compared-as-text": { layer: "the time comparison (inspectionTestPlan.ts)", why: "two times are compared as text, not as moments",
    edits: [{ file: IT, liveFind: "const moment = (value) => Date.parse(value);", find: "const moment = (value: string) => Date.parse(value);", replace: "const moment = (value: string) => value as unknown as number;" }] },
  "work-past-a-hold-not-reported": { layer: "work past a hold (inspectionTestPlan.ts)", why: "a step done while an earlier hold is unreleased is no longer reported",
    edits: [{ file: IT, find: "if (step.completedAt && openHold !== null) {", replace: "if (false) {" }] },
  "blocked-hold-never-named": { layer: "the blocked hold (inspectionTestPlan.ts)", why: "the result never names the hold that blocks later work",
    edits: [{ file: IT, find: "blockedAtHold: openHold,", replace: "blockedAtHold: null," }] },
  "duplicate-step-counted": { layer: "duplicate step ids (inspectionTestPlan.ts)", why: "a step whose id was used before is counted again",
    edits: [{ file: IT, find: "if (seen.has(step.stepId)) {", replace: "if (false) {" }] },
  "witness-blocks-like-a-hold": { layer: "which steps hold (inspectionTestPlan.ts)", why: "a witness step blocks later work like a hold point",
    edits: [{ file: IT, find: 'if (step.kind === "hold") {', replace: 'if (step.kind !== "surveillance") {' }] },
  "later-release-clears-the-block": { layer: "which hold blocks (inspectionTestPlan.ts)", why: "a later released hold clears the block of an earlier unreleased one (the old behaviour)",
    edits: [{ file: IT, find: "releasedHold = step.stepId;", replace: "releasedHold = step.stepId; openHold = null;" }] },
  "later-unreleased-hold-takes-over": { layer: "which hold blocks (inspectionTestPlan.ts)", why: "a later unreleased hold takes over from the first one (the old behaviour)",
    edits: [{ file: IT, find: "} else if (openHold === null) {", replace: "} else {" }] },
  "early-work-issue-loses-the-hold": { layer: "the early-work issue (inspectionTestPlan.ts)", why: "the work-before-release issue carries an empty hold id (the old behaviour)",
    edits: [{ file: IT, find: "holdStepId: releasedHold });", replace: 'holdStepId: "" });' }] },
  "releasers-split-on-semicolon": { layer: "the list of releasers (constructionForm.ts)", why: "the people who may release a hold are split on semicolons, so the typed list is one name",
    edits: [{ file: CF, find: 'const releasers = parsed.itpReleasers.split(",")', replace: 'const releasers = parsed.itpReleasers.split(";")' }] },
  "result-hides-issues": { layer: "the result panel (ConstructionDraftResult.tsx)", why: "the plan's issue list is not drawn",
    edits: [{ file: CR, liveFind: "issueList(result.inspectionTestPlan.issues),", find: "{issueList(result.inspectionTestPlan.issues)}", replace: "{null}" }] },
  "backup-drops-drafts": { layer: "the backup (projectBackupStorage.ts)", why: "a project backup no longer captures the industry drafts",
    edits: [{ file: PB, find: "industryDrafts: localStorage.getItem(industryDraftKey(jobId)),", replace: "industryDrafts: null," }] },
  "draft-save-drops-releasers": { layer: "the saved draft (draftStorage.ts)", why: "the saved worksheet draft stores every releaser blank, so a reload finds no release",
    edits: [{ file: DS, find: "localStorage.setItem(key, JSON.stringify(next));", replace: 'localStorage.setItem(key, JSON.stringify(next, (k, v) => k === "releasedBy" ? "" : v));' }] },
};
if (process.argv.includes("--predict")) { for (const v of Object.keys(BREAKS)) console.log(v.padEnd(34), predicted(v).join(", ")); process.exit(0); }
if (redVariant && !BREAKS[redVariant]) { console.error(`unknown --expect-red variant ${redVariant}; known: ${Object.keys(BREAKS).join(", ")}`); process.exit(2); }

const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const sha = (v) => createHash("sha256").update(v).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }).trim(); } catch (error) { return `git failed: ${error.message}`; } };
const gitChanges = () => git(["status", "--porcelain", "--untracked-files=all", "--", ".", `:(exclude)${packageRel}`]);
const flat = (s) => s.replace(/\s+/g, " ").trim();
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const evidence = {
  schema: "xray.f06.itp-rules/v1", mode: redVariant ? `expect-red:${redVariant}` : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), branch: git(["rev-parse", "--abbrev-ref", "HEAD"]), changes: gitChanges() },
  harness: { file: "browser/f06-itp-rules.mjs", sha256: sha(readFileSync(import.meta.filename)) },
  expected: { state1: replica(STATE1), state2: replica(STATE2), state3: replica(STATE3), state4: replica(STATE4), state5: replica(STATE5), state6: replica(STATE6), bulk: replica(BULK), bulkRemoved3: replica(BULK.slice(3)) },
  input: "Playwright locator clicks (trusted pointer events), typing and native select choice; installed Chrome, headless, a fresh on-disk profile per run.",
  runs: [], browserErrors: [], observations: [],
};
if (redVariant) evidence.break = { variant: redVariant, layer: BREAKS[redVariant].layer, why: BREAKS[redVariant].why, predictedToFail: predicted(redVariant), edits: BREAKS[redVariant].edits.map((e) => ({ file: e.file, find: e.find, replace: e.replace })) };
if (process.argv.includes("--figures")) { console.log(JSON.stringify(evidence.expected, null, 1).slice(0, 4000)); process.exit(0); }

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

async function runOne(spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-f06-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], failure: null };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  try {
    const page = context.pages()[0] ?? await context.newPage();
    page.setDefaultTimeout(90_000);
    page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
    page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
    const verify = async (id, fn) => {
      try { const detail = await fn(); run.checks.push({ id, pass: true, ...(detail ?? {}) }); }
      catch (error) { if (error instanceof assert.AssertionError) run.checks.push({ id, pass: false, message: String(error.message).slice(0, 1500) }); else throw error; }
    };
    const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 90_000 });
    const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
    const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(60); };
    const choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await locator.press("Escape"); await page.waitForTimeout(150); };
    const shot = async (file, label, target, block = "start") => {
      if (target && (await target.count()) > 0) { await target.first().evaluate((e, b) => e.scrollIntoView({ block: b }), block); await page.waitForTimeout(300); }
      const bytes = await page.screenshot({ path: join(runDir, file) });
      run.screenshots.push({ file: `${runsRoot}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
    };
    const workbench = page.locator(".industry-workbench");
    const form = workbench.locator("form[data-construction-worksheet]");
    const openWorksheet = async () => {
      await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
      await workbench.waitFor({ timeout: 30_000 });
      if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) await press(workbench.locator("> summary"));
      await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("construction");
      await page.keyboard.press("Escape");
      await form.waitFor();
    };
    const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
    const SHEET = '[data-construction-section="inspection-test-plan"]';
    const read = () => page.evaluate(() => {
      const f = (s) => s.replace(/\s+/g, " ").trim();
      const root = document.querySelector(".industry-workbench form[data-construction-worksheet]");
      const err = root?.querySelector("[data-construction-error]");
      const sec = root?.querySelector('[data-construction-section="inspection-test-plan"]');
      return { error: err ? f(err.innerText) : "", present: Boolean(sec), summary: sec ? f(sec.querySelector("p").innerText) : "",
        lines: sec ? [...sec.querySelectorAll("ul:not([data-release-records]) > li")].map((li) => f(li.innerText)) : [], noIssues: sec ? f(sec.innerText).includes("No issues reported by this check.") : false };
    });
    const calc = async () => {
      await press(form.getByRole("button", { name: "Calculate construction draft", exact: true }));
      await form.locator("[data-construction-result], [data-construction-error]").first().waitFor();
      await page.waitForTimeout(500);
      return read();
    };
    const ensureCalculated = async () => ((await form.locator("[data-construction-result], [data-construction-error]").count()) === 0 ? calc() : read());
    const addStep = async (i, s) => {
      await press(form.getByRole("button", { name: "Add step", exact: true }));
      const row = section(`Step ${i}`);
      await fill(row.getByLabel("Step", { exact: true }), s.id);
      await fill(row.getByLabel("Step description", { exact: true }), s.desc);
      await choose(row.getByLabel("Step type", { exact: true }), s.kind);
      if (s.done) { await fill(row.getByLabel("Step completed at", { exact: true }), s.done); await fill(row.getByLabel("Step completed by", { exact: true }), s.by); }
      if (s.relBy) await fill(row.getByLabel("Step released by", { exact: true }), s.relBy);
      if (s.relAt) await fill(row.getByLabel("Step released at", { exact: true }), s.relAt);
    };
    const setField = async (i, label, value) => fill(section(`Step ${i}`).getByLabel(label, { exact: true }), value);
    // the plan as the typed state says it: only the fields that differ are retyped
    const retype = async (from, to) => {
      for (const [k, s] of to.entries()) {
        const f = from[k] ?? {};
        for (const [key, label] of [["done", "Step completed at"], ["by", "Step completed by"], ["relBy", "Step released by"], ["relAt", "Step released at"]]) if ((f[key] ?? "") !== s[key]) await setField(k + 1, label, s[key]);
      }
    };
    const storedForm = () => page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("xray.industry-drafts.v1:"));
      if (!key) return null;
      const f = JSON.parse(localStorage.getItem(key)).drafts.construction?.form;
      return f ? { key, steps: f.itpSteps, plan: f.itpPlanId, releasers: f.itpReleasers } : null;
    });
    const waitStored = async (ok, label) => { let last = null; for (let i = 0; i < 40; i += 1) { last = await storedForm(); if (last && ok(last)) return last; await page.waitForTimeout(250); } throw new Error(`timed out waiting for the saved draft: ${label}`); };
    const same = (seen, steps, extra = "") => { const want = replica(steps); assert.equal(seen.error, "", seen.error); assert.equal(seen.summary, want.summary, extra); assert.deepEqual([...seen.lines].sort(), want.lines, extra); if (want.lines.length === 0) assert.equal(seen.noIssues, true, "reads 'No issues reported by this check.'"); };

    await page.goto(baseUrl, { timeout: 90_000 });
    await settle();
    await openWorksheet();

    // ---- 1. Empty: a plan and releasers with no step is refused in words.
    await fill(form.getByLabel("Inspection plan", { exact: true }), PLAN);
    await fill(form.getByLabel("People who may release a hold", { exact: true }), RELEASERS);
    let seen = await calc();
    await verify("empty-plan-refused-in-words", async () => { assert.equal(seen.error, "Inspection test plan: enter at least one step."); assert.equal(seen.present, false, "no result is drawn"); });
    await shot("01-empty-refused.png", "A plan and two releasers with no step: refused in one sentence", form.locator("[data-construction-error]"), "center");

    // ---- 2. State 1: six steps typed, times in three zones, a release that sorts before the completion as text.
    for (const [k, s] of STATE1.entries()) await addStep(k + 1, s);
    seen = await calc();
    await verify("state1-clean-plan-release-times-compared-as-moments", async () => same(seen, STATE1));
    await shot("02-state1-clean.png", "Six steps, two holds, times in +10:00, Z and -05:00: every release is after its completion as a moment, so no hold blocks later work and no issue is reported", page.locator(SHEET), "start");

    // ---- 3. State 2: H3 released by 'surveyor' (the list says Surveyor).
    let cur = STATE1;
    await retype(cur, STATE2); cur = STATE2;
    seen = await calc();
    await verify("state2-release-by-a-name-in-another-case-keeps-the-hold", async () => same(seen, STATE2));
    await shot("03-state2-lowercase-name.png", "H3 released by surveyor (the list says Surveyor): the hold stays, S4 is reported as done past it, work after H3 is blocked", page.locator(SHEET), "start");

    // ---- 4. State 3: released by Surveyor, but 2026-10-20T12:00:00+13:00 is 23:00Z on the 19th, before H3 was completed (01:30Z), although it sorts after it as text.
    await retype(cur, STATE3); cur = STATE3;
    seen = await calc();
    await verify("state3-release-before-completion-in-another-zone-keeps-the-hold", async () => same(seen, STATE3));
    await shot("04-state3-early-release.png", "H3 released at 2026-10-20T12:00:00+13:00: as a moment that is before H3 was completed, so the hold stays in force even though the text sorts later", page.locator(SHEET), "start");

    // ---- 5. State 4: the release is after the completion, but the cure (S4) was done before it.
    await retype(cur, STATE4); cur = STATE4;
    seen = await calc();
    await verify("state4-work-before-the-release-is-reported-and-the-hold-lifts", async () => {
      assert.equal(seen.error, "", seen.error);
      same(seen, STATE4);
      assert.equal(seen.lines.length, 1, seen.lines.join(" | "));
    });
    // Fixed 2026-11-08 (it was an observation before): the sentence names the hold whose release the work preceded. The expected text is a literal here, not the replica.
    await verify("state4-the-early-work-sentence-names-the-hold", async () => {
      assert.equal(seen.lines[0], "Step S4 was completed before hold point H3 was released.", seen.lines[0]);
    });
    await shot("05-state4-work-before-release.png", "H3 released at 13:00+10:00 (03:00Z) after its completion, but S4 was done at 12:30+10:00: the hold no longer blocks, and the sentence names the hold: 'before hold point H3 was released'", page.locator(SHEET), "start");

    // ---- 6. State 5: the cure is done after the release; a second step with the id S4 is typed.
    await retype(cur, STATE5.slice(0, 6)); cur = STATE5.slice(0, 6);
    await addStep(7, STATE5[6]); cur = STATE5;
    seen = await calc();
    await verify("state5-duplicate-step-counted-once", async () => same(seen, STATE5));
    await shot("06-state5-duplicate.png", "A second step with the id S4: listed more than once, only the first is counted (6 steps, not 7)", page.locator(SHEET), "start");

    // ---- 7. State 6: a final hold that was never completed or released, and a handover recorded as done after it.
    await addStep(8, STATE6[7]); await addStep(9, STATE6[8]); cur = STATE6;
    seen = await calc();
    await verify("state6-an-unreleased-hold-blocks-later-work", async () => same(seen, STATE6));
    await shot("07-state6-blocked.png", "H5 is neither completed nor released and S6 was done after it: work after H5 is blocked and S6 is reported as done past it", page.locator(SHEET), "start");

    // ---- 8. Refusals in words, one field at a time; the same result comes back once the field is put right.
    const h5 = section("Step 8"), w2 = section("Step 4");
    const refusal = async (id, what, row, label, bad, good, wording) => {
      await fill(row.getByLabel(label, { exact: true }), bad);
      const refused = await calc();
      await verify(id, async () => { assert.match(refused.error, wording, refused.error); assert.equal(refused.present, false, "no result is drawn"); return { what, error: refused.error.slice(0, 220) }; });
      if (id === "half-typed-release-refused-in-words") await shot("08-half-typed-release.png", "A release with a name and no time: refused in a sentence, nothing is drawn", form.locator("[data-construction-error]"), "center");
      await fill(row.getByLabel(label, { exact: true }), good);
    };
    await refusal("half-typed-release-refused-in-words", "H5 released by Engineer with no time", h5, "Step released by", "Engineer", "", /^Step 8 release time: enter the date and time with its time zone/);
    await refusal("release-on-a-witness-step-refused-in-words", "W2 released by Engineer", w2, "Step released by", "Engineer", "", /^Step 4: only a hold point can be released\. Set the type to hold, or clear the release\./);
    await refusal("time-without-a-zone-refused-in-words", "S1 completed at 2026-10-20T09:30:00", section("Step 1"), "Step completed at", "2026-10-20T09:30:00", STATE1[0].done, /^Step 1 completion time: enter a real date and time with its time zone/);
    seen = await calc();
    await verify("after-the-refusals-the-same-result", async () => same(seen, STATE6));

    // ---- 9. Reload: the plan, the releasers and the result are the same.
    await waitStored((f) => f.steps.length === STATE6.length && f.steps[0].completedAt === STATE1[0].done, "all steps saved");
    await page.reload();
    await settle();
    await openWorksheet();
    const afterReload = await storedForm();
    seen = await ensureCalculated();
    await verify("reload-keeps-the-plan-and-the-result", async () => {
      assert.deepEqual(afterReload.steps.map((s) => [s.stepId, s.kind, s.completedAt, s.releasedBy, s.releasedAt]), STATE6.map((s) => [s.id, s.kind, s.done, s.relBy, s.relAt]));
      assert.equal(afterReload.releasers, RELEASERS);
      same(seen, STATE6);
    });
    await shot("09-after-reload.png", "After a reload: the same plan, releasers and result", page.locator(SHEET), "start");

    // ---- 10. A five-hundred-step plan (seeded into the saved draft: typing five hundred steps would test the keyboard): holds, releases and one hold never released.
    await page.evaluate((steps) => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("xray.industry-drafts.v1:"));
      if (!key) throw new Error("no saved worksheet draft to seed");
      const lib = JSON.parse(localStorage.getItem(key));
      const f = lib.drafts.construction.form;
      f.itpSteps = steps.map((s) => ({ stepId: s.id, description: s.desc, kind: s.kind, completedAt: s.done, completedBy: s.by, releasedBy: s.relBy, releasedAt: s.relAt, releaseRecordEntryId: "" }));
      f.calculated = false;
      localStorage.setItem(key, JSON.stringify(lib));
    }, BULK);
    await page.reload();
    await settle();
    await openWorksheet();
    const t0 = Date.now();
    seen = await calc();
    const took = Date.now() - t0;
    const overflow = await page.evaluate(() => ({ docWidth: document.documentElement.scrollWidth, innerWidth, sectionRight: Math.round(document.querySelector('[data-construction-section="inspection-test-plan"]')?.getBoundingClientRect().right ?? 0) }));
    await verify("five-hundred-step-plan-matches-the-rule", async () => { same(seen, BULK); return { calculateMs: took, lines: seen.lines.length }; });
    // Fixed 2026-11-08 (it was an observation before): the register row says the plan "says work after the first unreleased hold is blocked". HB277 is completed and
    // never released, HB279 after it is released, and HB401 is a second hold that is never released; the headline must still name HB277 and every step done after it is reported against HB277.
    // The expected texts are literals here, not the replica.
    await verify("five-hundred-step-headline-names-the-first-unreleased-hold", async () => {
      for (const id of ["HB277", "HB401"]) { const h = BULK.find((x) => x.id === id); assert.ok(h.done !== "" && h.relBy === "" && h.relAt === "", `the seeded hold ${id} is completed and has no release`); }
      assert.equal(seen.summary, "500 steps, 250 hold points. Work after hold point HB277 is blocked until it is completed and released.", seen.summary);
      for (const line of ["Step HB279 is recorded as done while hold point HB277 before it has not been released.", "Step SB402 is recorded as done while hold point HB277 before it has not been released.", "Step HB401 is recorded as done while hold point HB277 before it has not been released."]) assert.ok(seen.lines.includes(line), line);
      assert.ok(!seen.lines.some((l) => l.includes("hold point HB401 ")), "no sentence names HB401: the first unreleased hold is HB277");
    });
    await verify("five-hundred-step-plan-fits-the-page", async () => { assert.ok(overflow.docWidth <= overflow.innerWidth + 1 && overflow.sectionRight <= overflow.innerWidth + 1, JSON.stringify(overflow)); return overflow; });
    await shot("10-five-hundred-steps.png", "Five hundred steps, holds HB277 and HB401 never released: the headline names the first one, HB277, and every step done after it is reported against it, although later holds were released", page.locator(SHEET), "start");

    // ---- 11. Backup, then restore: the first three steps are removed after the backup; the restore puts them back.
    const openBackups = async () => {
      if (!(await page.locator("button.backup-trigger").first().isVisible().catch(() => false))) await press(page.getByRole("button", { name: "Project", exact: true }).first());
      await press(page.locator("button.backup-trigger").first());
      await page.getByText("Keep a named copy of this project").waitFor();
    };
    await openBackups();
    await page.getByLabel("Backup name", { exact: true }).fill("F-06 plan");
    await page.getByRole("button", { name: "Save project backup" }).click();
    await page.getByText("saved and verified on this device").waitFor({ timeout: 90_000 });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    for (let i = 0; i < 3; i += 1) await press(form.getByRole("button", { name: "Remove step 1", exact: true }));
    seen = await calc();
    await verify("removing-three-steps-changes-the-result", async () => same(seen, BULK.slice(3)));
    await shot("11-three-steps-removed.png", "Three steps removed after the backup (the state the restore must undo)", page.locator(SHEET), "start");
    await openBackups();
    await press(page.locator(".backup-item").first().getByRole("button", { name: "Inspect", exact: true }));
    await press(page.getByRole("button", { name: "Review restore impact" }));
    const restoreButton = page.getByRole("button", { name: "Restore this snapshot and reload" });
    await restoreButton.waitFor({ timeout: 60_000 });
    await restoreButton.click();
    await page.waitForLoadState("domcontentloaded");
    const openWorkspace = page.getByRole("button", { name: "Open workspace" });
    await openWorkspace.waitFor({ timeout: 90_000 });
    await openWorkspace.click();
    await settle();
    await page.waitForTimeout(1500);
    await openWorksheet();
    seen = await ensureCalculated();
    const restored = await storedForm();
    await verify("restore-brings-back-the-plan-and-the-result", async () => {
      assert.ok(restored, "a saved draft exists after the restore");
      assert.equal(restored.steps.length, BULK_N);
      same(seen, BULK);
    });
    await shot("12-after-restore.png", "After restoring the backup: all five hundred steps and the same result", page.locator(SHEET), "start");
  } catch (error) {
    run.failure = String(error.stack ?? error).split("\n").slice(0, 8).join("\n");
  } finally {
    await context.close();
    rmSync(profile, { recursive: true, force: true });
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
  for (const spec of RUNS) await runOne(spec);
} catch (error) {
  setupFailure = error;
} finally {
  restored = restoreAll();
  try { if (redVariant) await waitServed(BREAKS[redVariant].edits, true, "restored"); } catch (error) { setupFailure ??= error; }
  await new Promise((r) => setTimeout(r, 1000));
}
evidence.completedAt = new Date().toISOString();
evidence.source.changesAfterRun = gitChanges();
if (redVariant) evidence.break.restored = restored;
const failedIds = (r) => r.checks.filter((c) => !c.pass).map((c) => c.id);
let result, ok;
if (setupFailure) { result = "FAIL"; evidence.failure = String(setupFailure.stack ?? setupFailure).split("\n").slice(0, 6).join("\n"); ok = false; }
else if (!redVariant) {
  ok = evidence.runs.length === RUNS.length && evidence.runs.every((r) => !r.failure && failedIds(r).length === 0 && r.checks.length >= 17) && evidence.browserErrors.length === 0 && evidence.source.changes === "" && evidence.source.changesAfterRun === "";
  result = ok ? "PASS" : "FAIL";
} else {
  const want = predicted(redVariant);
  evidence.break.perRun = evidence.runs.map((r) => {
    const failed = failedIds(r).sort();
    return { name: r.name, predictedToFail: want, failedChecks: failed, missing: want.filter((id) => !failed.includes(id)), unexpected: failed.filter((id) => !want.includes(id)), passedChecks: r.checks.filter((c) => c.pass).length, totalChecks: r.checks.length, threw: r.failure };
  });
  ok = evidence.runs.length === RUNS.length && evidence.break.perRun.every((p) => !p.threw && p.predictedToFail.length > 0 && p.missing.length === 0 && p.unexpected.length === 0)
    && restored.length > 0 && restored.every((x) => x.identical && x.blob === x.headBlob) && evidence.source.changesAfterRun === "" && git(["diff", "--stat", "--", "src"]) === "";
  result = ok ? "EXPECTED-RED-CONFIRMED" : "EXPECTED-RED-NOT-CONFIRMED";
}
evidence.result = result;
writeFileSync(join(browserDir, `${outName}.json`), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${result} (${evidence.mode}): ${evidence.runs.map((r) => `${r.checks.filter((c) => c.pass).length}/${r.checks.length} checks passed${failedIds(r).length ? `, failed: ${failedIds(r).join(" ")}` : ""}${r.failure ? `, THREW: ${r.failure.split("\n")[0]}` : ""}`).join("; ")}`);
if (redVariant && evidence.break.perRun) console.log(JSON.stringify(evidence.break.perRun.map((p) => ({ name: p.name, missing: p.missing, unexpected: p.unexpected })), null, 0));
process.exit(ok ? 0 : 1);
