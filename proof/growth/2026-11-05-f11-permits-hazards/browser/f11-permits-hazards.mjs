// F-11 Permits and safety observations: "Expired permits and unresolved hazards remain visible." One journey, pinned to the commit it runs on.
// Baselines (unchanged copies, run first on the tip before any source edit): f11-permit-records-baseline.mjs and photo-bytes-baseline.mjs.
// What this adds: before the change the safety result named a permit only when work needed it and counted an open low or medium
// observation without naming it. The change (safetyVisibility.ts, two hook-ins) names every permit past its last day and every open
// observation the older sentences do not already name. This journey reads, with real events at both sizes:
//   an expired permit, a permit valid through the as-of date, a valid permit and an expired one no work needs; an open high, an open
//   medium (no date), an open low (future date), an overdue and a closed observation; a closure with no evidence refused; the as-of date
//   moved forward and back; an unrelated edit and a renewal; a reload, a second tab, a backup then a restore; and the ugly cases
//   (no expiry date, another date format, an impossible date, expired years ago, 200 permits, a field over 2000 characters).
// Every check reads page text or stored state. Checks are soft (a failed one is recorded and the journey goes on). Each check carries tags
// naming what it depends on; an --expect-red variant carries tags too, and the checks that must fail are exactly those sharing a tag.
// Usage: node f11-permits-hazards.mjs [baseUrl] [outName] [--expect-red[=variant]]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-11-05-f11-permits-hazards";
const argv = process.argv.slice(2);
const redFlag = argv.find((a) => a === "--expect-red" || a.startsWith("--expect-red="));
const positional = argv.filter((a) => !a.startsWith("--"));
const baseUrl = positional[0] ?? "http://127.0.0.1:8122/";
const redVariant = redFlag ? (redFlag.includes("=") ? redFlag.split("=")[1] : "expiry-comparison-inverted") : null;
const outName = positional[1] ?? (redVariant ? `expect-red-${redVariant}` : "green");
const runsRoot = `runs-${outName}`;

// One deliberate break per variant. Each find text must occur exactly once; the originals are restored byte for byte.
const SV = "src/studio/industries/construction/safetyVisibility.ts", CF = "src/studio/industries/construction/constructionForm.ts";
const CR = "src/studio/industries/construction/ConstructionDraftResult.tsx", PB = "src/studio/projectBackupStorage.ts", DS = "src/studio/industries/draftStorage.ts";
const BREAKS = {
  "expiry-comparison-inverted": {
    layer: "the expiry comparison (safetyVisibility.ts)", tags: ["expiry-named", "valid-not-named", "list"],
    why: "days expired is computed the wrong way round (valid-to minus as-of): an expired permit is never named and a permit still valid is named as expired",
    edits: [{ file: SV, find: "const daysExpired = dayNumber(input.asOf) - dayNumber(permit.validTo);", replace: "const daysExpired = dayNumber(permit.validTo) - dayNumber(input.asOf);" }],
  },
  "expiry-last-day-off-by-one": {
    layer: "the expiry boundary (safetyVisibility.ts)", tags: ["last-day"],
    why: "a permit counts as expired on its last day (>= 0 instead of > 0), although a permit covers its last day",
    edits: [{ file: SV, find: "if (daysExpired > 0) issues.push", replace: "if (daysExpired >= 0) issues.push" }],
  },
  "open-filter-inverted": {
    layer: "the unresolved filter (safetyVisibility.ts)", tags: ["open-named", "closed-not-open", "list"],
    why: "the open/closed test is inverted: an open observation is skipped and a closed one is named as still open",
    edits: [{ file: SV, find: "if (observation.closure) continue;", replace: "if (!observation.closure) continue;" }],
  },
  "panel-hides-new-marks": {
    layer: "the marking in the panel (ConstructionDraftResult.tsx)", tags: ["new-line", "list"],
    why: "the result panel draws the safety issue list without the two new kinds: they are computed but not shown",
    edits: [{ file: CR, liveFind: "issueList(result.siteSafety.issues)", find: "{issueList(result.siteSafety.issues)}", replace: '{issueList(result.siteSafety.issues.filter((issue) => issue.kind !== "permit-expired" && issue.kind !== "observation-still-open"))}' }],
  },
  "hook-dropped": {
    layer: "the calculation hook (constructionForm.ts); this is the worksheet as it was before the change", tags: ["new-line", "list"],
    why: "the form no longer adds the two new kinds to the safety issues",
    edits: [{ file: CF, find: "issues: [...safetyIssues, ...safetyChecked.issues, ...visibleIssues]", replace: "issues: [...safetyIssues, ...safetyChecked.issues]" }],
  },
  "backup-drops-drafts": {
    layer: "the backup (projectBackupStorage.ts)", tags: ["restore"],
    why: "a project backup no longer captures the industry drafts, so a restore brings back no worksheet",
    edits: [{ file: PB, find: "industryDrafts: localStorage.getItem(industryDraftKey(jobId)),", replace: "industryDrafts: null," }],
  },
  "draft-save-drops-expiry": {
    layer: "the saved draft (draftStorage.ts)", tags: ["persist"],
    why: "the saved worksheet draft stores every permit's valid-to date blank, so a reload, a second tab or a restore finds permits with no expiry",
    edits: [{ file: DS, find: "localStorage.setItem(key, JSON.stringify(next));", replace: 'localStorage.setItem(key, JSON.stringify(next, (k, v) => k === "validTo" ? "" : v));' }],
  },
};
if (redVariant && !BREAKS[redVariant]) { console.error(`unknown --expect-red variant ${redVariant}; known: ${Object.keys(BREAKS).join(", ")}`); process.exit(2); }

const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const sha = (v) => createHash("sha256").update(v).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }).trim(); } catch (error) { return `git failed: ${error.message}`; } };
const gitChanges = () => git(["status", "--porcelain", "--untracked-files=all", "--", ".", `:(exclude)${packageRel}`]);
const flat = (s) => s.replace(/\s+/g, " ").trim();
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const FIELD_LIMIT = 2000; // constructionForm.ts: const text = z.string().max(2000)
const EVIDENCE_NOTE = "synthetic corrective action note, typed fingerprint", EVIDENCE_SHA = sha(EVIDENCE_NOTE);

// The sentences the worksheet is expected to give (the application's own words; the unit suite holds them too).
const DAYS = (n) => `${n} ${n === 1 ? "day" : "days"}`;
const EXPIRED = (id, type, validTo, n) => `Permit ${id} (${type}) was valid to ${validTo} and has expired, ${DAYS(n)} before the as-of date.`;
const L_W2 = "Work W2 needs a hot work permit, but none of that type covers its date.";
const L_O1 = "Observation O1 is high severity and still open.";
const L_O2 = "Observation O2 (medium severity) was raised on 2026-10-19 and is still open, with no corrective action date.";
const L_O3 = "Observation O3 (low severity) was raised on 2026-10-20 and is still open, with its corrective action due on 2026-11-30.";
const OVERDUE = (id, sev, due, n) => `Observation ${id} (${sev} severity) had its corrective action due on ${due} and is still open, ${DAYS(n)} overdue.`;
const BASE_25 = [L_W2, L_O1, OVERDUE("O4", "low", "2026-10-20", 5), EXPIRED("P1", "hot work", "2026-10-22", 3), EXPIRED("P4", "scaffold", "2026-09-30", 25), L_O2, L_O3];
const AT_22 = [L_W2, L_O1, OVERDUE("O4", "low", "2026-10-20", 2), EXPIRED("P4", "scaffold", "2026-09-30", 22), L_O2, L_O3];
const AT_1205 = [L_W2, L_O1, OVERDUE("O3", "low", "2026-11-30", 5), OVERDUE("O4", "low", "2026-10-20", 46), EXPIRED("P1", "hot work", "2026-10-22", 44), EXPIRED("P2", "height", "2026-10-25", 41), EXPIRED("P4", "scaffold", "2026-09-30", 66), L_O2];
const RENEWED = [L_O1, OVERDUE("O4", "low", "2026-10-20", 5), EXPIRED("P4", "scaffold", "2026-09-30", 25), L_O2, L_O3];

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
    const now = sha(readFileSync(entry.abs));
    out.push({ file: entry.file, originalSha256: entry.originalSha256, restoredSha256: now, identical: now === entry.originalSha256 });
  }
  applied.length = 0;
  return out;
}
process.on("exit", () => { if (applied.length > 0) restoreAll(); });
process.on("SIGINT", () => { restoreAll(); process.exit(130); });
process.on("SIGTERM", () => { restoreAll(); process.exit(143); });

const evidence = {
  schema: "xray.f11.permits-hazards/v1", mode: redVariant ? `expect-red:${redVariant}` : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), branch: git(["rev-parse", "--abbrev-ref", "HEAD"]), changes: gitChanges() },
  harness: { file: "browser/f11-permits-hazards.mjs", sha256: sha(readFileSync(import.meta.filename)) },
  fixture: { asOf: "2026-10-25", evidenceNote: EVIDENCE_NOTE, evidenceSha256: EVIDENCE_SHA, fieldLimit: FIELD_LIMIT, note: "all names, dates and permits are synthetic; the 200-permit case is seeded into the saved draft (said in the README), everything else is typed" },
  input: "Playwright locator clicks (trusted pointer events), typing, native select choice, the app's own Backups dialog; installed Chrome, headless, a fresh on-disk profile per run.",
  runs: [], browserErrors: [], observations: [],
};
if (redVariant) evidence.break = { variant: redVariant, layer: BREAKS[redVariant].layer, why: BREAKS[redVariant].why, tags: BREAKS[redVariant].tags, edits: BREAKS[redVariant].edits.map((e) => ({ file: e.file, find: e.find, replace: e.replace })) };

async function runOne(spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-f11-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], failure: null };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  try {
    const page = context.pages()[0] ?? await context.newPage();
    const watch = (pg, label) => {
      pg.setDefaultTimeout(30_000);
      pg.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name} ${label}]: ${m.text()}`); });
      pg.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name} ${label}]: ${e.message}`));
    };
    watch(page, "main");
    // A soft check: an assertion that fails is recorded and the journey goes on; any other failure (a timeout, a missing control) ends the run.
    const verify = async (id, tags, fn) => {
      try { const detail = await fn(); run.checks.push({ id, tags, pass: true, ...(detail ?? {}) }); }
      catch (error) { if (error instanceof assert.AssertionError) run.checks.push({ id, tags, pass: false, message: String(error.message).slice(0, 1500) }); else throw error; }
    };
    const settleOn = (pg) => pg.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 90_000 });
    const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
    const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(60); };
    const choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await page.waitForTimeout(150); };

    const workbenchOn = (pg) => pg.locator(".industry-workbench");
    const formOn = (pg) => workbenchOn(pg).locator("form[data-construction-worksheet]");
    const openWorksheetOn = async (pg) => {
      const click = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await pg.waitForTimeout(200); };
      await click(pg.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
      await workbenchOn(pg).waitFor({ timeout: 30_000 });
      if (!(await workbenchOn(pg).evaluate((el) => el.hasAttribute("open")))) await click(workbenchOn(pg).locator("> summary"));
      await workbenchOn(pg).getByLabel("Industry worksheet", { exact: true }).selectOption("construction");
      await pg.keyboard.press("Escape");
      await formOn(pg).waitFor();
    };
    const form = formOn(page);
    const openWorksheet = () => openWorksheetOn(page);
    const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
    const pick = async (locator, value) => { await choose(locator, value); await locator.press("Escape"); };
    const add = async (button, legend, fields) => {
      await press(form.getByRole("button", { name: button, exact: true }));
      const row = section(legend);
      for (const [label, value] of fields) await fill(row.getByLabel(label, { exact: true }), value);
      return row;
    };
    const addPermit = (n, id, type, holder, from, to, cond = "", ack = "") => add("Add permit", `Permit ${n}`, [["Permit", id], ["Permit type", type], ["Permit holder", holder], ["Permit issued by", "Supervisor"], ["Permit valid from", from], ["Permit valid to", to], ["Permit conditions", cond], ["Permit conditions acknowledged", ack]]);
    const addWork = (n, id, description, date, needs) => add("Add work", `Work ${n}`, [["Work", id], ["Work description", description], ["Work date", date], ["Work permit types needed", needs]]);
    const addObservation = async (n, id, raised, severity, description, due = "", closing = null) => {
      const row = await add("Add observation", `Observation ${n}`, [["Observation", id], ["Observation raised date", raised], ["Observation raised by", "Inspector"], ["Observation description", description], ...(due ? [["Observation corrective action due date (optional)", due]] : [])]);
      await pick(row.getByLabel("Observation severity", { exact: true }), severity);
      if (closing) for (const [label, value] of closing) await fill(row.getByLabel(label, { exact: true }), value);
      return row;
    };

    // What the safety section of the result shows, read from the page (never from the app's state).
    const readOn = (pg) => pg.evaluate(() => {
      const f = (s) => s.replace(/\s+/g, " ").trim();
      const root = document.querySelector(".industry-workbench form[data-construction-worksheet]");
      if (!root) return { error: "", result: false, present: false, summary: "", lines: [], noIssues: false, controls: 0 };
      const err = root.querySelector("[data-construction-error]");
      const sec = root.querySelector('[data-construction-section="site-safety"]');
      return {
        error: err ? f(err.innerText) : "", result: Boolean(root.querySelector("[data-construction-result]")), present: Boolean(sec),
        summary: sec ? f(sec.querySelector("p").innerText) : "",
        lines: sec ? [...sec.querySelectorAll("ul:not([data-safety-records]) > li")].map((li) => f(li.innerText)) : [],
        noIssues: sec ? f(sec.innerText).includes("No issues reported by this check.") : false,
        controls: sec ? sec.querySelectorAll("button, select, input, a, [role=button]").length : 0,
      };
    });
    const read = () => readOn(page);
    const calc = async () => {
      await press(form.getByRole("button", { name: "Calculate construction draft", exact: true }));
      await form.locator("[data-construction-result], [data-construction-error]").first().waitFor();
      await page.waitForTimeout(500);
      return read();
    };
    const ensureCalculated = async () => ((await form.locator("[data-construction-result], [data-construction-error]").count()) === 0 ? calc() : read());
    // A viewport capture of the first target that exists, centred. The page is never scrolled by a captured element alone.
    const shot = async (file, label, candidates, block = "center") => {
      for (const c of candidates) {
        const t = page.locator(c);
        if ((await t.count()) > 0) { await t.first().evaluate((e, b) => e.scrollIntoView({ block: b }), block); break; }
      }
      await page.waitForTimeout(300);
      const bytes = await page.screenshot({ path: join(runDir, file) });
      run.screenshots.push({ file: `${runsRoot}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
    };
    const SAFETY_LIST = ['[data-construction-section="site-safety"] ul:not([data-safety-records])', '[data-construction-section="site-safety"]', "[data-construction-error]"];
    // Whole and uncovered in the visible window: the line's box inside the viewport, and the element at its centre is the line itself.
    const inViewLines = (texts) => page.evaluate((wanted) => {
      const f = (s) => s.replace(/\s+/g, " ").trim();
      return wanted.map((text) => {
        const li = [...document.querySelectorAll('.industry-workbench [data-construction-section="site-safety"] ul:not([data-safety-records]) > li')].find((x) => f(x.innerText) === text);
        if (!li) return { text, found: false };
        const r = li.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { text, found: true, inside: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, uncovered: Boolean(top && li.contains(top)), top: Math.round(r.top), bottom: Math.round(r.bottom), innerHeight };
      });
    }, texts);
    const storedForm = () => page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("xray.industry-drafts.v1:"));
      if (!key) return null;
      const f = JSON.parse(localStorage.getItem(key)).drafts.construction?.form;
      return f ? { key, safetyAsOf: f.safetyAsOf, calculated: f.calculated, safetyPermits: f.safetyPermits, safetyObservations: f.safetyObservations } : null;
    });
    const waitStored = async (ok, label) => { let last = null; for (let i = 0; i < 40; i += 1) { last = await storedForm(); if (last && ok(last)) return last; await page.waitForTimeout(250); } throw new Error(`timed out waiting for the saved draft: ${label}; last: ${JSON.stringify(last)?.slice(0, 300)}`); };
    const same = (actual, expected, what) => assert.deepEqual(actual, expected, what);
    const count = (lines, needle) => lines.filter((l) => l.includes(needle)).length;

    await page.goto(baseUrl, { timeout: 90_000 });
    await settleOn(page);
    await openWorksheet();

    // ---- 1. Empty (self-walk): an as-of date and nothing else is refused in a sentence.
    await fill(form.getByLabel("Site safety as-of date", { exact: true }), "2026-10-25");
    let seen = await calc();
    await verify("empty-worksheet-refused", [], async () => {
      assert.equal(seen.error, "Site safety: enter at least one permit, piece of work or observation.");
      assert.equal(seen.result, false, "no result is drawn");
    });
    await shot("01-empty-refused.png", "Empty: an as-of date and no permit, work or observation is refused in one sentence", SAFETY_LIST);

    // ---- 2. The records: four permits, two pieces of work, five observations.
    await addPermit(1, "P1", "hot work", "Welder A", "2026-10-01", "2026-10-22", "fire watch; extinguisher", "fire watch; extinguisher");
    await addPermit(2, "P2", "height", "Rigger", "2026-10-01", "2026-10-25");
    await addPermit(3, "P3", "confined space", "Crew B", "2026-10-01", "2026-12-31");
    await addPermit(4, "P4", "scaffold", "Crew C", "2026-08-01", "2026-09-30");
    await addWork(1, "W1", "Weld brackets", "2026-10-21", "hot work");
    await addWork(2, "W2", "Weld rails", "2026-10-24", "hot work");
    await addObservation(1, "O1", "2026-10-18", "high", "Loose guard rail");
    await addObservation(2, "O2", "2026-10-19", "medium", "Frayed cable");
    await addObservation(3, "O3", "2026-10-20", "low", "Missing signage", "2026-11-30");
    await addObservation(4, "O4", "2026-10-15", "low", "Trip hazard", "2026-10-20");
    await addObservation(5, "O5", "2026-10-10", "medium", "Spill", "", [["Observation closed date", "2026-10-12"], ["Observation closed by", "Foreman"], ["Observation closing evidence fingerprint (SHA-256)", EVIDENCE_SHA]]);
    seen = await calc();
    await verify("summary-counts-permits-and-hazards", [], async () => same(seen.summary, "As of 2026-10-25: 4 permits, 4 open and 1 closed observations."));
    await verify("expired-permit-named-with-days", ["expiry-named", "new-line"], async () => { same(count(seen.lines, "Permit P1 "), 1); assert.ok(seen.lines.includes(EXPIRED("P1", "hot work", "2026-10-22", 3)), seen.lines.join(" | ")); });
    await verify("expired-permit-no-work-needs-it-named", ["expiry-named", "new-line"], async () => assert.ok(seen.lines.includes(EXPIRED("P4", "scaffold", "2026-09-30", 25)), seen.lines.join(" | ")));
    await verify("permit-valid-through-as-of-date-not-expired", ["valid-not-named", "last-day"], async () => {
      same(count(seen.lines, "Permit P2 "), 0, "P2 is valid to the as-of date itself");
      same(count(seen.lines, "Permit P3 "), 0, "P3 is valid to 2026-12-31");
    });
    await verify("work-after-expiry-reported-work-before-not", [], async () => { same(count(seen.lines, "Work W2 "), 1); same(count(seen.lines, "Work W1 "), 0, "W1 (2026-10-21) was covered by P1"); });
    await verify("open-high-hazard-named-once", [], async () => same(count(seen.lines, "Observation O1 "), 1));
    await verify("open-hazard-with-no-date-named", ["open-named", "new-line"], async () => { same(count(seen.lines, "Observation O2 "), 1); assert.ok(seen.lines.includes(L_O2), seen.lines.join(" | ")); });
    await verify("open-hazard-with-future-date-named", ["open-named", "new-line"], async () => { same(count(seen.lines, "Observation O3 "), 1); assert.ok(seen.lines.includes(L_O3), seen.lines.join(" | ")); });
    await verify("overdue-hazard-named-once", [], async () => { same(count(seen.lines, "Observation O4 "), 1); assert.ok(seen.lines.includes(OVERDUE("O4", "low", "2026-10-20", 5))); });
    await verify("closed-hazard-not-listed-as-open", ["closed-not-open"], async () => same(count(seen.lines, "Observation O5 "), 0));
    await verify("never-reads-as-no-issues", [], async () => assert.equal(seen.noIssues, false));
    await verify("full-list-at-25-october", ["list", "last-day"], async () => same(seen.lines, BASE_25));
    await verify("no-filter-sort-or-hide-control", [], async () => {
      same(seen.controls, 0, "the safety result has no button, select, input or link");
      const names = await form.locator('fieldset:has(> legend:text-is("Permits and safety observations")) button').allInnerTexts();
      assert.ok(names.length > 0 && names.every((n) => /^(Add|Remove) /.test(n.trim())), `only Add and Remove buttons: ${names.join(" | ")}`);
      return { buttons: names.length };
    });
    await shot("02-expired-and-open-in-view.png", "At 2026-10-25: the expired permits, the work they no longer cover and every open observation, named in the safety result", SAFETY_LIST);
    const views = await inViewLines([EXPIRED("P1", "hot work", "2026-10-22", 3), L_O2]);
    await verify("expired-permit-and-open-hazard-in-view", ["expiry-named", "open-named", "new-line"], async () => {
      for (const v of views) { assert.ok(v.found, `not on the page: ${v.text}`); assert.ok(v.inside && v.uncovered, `not whole and uncovered in the window: ${JSON.stringify(v)}`); }
      return { views };
    });

    // ---- 3. An observation closes only with evidence: closing date and name but no fingerprint is refused; with it the observation leaves the list.
    await addObservation(6, "O6", "2026-10-14", "medium", "Open trench", "", [["Observation closed date", "2026-10-24"], ["Observation closed by", "Foreman"]]);
    seen = await calc();
    await verify("closed-without-evidence-refused", [], async () => {
      assert.equal(seen.error, "Observation 6 closing evidence: enter the 64-character lowercase hex SHA-256 of the evidence file. An observation closes only with evidence.");
      assert.equal(seen.result, false, "no result is drawn while the closure is refused");
    });
    await shot("03-closed-without-evidence-refused.png", "O6 given a closing date and name but no evidence: refused in a sentence, nothing is counted closed", SAFETY_LIST);
    await fill(section("Observation 6").getByLabel("Observation closing evidence fingerprint (SHA-256)", { exact: true }), EVIDENCE_SHA);
    seen = await calc();
    await verify("closed-with-evidence-leaves-the-list", ["closed-not-open", "list", "last-day"], async () => {
      same(seen.summary, "As of 2026-10-25: 4 permits, 4 open and 2 closed observations.");
      same(count(seen.lines, "Observation O6 "), 0);
      same(seen.lines, BASE_25);
    });

    // ---- 4. The as-of date moves forward and back; nothing else is retyped.
    const asOf = form.getByLabel("Site safety as-of date", { exact: true });
    await fill(asOf, "2026-10-22");
    seen = await calc();
    await verify("as-of-on-a-permits-last-day-it-is-not-expired", ["last-day", "list"], async () => {
      same(seen.summary, "As of 2026-10-22: 4 permits, 4 open and 2 closed observations.");
      same(count(seen.lines, "Permit P1 "), 0, "P1 is valid through 2026-10-22");
      same(seen.lines, AT_22);
    });
    await fill(asOf, "2026-12-05");
    seen = await calc();
    await verify("as-of-forward-names-the-newly-expired", ["expiry-named", "valid-not-named", "new-line"], async () => {
      for (const id of ["P1", "P2", "P4"]) same(count(seen.lines, `Permit ${id} `), 1, `Permit ${id} is named`);
      same(count(seen.lines, "Permit P3 "), 0, "P3 is valid to 2026-12-31");
      assert.ok(seen.lines.includes(EXPIRED("P2", "height", "2026-10-25", 41)), seen.lines.join(" | "));
    });
    await verify("as-of-forward-hazard-once-and-open-one-still-named", ["open-named", "new-line"], async () => {
      same(count(seen.lines, "Observation O3 "), 1, "O3 is past its date: named once, as overdue");
      assert.ok(seen.lines.includes(OVERDUE("O3", "low", "2026-11-30", 5)));
      assert.ok(seen.lines.includes(L_O2), "O2 (no date) is still named as open");
    });
    await verify("full-list-at-5-december", ["list"], async () => same(seen.lines, AT_1205));
    await shot("04-as-of-forward.png", "As-of date moved to 2026-12-05: P1, P2 and P4 are named as expired, O3 is now overdue, O2 is still open", SAFETY_LIST);
    await fill(asOf, "25/10/2026");
    seen = await calc();
    await verify("as-of-wrong-format-refused", [], async () => { assert.equal(seen.error, "Site safety as-of date: enter the date as YYYY-MM-DD."); assert.equal(seen.result, false); });
    await fill(asOf, "2026-10-25");
    seen = await calc();
    await verify("as-of-back-restores-the-same-list", ["list", "last-day"], async () => same(seen.lines, BASE_25));

    // ---- 5. Later edits: an unrelated edit keeps the marks; renewing a permit removes only its own.
    await fill(section("Permit 1").getByLabel("Permit holder", { exact: true }), "Welder B");
    await fill(section("Observation 2").getByLabel("Observation description", { exact: true }), "Frayed cable on level 2");
    seen = await calc();
    await verify("unrelated-edit-keeps-the-marks", ["list", "last-day"], async () => same(seen.lines, BASE_25));
    await fill(section("Permit 1").getByLabel("Permit valid to", { exact: true }), "2026-12-31");
    seen = await calc();
    await verify("renewing-a-permit-removes-only-its-own-mark", ["list", "last-day"], async () => { same(count(seen.lines, "Permit P1 "), 0); same(seen.lines, RENEWED); });
    await fill(section("Permit 1").getByLabel("Permit valid to", { exact: true }), "2026-10-22");
    seen = await calc();
    await verify("renewal-undone-mark-is-back", ["list", "last-day"], async () => same(seen.lines, BASE_25));

    // ---- 6. The ugly cases that need no reload: no expiry date, other formats, an impossible date, expired years ago.
    const p5 = await addPermit(5, "P5", "scaffold", "Crew D", "2018-01-01", "");
    seen = await calc();
    await verify("permit-without-expiry-refused", [], async () => { assert.equal(seen.error, "Permit 5 valid to: enter the date as YYYY-MM-DD."); assert.equal(seen.result, false); });
    await shot("05-permit-without-expiry-refused.png", "A permit with no expiry date cannot sit in the list unnoticed: it is refused and nothing is calculated", SAFETY_LIST);
    await fill(p5.getByLabel("Permit valid to", { exact: true }), "22/10/2026");
    seen = await calc();
    await verify("permit-expiry-in-another-format-refused", [], async () => assert.equal(seen.error, "Permit 5 valid to: enter the date as YYYY-MM-DD."));
    await fill(p5.getByLabel("Permit valid to", { exact: true }), "2026-02-30");
    seen = await calc();
    await verify("permit-expiry-impossible-date-refused", [], async () => assert.equal(seen.error, "Permit 5 valid to: that is not a real calendar date."));
    await fill(p5.getByLabel("Permit valid to", { exact: true }), "2019-01-01");
    seen = await calc();
    await verify("permit-expired-years-ago-named", ["expiry-named", "new-line"], async () => {
      assert.ok(seen.lines.includes(EXPIRED("P5", "scaffold", "2019-01-01", 2854)), seen.lines.join(" | "));
      same(seen.summary, "As of 2026-10-25: 5 permits, 4 open and 2 closed observations.");
    });
    await shot("06-expired-years-ago.png", "P5 valid to 2019-01-01: named as expired, 2854 days before the as-of date", SAFETY_LIST);
    await press(form.getByRole("button", { name: "Remove permit 5", exact: true }));
    seen = await calc();
    await verify("back-to-the-baseline-after-removing-p5", ["list", "last-day"], async () => same(seen.lines, BASE_25));

    // ---- 7. Reload: the saved draft holds the records, and the same marks come back.
    const before = await waitStored((f) => f.safetyPermits.length === 4 && f.safetyObservations.length === 6 && f.calculated === true, "four permits, six observations, calculated");
    await page.reload();
    await settleOn(page);
    await openWorksheet();
    const stored = await storedForm();
    await verify("stored-draft-holds-the-permits-and-hazards", ["persist"], async () => {
      same(stored.safetyPermits.map((p) => [p.permitId, p.validTo]), [["P1", "2026-10-22"], ["P2", "2026-10-25"], ["P3", "2026-12-31"], ["P4", "2026-09-30"]]);
      same(stored.safetyObservations.map((o) => [o.observationId, o.severity, o.closedOn !== ""]), [["O1", "high", false], ["O2", "medium", false], ["O3", "low", false], ["O4", "low", false], ["O5", "medium", true], ["O6", "medium", true]]);
      return { permitsBeforeReload: before.safetyPermits.length };
    });
    seen = await ensureCalculated();
    await verify("after-reload-same-list", ["list", "last-day", "persist"], async () => same(seen.lines, BASE_25));
    await shot("07-after-reload.png", "After a reload, nothing retyped: the expired permits and the open observations are named again", SAFETY_LIST);

    // ---- 8. A second window on the same project. The app opens it read-only (the first window holds the session): it shows no worksheet,
    // and hides and changes nothing.
    const draftBefore = JSON.stringify(await storedForm());
    const page2 = await context.newPage();
    watch(page2, "second tab");
    await page2.goto(baseUrl, { timeout: 90_000 });
    await page2.getByRole("button", { name: "Take Over Session" }).waitFor();
    const readOnlyText = flat(await page2.evaluate(() => document.body.innerText));
    const draftAfterOpen = JSON.stringify(await storedForm());
    await verify("second-window-opens-read-only-and-changes-nothing", [], async () => {
      assert.ok(readOnlyText.includes("Project is currently open in another window (Read-Only Mode)"), readOnlyText.slice(0, 200));
      assert.equal(await page2.locator("form[data-construction-worksheet]").count(), 0, "no worksheet to edit in the read-only window");
      assert.equal(draftAfterOpen, draftBefore, "the saved draft is exactly as it was");
    });
    // Taking over the session is a handshake between the two windows that did not always complete in earlier runs of this journey (the
    // second window stayed read-only through several attempts), so this journey does not depend on it: the read-only window is checked here,
    // and a second window that reads the same marks is checked at the end, after the first window is closed.
    {
      const bytes = await page2.screenshot({ path: join(runDir, "07b-second-window-read-only.png") });
      run.screenshots.push({ file: `${runsRoot}/${spec.name}/07b-second-window-read-only.png`, label: "A second window on the same project opens read-only: no worksheet, nothing to hide or change", viewport: page2.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
    }
    await page2.close();
    await page.reload();
    await settleOn(page);
    await openWorksheet();
    await ensureCalculated();

    // ---- 9. Backup, then restore: a project backup carries the worksheet, and the marks come back with it.
    const openBackups = async () => {
      if (!(await page.locator("button.backup-trigger").first().isVisible().catch(() => false))) await press(page.getByRole("button", { name: "Project", exact: true }).first());
      await press(page.locator("button.backup-trigger").first());
      await page.getByText("Keep a named copy of this project").waitFor();
    };
    await openBackups();
    await page.getByLabel("Backup name", { exact: true }).fill("F-11 permits and hazards");
    await page.getByRole("button", { name: "Save project backup" }).click();
    await page.getByText("saved and verified on this device").waitFor({ timeout: 90_000 });
    const backupSaved = flat(await page.locator(".backup-item").first().innerText());
    await verify("backup-saved-and-verified", [], async () => assert.match(backupSaved, /F-11 permits and hazards/));
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    // Remove four records (P1, P4, O2, O3): their marks go with them. This is the state the restore must undo.
    await press(form.getByRole("button", { name: "Remove permit 1", exact: true }));
    await press(form.getByRole("button", { name: "Remove permit 3", exact: true }));
    await press(form.getByRole("button", { name: "Remove observation 2", exact: true }));
    await press(form.getByRole("button", { name: "Remove observation 2", exact: true }));
    seen = await calc();
    await verify("removing-a-record-removes-its-mark", ["persist"], async () => {
      assert.equal(seen.result, true, `the reduced worksheet calculates: ${seen.error}`);
      for (const needle of ["Permit P1 ", "Permit P4 ", "Observation O2 ", "Observation O3 "]) same(count(seen.lines, needle), 0, `${needle} is no longer a record`);
      assert.ok(seen.lines.includes(L_O1) && seen.lines.includes(OVERDUE("O4", "low", "2026-10-20", 5)), seen.lines.join(" | "));
    });
    await shot("08-records-removed-before-restore.png", "Four records removed after the backup: P1, P4, O2 and O3 are no longer listed (the state the restore must undo)", SAFETY_LIST);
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
    await settleOn(page);
    await page.waitForTimeout(1500);
    await openWorksheet();
    seen = await ensureCalculated();
    const restored = await storedForm();
    await verify("restore-brings-the-marks-back", ["list", "last-day", "restore", "persist"], async () => same(seen.lines, BASE_25));
    await verify("stored-draft-after-restore", ["restore", "persist"], async () => {
      same(restored.safetyPermits.map((p) => [p.permitId, p.validTo]), [["P1", "2026-10-22"], ["P2", "2026-10-25"], ["P3", "2026-12-31"], ["P4", "2026-09-30"]]);
      same(restored.safetyObservations.length, 6);
    });
    await shot("09-after-restore.png", "After restoring the backup: the removed records and their marks are back", SAFETY_LIST);

    // ---- 10. A text field over 2000 characters (a known unfixed defect of the worksheet host): recorded, not fixed. The as-of date field is
    // used because it is in the worksheet whatever a restore brought back; the host's handling is the same for every text field.
    const asOfBox = form.getByLabel("Site safety as-of date", { exact: true });
    await fill(asOfBox, "2026-10-25");
    const goodDraft = await waitStored((f) => f.safetyAsOf === "2026-10-25", "the as-of date saved as 2026-10-25");
    const longText = "x".repeat(FIELD_LIMIT + 1);
    await fill(asOfBox, longText);
    await page.waitForTimeout(600);
    const hostAlert = page.locator('.industry-draft-host > div.industry-error[role="alert"]');
    const alertShown = (await hostAlert.count()) > 0;
    const alertText = alertShown ? flat(await hostAlert.first().innerText()) : "";
    const lockedField = await asOfBox.isDisabled();
    const calcLocked = await form.getByRole("button", { name: "Calculate construction draft", exact: true }).isDisabled();
    const saveState = await page.locator(".industry-draft-host").getAttribute("data-draft-save");
    const afterLimit = await storedForm();
    await shot("10-over-limit-refused.png", "Known defect: 2001 characters in a text field give a raw validation alert and lock the worksheet until a reload; the saved draft is not changed", ['.industry-draft-host > div.industry-error[role="alert"]', "form[data-construction-worksheet]"]);
    await page.reload();
    await settleOn(page);
    await openWorksheet();
    const unlockedAfterReload = !(await form.getByLabel("Site safety as-of date", { exact: true }).isDisabled());
    seen = await ensureCalculated();
    await verify("over-limit-input-refused-not-saved", [], async () => {
      assert.ok(alertShown, "an alert is shown for an over-limit field");
      assert.match(alertText, /2000/, `the alert names the limit: ${alertText.slice(0, 200)}`);
      assert.ok(lockedField && calcLocked && saveState === "error", `locked until reload: field ${lockedField}, calculate ${calcLocked}, save state ${saveState}`);
      assert.equal(afterLimit.safetyAsOf, goodDraft.safetyAsOf, "the saved draft is the last good one, not the over-limit text");
      assert.ok(unlockedAfterReload, "after a reload the worksheet is usable again");
      evidence.observations.push({ run: spec.name, defect: "a text field over 2000 characters", alertText: alertText.slice(0, 400), fieldLockedUntilReload: lockedField, calculateDisabled: calcLocked, draftSaveState: saveState, savedAsOf: afterLimit.safetyAsOf });
      return { alertText: alertText.slice(0, 200) };
    });
    await verify("after-the-defect-and-its-reload-same-list", ["list", "last-day", "restore", "persist"], async () => same(seen.lines, BASE_25));

    // ---- 11. 200 permits, all expired, seeded into the saved draft (typing 200 permits would test the keyboard, not the list). What is
    // expected is relative to what was on screen just before: the 200 add exactly 200 lines and change nothing else.
    const beforeSeed = seen;
    const storedBeforeSeed = await storedForm();
    await fill(form.getByLabel("Site safety as-of date", { exact: true }), "2026-10-25");
    await waitStored((f) => f.safetyAsOf === "2026-10-25", "the as-of date saved");
    await page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("xray.industry-drafts.v1:"));
      const lib = JSON.parse(localStorage.getItem(key));
      const form = lib.drafts.construction.form;
      for (let i = 1; i <= 200; i += 1) form.safetyPermits.push({ permitId: `Q${String(i).padStart(3, "0")}`, permitType: "temporary works", holder: "Crew Q", validFrom: "2026-01-01", validTo: "2026-09-30", conditions: "", acknowledgedConditions: "", issuedBy: "Supervisor", permitEntryId: "" });
      form.calculated = false;
      localStorage.setItem(key, JSON.stringify(lib));
    });
    await page.reload();
    await settleOn(page);
    await openWorksheet();
    const t0 = Date.now();
    seen = await calc();
    const took = Date.now() - t0;
    const overflow = await page.evaluate(() => ({ docWidth: document.documentElement.scrollWidth, innerWidth, sectionRight: Math.round((document.querySelector('[data-construction-section="site-safety"]') ?? document.querySelector("form[data-construction-worksheet]")).getBoundingClientRect().right) }));
    const stored200 = await storedForm();
    const permitsBefore = Number(/: (\d+) permits?,/.exec(beforeSeed.summary)?.[1] ?? 0);
    await verify("two-hundred-permits-all-named", ["expiry-named", "new-line", "persist"], async () => {
      const q = seen.lines.filter((l) => l.startsWith("Permit Q"));
      same(q.length, 200, "every one of the 200 expired permits is named");
      assert.ok(q.every((l) => /has expired, 25 days before the as-of date\.$/.test(l)), q.slice(0, 2).join(" | "));
      assert.ok(seen.summary.startsWith(`As of 2026-10-25: ${permitsBefore + 200} permits,`), `the summary counts them: ${seen.summary}`);
      same(seen.lines.filter((l) => !l.startsWith("Permit Q")), beforeSeed.lines, "the other lines are exactly what they were");
      return { calculateMs: took, lines: seen.lines.length };
    });
    await verify("two-hundred-permits-stored-and-fit-the-page", [], async () => {
      same(stored200.safetyPermits.length, storedBeforeSeed.safetyPermits.length + 200);
      assert.ok(overflow.docWidth <= overflow.innerWidth + 1 && overflow.sectionRight <= overflow.innerWidth + 1, `no sideways overflow: ${JSON.stringify(overflow)}`);
      return overflow;
    });
    await shot("11-two-hundred-permits.png", "200 more expired permits: each is named (the list is long, the page does not overflow sideways)", ['[data-construction-section="site-safety"]'], "start");

    // ---- 12. Another window: the first window is closed and a new window of the same project reads the same saved draft and names the same marks.
    const finalLines = seen.lines, finalSummary = seen.summary;
    await page.close();
    const pageB = await context.newPage();
    watch(pageB, "new window");
    await pageB.goto(baseUrl, { timeout: 90_000 });
    // The window that just closed may still look like the holder for a moment; if so, that is recorded and the new window takes over.
    const arrival = await Promise.race([
      settleOn(pageB).then(() => "ready", () => "timeout"),
      pageB.getByRole("button", { name: "Take Over Session" }).waitFor({ timeout: 90_000 }).then(() => "blocked", () => "timeout"),
    ]);
    if (arrival === "blocked") {
      evidence.observations.push({ run: spec.name, note: "the new window opened read-only because the closed window still looked like the holder; it took over" });
      await pageB.getByRole("button", { name: "Take Over Session" }).click();
    }
    await settleOn(pageB);
    await openWorksheetOn(pageB);
    if ((await formOn(pageB).locator("[data-construction-result], [data-construction-error]").count()) === 0) { await formOn(pageB).getByRole("button", { name: "Calculate construction draft", exact: true }).click(); await formOn(pageB).locator("[data-construction-result], [data-construction-error]").first().waitFor(); }
    await pageB.waitForTimeout(800);
    const other = await readOn(pageB);
    await formOn(pageB).locator('[data-construction-section="site-safety"], [data-construction-error]').first().evaluate((e) => e.scrollIntoView({ block: "start" })).catch(() => {});
    await pageB.waitForTimeout(300);
    {
      const bytes = await pageB.screenshot({ path: join(runDir, "12-new-window-same-marks.png") });
      run.screenshots.push({ file: `${runsRoot}/${spec.name}/12-new-window-same-marks.png`, label: "A new window of the same project, first window closed: the same marks, read from the saved draft", viewport: pageB.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
    }
    try { assert.deepEqual(other.lines, finalLines); assert.equal(other.summary, finalSummary); run.checks.push({ id: "new-window-reads-the-same-list", tags: [], pass: true, lines: other.lines.length }); }
    catch (error) { run.checks.push({ id: "new-window-reads-the-same-list", tags: [], pass: false, message: String(error.message).slice(0, 600) }); }
  } catch (error) {
    run.failure = String(error.stack ?? error).split("\n").slice(0, 8).join("\n");
  } finally {
    await context.close();
    rmSync(profile, { recursive: true, force: true });
  }
}

// The dev server must be serving the edited (or restored) module before a run starts. What it serves is fetched and searched, with all
// whitespace removed, for the original text of the edit (a transformed module keeps the expression but not the layout): present means the
// original is being served, absent means the break is.
const squash = (s) => s.replace(/\s+/g, "");
const servedHasOriginal = async (edit) => squash(await (await fetch(new URL(`/${edit.file}`, baseUrl))).text()).includes(squash(edit.liveFind ?? edit.find));
async function waitServed(edits, original, label) {
  for (let i = 0; i < 120; i += 1) {
    const now = await Promise.all(edits.map(servedHasOriginal));
    if (now.every((has) => has === original)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`the dev server did not serve the ${label} module within 60 s: ${edits.map((e) => e.file).join(", ")}`);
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
  ok = evidence.runs.length === RUNS.length && evidence.runs.every((r) => !r.failure && failedIds(r).length === 0 && r.checks.length >= 30) && evidence.browserErrors.length === 0 && evidence.source.changes === "" && evidence.source.changesAfterRun === "";
  result = ok ? "PASS" : "FAIL";
} else {
  const tags = BREAKS[redVariant].tags;
  evidence.break.perRun = evidence.runs.map((r) => {
    const predicted = r.checks.filter((c) => c.tags.some((t) => tags.includes(t))).map((c) => c.id);
    const failed = failedIds(r);
    return { name: r.name, predictedToFail: predicted, failedChecks: failed, missing: predicted.filter((id) => !failed.includes(id)), unexpected: failed.filter((id) => !predicted.includes(id)), passedChecks: r.checks.filter((c) => c.pass).length, totalChecks: r.checks.length, threw: r.failure };
  });
  ok = evidence.runs.length === RUNS.length && evidence.break.perRun.every((p) => !p.threw && p.predictedToFail.length > 0 && p.missing.length === 0 && p.unexpected.length === 0)
    && restored.length > 0 && restored.every((x) => x.identical) && evidence.source.changesAfterRun === "" && git(["diff", "--stat", "--", "src"]) === "";
  result = ok ? "EXPECTED-RED-CONFIRMED" : "EXPECTED-RED-NOT-CONFIRMED";
}
evidence.result = result;
writeFileSync(join(browserDir, `${outName}.json`), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${result} (${evidence.mode}): ${evidence.runs.map((r) => `${r.name} ${r.checks.filter((c) => c.pass).length}/${r.checks.length} checks passed${failedIds(r).length ? `, failed: ${failedIds(r).join(" ")}` : ""}${r.failure ? `, THREW: ${r.failure.split("\n").slice(0, 3).join(" / ")}` : ""}`).join("; ")}; browser errors ${evidence.browserErrors.length}${evidence.failure ? `\n${evidence.failure}` : ""}`);
if (redVariant && evidence.break.perRun) console.log(JSON.stringify(evidence.break.perRun.map((p) => ({ name: p.name, missing: p.missing, unexpected: p.unexpected })), null, 0));
process.exit(ok ? 0 : 1);
