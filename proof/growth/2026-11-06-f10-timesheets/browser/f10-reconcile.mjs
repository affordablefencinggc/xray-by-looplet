// F-10 Crew timesheets and productivity: "Approved hours reconcile work package quantities." (wk-ph01, 2026-11-06)
// One journey on the synthetic T-11 room drawing (400 pt scale bar = 10 m), real pointer events on the drawing for the scale and the runs, real typing
// and native select choice in the forms, at desktop 1280x800 and tablet 834x1112. What it adds to the 2026-10-29 journey (the happy path: 19 hours,
// 14 approved, 17.5 m, 1.25): the ordinary ugly cases and the stored-data cases, every expected figure computed in this file from the typed inputs
// by integer arithmetic (hundredths of an hour), never read from the app:
//   exact hundredths (0.07 + 0.14 approved reads 0.21, a thousand entries of 0.07 read 70), an approval by the worker, dated before the work, or
//   half entered; a duplicate entry id; the same worker, day and code twice; a worker over 24 hours in a day; zero approved hours (Unknown, not zero);
//   an approver whose name differs only in case; two cost codes linked to two takeoff items, a typed quantity, an output for an unknown cost code;
//   the installed quantity following the takeoff (a run un-assigned and assigned again, an item removed and brought back with Undo); refusals in
//   words (25 hours, three decimals, an impossible date); a reload; a project backup and its restore; a thousand-entry saved draft.
// Checks are soft (a failed one is recorded and the journey goes on). Each check carries tags naming what it depends on; an --expect-red variant
// carries tags too and exactly the checks sharing a tag must fail.
// Usage: node f10-reconcile.mjs [baseUrl] [outName] [--expect-red[=variant]]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { BAR_PT, BAR_Y, BAR_M, M_PER_PT, OUTER } from "../../2026-10-22-t11-stock-lengths-packs/fixture/geometry.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-11-06-f10-timesheets";
const fixturePath = resolve(packageDir, "..", "2026-10-22-t11-stock-lengths-packs", "fixture", "Synthetic-T11-Room.pdf");
const argv = process.argv.slice(2);
const redFlag = argv.find((a) => a === "--expect-red" || a.startsWith("--expect-red="));
const positional = argv.filter((a) => !a.startsWith("--"));
const baseUrl = positional[0] ?? "http://127.0.0.1:8122/";
const redVariant = redFlag ? (redFlag.includes("=") ? redFlag.split("=")[1] : "self-approval-allowed") : null;
const outName = positional[1] ?? (redVariant ? `expect-red-${redVariant}` : "green");
const runsRoot = `runs-${outName}`;
const pdf = readFileSync(fixturePath), pdfSha = createHash("sha256").update(pdf).digest("hex");

// One deliberate one-line break per variant. Each find text must occur exactly once; the originals are restored byte for byte.
const CT = "src/studio/industries/construction/crewTimesheets.ts", CF = "src/studio/industries/construction/constructionForm.ts";
const CR = "src/studio/industries/construction/ConstructionDraftResult.tsx", PB = "src/studio/projectBackupStorage.ts", DS = "src/studio/industries/draftStorage.ts";
const BREAKS = {
  "self-approval-allowed": { layer: "the approval rule (crewTimesheets.ts)", tags: ["approval-rule"], why: "a worker approving their own hours counts as approved",
    edits: [{ file: CT, find: "else if (entry.approvedBy === entry.worker) issues.push(", replace: "else if (false) issues.push(" }] },
  "approval-before-work-allowed": { layer: "the approval date rule (crewTimesheets.ts)", tags: ["approval-date"], why: "an approval dated before the day worked counts as approved",
    edits: [{ file: CT, find: "if (entry.approvedOn < entry.workDate) issues.push(", replace: "if (false) issues.push(" }] },
  "hours-as-floats": { layer: "the exact hundredths (crewTimesheets.ts)", tags: ["exact"], why: "hours are summed as floating point numbers instead of whole hundredths",
    edits: [{ file: CT, liveFind: "const centi = (value) => Math.round(value * 100);", find: "const centi = (value: number) => Math.round(value * 100);", replace: "const centi = (value: number) => value * 100;" }] },
  "productivity-on-total-hours": { layer: "productivity (crewTimesheets.ts)", tags: ["productivity"], why: "productivity divides by every typed hour, not the approved hours",
    edits: [{ file: CT, liveFind: "productivityPerHour: installedQty === null || approvedCenti === 0 ? null : installedQty / (approvedCenti / 100)", find: "productivityPerHour: installedQty === null || approvedCenti === 0 ? null : installedQty / (approvedCenti / 100),", replace: "productivityPerHour: installedQty === null || approvedCenti === 0 ? null : installedQty / (totalCenti / 100)," }] },
  "zero-approved-reads-infinite": { layer: "Unknown, not zero (crewTimesheets.ts)", tags: ["unknown"], why: "a code with no approved hours divides by zero instead of reading Unknown",
    edits: [{ file: CT, find: "productivityPerHour: installedQty === null || approvedCenti === 0 ? null :", replace: "productivityPerHour: installedQty === null ? null :" }] },
  "duplicate-id-counted": { layer: "duplicate entry ids (crewTimesheets.ts)", tags: ["duplicate"], why: "an entry whose id was already used is counted again",
    edits: [{ file: CT, find: "if (ids.has(entry.entryId)) {", replace: "if (false) {" }] },
  "over-24-hours-silent": { layer: "the 24 hour check (crewTimesheets.ts)", tags: ["over24"], why: "a worker over 24 hours in a day is no longer reported",
    edits: [{ file: CT, find: "if (total > 2400) {", replace: "if (total > 240000) {" }] },
  "link-reads-counts": { layer: "the takeoff link (constructionForm.ts)", tags: ["takeoff-link"], why: "a linked cost code takes the number of counted measurements as its installed quantity instead of the measured quantity",
    edits: [{ file: CF, liveFind: "const measuredMilli = Math.round(found.measuredQty * 1e3);", find: "const measuredMilli = Math.round(found.measuredQty * 1000);", replace: "const measuredMilli = Math.round(found.countedMeasurements * 1000);" }] },
  "approved-column-shows-total": { layer: "the result panel (ConstructionDraftResult.tsx)", tags: ["display"], why: "the Approved column shows the total hours",
    edits: [{ file: CR, liveFind: "_jsxDEV(\"td\", { children: row.approvedHours }", find: "<td>{row.approvedHours}</td>", replace: "<td>{row.totalHours}</td>" }] },
  "backup-drops-drafts": { layer: "the backup (projectBackupStorage.ts)", tags: ["restore"], why: "a project backup no longer captures the industry drafts, so a restore brings back no worksheet",
    edits: [{ file: PB, find: "industryDrafts: localStorage.getItem(industryDraftKey(jobId)),", replace: "industryDrafts: null," }] },
  "draft-save-drops-approval": { layer: "the saved draft (draftStorage.ts)", tags: ["persist"], why: "the saved worksheet draft stores every approver blank, so a reload or a restore finds unapproved hours",
    edits: [{ file: DS, find: "localStorage.setItem(key, JSON.stringify(next));", replace: 'localStorage.setItem(key, JSON.stringify(next, (k, v) => k === "approvedBy" ? "" : v));' }] },
};
if (redVariant && !BREAKS[redVariant]) { console.error(`unknown --expect-red variant ${redVariant}; known: ${Object.keys(BREAKS).join(", ")}`); process.exit(2); }

const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const sha = (v) => createHash("sha256").update(v).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }).trim(); } catch (error) { return `git failed: ${error.message}`; } };
const gitChanges = () => git(["status", "--porcelain", "--untracked-files=all", "--", ".", `:(exclude)${packageRel}`]);
const flat = (s) => s.replace(/\s+/g, " ").trim();
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

// ---------------------------------------------------------------- the inputs, and every expected figure computed from them
const TOP = [OUTER[0], OUTER[1]], RIGHT = [OUTER[1], OUTER[2]], BOTTOM = [OUTER[2], OUTER[3]];
const lengthM = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) * M_PER_PT;
const FRAMING_M = lengthM(TOP) + lengthM(RIGHT), LINING_M = lengthM(BOTTOM);                      // 10 + 7.5 = 17.5 and 10
const E = (id, worker, date, code, hours, by = "", on = "") => ({ id, worker, date, code, hours, by, on });
const ENTRIES = [
  E("E1", "Sam", "2026-10-20", "FRAME", "0.07", "Foreman", "2026-10-20"),
  E("E2", "Alex", "2026-10-20", "FRAME", "0.14", "Foreman", "2026-10-21"),
  E("E3", "Jo", "2026-10-20", "FRAME", "4.35", "Jo", "2026-10-20"),                              // approved by the worker
  E("E4", "Kim", "2026-10-20", "FRAME", "0.57", "Foreman", "2026-10-19"),                        // approved the day before the work
  E("E5", "Ann", "2026-10-20", "LINING", "14", "Foreman", "2026-10-20"),
  E("E6", "Ann", "2026-10-20", "PAINT", "12"),                                                    // Ann: 14 + 12 = 26 hours in the day
  E("E5", "Bob", "2026-10-20", "LINING", "5", "Foreman", "2026-10-20"),                          // the id E5 again
  E("E8", "Cy", "2026-10-20", "LINING", "3", "Foreman", ""),                                      // half an approval
  E("E9", "Cy", "2026-10-20", "LINING", "2", "Foreman", "2026-10-20"),                           // Cy, the day and the code a second time
  E("E10", "Lee", "2026-10-20", "TRIM", "1", "lee", "2026-10-20"),                               // the worker's own name in another case
];
const OUTPUTS = [{ code: "FRAME", item: "Framing installed" }, { code: "LINING", item: "Lining installed" }, { code: "PAINT", unit: "m2", qty: "40" }, { code: "GHOST", unit: "m", qty: "5" }];
const centi = (h) => Math.round(Number(h) * 100);                                              // whole hundredths of an hour
function expectFrom(entries, installed) {
  const seen = new Set(), codes = new Map(), issues = [], perDay = new Map(), seenTriple = new Set(), twice = new Set();
  for (const e of entries) {
    if (seen.has(e.id)) { issues.push(`Timesheet entry ${e.id} is listed more than once. Only the first entry is counted.`); continue; }
    seen.add(e.id);
    const c = centi(e.hours), row = codes.get(e.code) ?? { total: 0, approved: 0 };
    row.total += c; codes.set(e.code, row);
    const day = `${e.worker}|${e.date}`; perDay.set(day, (perDay.get(day) ?? 0) + c);
    const half = (e.by === "") !== (e.on === "");
    if (half) issues.push(`Timesheet entry ${e.id} has only part of an approval: enter both who approved it and the date. Its hours are not counted as approved.`);
    else if (e.by !== "") {
      if (e.on < e.date) issues.push(`Timesheet entry ${e.id} is dated as approved on ${e.on}, before the work on ${e.date}. Its hours are not counted as approved.`);
      else if (e.by === e.worker) issues.push(`Timesheet entry ${e.id} is approved by ${e.worker}, the worker it is for. Its hours are not counted as approved.`);
      else row.approved += c;
    }
    const triple = `${day}|${e.code}`;
    if (seenTriple.has(triple) && !twice.has(triple)) { issues.push(`${e.worker} has more than one entry for cost code ${e.code} on ${e.date}. Check it is not entered twice.`); twice.add(triple); }
    seenTriple.add(triple);
  }
  for (const [k, v] of perDay) if (v > 2400) { const [w, d] = k.split("|"); issues.push(`${w} has ${v / 100} hours recorded on ${d}, more than the 24 hours in a day. The hours are still counted so the figure stays visible.`); }
  const rows = {};
  for (const [code, r] of codes) {
    const inst = installed[code] ?? null;
    rows[code] = { total: r.total / 100, approved: r.approved / 100, notApproved: (r.total - r.approved) / 100, installed: inst, perHour: inst === null || r.approved === 0 ? null : Number((inst / (r.approved / 100)).toFixed(3)) };
  }
  const total = [...codes.values()].reduce((s, r) => s + r.total, 0) / 100, approved = [...codes.values()].reduce((s, r) => s + r.approved, 0) / 100;
  return { rows, total, approved, issues };
}
const INSTALLED = { FRAME: FRAMING_M, LINING: LINING_M, PAINT: 40 };
const GHOST = "An installed quantity is given for cost code GHOST, but no timesheet entry uses that cost code.";
const BASE = expectFrom(ENTRIES, INSTALLED);                                                      // 36 hours, 17.3 approved
const BASE_ISSUES = [...BASE.issues, GHOST].sort();
const LESS = expectFrom(ENTRIES, { ...INSTALLED, FRAME: lengthM(TOP) });                          // Run 02 not assigned: 10 m framing
const MISSING = expectFrom(ENTRIES, { FRAME: FRAMING_M, PAINT: 40 });                             // Lining item removed
const LINING_GONE = "Cost code LINING was linked to a takeoff item that is no longer in the project, so its installed quantity is unknown.";
const BULK_N = 1000, BULK_HOURS = "0.07";
const BULK_ENTRIES = Array.from({ length: BULK_N }, (_, i) => E(`B${String(i + 1).padStart(4, "0")}`, "Bulk", "2026-10-21", "BULK", BULK_HOURS, "Foreman", "2026-10-21"));
const ALL_ENTRIES = [...ENTRIES, ...BULK_ENTRIES];
const BULK = expectFrom(ALL_ENTRIES, { ...INSTALLED, BULK: 25 });
const BULK_ISSUES = [...BULK.issues, GHOST].sort();
const fmtN = (n) => String(Number(n.toFixed(3)));
const SUMMARY = (x) => `${fmtN(x.total)} hours in total, ${fmtN(x.approved)} approved.`;
const evidence = {
  schema: "xray.f10.reconcile/v1", mode: redVariant ? `expect-red:${redVariant}` : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), branch: git(["rev-parse", "--abbrev-ref", "HEAD"]), changes: gitChanges() },
  harness: { file: "browser/f10-reconcile.mjs", sha256: sha(readFileSync(import.meta.filename)) },
  fixture: { name: "Synthetic-T11-Room.pdf", from: "proof/growth/2026-10-22-t11-stock-lengths-packs/fixture/", bytes: pdf.length, sha256: pdfSha, mPerPt: M_PER_PT, framingM: FRAMING_M, liningM: LINING_M },
  expected: { base: BASE, baseIssues: BASE_ISSUES, lessFraming: LESS.rows.FRAME, bulk: { total: BULK.total, approved: BULK.approved, bulkRow: BULK.rows.BULK } },
  input: "Playwright page.mouse (trusted pointer events) on the drawing for the scale and the runs; locator clicks, typing and native select choice for the forms; installed Chrome, headless, a fresh on-disk profile per run.",
  runs: [], browserErrors: [], observations: [],
};
if (redVariant) evidence.break = { variant: redVariant, layer: BREAKS[redVariant].layer, why: BREAKS[redVariant].why, tags: BREAKS[redVariant].tags, edits: BREAKS[redVariant].edits.map((e) => ({ file: e.file, find: e.find, replace: e.replace })) };
if (process.argv.includes("--figures")) { console.log(JSON.stringify(evidence.expected, null, 1)); process.exit(0); }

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
  const profile = mkdtempSync(join(tmpdir(), "xray-f10-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], failure: null };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  // Pointer lock confines the owner's real mouse (Chrome on Windows, even headless): refused in automated runs.
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  try {
    const page = context.pages()[0] ?? await context.newPage();
    page.setDefaultTimeout(30_000);
    page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
    page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
    const verify = async (id, tags, fn) => {
      try { const detail = await fn(); run.checks.push({ id, tags, pass: true, ...(detail ?? {}) }); }
      catch (error) { if (error instanceof assert.AssertionError) run.checks.push({ id, tags, pass: false, message: String(error.message).slice(0, 1500) }); else throw error; }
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
    const poll = async (body, arg, label) => {
      for (let i = 0; i < 100; i += 1) {
        const ok = await page.evaluate(async ({ body, arg }) => { const { useStudio } = await import("/src/studio/store.ts"); return new Function("s", "arg", body)(useStudio.getState(), arg); }, { body, arg });
        if (ok) return;
        await page.waitForTimeout(200);
      }
      throw new Error(`timed out: ${label}`);
    };
    const toScreen = ([x, y]) => page.evaluate(([x, y, w, h]) => { const img = document.querySelector('.measure-document-preview[data-source-ready="true"] img.document-source-page'); const r = img.getBoundingClientRect(); return { x: r.left + x / w * r.width, y: r.top + y / h * r.height }; }, [x, y, 1191, 842]);
    const focusSheet = async () => { await page.locator(".measure-document-preview .document-preview-viewport").first().evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(350); };
    const tap = async (pt) => { const p = await toScreen(pt); await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(220); };
    const tapAll = async (pts) => { await focusSheet(); for (const pt of pts) await tap(pt); };
    const runSelect = (label) => page.locator(`select[aria-label="Item for ${label}"]`);
    const assignRun = async (runLabel, itemName) => {
      const select = runSelect(runLabel);
      const options = await select.locator("option").evaluateAll((list) => list.map((o) => ({ value: o.value, text: o.textContent })).filter((o) => o.value));
      await choose(select, options.find((o) => o.text === itemName).value);
    };
    const traceRun = async (points, count) => {
      await press(page.getByRole("button", { name: /^Run/ }).first());
      await tapAll(points);
      await press(page.getByRole("button", { name: "Finish trace", exact: true }));
      await poll("return s.job.runs.length === arg", count, `run ${count} traced`);
    };
    const addItem = async (name) => {
      await fill(page.getByPlaceholder("e.g. Boundary fence"), name);
      await choose(page.locator('select:has(option[value="area"])').first(), "length");
      await press(page.getByRole("button", { name: "Add item", exact: true }));
      await poll("return (s.job.takeoffItems ?? []).some((i) => i.name === arg)", name, `item ${name} added`);
    };
    const toTakeoff = async () => { await press(page.getByLabel("Main workflow").getByRole("button", { name: "Takeoff", exact: true })); await page.locator('.measure-document-preview[data-source-ready="true"]').waitFor({ timeout: 30_000 }); };

    // ---- the worksheet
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
    const SHEET = '[data-construction-section="crew-timesheets"]';
    const calc = async () => {
      await press(form.getByRole("button", { name: "Calculate construction draft", exact: true }));
      await form.locator("[data-construction-result], [data-construction-error]").first().waitFor();
      await page.waitForTimeout(500);
      return read();
    };
    const ensureCalculated = async () => ((await form.locator("[data-construction-result], [data-construction-error]").count()) === 0 ? calc() : read());
    // What the timesheet section shows, read from the page (never from the app's state).
    const read = () => page.evaluate(() => {
      const f = (s) => s.replace(/\s+/g, " ").trim();
      const root = document.querySelector(".industry-workbench form[data-construction-worksheet]");
      const err = root?.querySelector("[data-construction-error]");
      const sec = root?.querySelector('[data-construction-section="crew-timesheets"]');
      const rows = {};
      if (sec) for (const tr of sec.querySelectorAll("tbody tr")) { const cells = [...tr.querySelectorAll("td")].map((td) => f(td.innerText)); rows[cells[0]] = cells; }
      return { error: err ? f(err.innerText) : "", present: Boolean(sec), summary: sec ? f(sec.querySelector("p").innerText) : "",
        rows, lines: sec ? [...sec.querySelectorAll("ul > li")].map((li) => f(li.innerText)) : [], text: sec ? f(sec.innerText) : "" };
    });
    // "Per approved hour" cell text for a number: three places at most, trailing zeros dropped; Unknown when null.
    const cell = (n) => (n === null ? "Unknown" : fmtN(n));
    const rowCells = (code, r, installedLabel) => [code, fmtN(r.total), fmtN(r.approved), fmtN(r.notApproved), r.unit ?? "Unknown", installedLabel, cell(r.perHour)];
    const addEntry = async (i, e) => {
      await press(form.getByRole("button", { name: "Add timesheet entry", exact: true }));
      const row = section(`Timesheet entry ${i}`);
      for (const [label, value] of [["Timesheet entry", e.id], ["Timesheet worker", e.worker], ["Timesheet date", e.date], ["Timesheet cost code", e.code], ["Timesheet hours", e.hours], ["Timesheet approved by", e.by], ["Timesheet approved date", e.on]])
        if (value !== "") await fill(row.getByLabel(label, { exact: true }), value);
    };
    const storedForm = () => page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("xray.industry-drafts.v1:"));
      if (!key) return null;
      const f = JSON.parse(localStorage.getItem(key)).drafts.construction?.form;
      return f ? { key, entries: f.timesheetEntries, outputs: f.timesheetOutputs } : null;
    });
    const waitStored = async (ok, label) => { let last = null; for (let i = 0; i < 40; i += 1) { last = await storedForm(); if (last && ok(last)) return last; await page.waitForTimeout(250); } throw new Error(`timed out waiting for the saved draft: ${label}`); };
    const frameRowOk = (seen, r, label = "") => assert.deepEqual(seen.rows.FRAME, rowCells("FRAME", { ...r, unit: "m" }, `${fmtN(r.installed)} (measured: Framing installed)`), label);

    await page.goto(baseUrl, { timeout: 90_000 });
    await settle();

    // ---- 1. The installed work is measured: scale locked, two takeoff items, three runs traced with real pointer events and assigned.
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name: "Open drawing", exact: true }).click()]);
    await chooser.setFiles({ name: "Synthetic-T11-Room.pdf", mimeType: "application/pdf", buffer: pdf });
    await poll("return s.activePlanBinary?.sha256 === arg && s.lastSavedJobRevision === s.job.revision", pdfSha, "drawing opened and saved");
    await toTakeoff();
    await focusSheet();
    await fill(page.getByPlaceholder("e.g. 5.4"), String(BAR_M));
    await press(page.getByRole("button", { name: "Pick two points", exact: true }));
    await tapAll([[100, BAR_Y], [100 + BAR_PT, BAR_Y]]);
    await press(page.getByRole("button", { name: "Lock scale", exact: true }));
    await poll("return s.currentCalibration.locked", null, "scale locked");
    await addItem("Framing installed");
    await addItem("Lining installed");
    await traceRun(TOP, 1);
    await traceRun(RIGHT, 2);
    await traceRun(BOTTOM, 3);
    const runLabels = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.map((r) => r.label));
    await assignRun(runLabels[0], "Framing installed");
    await assignRun(runLabels[1], "Framing installed");
    await assignRun(runLabels[2], "Lining installed");
    await poll("return (s.job.takeoffAssignments ?? []).length === 3", null, "three runs assigned");
    // T-06: the framing item is let as a work package; the field is typed in the takeoff.
    const pkg = page.getByLabel("Work package for Framing installed", { exact: true });
    await pkg.scrollIntoViewIfNeeded(); await pkg.click(); await pkg.fill("Framing package"); await pkg.press("Enter");
    await poll("return (s.job.takeoffItems ?? []).some((i) => i.name === 'Framing installed' && i.workPackage === 'Framing package')", null, "work package typed");
    await shot("01-takeoff-measured.png", "Takeoff: scale locked, three runs traced on the synthetic room with real pointer events (Run 03 selected, 10.00 m); evidence counts Measurements 3", page.locator(".measure-document-preview").first(), "center");
    await shot("01b-takeoff-items-and-work-package.png", "Takeoff items: Framing installed typed into the work package Framing package (the field this proof reads), beside Lining installed", pkg, "center");

    // ---- 2. The worksheet: ten timesheet entries and four outputs typed in.
    await openWorksheet();
    const note = flat(await form.locator("[data-timesheet-takeoff-note]").innerText());
    await verify("worksheet-offers-the-two-takeoff-items", [], async () => assert.match(note, /A cost code can take its installed quantity from one of the 2 takeoff items in this project, as measured on Synthetic-T11-Room\.pdf\./, note));
    for (const [i, e] of ENTRIES.entries()) await addEntry(i + 1, e);
    for (const [i, o] of OUTPUTS.entries()) {
      await press(form.getByRole("button", { name: "Add output", exact: true }));
      const sec = section(`Output ${i + 1}`);
      await fill(sec.getByLabel("Output cost code", { exact: true }), o.code);
      if (o.item) {
        const link = sec.getByLabel("Output measured by", { exact: true });
        const options = (await link.locator("option").allInnerTexts()).map(flat);
        if (i === 0) await verify("output-list-offers-items-not-work-packages", [], async () => {
          assert.deepEqual(options, ["Typed below (not from the project's takeoff)", "Framing installed (m)", "Lining installed (m)"], JSON.stringify(options));
          assert.ok(!options.some((t) => /package/i.test(t)), "no work package is offered");
          evidence.observations.push({ run: spec.name, note: "the Output measured by list holds takeoff items, not work packages; Framing installed is typed into the work package 'Framing package' and the list does not say so", options });
        });
        const id = await page.evaluate(async (name) => (await import("/src/studio/store.ts")).useStudio.getState().job.takeoffItems.find((it) => it.name === name).id, o.item);
        await choose(link, id);
      } else {
        await fill(sec.getByLabel("Output unit", { exact: true }), o.unit);
        await fill(sec.getByLabel("Output installed quantity (optional)", { exact: true }), o.qty);
      }
    }
    await shot("02-entries-and-outputs.png", "The end of the worksheet entries: Output 3 (PAINT, m2, typed 40) and Output 4 (GHOST, m, typed 5) after ten timesheet entries and two outputs measured by the takeoff items", section("Output 4"), "end");

    // ---- 3. Calculate: every figure from the typed inputs.
    let seen = await calc();
    await verify("summary-hours-exact", ["approval-rule","approval-date","duplicate"], async () => assert.equal(seen.summary, SUMMARY(BASE), seen.summary));
    await verify("frame-row-approved-0.21-exact", ["approval-rule","approval-date","exact","productivity","takeoff-link","display"], async () => frameRowOk(seen, { ...BASE.rows.FRAME }, JSON.stringify(seen.rows.FRAME)));
    await verify("frame-productivity-on-approved-hours", ["approval-rule","approval-date","productivity","takeoff-link"], async () => assert.equal(seen.rows.FRAME?.[6], cell(BASE.rows.FRAME.perHour)));
    await verify("lining-row-duplicate-not-counted", ["duplicate","productivity","takeoff-link","display"], async () => assert.deepEqual(seen.rows.LINING, rowCells("LINING", { ...BASE.rows.LINING, unit: "m" }, `${fmtN(LINING_M)} (measured: Lining installed)`), JSON.stringify(seen.rows.LINING)));
    await verify("paint-no-approved-hours-reads-unknown-not-zero", ["unknown","display"], async () => assert.deepEqual(seen.rows.PAINT, rowCells("PAINT", { ...BASE.rows.PAINT, unit: "m2" }, "40"), JSON.stringify(seen.rows.PAINT)));
    await verify("trim-no-output-reads-unknown", [], async () => assert.deepEqual(seen.rows.TRIM, rowCells("TRIM", BASE.rows.TRIM, "Unknown"), JSON.stringify(seen.rows.TRIM)));
    await verify("every-issue-in-words-and-nothing-else", ["approval-rule","approval-date","duplicate","over24"], async () => {
      assert.deepEqual([...seen.lines].sort(), BASE_ISSUES, seen.lines.join(" | "));
      assert.ok(!/self-approved|approved-before|\{|undefined|NaN/.test(seen.text), "no raw issue kind or JSON");
    });
    await verify("approver-in-another-case-counts-as-someone-else", [], async () => {
      assert.equal(seen.rows.TRIM?.[2], "1", "Lee approved by lee counts as approved: names match as exact text");
      evidence.observations.push({ run: spec.name, note: "a worker's own name in another case (Lee approved by lee) counts as approval by someone else: names match as exact text and there is no sign-in", trimApproved: seen.rows.TRIM?.[2] });
    });
    await shot("03-result.png", "36 hours, 17.3 approved; FRAME 4 / 0.3 / 3.7 with 17.5 m measured and 58.333 per approved hour; LINING 19 / 16 with 10 m and 0.625; PAINT Unknown per approved hour; every issue in words", page.locator(SHEET), "start");
    await shot("03b-issues.png", "The eight issue sentences: duplicate id, approval by the worker, approval before the work, half an approval, a second entry for the same worker, day and code, 26 hours in a day, an installed quantity for a code nobody worked", page.locator(`${SHEET} ul`).first(), "center");

    // ---- 4. The installed quantity follows the takeoff: Run 02 un-assigned, the result is cleared by the edit, then assigned again.
    await toTakeoff();
    await focusSheet();
    await choose(runSelect(runLabels[1]), "");
    await poll("return (s.job.takeoffAssignments ?? []).length === 2", null, "run 2 un-assigned");
    await openWorksheet();
    seen = await calc();
    await verify("installed-follows-an-unassigned-run", ["approval-rule","approval-date","exact","productivity","duplicate","takeoff-link","display","persist"], async () => { frameRowOk(seen, LESS.rows.FRAME, JSON.stringify(seen.rows.FRAME)); assert.equal(seen.summary, SUMMARY(LESS)); });
    await toTakeoff();
    await focusSheet();
    await assignRun(runLabels[1], "Framing installed");
    await poll("return (s.job.takeoffAssignments ?? []).length === 3", null, "run 2 assigned again");
    await openWorksheet();
    seen = await calc();
    await verify("installed-back-after-assigning-the-run-again", ["approval-rule","approval-date","exact","productivity","takeoff-link","display","persist"], async () => frameRowOk(seen, BASE.rows.FRAME, JSON.stringify(seen.rows.FRAME)));

    // ---- 5. A takeoff item removed while a cost code is linked to it: said in words, Unknown, and one Undo brings the item and the figure back.
    await toTakeoff();
    await press(page.getByRole("button", { name: "Remove Lining installed", exact: true }));
    const confirm = page.getByRole("button", { name: /^(Remove|Confirm|Delete)/ }).filter({ hasNotText: "Remove Lining installed" });
    if (await confirm.count()) await press(confirm.first());
    await poll("return !(s.job.takeoffItems ?? []).some((i) => i.name === 'Lining installed')", null, "item removed");
    await openWorksheet();
    seen = await calc();
    await verify("removed-takeoff-item-said-in-words-installed-unknown", ["approval-rule","approval-date","exact","productivity","duplicate","takeoff-link","display","persist"], async () => {
      assert.ok(seen.lines.includes(LINING_GONE), seen.lines.join(" | "));
      assert.deepEqual(seen.rows.LINING, rowCells("LINING", { ...BASE.rows.LINING, unit: "m", perHour: null }, "Unknown"), JSON.stringify(seen.rows.LINING));
      frameRowOk(seen, MISSING.rows.FRAME);
    });
    await shot("04-takeoff-item-removed.png", "Lining installed removed from the takeoff while LINING is linked to it: the sentence names the cost code, its installed quantity and productivity read Unknown", page.locator(SHEET), "start");
    await toTakeoff();
    await press(page.getByRole("button", { name: /^Undo/ }).first());
    await poll("return (s.job.takeoffItems ?? []).some((i) => i.name === 'Lining installed') && (s.job.takeoffAssignments ?? []).length === 3", null, "item back after Undo");
    await openWorksheet();
    seen = await calc();
    await verify("undo-brings-the-item-and-the-figure-back", ["takeoff-link"], async () => { assert.ok(!seen.lines.includes(LINING_GONE)); assert.equal(seen.rows.LINING?.[5], `${fmtN(LINING_M)} (measured: Lining installed)`, JSON.stringify(seen.rows.LINING)); });

    // ---- 6. Refusals in words, one field at a time; the previous good result is back once the field is put right.
    const entry1 = section("Timesheet entry 1");
    const hoursBox = entry1.getByLabel("Timesheet hours", { exact: true }), dateBox = entry1.getByLabel("Timesheet date", { exact: true });
    for (const [id, what, box, bad, good, wording] of [
      ["hours-over-24-refused-in-words", "25 hours in one entry", hoursBox, "25", "0.07", /Timesheet entry 1 hours: one entry cannot be more than 24 hours/],
      ["three-decimal-hours-refused-in-words", "7.255 hours", hoursBox, "7.255", "0.07", /Timesheet entry 1 hours: enter at most 2 decimal places/],
      ["impossible-date-refused-in-words", "30 February", dateBox, "2026-02-30", "2026-10-20", /Timesheet entry 1 date: that is not a real calendar date/],
    ]) {
      await fill(box, bad);
      const refused = await calc();
      await verify(id, [], async () => { assert.match(refused.error, wording, refused.error); assert.equal(refused.present, false, "no result is drawn"); return { what, error: refused.error.slice(0, 200) }; });
      if (id === "three-decimal-hours-refused-in-words") await shot("05-refused.png", "7.255 hours refused in a sentence naming the entry and the limit; nothing is drawn", ["[data-construction-error]"].length ? form.locator("[data-construction-error]") : null, "center");
      await fill(box, good);
    }
    seen = await calc();
    await verify("good-result-back-after-the-refusals", ["approval-rule","approval-date","duplicate","over24","persist"], async () => { assert.equal(seen.summary, SUMMARY(BASE)); assert.deepEqual([...seen.lines].sort(), BASE_ISSUES); });

    // ---- 7. Reload: the approvals, the links and the typed quantities are kept and the result is the same.
    await waitStored((f) => f.entries.length === ENTRIES.length && f.outputs.length === OUTPUTS.length, "all rows saved");
    await page.reload();
    await settle();
    await poll("return s.activePlanBinary?.sha256 === arg", pdfSha, "drawing reopened after reload");
    await openWorksheet();
    const afterReload = await storedForm();
    seen = await ensureCalculated();
    for (let i = 0; i < 25 && seen.rows.FRAME?.[5] !== `${fmtN(FRAMING_M)} (measured: Framing installed)`; i += 1) { await page.waitForTimeout(200); seen = await read(); }
    await verify("reload-keeps-approvals-links-and-result", ["approval-rule","approval-date","exact","productivity","duplicate","over24","takeoff-link","display","persist"], async () => {
      assert.deepEqual(afterReload.entries.map((e) => [e.entryId, e.approvedBy, e.approvedOn]), ENTRIES.map((e) => [e.id, e.by, e.on]));
      assert.equal(seen.summary, SUMMARY(BASE));
      assert.deepEqual([...seen.lines].sort(), BASE_ISSUES);
      frameRowOk(seen, BASE.rows.FRAME);
    });
    await shot("06-after-reload.png", "After a reload: the same hours, approvals, links and issues", page.locator(SHEET), "start");

    // ---- 8. A thousand entries of 0.07 hour (seeded into the saved draft: typing a thousand rows would test the keyboard): exact hundredths. The backup and
    // restore step that follows carries them.
    await page.evaluate(([n, hoursEach]) => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("xray.industry-drafts.v1:"));
      if (!key) throw new Error("no saved worksheet draft to seed");
      const lib = JSON.parse(localStorage.getItem(key));
      const f = lib.drafts.construction.form;
      for (let i = 1; i <= n; i += 1) f.timesheetEntries.push({ entryId: `B${String(i).padStart(4, "0")}`, worker: "Bulk", workDate: "2026-10-21", costCode: "BULK", hours: hoursEach, approvedBy: "Foreman", approvedOn: "2026-10-21" });
      f.timesheetOutputs.push({ costCode: "BULK", unit: "m", installedQty: "25", takeoffItemId: "" });
      f.calculated = false;
      localStorage.setItem(key, JSON.stringify(lib));
    }, [BULK_N, BULK_HOURS]);
    await page.reload();
    await settle();
    await poll("return s.activePlanBinary?.sha256 === arg", pdfSha, "drawing reopened");
    await openWorksheet();
    const t0 = Date.now();
    seen = await calc();
    const took = Date.now() - t0;
    const overflow = await page.evaluate(() => ({ docWidth: document.documentElement.scrollWidth, innerWidth, sectionRight: Math.round(document.querySelector('[data-construction-section="crew-timesheets"]')?.getBoundingClientRect().right ?? 0) }));
    await verify("thousand-entries-of-0.07-hour-add-exactly", ["approval-rule","approval-date","exact","duplicate","persist"], async () => {
      assert.equal(seen.summary, SUMMARY(BULK), seen.summary);
      assert.deepEqual(seen.rows.BULK, rowCells("BULK", { ...BULK.rows.BULK, unit: "m" }, "25"), JSON.stringify(seen.rows.BULK));
      return { calculateMs: took };
    });
    await verify("thousand-entries-fit-the-page", [], async () => { assert.ok(overflow.docWidth <= overflow.innerWidth + 1 && overflow.sectionRight <= overflow.innerWidth + 1, JSON.stringify(overflow)); return overflow; });
    await shot("09-thousand-entries.png", "A thousand 0.07 hour entries: BULK reads 70 hours, 70 approved, 25 m and 0.357 per approved hour; the totals add exactly (107.13 hours, 87.21 approved)", page.locator(SHEET), "start");
    // ---- 9. Backup, then restore: a project backup carries the worksheet (1,046 entries now); removing the four FRAME entries changes the result and the restore undoes that.
    const openBackups = async () => {
      if (!(await page.locator("button.backup-trigger").first().isVisible().catch(() => false))) await press(page.getByRole("button", { name: "Project", exact: true }).first());
      await press(page.locator("button.backup-trigger").first());
      await page.getByText("Keep a named copy of this project").waitFor();
    };
    await openBackups();
    await page.getByLabel("Backup name", { exact: true }).fill("F-10 timesheets");
    await page.getByRole("button", { name: "Save project backup" }).click();
    await page.getByText("saved and verified on this device").waitFor({ timeout: 90_000 });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    for (let i = 0; i < 4; i += 1) await press(form.getByRole("button", { name: "Remove timesheet entry 1", exact: true }));       // E1, E2, E3, E4: all of FRAME
    seen = await calc();
    const WITHOUT_FRAME = expectFrom(ALL_ENTRIES.slice(4), { ...INSTALLED, BULK: 25 });
    await verify("removing-the-frame-entries-changes-the-result", ["duplicate","persist"], async () => { assert.equal(seen.summary, SUMMARY(WITHOUT_FRAME)); assert.equal(seen.rows.FRAME, undefined, "FRAME has no hours left"); assert.ok(seen.lines.includes("An installed quantity is given for cost code FRAME, but no timesheet entry uses that cost code.")); });
    await shot("07-frame-entries-removed.png", "Four entries removed after the backup: FRAME has no hours left and the sentence for its installed quantity appears (the state the restore must undo)", page.locator(SHEET), "start");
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
    for (let i = 0; i < 25 && seen.rows.FRAME?.[5] !== `${fmtN(FRAMING_M)} (measured: Framing installed)`; i += 1) { await page.waitForTimeout(200); seen = await read(); }
    const restored = await storedForm();
    await verify("restore-brings-the-entries-and-the-figures-back", ["approval-rule","approval-date","exact","productivity","duplicate","over24","takeoff-link","display","restore","persist"], async () => {
      assert.ok(restored, "a saved draft exists after the restore");
      assert.equal(seen.summary, SUMMARY(BULK));
      assert.deepEqual([...seen.lines].sort(), BULK_ISSUES);
      frameRowOk(seen, BASE.rows.FRAME);
      assert.deepEqual(restored.entries.map((e) => [e.entryId, e.approvedBy, e.approvedOn]), ALL_ENTRIES.map((e) => [e.id, e.by, e.on]));
    });
    await shot("08-after-restore.png", "After restoring the backup: the four FRAME entries, the approvals, the thousand BULK entries and the same figures are back", page.locator(SHEET), "start");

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
  ok = evidence.runs.length === RUNS.length && evidence.runs.every((r) => !r.failure && failedIds(r).length === 0 && r.checks.length >= 20) && evidence.browserErrors.length === 0 && evidence.source.changes === "" && evidence.source.changesAfterRun === "";
  result = ok ? "PASS" : "FAIL";
} else {
  const tags = BREAKS[redVariant].tags;
  evidence.break.perRun = evidence.runs.map((r) => {
    const predicted = r.checks.filter((c) => c.tags.some((t) => tags.includes(t))).map((c) => c.id);
    const failed = failedIds(r);
    return { name: r.name, predictedToFail: predicted, failedChecks: failed, missing: predicted.filter((id) => !failed.includes(id)), unexpected: failed.filter((id) => !predicted.includes(id)), passedChecks: r.checks.filter((c) => c.pass).length, totalChecks: r.checks.length, threw: r.failure };
  });
  ok = evidence.runs.length === RUNS.length && evidence.break.perRun.every((p) => !p.threw && p.predictedToFail.length > 0 && p.missing.length === 0 && p.unexpected.length === 0)
    && restored.length > 0 && restored.every((x) => x.identical && x.blob === x.headBlob) && evidence.source.changesAfterRun === "" && git(["diff", "--stat", "--", "src"]) === "";
  result = ok ? "EXPECTED-RED-CONFIRMED" : "EXPECTED-RED-NOT-CONFIRMED";
}
evidence.result = result;
writeFileSync(join(browserDir, `${outName}.json`), `${JSON.stringify(evidence, null, 2)}\n`);
console.log(`${result} (${evidence.mode}): ${evidence.runs.map((r) => `${r.name} ${r.checks.filter((c) => c.pass).length}/${r.checks.length} checks passed${failedIds(r).length ? `, failed: ${failedIds(r).join(" ")}` : ""}${r.failure ? `, THREW: ${r.failure.split("\n")[0]}` : ""}`).join("; ")}`);
if (redVariant && evidence.break.perRun) console.log(JSON.stringify(evidence.break.perRun.map((p) => ({ name: p.name, missing: p.missing, unexpected: p.unexpected })), null, 0));
process.exit(ok ? 0 : 1);
