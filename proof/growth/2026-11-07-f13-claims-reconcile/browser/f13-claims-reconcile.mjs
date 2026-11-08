// F-13 Progress quantities and claims: "Claimed installed work reconciles verified measured evidence." (wk-ph01, 2026-11-07)
// One journey on the synthetic T-11 room drawing (400 pt scale bar = 10 m), real pointer events on the drawing for the scale and the runs, real typing and
// native select choice in the worksheet, at desktop 1280x800 and tablet 834x1112. The 2026-10-29 journey proved the happy path once (12 m claimed against
// 10 m measured). This one adds the ordinary ugly cases: a claim exactly equal to the measurement and one thousandth over it, a falling claim, an item
// left out of a claim, a claim over the contract, an item not linked to the takeoff, cents on half-cent amounts, the measured evidence changing under a
// claim (a run un-assigned, a run added, an item removed and brought back with Undo), refusals in words, a reload, a project backup and its restore,
// and five hundred contract items. Every expected table, sentence and amount is computed in this file from the typed inputs by a replica of the rule
// (integer arithmetic in thousandths and minor units), never read from the app. A failed check is recorded and the journey goes on. An --expect-red variant
// puts one one-line break into application source; the checks that must fail are those the replica says the break changes (rule breaks) or those named for
// it (layer breaks), and exactly those must fail.
// Usage: node f13-claims-reconcile.mjs [baseUrl] [outName] [--expect-red[=variant]] [--predict]
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { BAR_PT, BAR_Y, BAR_M, M_PER_PT, OUTER } from "../../2026-10-22-t11-stock-lengths-packs/fixture/geometry.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const packageRel = "proof/growth/2026-11-07-f13-claims-reconcile";
const fixturePath = resolve(packageDir, "..", "2026-10-22-t11-stock-lengths-packs", "fixture", "Synthetic-T11-Room.pdf");
const argv = process.argv.slice(2);
const redFlag = argv.find((a) => a === "--expect-red" || a.startsWith("--expect-red="));
const positional = argv.filter((a) => !a.startsWith("--"));
const baseUrl = positional[0] ?? "http://127.0.0.1:8122/";
const redVariant = redFlag ? (redFlag.includes("=") ? redFlag.split("=")[1] : "half-up-becomes-truncation") : null;
const outName = positional[1] ?? (redVariant ? `expect-red-${redVariant}` : "green");
const runsRoot = `runs-${outName}`;
const pdf = readFileSync(fixturePath), pdfSha = createHash("sha256").update(pdf).digest("hex");

// ---------------------------------------------------------------- the inputs, and the measured evidence they are checked against
const TOP = [OUTER[0], OUTER[1]], RIGHT = [OUTER[1], OUTER[2]], BOTTOM = [OUTER[2], OUTER[3]];
const lengthM = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]) * M_PER_PT;
const TOP_M = lengthM(TOP), RIGHT_M = lengthM(RIGHT), BOTTOM_M = lengthM(BOTTOM);                  // 10, 7.5, 10
const ITEMS = [
  { code: "PIPE", takeoff: "Pipe installed", unit: "m", contract: "40", rate: "12.50" },
  { code: "CABLE", takeoff: "Cable installed", unit: "m", contract: "8", rate: "7.50" },
  { code: "FILL", takeoff: "", unit: "m3", contract: "12", rate: "33.33" },
  { code: "TAPE", takeoff: "", unit: "m", contract: "100", rate: "0.01" },
];
const CLAIM_HEADS = [{ n: 1, end: "2026-09-30" }, { n: 2, end: "2026-10-31" }];
const L = (n, code, qty) => ({ n, code, qty });
const LINES_A = [L(1, "PIPE", "3.333"), L(1, "CABLE", "2"), L(1, "FILL", "4.5"), L(1, "TAPE", "0.5"), L(2, "PIPE", "10"), L(2, "CABLE", "7.5"), L(2, "FILL", "9"), L(2, "TAPE", "1.499")];
const LINES_B = LINES_A.map((l, i) => (i === 5 ? L(2, "CABLE", "7.501") : l));                      // 0.001 more than the 7.5 m measured
const CLAIM3 = { n: 3, end: "2026-11-30" };
const LINES_C = [...LINES_B, L(3, "PIPE", "9"), L(3, "FILL", "13"), L(3, "TAPE", "1.5")];            // PIPE falls, FILL passes the contract, CABLE is left out
const HEADS_C = [...CLAIM_HEADS, CLAIM3];
const BULK_N = 500;
const BULK_ITEMS = Array.from({ length: BULK_N }, (_, k) => ({ code: `I${String(k + 1).padStart(4, "0")}`, takeoff: "", unit: "m", contract: "10", rate: "1.00" }));
const BULK_LINES = BULK_ITEMS.flatMap((it) => [L(1, it.code, "1.001"), L(2, it.code, "2.005"), L(3, it.code, "3")]);
const MEASURED = { PIPE: { name: "Pipe installed", qty: TOP_M, runs: 1 }, CABLE: { name: "Cable installed", qty: RIGHT_M, runs: 1 } };
const MEASURED_BOTTOM_TO_PIPE = { ...MEASURED, PIPE: { name: "Pipe installed", qty: TOP_M + BOTTOM_M, runs: 2 } };
const MEASURED_CABLE_LOST = { ...MEASURED_BOTTOM_TO_PIPE, CABLE: { name: "Cable installed", qty: 0, runs: 0 } };
const MEASURED_CABLE_GONE = { PIPE: MEASURED_BOTTOM_TO_PIPE.PIPE, CABLE: null };

// ---------------------------------------------------------------- the replica of the rule, with one toggle per break
const milli = (s) => BigInt(Math.round(Number(s) * 1000));
const minor = (s) => BigInt(Math.round(Number(s) * 100));
const money = (m) => `${m < 0n ? "-" : ""}${(m < 0n ? -m : m) / 100n}.${String((m < 0n ? -m : m) % 100n).padStart(2, "0")}`;
const asNumber = (m) => String(Number(m) / 1000);
function replica(items, heads, lines, measured, t = {}) {
  const issues = [], byCode = new Map();
  for (const it of items) { if (byCode.has(it.code)) { issues.push(`Contract item ${it.code} is listed more than once. Only the first entry is used.`); continue; } byCode.set(it.code, { ...it, contractMilli: milli(it.contract), rate: minor(it.rate) }); }
  const half = (a, b) => (t.trunc ? a / b : (2n * a + b) / (2n * b));
  const before = new Map();
  let prevEnd = null;
  const out = [];
  heads.forEach((h, index) => {
    if (h.n !== index + 1) issues.push(`Claim ${h.n} is not in its place: claims should be entered as 1, 2, 3 in order.`);
    if (prevEnd !== null && h.end <= prevEnd) issues.push(`Claim ${h.n} ends on or before the previous claim's period end.`);
    prevEnd = h.end;
    const seen = new Set(), stated = new Map();
    for (const l of lines.filter((x) => x.n === h.n)) {
      if (seen.has(l.code)) { issues.push(`Claim ${h.n} lists item ${l.code} more than once. Only the first line is counted.`); continue; }
      seen.add(l.code);
      if (!byCode.has(l.code)) { issues.push(`Claim ${h.n} has a line for item ${l.code}, which is not in the contract items. It is not counted.`); continue; }
      stated.set(l.code, milli(l.qty));
    }
    let thisSum = 0n, cumSum = 0n;
    const rows = [...byCode.values()].map((it) => {
      const b = before.get(it.code) ?? { q: 0n, a: 0n };
      const s = stated.get(it.code);
      if (s === undefined && b.q > 0n) issues.push(`Claim ${h.n} does not restate item ${it.code}. It is carried at the previous claim's figure, not treated as zero.`);
      const q = s ?? (t.unrestatedZero ? 0n : b.q);
      if (!t.noFalling && q < b.q) issues.push(`Claim ${h.n} states less complete for item ${it.code} than the claim before it. The fall is shown as a negative amount.`);
      if (!t.noOverContract && q > it.contractMilli) issues.push(`Claim ${h.n} states more complete for item ${it.code} than the contract quantity. It is shown, not capped.`);
      const amount = half(q * it.rate, 1000n), thisMinor = t.thisIsCumulative ? amount : amount - b.a;
      before.set(it.code, { q, a: amount });
      thisSum += thisMinor; cumSum += amount;
      return { code: it.code, cells: [it.code, it.unit, asNumber(q), asNumber(q - b.q), `${Number((q * 10000n) / it.contractMilli) / 100}%`, money(amount), money(thisMinor)], q };
    });
    out.push({ n: h.n, caption: `Claim ${h.n}, to ${h.end}: this claim ${money(thisSum)}, cumulative ${money(cumSum)}`, rows: rows.map((r) => r.cells), qtys: new Map(rows.map((r) => [r.code, r.q])) });
  });
  const latest = out.reduce((best, c) => (best === null || (t.firstClaim ? c.n < best.n : c.n > best.n) ? c : best), null);
  const table = [];
  for (const it of items) {
    if (!it.takeoff || !byCode.has(it.code) || byCode.get(it.code) !== byCode.get(it.code)) continue;
    const m = measured[it.code];
    if (m === null || m === undefined) { issues.push(`Contract item ${it.code} was linked to a takeoff item that is no longer in the project, so its claims are not checked against a measurement.`); continue; }
    const q = latest?.qtys.get(it.code);
    if (q === undefined) continue;
    const measuredMilli = BigInt(Math.round((t.measuredFromCounts ? m.runs : m.qty) * 1000));
    table.push([it.code, m.name, it.unit, `${asNumber(q)} (claim ${latest.n})`, asNumber(t.measuredShowsClaimed ? q : measuredMilli), String(m.runs), "0"]);
    if (q > measuredMilli + (t.tolerance ? 1n : 0n)) issues.push(`Claim ${latest.n} claims ${asNumber(q)} ${it.unit} of item ${it.code} to date, more than the ${asNumber(measuredMilli)} ${it.unit} measured for takeoff item ${m.name} in the project's takeoff.`);
  }
  return { claims: out.map((c) => ({ caption: c.caption, rows: c.rows })), measured: table, lines: issues.sort() };
}
// The worksheet reads its saved draft again each time the Estimate tab is opened, so a saved-draft break shows from the first return to it (state D) on; states A to C are typed in one visit.
const REOPENED = new Set(["stateD-more-evidence-raises-the-measured-quantity", "stateE-a-run-un-assigned-leaves-the-claim-over-the-measurement", "stateF-a-removed-takeoff-item-is-said-in-words", "undo-and-the-run-assigned-again-bring-the-figures-back", "after-the-refusals-the-same-result", "reload-keeps-the-links-and-the-result", "five-hundred-items-add-exactly-and-round-half-up", "removing-four-items-changes-the-result", "restore-brings-back-the-items-and-the-result"]);
const observe = (state, t, id) => JSON.stringify(replica(t?.linksLost && REOPENED.has(id) ? state.items.map((i) => ({ ...i, takeoff: "" })) : state.items, state.heads, state.lines, state.measured, t));
const ST = (items, heads, lines, measured) => ({ items, heads, lines, measured });
const A = ST(ITEMS, CLAIM_HEADS, LINES_A, MEASURED), B = ST(ITEMS, CLAIM_HEADS, LINES_B, MEASURED), C = ST(ITEMS, HEADS_C, LINES_C, MEASURED);
const D = ST(ITEMS, HEADS_C, LINES_C, MEASURED_BOTTOM_TO_PIPE), E = ST(ITEMS, HEADS_C, LINES_C, MEASURED_CABLE_LOST), F = ST(ITEMS, HEADS_C, LINES_C, MEASURED_CABLE_GONE);
const BULK_STATE = ST([...ITEMS, ...BULK_ITEMS], HEADS_C, [...LINES_C, ...BULK_LINES], MEASURED_BOTTOM_TO_PIPE);
const BULK_REMOVED = ST(BULK_ITEMS, HEADS_C, [...LINES_C, ...BULK_LINES], {});
const STATE_CHECKS = {
  "stateA-two-claims-equal-to-the-measurement-raise-nothing": A,
  "stateB-one-thousandth-over-the-measurement-is-reported": B,
  "stateC-falling-over-contract-and-unrestated-claims": C,
  "stateD-more-evidence-raises-the-measured-quantity": D,
  "stateE-a-run-un-assigned-leaves-the-claim-over-the-measurement": E,
  "stateF-a-removed-takeoff-item-is-said-in-words": F,
  "undo-and-the-run-assigned-again-bring-the-figures-back": D,
  "after-the-refusals-the-same-result": D,
  "reload-keeps-the-links-and-the-result": D,
  "five-hundred-items-add-exactly-and-round-half-up": BULK_STATE,
  "removing-four-items-changes-the-result": BULK_REMOVED,
  "restore-brings-back-the-items-and-the-result": BULK_STATE,
};
const RULE_VARIANTS = {
  "measured-column-shows-claimed": { measuredShowsClaimed: true },
  "draft-save-drops-links": { linksLost: true },
  "half-up-becomes-truncation": { trunc: true },
  "this-claim-is-the-cumulative-amount": { thisIsCumulative: true },
  "over-contract-not-reported": { noOverContract: true },
  "falling-claim-not-reported": { noFalling: true },
  "unrestated-item-treated-as-zero": { unrestatedZero: true },
  "over-claim-allows-one-thousandth": { tolerance: true },
  "first-claim-is-the-one-compared": { firstClaim: true },
  "measured-quantity-read-as-run-count": { measuredFromCounts: true },
};
const predictRule = (variant) => Object.entries(STATE_CHECKS).filter(([id, st]) => observe(st, RULE_VARIANTS[variant], id) !== observe(st, undefined, id)).map(([id]) => id).sort();
const LAYER_PREDICTED = {
  "backup-drops-drafts": ["restore-brings-back-the-items-and-the-result"],
};
const predicted = (variant) => (RULE_VARIANTS[variant] ? predictRule(variant) : LAYER_PREDICTED[variant]).slice().sort();

// ---------------------------------------------------------------- one deliberate one-line break per variant
const PC = "src/studio/industries/construction/progressClaims.ts", CF = "src/studio/industries/construction/constructionForm.ts";
const CR = "src/studio/industries/construction/ConstructionDraftResult.tsx", PB = "src/studio/projectBackupStorage.ts", DS = "src/studio/industries/draftStorage.ts";
const BREAKS = {
  "half-up-becomes-truncation": { layer: "rounding (progressClaims.ts)", why: "an amount is truncated to whole cents instead of rounded half up", edits: [{ file: PC, find: "return (2n * a + b) / (2n * b);", replace: "return a / b;" }] },
  "this-claim-is-the-cumulative-amount": { layer: "the claim amount (progressClaims.ts)", why: "a claim's amount is the cumulative amount, not the difference of cumulative amounts", edits: [{ file: PC, find: "const thisMinor = amountMinor - before.amountMinor;", replace: "const thisMinor = amountMinor;" }] },
  "over-contract-not-reported": { layer: "over the contract (progressClaims.ts)", why: "a claim over the contract quantity is no longer reported", edits: [{ file: PC, find: "if (qtyMilli > item.contractMilli) issues.push(", replace: "if (false) issues.push(" }] },
  "falling-claim-not-reported": { layer: "a falling claim (progressClaims.ts)", why: "a claim that falls below the one before is no longer reported", edits: [{ file: PC, find: "if (qtyMilli < before.qtyMilli) issues.push(", replace: "if (false) issues.push(" }] },
  "unrestated-item-treated-as-zero": { layer: "an item left out (progressClaims.ts)", why: "an item left out of a claim is treated as zero instead of carried", edits: [{ file: PC, find: "const qtyMilli = stated ?? before.qtyMilli;", replace: "const qtyMilli = stated ?? 0n;" }] },
  "over-claim-allows-one-thousandth": { layer: "the comparison with the measurement (constructionForm.ts)", why: "a claim one thousandth over the measurement is accepted", edits: [{ file: CF, find: "if (claimedMilli > measuredMilli) {", replace: "if (claimedMilli > measuredMilli + 1) {" }] },
  "first-claim-is-the-one-compared": { layer: "which claim is compared (constructionForm.ts)", why: "the first claim, not the latest, is compared with the measurement",
    edits: [{ file: CF, find: "best === null || claim.claimNumber > best.claimNumber ? claim : best", replace: "best === null || claim.claimNumber < best.claimNumber ? claim : best" }] },
  "measured-quantity-read-as-run-count": { layer: "the measured quantity (constructionForm.ts)", why: "the measured quantity is the number of counted measurements",
    edits: [{ file: CF, liveFind: "const measuredMilli = thousandths(found.measuredQty);", find: "const measuredMilli = thousandths(found.measuredQty);", replace: "const measuredMilli = thousandths(found.countedMeasurements);" }] },
  "measured-column-shows-claimed": { layer: "the measured table (ConstructionDraftResult.tsx)", why: "the Measured now column shows the claimed quantity",
    edits: [{ file: CR, liveFind: "_jsxDEV(\"td\", { children: row.measuredQty }", find: "<td>{row.measuredQty}</td>", replace: "<td>{row.claimedQty}</td>" }] },
  "backup-drops-drafts": { layer: "the backup (projectBackupStorage.ts)", why: "a project backup no longer captures the industry drafts", edits: [{ file: PB, find: "industryDrafts: localStorage.getItem(industryDraftKey(jobId)),", replace: "industryDrafts: null," }] },
  "draft-save-drops-links": { layer: "the saved draft (draftStorage.ts)", why: "the saved worksheet draft stores every contract item's takeoff link blank, so a later visit to the worksheet finds unlinked items",
    edits: [{ file: DS, find: "localStorage.setItem(key, JSON.stringify(next));", replace: 'localStorage.setItem(key, JSON.stringify(next, (k, v) => k === "takeoffItemId" ? "" : v));' }] },
};
if (process.argv.includes("--predict")) { for (const v of Object.keys(BREAKS)) console.log(v.padEnd(36), predicted(v).join(", ")); process.exit(0); }
if (redVariant && !BREAKS[redVariant]) { console.error(`unknown --expect-red variant ${redVariant}; known: ${Object.keys(BREAKS).join(", ")}`); process.exit(2); }

const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const sha = (v) => createHash("sha256").update(v).digest("hex");
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 30_000 }).trim(); } catch (error) { return `git failed: ${error.message}`; } };
const gitChanges = () => git(["status", "--porcelain", "--untracked-files=all", "--", ".", `:(exclude)${packageRel}`]);
const flat = (s) => s.replace(/\s+/g, " ").trim();
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };
const evidence = {
  schema: "xray.f13.claims-reconcile/v1", mode: redVariant ? `expect-red:${redVariant}` : "green", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), branch: git(["rev-parse", "--abbrev-ref", "HEAD"]), changes: gitChanges() },
  harness: { file: "browser/f13-claims-reconcile.mjs", sha256: sha(readFileSync(import.meta.filename)) },
  fixture: { name: "Synthetic-T11-Room.pdf", from: "proof/growth/2026-10-22-t11-stock-lengths-packs/fixture/", bytes: pdf.length, sha256: pdfSha, mPerPt: M_PER_PT, topM: TOP_M, rightM: RIGHT_M, bottomM: BOTTOM_M },
  expected: { A: replica(A.items, A.heads, A.lines, A.measured), B: replica(B.items, B.heads, B.lines, B.measured), C: replica(C.items, C.heads, C.lines, C.measured), E: replica(E.items, E.heads, E.lines, E.measured) },
  input: "Playwright page.mouse (trusted pointer events) on the drawing for the scale and the runs; locator clicks, typing and native select choice for the forms; installed Chrome, headless, a fresh on-disk profile per run.",
  runs: [], browserErrors: [], observations: [],
};
if (redVariant) evidence.break = { variant: redVariant, layer: BREAKS[redVariant].layer, why: BREAKS[redVariant].why, predictedToFail: predicted(redVariant), edits: BREAKS[redVariant].edits.map((e) => ({ file: e.file, find: e.find, replace: e.replace })) };
if (process.argv.includes("--figures")) { console.log(JSON.stringify(evidence.expected, null, 1).slice(0, 6000)); process.exit(0); }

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
  const profile = mkdtempSync(join(tmpdir(), "xray-f13-profile-"));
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
    const verdict = async () => { const t = form.locator('[data-claim-measured="true"]'); return (await t.count()) > 0 ? t : form.locator('[data-construction-section="progress-claims"] ul').last(); };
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
    const SHEET = '[data-construction-section="progress-claims"]';
    const read = () => page.evaluate(() => {
      const f = (s) => s.replace(/\s+/g, " ").trim();
      const root = document.querySelector(".industry-workbench form[data-construction-worksheet]");
      const err = root?.querySelector("[data-construction-error]");
      const sec = root?.querySelector('[data-construction-section="progress-claims"]');
      const claims = sec ? [...sec.querySelectorAll('[aria-label^="Claim "][aria-label$=" table"]')].map((div) => ({ caption: f(div.querySelector("caption").innerText), rows: [...div.querySelectorAll("tbody tr")].map((tr) => [...tr.querySelectorAll("td")].map((td) => f(td.innerText))) })) : [];
      const measured = sec ? [...sec.querySelectorAll("[data-claim-measured-item]")].map((tr) => [...tr.querySelectorAll("td")].map((td) => f(td.innerText))) : [];
      const lines = sec ? [...sec.querySelectorAll("ul > li")].map((li) => f(li.innerText)) : [];
      return { error: err ? f(err.innerText) : "", present: Boolean(sec), claims, measured, lines, noIssues: sec ? f(sec.innerText).includes("No issues reported by this check.") : false };
    });
    const calc = async () => {
      await press(form.getByRole("button", { name: "Calculate construction draft", exact: true }));
      await form.locator("[data-construction-result], [data-construction-error]").first().waitFor();
      await page.waitForTimeout(500);
      return read();
    };
    const ensureCalculated = async () => ((await form.locator("[data-construction-result], [data-construction-error]").count()) === 0 ? calc() : read());
    const storedForm = () => page.evaluate(() => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("xray.industry-drafts.v1:"));
      if (!key) return null;
      const f = JSON.parse(localStorage.getItem(key)).drafts.construction?.form;
      return f ? { key, items: f.claimItems, claims: f.claims, lines: f.claimLines } : null;
    });
    const waitStored = async (ok, label) => { let last = null; for (let i = 0; i < 40; i += 1) { last = await storedForm(); if (last && ok(last)) return last; await page.waitForTimeout(250); } throw new Error(`timed out waiting for the saved draft: ${label}`); };
    const same = (seen, state, extra = "") => {
      const want = replica(state.items, state.heads, state.lines, state.measured);
      assert.equal(seen.error, "", seen.error);
      assert.deepEqual(seen.claims, want.claims, extra);
      assert.deepEqual(seen.measured, want.measured, extra);
      assert.deepEqual([...seen.lines].sort(), want.lines, extra);
      if (want.lines.length === 0) assert.equal(seen.noIssues, true, "reads 'No issues reported by this check.'");
    };

    await page.goto(baseUrl, { timeout: 90_000 });
    await settle();

    // ---- 1. The installed work is measured: scale locked, two takeoff items, three runs traced with real pointer events; Pipe gets the top wall, Cable the right wall.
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
    await addItem("Pipe installed");
    await addItem("Cable installed");
    await traceRun(TOP, 1);
    await traceRun(RIGHT, 2);
    const runLabels = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.map((r) => r.label));
    await assignRun(runLabels[0], "Pipe installed");
    await assignRun(runLabels[1], "Cable installed");
    await poll("return (s.job.takeoffAssignments ?? []).length === 2", null, "two runs assigned");
    await shot("01-takeoff-measured.png", "Takeoff: scale locked, Run 01 (10 m) and Run 02 (7.5 m) traced on the synthetic room with real pointer events; Run 02 selected", page.locator(".measure-document-preview").first(), "center");

    // ---- 2. The worksheet: four contract items (two linked to the takeoff, two typed), two claims of four lines each.
    await openWorksheet();
    const note = flat(await form.locator("[data-claim-takeoff-note]").innerText());
    await verify("worksheet-offers-the-two-takeoff-items", async () => assert.match(note, /A contract item can be measured by one of the 2 takeoff items in this project/, note));
    for (const [i, it] of ITEMS.entries()) {
      await press(form.getByRole("button", { name: "Add contract item", exact: true }));
      const row = section(`Contract item ${i + 1}`);
      await fill(row.getByLabel("Contract item", { exact: true }), it.code);
      if (it.takeoff) {
        const id = await page.evaluate(async (name) => (await import("/src/studio/store.ts")).useStudio.getState().job.takeoffItems.find((x) => x.name === name).id, it.takeoff);
        await choose(row.getByLabel("Contract item measured by", { exact: true }), id);
      } else await fill(row.getByLabel("Contract item unit", { exact: true }), it.unit);
      await fill(row.getByLabel("Contract item contract quantity", { exact: true }), it.contract);
      await fill(row.getByLabel("Contract item rate", { exact: true }), it.rate);
    }
    for (const [i, h] of CLAIM_HEADS.entries()) {
      await press(form.getByRole("button", { name: "Add claim", exact: true }));
      const row = section(`Claim ${i + 1}`);
      await fill(row.getByLabel("Claim number", { exact: true }), String(h.n));
      await fill(row.getByLabel("Claim period end", { exact: true }), h.end);
    }
    const addLine = async (i, l) => {
      await press(form.getByRole("button", { name: "Add claim line", exact: true }));
      const row = section(`Claim line ${i}`);
      await fill(row.getByLabel("Claim line claim", { exact: true }), String(l.n));
      await fill(row.getByLabel("Claim line item", { exact: true }), l.code);
      await fill(row.getByLabel("Claim line cumulative quantity", { exact: true }), l.qty);
    };
    for (const [i, l] of LINES_A.entries()) await addLine(i + 1, l);
    await shot("02-claim-lines-typed.png", "Eight claim lines typed: cumulative quantities for PIPE, CABLE, FILL and TAPE in claims 1 and 2", section("Claim line 8"), "end");

    // ---- 3. State A: claim 2 states exactly what is measured (10 m and 7.5 m): nothing is reported; the unlinked items are not checked.
    let seen = await calc();
    await verify("stateA-two-claims-equal-to-the-measurement-raise-nothing", async () => { same(seen, A); assert.ok(!seen.measured.some((r) => r[0] === "FILL" || r[0] === "TAPE"), "an unlinked item is not in the measured table"); });
    await shot("03-stateA-equal.png", "Claim 2 states 10 m of PIPE and 7.5 m of CABLE, exactly what the takeoff measures: no issue; FILL and TAPE are typed, not linked, and not in the measured table", page.locator(SHEET), "start");

    // ---- 4. State B: one thousandth over (7.501 m against 7.5 m).
    await fill(section("Claim line 6").getByLabel("Claim line cumulative quantity", { exact: true }), "7.501");
    seen = await calc();
    await verify("stateB-one-thousandth-over-the-measurement-is-reported", async () => same(seen, B));
    await shot("04-stateB-over-by-0.001.png", "Claim 2 states 7.501 m of CABLE against 7.5 m measured: reported, with both figures in thousandths", await verdict(), "start");

    // ---- 5. State C: claim 3 lets PIPE fall (9), takes FILL over the contract (13 of 12) and leaves CABLE out.
    await press(form.getByRole("button", { name: "Add claim", exact: true }));
    await fill(section("Claim 3").getByLabel("Claim number", { exact: true }), String(CLAIM3.n));
    await fill(section("Claim 3").getByLabel("Claim period end", { exact: true }), CLAIM3.end);
    for (const [i, l] of LINES_C.slice(8).entries()) await addLine(9 + i, l);
    seen = await calc();
    await verify("stateC-falling-over-contract-and-unrestated-claims", async () => same(seen, C));
    await shot("05-stateC-falling-over-contract.png", "Claim 3: PIPE falls to 9 (a negative amount), FILL passes the contract quantity, CABLE is not restated and is carried at 7.501, which is still more than measured", await verdict(), "start");

    // ---- 6. The measured evidence changes under the claim: the bottom wall joins Pipe installed; Cable's run is un-assigned; the Cable item is removed; Undo.
    await toTakeoff(); await focusSheet();
    await traceRun(BOTTOM, 3);
    const labels3 = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.map((r) => r.label));
    await assignRun(labels3[2], "Pipe installed");
    await poll("return (s.job.takeoffAssignments ?? []).length === 3", null, "bottom run assigned");
    await openWorksheet();
    seen = await calc();
    await verify("stateD-more-evidence-raises-the-measured-quantity", async () => same(seen, D));
    await toTakeoff(); await focusSheet();
    await choose(runSelect(runLabels[1]), "");
    await poll("return (s.job.takeoffAssignments ?? []).length === 2", null, "cable run un-assigned");
    await openWorksheet();
    seen = await calc();
    await verify("stateE-a-run-un-assigned-leaves-the-claim-over-the-measurement", async () => same(seen, E));
    await shot("06-stateE-cable-run-unassigned.png", "Cable's run un-assigned: Cable installed measures 0 m with 0 counted measurements and the carried 7.501 m is more than the 0 m measured", await verdict(), "start");
    await toTakeoff();
    await press(page.getByRole("button", { name: "Remove Cable installed", exact: true }));
    const confirm = page.getByRole("button", { name: /^(Remove|Confirm|Delete)/ }).filter({ hasNotText: "Remove Cable installed" });
    if (await confirm.count()) await press(confirm.first());
    await poll("return !(s.job.takeoffItems ?? []).some((i) => i.name === 'Cable installed')", null, "cable item removed");
    await openWorksheet();
    seen = await calc();
    await verify("stateF-a-removed-takeoff-item-is-said-in-words", async () => same(seen, F));
    await shot("07-stateF-item-removed.png", "Cable installed removed while CABLE is linked to it: the sentence says so and CABLE leaves the measured table", await verdict(), "start");
    await toTakeoff();
    await press(page.getByRole("button", { name: /^Undo/ }).first());
    await poll("return (s.job.takeoffItems ?? []).some((i) => i.name === 'Cable installed')", null, "item back after Undo");
    await focusSheet();
    await assignRun(runLabels[1], "Cable installed");
    await poll("return (s.job.takeoffAssignments ?? []).length === 3", null, "cable run assigned again");
    await openWorksheet();
    seen = await calc();
    await verify("undo-and-the-run-assigned-again-bring-the-figures-back", async () => same(seen, D));

    // ---- 7. Refusals in words, one field at a time; the same result comes back once the field is put right.
    const refusal = async (id, what, row, label, bad, good, wording) => {
      await fill(row.getByLabel(label, { exact: true }), bad);
      const refused = await calc();
      await verify(id, async () => { assert.match(refused.error, wording, refused.error); assert.equal(refused.present, false, "no result is drawn"); return { what, error: refused.error.slice(0, 220) }; });
      if (id === "four-decimal-quantity-refused-in-words") await shot("08-refused.png", "A claim quantity with four decimals is refused in a sentence naming the line; nothing is drawn", form.locator("[data-construction-error]"), "center");
      await fill(row.getByLabel(label, { exact: true }), good);
    };
    await refusal("claim-number-listed-twice-refused-in-words", "claim 3 numbered 2", section("Claim 3"), "Claim number", "2", "3", /Claim 3: claim 2 is listed more than once/);
    await refusal("four-decimal-quantity-refused-in-words", "claim line 1 with 3.3331", section("Claim line 1"), "Claim line cumulative quantity", "3.3331", "3.333", /Claim line 1 cumulative quantity/);
    await refusal("zero-contract-quantity-refused-in-words", "PIPE contract quantity 0", section("Contract item 1"), "Contract item contract quantity", "0", "40", /Contract item 1 contract quantity/);
    seen = await calc();
    await verify("after-the-refusals-the-same-result", async () => same(seen, D));

    // ---- 8. Reload: the links, the quantities and the result are the same.
    await waitStored((f) => f.items.length === ITEMS.length && f.lines.length === LINES_C.length && f.lines[5].cumulativeQty === "7.501", "all rows saved");
    await page.reload();
    await settle();
    await poll("return s.activePlanBinary?.sha256 === arg", pdfSha, "drawing reopened after reload");
    await openWorksheet();
    const afterReload = await storedForm();
    seen = await ensureCalculated();
    for (let i = 0; i < 25 && seen.measured.length < 2; i += 1) { await page.waitForTimeout(200); seen = await read(); }
    await verify("reload-keeps-the-links-and-the-result", async () => {
      assert.deepEqual(afterReload.lines.map((l) => [l.claimNumber, l.itemCode, l.cumulativeQty]), LINES_C.map((l) => [String(l.n), l.code, l.qty]));
      assert.equal(afterReload.items.filter((i) => i.takeoffItemId !== "").length, 2);
      same(seen, D);
    });
    await shot("09-after-reload.png", "After a reload: the same claims, links and measured table", page.locator(SHEET), "start");

    // ---- 9. Five hundred contract items with three claim lines each (seeded into the saved draft): amounts add exactly, half cents round up.
    await page.evaluate(([items, lines]) => {
      const key = Object.keys(localStorage).find((k) => k.startsWith("xray.industry-drafts.v1:"));
      if (!key) throw new Error("no saved worksheet draft to seed");
      const lib = JSON.parse(localStorage.getItem(key));
      const f = lib.drafts.construction.form;
      for (const it of items) f.claimItems.push({ itemCode: it.code, unit: it.unit, contractQty: it.contract, rate: it.rate, takeoffItemId: "" });
      for (const l of lines) f.claimLines.push({ claimNumber: String(l.n), itemCode: l.code, cumulativeQty: l.qty });
      f.calculated = false;
      localStorage.setItem(key, JSON.stringify(lib));
    }, [BULK_ITEMS, BULK_LINES]);
    await page.reload();
    await settle();
    await poll("return s.activePlanBinary?.sha256 === arg", pdfSha, "drawing reopened");
    await openWorksheet();
    const t0 = Date.now();
    seen = await calc();
    const took = Date.now() - t0;
    const overflow = await page.evaluate(() => ({ docWidth: document.documentElement.scrollWidth, innerWidth, sectionRight: Math.round(document.querySelector('[data-construction-section="progress-claims"]')?.getBoundingClientRect().right ?? 0) }));
    await verify("five-hundred-items-add-exactly-and-round-half-up", async () => { same(seen, BULK_STATE); return { calculateMs: took, captions: seen.claims.map((c) => c.caption) }; });
    await verify("five-hundred-items-fit-the-page", async () => { assert.ok(overflow.docWidth <= overflow.innerWidth + 1 && overflow.sectionRight <= overflow.innerWidth + 1, JSON.stringify(overflow)); return overflow; });
    await shot("10-five-hundred-items.png", "Five hundred contract items: each claim's amount is the sum of per-item half-up amounts, and this claim is the difference of cumulative amounts", page.locator(SHEET), "start");

    // ---- 10. Backup, then restore: the four first contract items are removed after the backup; the restore puts them back.
    const openBackups = async () => {
      if (!(await page.locator("button.backup-trigger").first().isVisible().catch(() => false))) await press(page.getByRole("button", { name: "Project", exact: true }).first());
      await press(page.locator("button.backup-trigger").first());
      await page.getByText("Keep a named copy of this project").waitFor();
    };
    await openBackups();
    await page.getByLabel("Backup name", { exact: true }).fill("F-13 claims");
    await page.getByRole("button", { name: "Save project backup" }).click();
    await page.getByText("saved and verified on this device").waitFor({ timeout: 90_000 });
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    for (let i = 0; i < 4; i += 1) await press(form.getByRole("button", { name: "Remove contract item 1", exact: true }));
    seen = await calc();
    await verify("removing-four-items-changes-the-result", async () => same(seen, BULK_REMOVED));
    await shot("11-four-items-removed.png", "The four first contract items removed after the backup: their claim lines are reported as lines for items not in the contract (the state the restore must undo)", page.locator(SHEET), "start");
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
    for (let i = 0; i < 25 && seen.measured.length < 2; i += 1) { await page.waitForTimeout(200); seen = await read(); }
    const restored = await storedForm();
    await verify("restore-brings-back-the-items-and-the-result", async () => {
      assert.ok(restored, "a saved draft exists after the restore");
      assert.equal(restored.items.length, ITEMS.length + BULK_N);
      same(seen, BULK_STATE);
    });
    await shot("12-after-restore.png", "After restoring the backup: all the contract items, the links and the same result", page.locator(SHEET), "start");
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
