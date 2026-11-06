// F-12 Temporary works and lift planning: the temporary works rules and the calculation-package states in a browser, pinned to the
// commit this runs on.
// Built from f12-calc-package-baseline.mjs (an unchanged copy of proof/growth/2026-10-29-field-F-12/browser/f12-calc-package.mjs), which
// shows one item going from "needs review" to "confirmed current". This journey adds, each read from page text or stored state:
//   1. five synthetic calculation packages registered under Project > Supporting documents, in three review states, and seven
//      temporary works items on the construction worksheet, each linked by choosing its package from the list (or not linked);
//   2. the rules in temporaryWorksAndLifts.ts: a checker equal to the designer, a missing checker, an approval after first use (and one
//      on the very day of first use, which is allowed), an approval with the date missing, no approval, and, for the lifts, a hook load
//      exactly at the chart capacity (exact grams), one over it, one between two tabulated radii (read at the next radius, never
//      interpolated) and one beyond the last radius on the chart;
//   3. the package states: checked, not yet confirmed, marked older, not linked, file changed (the stored bytes are altered in the
//      browser's own storage, nothing retyped) and entry removed from the project (nothing retyped), and the operator confirming a
//      package (a register state only: the file did not change and nothing reads the calculation);
//   4. a reload keeps every link, and a self-walk: empty, duplicate, huge, over the limits, reload.
// Checks are soft (a failed check is recorded and the journey goes on) so one deliberate break shows exactly which checks it turns red.
// Usage: node f12-temp-works.mjs [baseUrl] [outName] [--expect-red[=variant]] [--check-breaks] [--sequential]
//   green (default): writes green.json and runs-green/
//   --expect-red=variant: applies ONE named deliberate break to the source, runs both sizes, requires exactly the named checks to FAIL,
//   and restores the source byte for byte (hash and git verified) before it writes expect-red-<variant>.json.
//   --check-breaks: only verifies each break's target text occurs exactly once; changes nothing.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-11-04-f12-temp-works";
const argv = process.argv.slice(2);
const redFlag = argv.find((a) => a === "--expect-red" || a.startsWith("--expect-red="));
const positional = argv.filter((a) => !a.startsWith("--"));
const baseUrl = positional[0] ?? "http://127.0.0.1:8121/";
const redVariant = redFlag ? (redFlag.includes("=") ? redFlag.split("=")[1] : "checker-equals-designer") : null;
const outName = positional[1] ?? (redVariant ? `expect-red-${redVariant}` : "green");
const runsRoot = `runs-${outName}`;
const sequential = argv.includes("--sequential");

const TW = "src/studio/industries/construction/temporaryWorksAndLifts.ts", CF = "src/studio/industries/construction/constructionForm.ts";
const PR = "src/studio/industries/projectRecords.ts", DS = "src/studio/industries/draftStorage.ts";
const CAP_LINE = "if (hookMilli > capacityMilli) issues.push({ kind: \"lift-over-capacity\"";
const FIND_POINT = "const point = chart.find((entry) => entry.radiusM >= lift.radiusM);";
const FIND_APPROVAL = "} else if (item.approvedOn > item.inUseFrom) {";
const BREAKS = {
  "checker-equals-designer": {
    why: "the rule no longer treats a checker who is the designer as no checker (only a blank checker is reported)",
    edits: [{ file: TW, find: "if (!item.checkedBy || item.checkedBy === item.designedBy)", replace: "if (!item.checkedBy)" }],
    mustFail: ["checker-equal-to-designer-reported", "confirming-does-not-clear-checker-finding"], mayFail: [],
  },
  "approval-after-use-allowed": {
    why: "an approval dated after first use is no longer reported",
    edits: [{ file: TW, find: FIND_APPROVAL, replace: "} else if (false) {" }],
    mustFail: ["approval-after-first-use-reported"], mayFail: [],
  },
  "approval-on-day-of-use-reported": {
    why: "an approval dated on the very day of first use is reported as after first use (> becomes >=)",
    edits: [{ file: TW, find: FIND_APPROVAL, replace: "} else if (item.approvedOn >= item.inUseFrom) {" }],
    mustFail: ["approval-on-day-of-use-not-reported"], mayFail: [],
  },
  "older-package-as-unconfirmed": {
    why: "a package marked older evidence is no longer told apart: it falls through to not yet confirmed (the form's status line)",
    edits: [{ file: CF, find: "if (found.reviewState === \"superseded\") { packageIssues.push(", replace: "if (false && found.reviewState === \"superseded\") { packageIssues.push(" }],
    mustFail: ["package-older-reported"], mayFail: [],
  },
  "unconfirmed-counts-as-checked": {
    why: "the review-state test is removed: a package still in review counts as checked",
    edits: [{ file: CF, find: "if (found.reviewState !== \"confirmed-current\") { packageIssues.push({ kind: \"calculation-package-not-reviewed\"", replace: "if (false && found.reviewState !== \"confirmed-current\") { packageIssues.push({ kind: \"calculation-package-not-reviewed\"" }],
    mustFail: ["package-not-yet-confirmed-reported"], mayFail: [],
  },
  "changed-file-ignored-by-form": {
    why: "layer 1 (the worksheet): the form no longer looks at whether the package file still matches",
    edits: [{ file: CF, find: "if (!found.fileMatches) { packageIssues.push({ kind: \"calculation-package-file-changed\"", replace: "if (false && !found.fileMatches) { packageIssues.push({ kind: \"calculation-package-file-changed\"" }],
    mustFail: ["changed-file-reported"], mayFail: [],
  },
  "changed-file-not-read-back": {
    why: "layer 2 (the project records): the bytes read back from this device are hashed but their hash is never compared with the registered fingerprint",
    edits: [{ file: PR, find: "return read.sha256 === recorded ? \"matches\" : \"changed\";", replace: "return \"matches\";" }],
    mustFail: ["changed-file-reported"], mayFail: [],
  },
  "removed-entry-counts-as-checked": {
    why: "an item linked to an entry that is no longer in the register is shown as checked, with no finding",
    edits: [{ file: CF, find: "if (!found) { packageIssues.push({ kind: \"calculation-package-missing\", itemId, entryId }); return { itemId, ...none, entryId, status: \"missing\" }; }", replace: "if (!found) { return { itemId, ...none, entryId, status: \"checked\" }; }" }],
    mustFail: ["removed-entry-reported"], mayFail: [],
  },
  "over-capacity-silent": {
    why: "the over-capacity finding is never raised (the table's Within capacity column is computed separately and is left alone)",
    edits: [{ file: TW, find: CAP_LINE, replace: `if (false && hookMilli > capacityMilli) issues.push({ kind: "lift-over-capacity"` }],
    // huge-values-handled also asserts the 3,000,000,000 kg lift's over-capacity sentence, so it goes red by construction.
    mustFail: ["lift-over-capacity-sentence", "huge-values-handled"], mayFail: [],
  },
  "load-chart-ignored": {
    why: "the chart capacity is multiplied by 1000 before the comparison, so no lift can exceed it (finding, table flag and percentage all follow)",
    edits: [{ file: TW, find: "const capacityMilli = milli(point.capacityKg);", replace: "const capacityMilli = milli(point.capacityKg) * 1000n;" }],
    // huge-values-handled also asserts the 3,000,000,000 kg lift (flag No, 37500000%, the over-capacity sentence), so it goes red by construction.
    mustFail: ["lift-at-capacity-is-within", "lift-over-capacity-sentence", "lift-over-capacity-table-row", "lift-capacity-read-at-next-tabulated-radius", "huge-values-handled"], mayFail: [],
  },
  "capacity-read-at-or-below": {
    why: "the capacity is read at the last tabulated radius at or below the lift (optimistic) instead of the first at or beyond it",
    edits: [{ file: TW, find: FIND_POINT, replace: "const point = [...chart].reverse().find((entry) => entry.radiusM <= lift.radiusM);" }],
    mustFail: ["lift-capacity-read-at-next-tabulated-radius", "lift-beyond-chart-reported"], mayFail: [],
  },
  "beyond-chart-uses-last-point": {
    why: "a lift beyond the last radius on the chart is given the last tabulated capacity instead of none",
    edits: [{ file: TW, find: FIND_POINT, replace: "const point = chart.find((entry) => entry.radiusM >= lift.radiusM) ?? chart[chart.length - 1];" }],
    mustFail: ["lift-beyond-chart-reported"], mayFail: [],
  },
  "hook-load-float-sum": {
    why: "the hook load is added with floating-point numbers instead of exact grams, at all three places it is used (the shown hook load, the comparison and the Within capacity flag)",
    edits: [
      { file: TW, find: "const hookLoadKg = Number(hookMilli) / 1000;", replace: "const hookLoadKg = lift.loadKg + lift.riggingKg + lift.hookBlockKg;" },
      { file: TW, find: CAP_LINE, replace: "if (hookLoadKg > point.capacityKg) issues.push({ kind: \"lift-over-capacity\"" },
      { file: TW, find: "withinCapacity: hookMilli <= capacityMilli }];", replace: "withinCapacity: hookLoadKg <= point.capacityKg }];" },
    ],
    mustFail: ["lift-at-capacity-is-within"], mayFail: [],
  },
  "link-dropped-on-save": {
    why: "the saved worksheet draft drops each item's calculation package link (saved blank)",
    edits: [{ file: DS, find: "localStorage.setItem(key, JSON.stringify(next));", replace: "localStorage.setItem(key, JSON.stringify(next, (k, v) => k === \"calcPackageEntryId\" ? \"\" : v));" }],
    // The journey reloads the page to read TW-4's changed file back, so from that first reload on every link is gone: the changed-file and
    // removed-entry checks (which need the link) and the later reload check (item 8's link) go red by construction, with link-survives-reload.
    mustFail: ["changed-file-reported", "removed-entry-reported", "link-survives-reload", "huge-values-survive-reload"], mayFail: [],
  },
};
if (redVariant && !BREAKS[redVariant]) { console.error(`unknown --expect-red variant ${redVariant}; known: ${Object.keys(BREAKS).join(", ")}`); process.exit(2); }

const sha = (v) => createHash("sha256").update(v).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }).trim(); } catch (error) { return `git failed: ${error.message}`; } };
const gitChanges = () => git(["status", "--porcelain", "--untracked-files=all", "--", ".", `:(exclude)${packageRel}`]);
const flat = (s) => s.replace(/\s+/g, " ").trim();
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

if (argv.includes("--check-breaks")) {
  let bad = 0;
  for (const [name, brk] of Object.entries(BREAKS)) for (const edit of brk.edits) {
    const n = readFileSync(join(repoRoot, edit.file), "utf8").split(edit.find).length - 1;
    console.log(`${n === 1 ? "ok " : "BAD"} ${name}: ${edit.file} x${n}`);
    if (n !== 1) bad += 1;
  }
  process.exit(bad ? 1 : 0);
}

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

// ---- the synthetic fixture (no real project, plan, address or person)
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const STATE_WORD = { "confirmed-current": "confirmed current", "needs-review": "needs review", superseded: "older evidence" };
const PILL = { "confirmed-current": "Confirmed current", "needs-review": "Needs review", superseded: "Operator-marked older evidence" };
const PACKAGES = [
  { key: "TW-1", title: "TW-1 propping calculations", file: "Synthetic-TW1-Propping-Calcs.svg", state: "confirmed-current" },
  { key: "TW-2", title: "TW-2 formwork calculations", file: "Synthetic-TW2-Formwork-Calcs.svg", state: "needs-review" },
  { key: "TW-3", title: "TW-3 scaffold calculations", file: "Synthetic-TW3-Scaffold-Calcs.svg", state: "superseded" },
  { key: "TW-4", title: "TW-4 shoring calculations", file: "Synthetic-TW4-Shoring-Calcs.svg", state: "confirmed-current" },
  { key: "TW-5", title: "TW-5 hoarding calculations", file: "Synthetic-TW5-Hoarding-Calcs.svg", state: "confirmed-current" },
].map((p) => { const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><text x="20" y="40">SYNTHETIC ${p.key} CALCULATIONS</text><text x="20" y="80">Rev A - for proof only</text></svg>`; return { ...p, svg, sha256: sha(Buffer.from(svg)) }; });
const pkgOf = (key) => PACKAGES.find((p) => p.key === key);
const ITEMS = [
  { id: "TW-1", desc: "Slab edge propping", des: "Designer", chk: "Checker", app: "Engineer", appOn: "2026-10-18", use: "2026-10-20", pkg: "TW-1" },
  { id: "TW-2", desc: "Formwork to level 2", des: "Designer", chk: "Designer", app: "Engineer", appOn: "2026-10-18", use: "2026-10-20", pkg: "TW-2" },
  { id: "TW-3", desc: "Scaffold to east face", des: "Designer", chk: "Checker", app: "Engineer", appOn: "2026-10-25", use: "2026-10-20", pkg: "TW-3" },
  { id: "TW-4", desc: "Shoring to trench", des: "Designer", chk: "Checker", app: "Engineer", appOn: "2026-10-20", use: "2026-10-20", pkg: "TW-4" },
  { id: "TW-5", desc: "Hoarding to street", des: "Designer", chk: "Checker", app: "Engineer", appOn: "2026-10-18", use: "2026-10-20", pkg: "TW-5" },
  { id: "TW-6", desc: "Edge protection", des: "Designer", chk: "Checker", app: "Engineer", appOn: "", use: "2026-10-20", pkg: null },
  { id: "TW-7", desc: "Crane pad", des: "Designer", chk: "", app: "", appOn: "", use: "2026-10-20", pkg: null },
];
const CHART = [["10", "8000"], ["15", "5000"], ["20", "3000"]];
const LIFTS = [
  { id: "L1", r: "15", load: "4999.8", rig: "0.1", hook: "0.1" }, // exactly 5000 kg in grams (as floating-point numbers it is 5000.000000000001); the 15 m figure is 5000 kg
  { id: "L2", r: "20", load: "2800", rig: "150.5", hook: "100" }, // 3050.5 kg against 3000 kg at 20 m
  { id: "L3", r: "12", load: "4000", rig: "100", hook: "50" }, // 4150 kg; 12 m lies between 10 m (8000 kg) and 15 m (5000 kg): read at 15 m
  { id: "L4", r: "25", load: "500", rig: "0", hook: "0" }, // beyond the last radius (20 m) on the chart
];
const HUGE = "H".repeat(1997), HUGE_ID = `TW-${HUGE}`, HUGE_DESC = `Huge ${"very-long-description-".repeat(100)}`.slice(0, 2000);
const S = {
  checkerSame: (id) => `Temporary works item ${id} has no checker, or the checker is the same person as the designer.`,
  afterUse: (id, on, use) => `Temporary works item ${id} was approved on ${on}, after it was first relied on (${use}).`,
  halfApproval: (id) => `Temporary works item ${id} has an approval with the approver or the date missing.`,
  noApproval: (id) => `Temporary works item ${id} has no approval recorded.`,
  noPackage: (id) => `Temporary works item ${id} has no calculation package linked from the project's supporting documents.`,
  notYet: (id, t) => `Temporary works item ${id} relies on ${t}, which is not yet confirmed as current in the project's supporting documents.`,
  older: (id, t) => `Temporary works item ${id} relies on ${t}, which is marked as older evidence in the project's supporting documents.`,
  changed: (id, t) => `Temporary works item ${id} relies on ${t}, but the file in the project no longer matches the fingerprint recorded when it was registered.`,
  removed: (id) => `Temporary works item ${id} was linked to a calculation package that is no longer in the project's supporting documents.`,
  over: (id, hook, cap) => `Lift ${id} has a hook load of ${hook} kg, over the ${cap} kg the chart gives.`,
  beyond: (id, r) => `Lift ${id} is at ${r} m, beyond the last radius on the crane's load chart. No capacity is assumed.`,
  dup: (id) => `Temporary works item ${id} is listed more than once. Only the first entry is counted.`,
};
const CHECKS = ["synthetic-packages-registered", "items-linked-by-choice", "package-checked-is-operator-state-only", "package-not-yet-confirmed-reported", "package-older-reported", "no-package-reported",
  "checker-equal-to-designer-reported", "no-checker-reported", "independent-checker-not-reported", "approval-after-first-use-reported", "approval-on-day-of-use-not-reported", "approval-missing-date-and-no-approval-reported",
  "lift-at-capacity-is-within", "lift-over-capacity-sentence", "lift-over-capacity-table-row", "lift-capacity-read-at-next-tabulated-radius", "lift-beyond-chart-reported",
  "confirming-flips-status-only", "confirming-does-not-clear-checker-finding", "stored-file-changed-register-unchanged", "changed-file-reported", "removed-entry-reported", "link-survives-reload",
  "empty-item-refused-in-words", "duplicate-item-reported", "huge-values-handled", "values-past-the-limits-refused", "huge-values-survive-reload", "over-limit-text-refused-not-saved"];

const evidence = {
  schema: "xray.f12.temp-works/v1", mode: redVariant ? `expect-red:${redVariant}` : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), branch: git(["rev-parse", "--abbrev-ref", "HEAD"]), changes: gitChanges() },
  harness: { file: "browser/f12-temp-works.mjs", sha256: sha(readFileSync(import.meta.filename)), baselineCopy: "browser/f12-calc-package-baseline.mjs (byte-identical to proof/growth/2026-10-29-field-F-12/browser/f12-calc-package.mjs)", baselineSha256: sha(readFileSync(join(browserDir, "f12-calc-package-baseline.mjs"))) },
  fixture: {
    packages: PACKAGES.map((p) => ({ key: p.key, title: p.title, file: p.file, reviewState: p.state, bytes: Buffer.byteLength(p.svg), sha256: p.sha256 })),
    note: "synthetic SVG files written by this script and imported through the app's own import function; no customer document",
    items: ITEMS, chart: CHART, lifts: LIFTS, hugeIdLength: HUGE_ID.length, hugeDescriptionLength: HUGE_DESC.length,
  },
  input: "Playwright locator clicks (trusted mouse events), typing and native select choice; the stored file bytes are altered by writing to the browser's own IndexedDB; installed Chrome, headless, a fresh on-disk profile per run.",
  expectedChecks: CHECKS, runs: [], browserErrors: [], observedWarnings: [],
};
if (redVariant) evidence.break = { variant: redVariant, why: BREAKS[redVariant].why, edits: BREAKS[redVariant].edits.map((e) => ({ file: e.file, find: e.find, replace: e.replace })), mustFail: BREAKS[redVariant].mustFail, mayFail: BREAKS[redVariant].mayFail };

async function runOne(spec) {
  const runDir = join(packageDir, runsRoot, spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-f12-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], found: {}, failure: null };
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  try {
    const page = context.pages()[0] ?? await context.newPage();
    page.setDefaultTimeout(20_000);
    // A console error is a failure, with one named exception that is recorded in the evidence, not hidden: while two worksheet items share an
    // id (the self-walk's duplicate step) the package table gives two rows the same React key and React says so (dev build).
    let phase = "";
    page.on("console", (m) => {
      if (m.type() !== "error") return;
      if (phase === "duplicate" && /Encountered two children with the same key/.test(m.text())) evidence.observedWarnings.push({ run: spec.name, phase, text: m.text().slice(0, 400) });
      else evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`);
    });
    page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
    const verify = async (id, fn) => {
      try { const detail = await fn(); run.checks.push({ id, pass: true, ...(detail ?? {}) }); }
      catch (error) { if (error instanceof assert.AssertionError) run.checks.push({ id, pass: false, message: String(error.message).slice(0, 1200) }); else throw error; }
    };
    const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60_000 });
    // offset: pixels to scroll back up inside the nearest scrolling ancestor, so a sticky header does not cover the target.
    const shot = async (file, label, target, block = "start", offset = 0) => {
      if (target) {
        await target.evaluate((e, [b, off]) => {
          e.scrollIntoView({ block: b });
          if (off) { let p = e.parentElement; while (p && !(p.scrollHeight > p.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(p).overflowY))) p = p.parentElement; if (p) p.scrollTop -= off; }
        }, [block, offset]);
        await page.waitForTimeout(250);
      }
      const bytes = await page.screenshot({ path: join(runDir, file) });
      run.screenshots.push({ file: `${runsRoot}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
    };
    const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(150); };
    const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await page.waitForTimeout(40); };
    const choose = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.selectOption(value); await page.waitForTimeout(120); };
    const state = (body, arg) => page.evaluate(async ({ body, arg }) => { const { useStudio } = await import("/src/studio/store.ts"); return new Function("s", "arg", body)(useStudio.getState(), arg); }, { body, arg });
    // The worksheet draft as the app saved it in this browser (localStorage), read without going through the page's own components.
    const storedForm = () => page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("xray.industry-drafts.v1:"));
      if (!key) return null;
      const form = JSON.parse(localStorage.getItem(key)).drafts.construction?.form;
      return form ? { twItems: form.twItems, twCranes: form.twCranes, twChart: form.twChart, twLifts: form.twLifts } : null;
    });
    const waitStored = async (test, label) => { for (let i = 0; i < 60; i += 1) { const f = await storedForm(); if (f && test(f)) return f; await page.waitForTimeout(250); } throw new Error(`timed out: ${label}`); };

    await page.goto(baseUrl, { timeout: 90_000 });
    await settle();
    const docIds = await page.evaluate(async (pkgs) => {
      const { useStudio } = await import("/src/studio/store.ts");
      const { inspectPlanBytes } = await import("/src/studio/documents.ts");
      const out = {};
      for (const p of pkgs) {
        await useStudio.getState().importPlan(await inspectPlanBytes({ name: p.file, bytes: new TextEncoder().encode(p.svg), source: "web" }, "2026-10-29T00:00:00.000Z"));
        out[p.key] = useStudio.getState().job.documents.find((d) => d.name === p.file)?.id ?? null;
      }
      return out;
    }, PACKAGES.map((p) => ({ key: p.key, file: p.file, svg: p.svg })));
    assert.ok(PACKAGES.every((p) => docIds[p.key]), `all five synthetic packages imported: ${JSON.stringify(docIds)}`);
    const projectId = await state("return s.job.id");

    // 1. The five packages in the project's supporting documents, in their review states.
    const openProject = async () => {
      await press(page.getByRole("button", { name: "Project", exact: true }));
      const dialog = page.locator('dialog[aria-label="Project"]');
      await dialog.waitFor();
      const details = dialog.locator("details.project-supporting-documents");
      if (!(await details.evaluate((el) => el.hasAttribute("open")))) await press(details.locator("> summary"));
      return details.locator(".supporting-document-register");
    };
    const closeProject = async () => { await press(page.getByRole("button", { name: "Close Project", exact: true })); await page.locator('dialog[aria-label="Project"]').waitFor({ state: "detached" }); };
    const entryBox = (register, title) => register.locator("article.sdr-support-entry", { has: page.locator(`h4:text-is("${title}")`) });
    const register = await openProject();
    for (const p of PACKAGES) {
      const addForm = register.getByRole("region", { name: "Add a supporting document" }).locator("form");
      await choose(addForm.locator("label:has(> span:text-is('Imported source file')) select"), docIds[p.key]);
      await choose(addForm.locator("label:has(> span:text-is('Document type')) select"), "engineering-report");
      await fill(addForm.locator("label:has(> span:text-is('Title as shown on the source')) input"), p.title);
      await press(addForm.getByRole("button", { name: "Add supporting document", exact: true }));
      await entryBox(register, p.title).waitFor();
    }
    for (const p of PACKAGES.filter((q) => q.state !== "needs-review")) {
      const box = entryBox(register, p.title);
      await choose(box.locator("label:has(> span:text-is('Review state')) select"), p.state);
      await press(box.getByRole("button", { name: "Save document details", exact: true }));
      await page.waitForFunction(([title, label]) => [...document.querySelectorAll("article.sdr-support-entry")].some((a) => a.querySelector("h4")?.textContent === title && a.querySelector(".sdr-support-status")?.textContent?.trim() === label), [p.title, PILL[p.state]]);
    }
    const readRegister = () => state("return { entries: s.job.supportingDocumentRegister.entries.map((e) => ({ id: e.id, title: e.title, type: e.type, reviewState: e.reviewState, sourceSha256: e.sourceSha256, documentId: e.documentId })), documents: s.job.documents.map((d) => ({ id: d.id, name: d.name, sha256: d.sha256 })) };");
    const reg0 = await readRegister();
    const entryIdOf = (key) => reg0.entries.find((e) => e.title === pkgOf(key).title)?.id;
    const pills = await Promise.all(PACKAGES.map(async (p) => flat(await entryBox(register, p.title).locator(".sdr-support-status").innerText())));
    await verify("synthetic-packages-registered", async () => {
      assert.equal(reg0.entries.length, 5, `five entries: ${JSON.stringify(reg0.entries.map((e) => e.title))}`);
      for (const [i, p] of PACKAGES.entries()) {
        const e = reg0.entries.find((x) => x.title === p.title);
        assert.ok(e, `entry ${p.title}`);
        assert.equal(e.type, "engineering-report");
        assert.equal(e.reviewState, p.state, `${p.title} review state`);
        assert.equal(e.sourceSha256, p.sha256, `${p.title}: the register's fingerprint is the SHA-256 of the bytes written`);
        assert.equal(reg0.documents.find((d) => d.id === e.documentId)?.sha256, p.sha256, `${p.title}: the project's fingerprint matches`);
        assert.equal(pills[i], PILL[p.state], `${p.title} pill`);
      }
      return { pills, states: reg0.entries.map((e) => [e.title, e.reviewState]) };
    });
    await shot("01-register.png", "Project > Supporting documents: the synthetic calculation packages as Engineering reports, in the review states Needs review, Confirmed current and Operator-marked older evidence", entryBox(register, pkgOf("TW-2").title), "start", 105);
    await closeProject();

    // 2. The worksheet: seven items, one crane with a three-point chart, four lifts.
    let form;
    const openWorksheet = async () => {
      await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
      const workbench = page.locator(".industry-workbench");
      await workbench.waitFor({ timeout: 30_000 });
      if (!(await workbench.evaluate((el) => el.hasAttribute("open")))) await press(workbench.locator("> summary"));
      await choose(workbench.getByLabel("Industry worksheet", { exact: true }), "construction");
      await page.keyboard.press("Escape");
      form = workbench.locator("form[data-construction-worksheet]");
      await form.waitFor();
    };
    const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
    const pick = async (locator, value) => { await choose(locator, value); await locator.press("Escape"); };
    const sectionEl = () => form.locator('[data-construction-section="temporary-works-lifts"]');
    // Press Calculate and read what the page then says: the error sentence (or null) and whether a result is on screen.
    const calculate = async () => {
      await press(form.getByRole("button", { name: "Calculate construction draft", exact: true }));
      await page.waitForTimeout(500);
      const err = form.locator('[data-construction-error="true"]');
      return { errorText: (await err.count()) > 0 ? flat(await err.first().innerText()) : null, resultShown: (await form.locator("[data-construction-result]").count()) > 0 };
    };
    const calcOk = async (label) => { const out = await calculate(); assert.equal(out.errorText, null, `${label}: the worksheet should calculate: ${out.errorText}`); await sectionEl().waitFor(); await page.waitForTimeout(300); return out; };
    // Everything the temporary works result says, as text: both tables, the two lists of findings and the notes.
    const snap = () => sectionEl().evaluate((el) => {
      const t = (n) => n.textContent.replace(/\s+/g, " ").trim();
      const cells = (tr) => [...tr.querySelectorAll("td")].map(t);
      return {
        lifts: [...el.querySelectorAll('[aria-label="Crane lifts table"] tbody tr')].map(cells),
        packages: [...el.querySelectorAll('[aria-label="Calculation packages table"] tbody tr')].map((tr) => ({ id: tr.getAttribute("data-tw-package"), status: tr.getAttribute("data-tw-package-status"), cells: cells(tr) })),
        engine: [...el.querySelectorAll("li")].filter((li) => !li.closest("[data-tw-package-issues]")).map(t),
        pkg: [...el.querySelectorAll("[data-tw-package-issues] li")].map(t),
        notes: [...el.querySelectorAll("p.industry-note")].map(t),
      };
    });
    const pkgRow = (s, id) => s.packages.find((p) => p.id === id);
    const liftRow = (s, id) => s.lifts.find((r) => r[0] === id);
    const pkgText = (key, tail) => [key, `${pkgOf(key).title} (${pkgOf(key).file})`, ...tail];
    const noneText = (key) => [key, "None linked", "-", "Not linked"];
    const linkSelect = (n) => section(`Temporary works item ${n}`).getByLabel("Temporary works calculation package", { exact: true });
    const readLinks = async (count) => { const out = []; for (let n = 1; n <= count; n += 1) { const sel = linkSelect(n); out.push({ value: await sel.inputValue(), shown: flat(await sel.evaluate((e) => e.selectedOptions[0]?.textContent ?? "")) }); } return out; };

    await openWorksheet();
    for (const [i, it] of ITEMS.entries()) {
      await press(form.getByRole("button", { name: "Add temporary works item", exact: true }));
      const row = section(`Temporary works item ${i + 1}`);
      for (const [label, value] of [["Temporary works item", it.id], ["Temporary works description", it.desc], ["Temporary works designed by", it.des], ["Temporary works checked by (optional)", it.chk],
        ["Temporary works approved by (optional)", it.app], ["Temporary works approval date (optional)", it.appOn], ["Temporary works first used on", it.use]]) if (value) await fill(row.getByLabel(label, { exact: true }), value);
      if (it.pkg) await pick(row.getByLabel("Temporary works calculation package", { exact: true }), entryIdOf(it.pkg));
    }
    await press(form.getByRole("button", { name: "Add crane", exact: true }));
    await fill(section("Crane 1").getByLabel("Crane", { exact: true }), "C-1");
    for (const [i, [r, cap]] of CHART.entries()) {
      await press(form.getByRole("button", { name: "Add chart point", exact: true }));
      const row = section(`Chart point ${i + 1}`);
      await fill(row.getByLabel("Chart point crane", { exact: true }), "C-1");
      await fill(row.getByLabel("Chart point radius (m)", { exact: true }), r);
      await fill(row.getByLabel("Chart point capacity (kg)", { exact: true }), cap);
    }
    const addLift = async (n, l) => {
      await press(form.getByRole("button", { name: "Add lift", exact: true }));
      const row = section(`Lift ${n}`);
      for (const [label, value] of [["Lift", l.id], ["Lift crane", "C-1"], ["Lift radius (m)", l.r], ["Lift load (kg)", l.load], ["Lift rigging mass (kg)", l.rig], ["Lift hook block mass (kg)", l.hook]]) await fill(row.getByLabel(label, { exact: true }), value);
    };
    for (const [i, l] of LIFTS.entries()) await addLift(i + 1, l);
    const expectedOptions = ["Not linked", ...PACKAGES.map((p) => `${p.title} - ${p.file} (${STATE_WORD[p.state]})`)];
    const expectedValue = (it) => (it.pkg ? entryIdOf(it.pkg) : "");
    const optionsNow = (await linkSelect(1).locator("option").allInnerTexts()).map(flat);
    const linksNow = await readLinks(7);
    await verify("items-linked-by-choice", async () => {
      assert.deepEqual(optionsNow, expectedOptions, JSON.stringify(optionsNow));
      assert.deepEqual(linksNow.map((l) => l.value), ITEMS.map(expectedValue), JSON.stringify(linksNow));
      assert.equal(flat(await form.locator("[data-tw-package-note]").innerText()), "Link each temporary works item to its calculation package among the 5 documents in this project's supporting documents; a package counts as checked only once it is confirmed current there and its file is unchanged.");
      return { options: optionsNow, selected: linksNow.map((l) => l.shown) };
    });
    await shot("02-items-linked.png", "Worksheet, temporary works items: TW-3 (approved after first use) with its package, the older evidence, chosen from the project's supporting documents", section("Temporary works item 3"), "start");

    // 3. Calculate: every rule and every package state in one result.
    await calcOk("first calculation");
    const A = await snap();
    run.found.afterFirstCalculation = A;
    const regNow = await readRegister();
    await verify("package-checked-is-operator-state-only", async () => {
      assert.deepEqual(pkgRow(A, "TW-1").cells, pkgText("TW-1", ["Confirmed current", "Checked: confirmed current, file unchanged"]));
      assert.equal(pkgRow(A, "TW-1").status, "checked");
      assert.ok(![...A.engine, ...A.pkg].some((s) => s.includes("item TW-1 ")), `nothing is reported for TW-1: ${JSON.stringify([...A.engine, ...A.pkg].filter((s) => s.includes("item TW-1 ")))}`);
      assert.ok(A.notes.some((n) => n.includes("Nothing here reads or checks the calculations themselves.")), "the note says nothing reads the calculations");
      assert.ok(A.notes.some((n) => n.includes("it counts as checked only when the operator has confirmed it current there and the file still has the fingerprint it was registered with")), "the note says Checked is the operator's confirmation plus an unchanged file");
      assert.equal(regNow.entries.find((e) => e.id === entryIdOf("TW-1")).reviewState, "confirmed-current", "the register state that Checked rests on");
    });
    await verify("package-not-yet-confirmed-reported", async () => {
      assert.deepEqual(pkgRow(A, "TW-2").cells, pkgText("TW-2", ["Needs review", "Not yet confirmed"]));
      assert.ok(A.pkg.includes(S.notYet("TW-2", pkgOf("TW-2").title)), JSON.stringify(A.pkg));
    });
    await verify("package-older-reported", async () => {
      assert.deepEqual(pkgRow(A, "TW-3").cells, pkgText("TW-3", ["Older evidence", "Older evidence"]));
      assert.ok(A.pkg.includes(S.older("TW-3", pkgOf("TW-3").title)), JSON.stringify(A.pkg));
      assert.ok(!A.pkg.includes(S.notYet("TW-3", pkgOf("TW-3").title)), "an older package is not described as not yet confirmed");
    });
    await verify("no-package-reported", async () => {
      for (const id of ["TW-6", "TW-7"]) { assert.deepEqual(pkgRow(A, id).cells, noneText(id)); assert.equal(pkgRow(A, id).status, "not-linked"); assert.ok(A.pkg.includes(S.noPackage(id)), JSON.stringify(A.pkg)); }
    });
    await verify("checker-equal-to-designer-reported", async () => { assert.ok(A.engine.includes(S.checkerSame("TW-2")), JSON.stringify(A.engine)); });
    await verify("no-checker-reported", async () => { assert.ok(A.engine.includes(S.checkerSame("TW-7")), JSON.stringify(A.engine)); });
    await verify("independent-checker-not-reported", async () => {
      for (const id of ["TW-1", "TW-3", "TW-4", "TW-5", "TW-6"]) assert.ok(!A.engine.includes(S.checkerSame(id)), `${id} has an independent checker: ${JSON.stringify(A.engine)}`);
    });
    await verify("approval-after-first-use-reported", async () => { assert.ok(A.engine.includes(S.afterUse("TW-3", "2026-10-25", "2026-10-20")), JSON.stringify(A.engine)); });
    await verify("approval-on-day-of-use-not-reported", async () => {
      assert.ok(!A.engine.some((s) => s.includes("item TW-4 ")), `TW-4 was approved on the day it was first used: ${JSON.stringify(A.engine.filter((s) => s.includes("item TW-4 ")))}`);
      assert.ok(!A.engine.some((s) => s.includes("item TW-1 ") || s.includes("item TW-5 ")), "approved before first use: nothing reported");
    });
    await verify("approval-missing-date-and-no-approval-reported", async () => {
      assert.ok(A.engine.includes(S.halfApproval("TW-6")), JSON.stringify(A.engine));
      assert.ok(A.engine.includes(S.noApproval("TW-7")), JSON.stringify(A.engine));
    });
    await verify("lift-at-capacity-is-within", async () => {
      assert.deepEqual(liftRow(A, "L1"), ["L1", "5000", "5000", "100%", "Yes"], JSON.stringify(A.lifts));
      assert.ok(!A.engine.some((s) => s.includes("Lift L1 ")), `nothing reported for L1: ${JSON.stringify(A.engine)}`);
    });
    await verify("lift-over-capacity-sentence", async () => { assert.ok(A.engine.includes(S.over("L2", "3050.5", "3000")), JSON.stringify(A.engine)); });
    await verify("lift-over-capacity-table-row", async () => { assert.deepEqual(liftRow(A, "L2"), ["L2", "3050.5", "3000", "101.7%", "No"], JSON.stringify(A.lifts)); });
    await verify("lift-capacity-read-at-next-tabulated-radius", async () => {
      assert.deepEqual(liftRow(A, "L3"), ["L3", "4150", "5000", "83%", "Yes"], `12 m reads the 15 m figure (5000 kg), not 8000 at 10 m and not an interpolated 6800: ${JSON.stringify(A.lifts)}`);
      assert.ok(!A.engine.some((s) => s.includes("Lift L3 ")), "nothing reported for L3");
    });
    await verify("lift-beyond-chart-reported", async () => {
      assert.deepEqual(liftRow(A, "L4"), ["L4", "500", "Unknown", "Unknown", "Unknown"], JSON.stringify(A.lifts));
      assert.ok(A.engine.includes(S.beyond("L4", "25")), JSON.stringify(A.engine));
    });
    await shot("03-rules-and-lifts.png", "Result, Temporary works and lifts: the lifts against the chart (at capacity, over, read at the next radius, beyond the chart) and the approval and checker findings", sectionEl().locator("h3"), "start");
    await shot("04-package-states.png", "Result: each item's calculation package and its state (checked, not yet confirmed, older evidence, not linked) with the package findings", sectionEl().locator('[aria-label="Calculation packages table"]'), "start");

    // 4. The operator confirms TW-2's package in the register. Nothing in the worksheet is retyped and the file is the same file.
    let reg = await openProject();
    const tw2 = entryBox(reg, pkgOf("TW-2").title);
    await choose(tw2.locator("label:has(> span:text-is('Review state')) select"), "confirmed-current");
    await press(tw2.getByRole("button", { name: "Save document details", exact: true }));
    await page.waitForFunction((title) => [...document.querySelectorAll("article.sdr-support-entry")].some((a) => a.querySelector("h4")?.textContent === title && a.querySelector(".sdr-support-status")?.textContent?.trim() === "Confirmed current"), pkgOf("TW-2").title);
    await closeProject();
    await openWorksheet();
    await calcOk("after confirming TW-2's package");
    const B = await snap();
    const regB = await readRegister();
    await verify("confirming-flips-status-only", async () => {
      assert.deepEqual(pkgRow(B, "TW-2").cells, pkgText("TW-2", ["Confirmed current", "Checked: confirmed current, file unchanged"]), JSON.stringify(pkgRow(B, "TW-2")));
      assert.ok(!B.pkg.includes(S.notYet("TW-2", pkgOf("TW-2").title)), "the not-yet-confirmed finding is gone");
      assert.equal(regB.entries.find((e) => e.id === entryIdOf("TW-2")).sourceSha256, pkgOf("TW-2").sha256, "the file's fingerprint is the same: only the operator's register state changed");
      assert.deepEqual(pkgRow(B, "TW-1").cells, pkgRow(A, "TW-1").cells, "TW-1 is untouched");
      assert.deepEqual(pkgRow(B, "TW-3").cells, pkgRow(A, "TW-3").cells, "TW-3 is untouched");
    });
    await verify("confirming-does-not-clear-checker-finding", async () => {
      assert.ok(B.engine.includes(S.checkerSame("TW-2")), `a checked package does not make TW-2 independently checked: ${JSON.stringify(B.engine)}`);
    });
    await shot("05-tw2-confirmed.png", "After the operator confirms TW-2's package in the register: Checked, and TW-2 is still reported for a checker who is the designer", sectionEl().locator("ul").first(), "start");

    // 5. Fault: the bytes of TW-4's file change in this device's storage; every fingerprint written beside them stays as it was.
    const tamper = (docId) => page.evaluate(async ({ projectId, docId }) => {
      const open = (name) => new Promise((resolve, reject) => { const request = indexedDB.open(name); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
      const hex = async (bytes) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))].map((b) => b.toString(16).padStart(2, "0")).join("");
      const db = await open("xray-plan-content-v1");
      const record = await new Promise((resolve, reject) => { const request = db.transaction("projectDocuments", "readonly").objectStore("projectDocuments").get([projectId, docId]); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
      const before = await hex(record.bytes);
      const bytes = new Uint8Array(record.bytes.slice(0));
      bytes[bytes.length - 1] ^= 0xff;
      await new Promise((resolve, reject) => { const tx = db.transaction("projectDocuments", "readwrite"); tx.objectStore("projectDocuments").put({ ...record, bytes: bytes.buffer }); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); });
      const after = await hex(bytes.buffer);
      db.close();
      return { before, after };
    }, { projectId, docId });
    const tampered = await tamper(docIds["TW-4"]);
    await page.reload();
    await settle();
    await openWorksheet();
    await calcOk("after TW-4's file changed");
    const C = await snap();
    const regC = await readRegister();
    await verify("stored-file-changed-register-unchanged", async () => {
      assert.equal(tampered.before, pkgOf("TW-4").sha256, "the stored bytes were the registered file before");
      assert.notEqual(tampered.after, tampered.before, "the stored bytes now differ");
      assert.equal(regC.entries.find((e) => e.id === entryIdOf("TW-4")).sourceSha256, pkgOf("TW-4").sha256, "the register still holds the original fingerprint");
      assert.equal(regC.documents.find((d) => d.id === docIds["TW-4"]).sha256, pkgOf("TW-4").sha256, "the project's own metadata still holds it too");
      return tampered;
    });
    await verify("changed-file-reported", async () => {
      assert.deepEqual(pkgRow(C, "TW-4").cells, pkgText("TW-4", ["Confirmed current", "File changed"]), JSON.stringify(pkgRow(C, "TW-4")));
      assert.equal(pkgRow(C, "TW-4").status, "file-changed");
      assert.ok(C.pkg.includes(S.changed("TW-4", pkgOf("TW-4").title)), JSON.stringify(C.pkg));
      assert.deepEqual(pkgRow(C, "TW-1").cells, pkgRow(A, "TW-1").cells, "TW-1's unchanged file still counts as checked");
      assert.deepEqual(pkgRow(C, "TW-2").cells, pkgRow(B, "TW-2").cells, "TW-2 is untouched");
    });
    await shot("06-file-changed.png", "After TW-4's stored file changed (the register and the project's metadata unchanged): File changed, and the sentence says the file no longer matches the fingerprint recorded when it was registered", sectionEl().locator('[aria-label="Calculation packages table"]'), "start");

    // 6. The operator removes TW-5's entry from the project's supporting documents. Nothing in the worksheet is retyped.
    reg = await openProject();
    await press(entryBox(reg, pkgOf("TW-5").title).getByRole("button", { name: "Remove document", exact: true }));
    await entryBox(reg, pkgOf("TW-5").title).waitFor({ state: "detached" });
    await closeProject();
    const regD = await readRegister();
    await openWorksheet();
    const link5 = await readLinks(7);
    const note5 = flat(await form.locator("[data-tw-package-note]").innerText());
    await shot("07-entry-removed-link.png", "Worksheet after TW-5's entry was removed from the project: the item still shows the link, as 'A package no longer in the project'", section("Temporary works item 5"), "start");
    await calcOk("after TW-5's entry was removed");
    const D = await snap();
    const storedD = await waitStored((f) => f.twItems.length === 7, "worksheet draft saved with seven items");
    await verify("removed-entry-reported", async () => {
      assert.equal(regD.entries.length, 4, "the register holds four entries");
      assert.ok(!regD.entries.some((e) => e.title === pkgOf("TW-5").title), "TW-5's entry is gone from the register");
      assert.equal(storedD.twItems[4].calcPackageEntryId, entryIdOf("TW-5"), "the saved draft still names the removed entry");
      assert.equal(link5[4].value, entryIdOf("TW-5"), JSON.stringify(link5));
      assert.equal(link5[4].shown, "A package no longer in the project");
      assert.match(note5, /among the 4 documents in this project's supporting documents/);
      assert.deepEqual(pkgRow(D, "TW-5").cells, ["TW-5", "None linked", "-", "No longer in the project"], JSON.stringify(pkgRow(D, "TW-5")));
      assert.equal(pkgRow(D, "TW-5").status, "missing");
      assert.ok(D.pkg.includes(S.removed("TW-5")), JSON.stringify(D.pkg));
      assert.deepEqual(pkgRow(D, "TW-4").cells, pkgRow(C, "TW-4").cells, "TW-4 is untouched");
      return { shown: link5[4].shown, note: note5 };
    });
    await shot("08-entry-removed.png", "After TW-5's entry was removed from the project: No longer in the project, with the sentence; the other packages as before", sectionEl().locator('[aria-label="Calculation packages table"]'), "start");

    // 7. Reload: every link is kept, in the saved draft and on the page, and a fresh calculation says the same.
    const beforeReload = { stored: storedD.twItems.map((i) => i.calcPackageEntryId), links: link5.map((l) => l.value), shown: link5.map((l) => l.shown), snap: D };
    await page.reload();
    await settle();
    await openWorksheet();
    const afterStored = await storedForm();
    const afterLinks = await readLinks(7);
    await calcOk("after the reload");
    const E = await snap();
    await verify("link-survives-reload", async () => {
      assert.deepEqual(beforeReload.stored, ITEMS.map(expectedValue), `saved before the reload: ${JSON.stringify(beforeReload.stored)}`);
      assert.deepEqual(afterStored.twItems.map((i) => i.calcPackageEntryId), beforeReload.stored, `saved after the reload: ${JSON.stringify(afterStored.twItems.map((i) => i.calcPackageEntryId))}`);
      assert.deepEqual(afterLinks.map((l) => l.value), beforeReload.links, `the controls after the reload: ${JSON.stringify(afterLinks)}`);
      assert.deepEqual(afterLinks.map((l) => l.shown), beforeReload.shown);
      assert.deepEqual(E.packages, beforeReload.snap.packages, "the same package rows");
      assert.deepEqual(E.pkg, beforeReload.snap.pkg, "the same package findings");
      assert.deepEqual(E.engine, beforeReload.snap.engine, "the same findings");
      assert.deepEqual(E.lifts, beforeReload.snap.lifts, "the same lifts");
      return { links: afterLinks.map((l) => l.shown) };
    });
    await shot("09-after-reload.png", "After a reload: the links are kept (TW-4 File changed, TW-5 No longer in the project) and a fresh calculation says the same", sectionEl().locator('[aria-label="Calculation packages table"]'), "start");

    // 8. Self-walk. Empty: an eighth item with only a package chosen is refused one blank at a time, in words.
    await press(form.getByRole("button", { name: "Add temporary works item", exact: true }));
    const row8 = () => section("Temporary works item 8");
    await pick(row8().getByLabel("Temporary works calculation package", { exact: true }), entryIdOf("TW-1"));
    const empties = [];
    const refuse = async () => { const out = await calculate(); empties.push(out); return out; };
    await refuse();
    await shot("10-empty-refused.png", "Self-walk, empty: a new item with only a package chosen is refused in words and nothing is calculated for it", form.locator('[data-construction-error="true"]'), "center");
    await fill(row8().getByLabel("Temporary works item", { exact: true }), "TW-1");
    await refuse();
    await fill(row8().getByLabel("Temporary works description", { exact: true }), "Duplicate of item 1");
    await refuse();
    await fill(row8().getByLabel("Temporary works designed by", { exact: true }), "Designer");
    await refuse();
    await fill(row8().getByLabel("Temporary works first used on", { exact: true }), "2026-10-20");
    await verify("empty-item-refused-in-words", async () => {
      assert.deepEqual(empties.map((e) => e.errorText), [
        "Temporary works item 8 id: enter the identifier.", "Temporary works item 8 description: enter the identifier.",
        "Temporary works item 8 designed by: enter the identifier.", "Temporary works item 8 first use date: enter the date as YYYY-MM-DD."], JSON.stringify(empties));
      return { resultShownWithTheError: empties.map((e) => e.resultShown) };
    });
    // Duplicate: the eighth item reuses TW-1.
    phase = "duplicate";
    await calcOk("with a duplicate item id");
    const F = await snap();
    run.found.afterDuplicate = F;
    await verify("duplicate-item-reported", async () => {
      assert.ok(F.engine.includes(S.dup("TW-1")), JSON.stringify(F.engine));
      assert.equal(F.engine.filter((s) => s === S.dup("TW-1")).length, 1, "reported once");
      return { packageRows: F.packages.map((p) => `${p.id}:${p.status}`), observation: "the package table lists the second TW-1 as its own row (the finding says only the first entry is counted)" };
    });
    await shot("11-duplicate.png", "Self-walk, duplicate: an eighth item named TW-1 is reported as listed more than once, only the first entry is counted", sectionEl().locator("h3"), "start");
    await shot("12-duplicate-package-rows.png", "Self-walk, duplicate: the package table lists TW-1 twice (observation: React warns about the repeated key in the dev build)", sectionEl().locator('[aria-label="Calculation packages table"]'), "start");
    phase = "";
    // Huge: an item id and a description of 2000 characters (the field limit) and a lift whose three masses are 1,000,000,000 kg (the limit).
    await fill(row8().getByLabel("Temporary works item", { exact: true }), HUGE_ID);
    await fill(row8().getByLabel("Temporary works description", { exact: true }), HUGE_DESC);
    await addLift(5, { id: "L5", r: "10", load: "1000000000", rig: "1000000000", hook: "1000000000" });
    await calcOk("with huge values");
    const G = await snap();
    const overflow = await page.evaluate(() => { const wraps = [...document.querySelectorAll('[data-construction-section="temporary-works-lifts"] .industry-table-wrap')]; return { pageScrollWidth: document.documentElement.scrollWidth, innerWidth: window.innerWidth, wraps: wraps.map((w) => ({ label: w.getAttribute("aria-label"), clientWidth: w.clientWidth, scrollWidth: w.scrollWidth })) }; });
    const storedG = await waitStored((f) => f.twItems[7]?.itemId.length === 2000, "huge item saved");
    await verify("huge-values-handled", async () => {
      assert.equal(HUGE_ID.length, 2000);
      assert.equal(storedG.twItems[7].itemId.length, 2000, "the huge id is saved whole");
      assert.equal(storedG.twItems[7].description.length, 2000, "the huge description is saved whole");
      assert.equal(await row8().getByLabel("Temporary works item", { exact: true }).inputValue().then((v) => v.length), 2000);
      assert.deepEqual(liftRow(G, "L5"), ["L5", "3000000000", "8000", "37500000%", "No"], JSON.stringify(G.lifts));
      assert.ok(G.engine.includes(S.over("L5", "3000000000", "8000")), JSON.stringify(G.engine.filter((s) => s.includes("L5"))));
      assert.ok(G.packages.some((p) => p.id === HUGE_ID && p.status === "checked" && p.cells[0] === HUGE_ID), "the huge item has its own package row (it is linked to TW-1's package)");
      assert.ok(overflow.pageScrollWidth <= overflow.innerWidth, `the page is no wider than the window: ${JSON.stringify(overflow)}`);
      return overflow;
    });
    await shot("13-huge.png", "Self-walk, huge: a 2000-character item id and a lift of 3,000,000,000 kg; the lift is over capacity and the page keeps to the window", sectionEl().locator('[aria-label="Crane lifts table"]'), "start");
    // Past the limits: a mass above 1,000,000,000 kg, too many decimals and not a number are each refused in words; nothing is saved from them.
    const load5 = () => section("Lift 5").getByLabel("Lift load (kg)", { exact: true });
    const limits = [];
    for (const [value, expected] of [["1000000000.001", "Lift 5 load: value is outside the supported numeric range."], ["5000.0001", "Lift 5 load: enter at most 3 decimal places."], ["abc", "Lift 5 load: enter an explicit decimal value."]]) {
      await fill(load5(), value);
      const out = await calculate();
      limits.push({ value, expected, errorText: out.errorText });
    }
    await shot("14-limits-refused.png", "Self-walk, past the limits: not a number is refused in words (a mass above 1,000,000,000 kg and four decimals were refused the same way)", form.locator('[data-construction-error="true"]'), "center");
    await fill(load5(), "1000000000");
    await calcOk("after restoring the huge load");
    const H = await snap();
    await verify("values-past-the-limits-refused", async () => {
      for (const l of limits) assert.equal(l.errorText, l.expected, JSON.stringify(limits));
      assert.deepEqual(liftRow(H, "L5"), liftRow(G, "L5"), "restoring the value restores the result");
      return { limits };
    });
    // Reload with the huge item and lift in place: the saved draft is whole and a fresh calculation says the same.
    await waitStored((f) => f.twLifts.length === 5 && f.twLifts[4].loadKg === "1000000000", "restored value saved");
    await page.reload();
    await settle();
    await openWorksheet();
    await calcOk("after the second reload");
    const I = await snap();
    run.found.afterSecondReload = { sameAsBefore: JSON.stringify(I) === JSON.stringify(H), packages: I.packages.map((p) => [p.id.length > 20 ? `${p.id.slice(0, 20)}...(${p.id.length})` : p.id, p.status]) };
    await verify("huge-values-survive-reload", async () => {
      assert.deepEqual(I, H, "after the reload a fresh calculation says the same as before it");
      const stored = await storedForm();
      assert.equal(stored.twItems[7].itemId.length, 2000);
      assert.equal(stored.twItems[7].description.length, 2000);
      assert.equal(stored.twLifts.length, 5);
      return { items: stored.twItems.length, lifts: stored.twLifts.length };
    });
    await verify("over-limit-text-refused-not-saved", async () => {
      // Last step: one character more than the 2000-character field limit. The host refuses it in an alert, locks the worksheet and offers
      // a download of the unsaved inputs; the saved draft is left at 2000 characters; after a reload the last saved draft is back, usable.
      await fill(row8().getByLabel("Temporary works description", { exact: true }), `${HUGE_DESC}x`);
      await page.waitForTimeout(500);
      const hostAlert = page.locator('.industry-draft-host > div.industry-error[role="alert"]');
      const alertShown = (await hostAlert.count()) > 0;
      const alertText = alertShown ? flat(await hostAlert.first().innerText()) : "";
      const locked = await row8().getByLabel("Temporary works description", { exact: true }).isDisabled();
      const saveState = await page.locator(".industry-draft-host").getAttribute("data-draft-save");
      const downloadOffered = (await page.locator('.industry-draft-host button:text-is("Download unsaved inputs")').count()) > 0;
      const after = await storedForm();
      await shot("15-over-limit-refused.png", "Self-walk, over the limit: a description one character past 2000 is refused in an alert, the worksheet is locked and the inputs can be downloaded", hostAlert, "start");
      await page.reload();
      await settle();
      await openWorksheet();
      const desc = row8().getByLabel("Temporary works description", { exact: true });
      const reLength = (await desc.inputValue()).length, reLocked = await desc.isDisabled();
      assert.ok(alertShown, "an alert is shown for an over-limit field");
      assert.match(alertText, /2000/, alertText.slice(0, 300));
      assert.ok(downloadOffered, "a way to keep the unsaved inputs is offered");
      assert.equal(locked, true, "the worksheet is locked while the draft is not saved");
      assert.equal(saveState, "error");
      assert.equal(after.twItems[7].description.length, 2000, `the saved description is not changed or truncated: ${after.twItems[7].description.length}`);
      assert.equal(reLength, 2000, "after a reload the last saved description is back, whole");
      assert.equal(reLocked, false, "after a reload the worksheet is usable again");
      return { alertText: alertText.slice(0, 300), savedLength: after.twItems[7].description.length, reLength };
    });
  } catch (error) {
    run.failure = String(error.stack ?? error).split("\n").slice(0, 8).join("\n");
  } finally {
    await context.close();
    rmSync(profile, { recursive: true, force: true });
    evidence.runs.push(run);
  }
}

let restored = [];
let setupFailure = null;
try {
  if (evidence.source.changes !== "") throw new Error(`the source is not clean before the run: ${evidence.source.changes}`);
  if (redVariant) { applyBreak(redVariant); await new Promise((r) => setTimeout(r, 2500)); evidence.break.diffWhileBroken = git(["diff", "--", "src"]); }
  if (sequential) { for (const spec of RUNS) await runOne(spec); } else await Promise.all(RUNS.map((spec) => runOne(spec)));
} catch (error) {
  setupFailure = error;
} finally {
  restored = restoreAll();
  await new Promise((r) => setTimeout(r, 1500));
}
evidence.runs.sort((a, b) => RUNS.findIndex((r) => r.name === a.name) - RUNS.findIndex((r) => r.name === b.name));
evidence.completedAt = new Date().toISOString();
evidence.source.changesAfterRun = gitChanges();
if (redVariant) evidence.break.restored = restored;
const failedIds = (r) => r.checks.filter((c) => !c.pass).map((c) => c.id);
let result, ok;
if (setupFailure) { result = "FAIL"; evidence.failure = String(setupFailure.stack ?? setupFailure).split("\n").slice(0, 6).join("\n"); ok = false; }
else if (!redVariant) {
  ok = evidence.runs.length === RUNS.length && evidence.runs.every((r) => !r.failure && failedIds(r).length === 0 && CHECKS.every((id) => r.checks.some((c) => c.id === id && c.pass))) && evidence.browserErrors.length === 0 && evidence.source.changes === "" && evidence.source.changesAfterRun === "";
  result = ok ? "PASS" : "FAIL";
} else {
  const { mustFail, mayFail } = BREAKS[redVariant];
  evidence.break.perRun = evidence.runs.map((r) => ({ name: r.name, failedChecks: failedIds(r), passedChecks: r.checks.filter((c) => c.pass).length, threw: r.failure }));
  ok = evidence.runs.length === RUNS.length && evidence.runs.every((r) => !r.failure && CHECKS.every((id) => r.checks.some((c) => c.id === id)) && mustFail.every((id) => failedIds(r).includes(id)) && failedIds(r).every((id) => mustFail.includes(id) || mayFail.includes(id)))
    && restored.length > 0 && restored.every((x) => x.identical) && evidence.source.changesAfterRun === "" && git(["diff", "--stat", "--", "src"]) === "";
  result = ok ? "EXPECTED-RED-CONFIRMED" : "EXPECTED-RED-NOT-CONFIRMED";
}
evidence.result = result;
writeFileSync(join(browserDir, `${outName}.json`), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${result} (${evidence.mode}): ${evidence.runs.map((r) => `${r.name} ${r.checks.filter((c) => c.pass).length}/${r.checks.length} checks passed${failedIds(r).length ? `, failed: ${failedIds(r).join(" ")}` : ""}${r.failure ? `, THREW: ${r.failure.split("\n").slice(0, 3).join(" | ")}` : ""}`).join("; ")}; browser errors ${evidence.browserErrors.length}; source clean after: ${evidence.source.changesAfterRun === "" && git(["diff", "--stat", "--", "src"]) === ""}${evidence.failure ? `\n${evidence.failure}` : ""}`);
if (evidence.browserErrors.length) console.log(evidence.browserErrors.slice(0, 6).join("\n"));
process.exit(ok ? 0 : 1);
