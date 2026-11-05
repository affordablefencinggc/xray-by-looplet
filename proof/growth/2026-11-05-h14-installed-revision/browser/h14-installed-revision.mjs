// H-14 installed-revision journey (wk-h14, 2026-11-05). PROOF ONLY: no source change is kept.
// Headless installed Chrome, a fresh on-disk profile per viewport, desktop 1280x800 and tablet
// 834x1112, real pointer clicks (Playwright locator clicks), real keyboard input (fill, then Tab to
// commit on blur) and real mouse-wheel scrolling of the commissioning table. Captures are
// viewport captures (not element crops) taken with the Result and Revision link cells in view.
//
// Cases read as text from the commissioning table (and the issue list):
//   linked and within range / linked and outside range / tested on another revision (not judged,
//   issue raised) / installed revision unstated / tested revision unstated / installed revision
//   corrected after the test. Then a real click on Download HVAC CSV and Download HVAC PDF, the
//   downloaded files read independently (CSV parser, pdfjs-dist), the sealed JSON re-hashed by an
//   independent canonicaliser, a reload, and a tamper of the stored sealed record that the page
//   must refuse.
//
// --expect-red=<name>: applies ONE temporary break to src (restored byte for byte in a finally),
//   runs the same journey at both sizes and passes only if exactly the predicted checks fail.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const args = process.argv.slice(2);
const baseUrl = args.find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:8125/";
const redArg = args.find((a) => a.startsWith("--expect-red="));
const redName = redArg ? redArg.slice("--expect-red=".length) : null;
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (a) => { try { return execFileSync("git", a, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const SCHED = "src/studio/industries/hvac/hvacSchedules.ts";

// ---- the temporary breaks (one per run), and the checks each must turn red ----------------------
const BREAKS = {
  "ignore-revision": { layer: "status derivation (calculateHvacSchedules, status)", file: SCHED,
    edits: [[`: revisionLink === "other-revision" ? "tested-other-revision" as const`, `/* H14-RED-ignore-revision */`]],
    predicted: ["other-revision-not-judged", "other-revision-low-not-judged", "correct-installed-status-changes", "csv-result-column", "pdf-result", "reload-status"] },
  "unstated-is-match": { layer: "link derivation (calculateHvacSchedules, revisionLink)", file: SCHED,
    edits: [[`: installedRevision === null || testedRevision === null ? "not-stated" as const`, `: installedRevision === null || testedRevision === null ? "linked" as const /* H14-RED-unstated-is-match */`]],
    predicted: ["unstated-installed-link", "unstated-tested-link", "reload-unstated-link", "csv-unstated-row", "pdf-unstated-row"] },
  "csv-drops-revision": { layer: "CSV export (hvacPackageCsv)", file: SCHED,
    edits: [[`"Measured L/s", "Status", "Installed revision", "Tested revision", "Tested at", "Test reference", "Revision link"],`, `"Measured L/s", "Status"], /* H14-RED-csv-drops-revision */`],
      [`n.measuredLs, n.status, n.installedRevision, n.testedRevision, n.testedAt, n.testReference, n.revisionLink]),`, `n.measuredLs, n.status]),`]],
    predicted: ["csv-revision-columns", "csv-revision-fields", "csv-unstated-row"] },
  "no-issue": { layer: "issue list (commissioningIssues.push)", file: SCHED,
    edits: [[`if (revisionLink === "other-revision") commissioningIssues.push(`, `if (false /* H14-RED-no-issue */) commissioningIssues.push(`]],
    predicted: ["other-revision-issue", "correct-installed-issue-clears", "csv-issue-row"] },
  "pdf-drops-revision": { layer: "PDF export (hvacPackagePdf) - extra break, not one of the four asked for", file: SCHED,
    edits: [[` | installed rev \${n.installedRevision ?? "not stated"} | tested rev \${n.testedRevision ?? "not stated"} \${n.testedAt ?? ""} \${n.testReference ?? ""} | \${n.revisionLink}`, `\${"" /* H14-RED-pdf-drops-revision */}`]],
    predicted: ["pdf-revision-fields", "pdf-unstated-row"] },
};
if (redName && !BREAKS[redName]) throw new Error(`unknown break ${redName}; known: ${Object.keys(BREAKS).join(", ")}`);
const runsName = redName ? join("runs-red", redName) : "runs";

const evidence = {
  schema: "xray.hvac.installed-revision/v1", baseUrl, expectRed: redName, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  input: "Playwright locator clicks (trusted mouse events at the control), keyboard fill followed by Tab, mouse-wheel scrolling of the table; headless installed Chrome; fresh on-disk profile per viewport",
  runs: [], browserErrors: [], failures: [],
};
if (redName) evidence.break = { name: redName, layer: BREAKS[redName].layer, file: BREAKS[redName].file, predicted: BREAKS[redName].predicted };
const pngInfo = (b) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });
const msg = (e) => String(e?.message ?? e).split("\n").slice(0, 4).join(" ").slice(0, 600);

// ---- independent readers -----------------------------------------------------------------------
function parseCsv(text) {
  const rows = []; let row = [], cell = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\r") { /* ignore */ }
    else if (c === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows;
}
async function pdfLines(bytes) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, disableFontFace: true, verbosity: 0 }); const doc = await task.promise;
  const lines = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const content = await (await doc.getPage(p)).getTextContent();
    const byY = new Map();
    for (const it of content.items) { if (!("str" in it)) continue; const y = Math.round(it.transform[5]); (byY.get(y) ?? byY.set(y, []).get(y)).push(it); }
    for (const y of [...byY.keys()].sort((a, b) => b - a)) lines.push(byY.get(y).sort((a, b) => a.transform[4] - b.transform[4]).map((i) => i.str).join(""));
  }
  await task.destroy();
  return lines;
}
const noSpace = (s) => s.replace(/\s+/g, "");
const canon = (v) => Array.isArray(v) ? `[${v.map(canon).join(",")}]` : v !== null && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(",")}}` : JSON.stringify(v);

// ---- the temporary break: apply, serve-check, restore byte for byte -----------------------------
const breakState = redName ? { file: join(repoRoot, BREAKS[redName].file), original: null, hashBefore: null } : null;
const blob = (rel) => git(["hash-object", rel]);
const servedUrl = () => new URL(`/${BREAKS[redName].file}`, baseUrl).href;
const served = () => fetch(servedUrl(), { headers: { "cache-control": "no-cache" } }).then((r) => r.text()).catch(() => "");
// Wait until the dev server serves a module whose text differs from (or equals) the reference text.
async function servedChanged(reference, wantEqual) {
  for (let i = 0; i < 40; i++) { const t = await served(); if ((t === reference) === wantEqual && t !== "") return sha(t); await new Promise((r) => setTimeout(r, 500)); }
  return null;
}
async function applyBreak() {
  const b = BREAKS[redName];
  breakState.original = readFileSync(breakState.file);
  breakState.hashBefore = blob(b.file);
  breakState.servedBase = await served();
  let text = breakState.original.toString("utf8");
  for (const [from, to] of b.edits) {
    const count = text.split(from).length - 1;
    if (count !== 1) throw new Error(`break "${redName}": expected exactly one match, found ${count}: ${from.slice(0, 80)}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(breakState.file, text, "utf8");
  evidence.break.applied = { hashBefore: breakState.hashBefore, hashBroken: blob(b.file) };
  evidence.break.servedBaseSha256 = sha(breakState.servedBase);
  evidence.break.servedBrokenSha256 = await servedChanged(breakState.servedBase, false);
  if (!evidence.break.servedBrokenSha256) throw new Error("the dev server did not serve the broken module");
}
async function restoreBreak() {
  if (!breakState?.original) return;
  writeFileSync(breakState.file, breakState.original);
  const b = BREAKS[redName];
  evidence.break.restored = { hashAfter: blob(b.file), identical: blob(b.file) === breakState.hashBefore, srcDiff: git(["diff", "--stat", "--", "src"]), srcStatus: git(["status", "--porcelain", "--", "src"]),
    bytesIdentical: readFileSync(breakState.file).equals(breakState.original) };
  evidence.break.servedRestoredSha256 = await servedChanged(breakState.servedBase, true);
  evidence.break.servedRestoredEqualsBase = evidence.break.servedRestoredSha256 === evidence.break.servedBaseSha256;
}
process.on("SIGINT", () => { try { if (breakState?.original) writeFileSync(breakState.file, breakState.original); } catch { /* best effort */ } process.exit(130); });

let currentContext = null;
const COL = { id: 0, zone: 1, service: 2, design: 3, range: 4, measured: 5, result: 6, installed: 7, tested: 8, testedOn: 9, record: 10, link: 11 };
const LINK = { linked: "Tested on the installed revision", other: "Tested on another revision", unstated: "Revision not stated", none: "Not tested" };

async function runOne(spec) {
  const runDir = join(packageDir, runsName, spec.name);
  const dlDir = join(runDir, "downloads");
  mkdirSync(dlDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [], downloads: [], observations: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-h14-rev-")), {
    headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
  });
  currentContext = context;
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  // A check never aborts the journey: it records pass or fail so a red run can be compared with its prediction.
  const check = async (id, fn) => { try { const detail = await fn(); run.checks.push({ id, pass: true, ...(detail ?? {}) }); } catch (e) { run.checks.push({ id, pass: false, error: msg(e) }); } };
  const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
  const type = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await locator.fill(value); await locator.press("Tab"); await page.waitForTimeout(150); };
  const shot = async (file, label, extra = {}) => {
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `${runsName.replaceAll("\\", "/")}/${spec.name}/${file}`, label, viewport: page.viewportSize(), kind: "viewport", bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes), ...extra });
  };
  const openDetails = async (scope, summaryText) => {
    const details = scope.locator("details", { has: page.locator(`summary:text-matches("^${summaryText}")`) }).first();
    if (!(await details.evaluate((e) => e.open))) await press(details.locator("> summary"));
    return details;
  };

  async function openWorksheet() {
    await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60_000 });
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
    const workbench = page.locator(".industry-workbench");
    await workbench.waitFor();
    if (!(await workbench.evaluate((e) => e.open))) await press(workbench.locator("> summary"));
    await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("hvac");
    const panel = workbench.locator('section[aria-label="HVAC network coordination"]');
    await panel.waitFor();
    return panel;
  }
  await page.goto(baseUrl);
  let panel = await openWorksheet();
  await press(panel.getByRole("button", { name: "Start with labelled sample network" }));
  const result = () => panel.locator('section[aria-label="HVAC coordination result"]');
  const review = async () => { await press(panel.getByRole("button", { name: "Review network and schedules" })); await result().waitFor(); };
  const commTable = () => result().locator("table", { has: page.locator('caption:text-matches("^Equipment and commissioning")') });
  const readRows = async () => { const trs = commTable().locator("tbody tr"); const n = await trs.count(); const out = []; for (let i = 0; i < n; i++) out.push(await trs.nth(i).locator("th, td").allInnerTexts()); return out; };
  const issuesText = async () => (await result().locator("ul.hvac-issues").innerText()).replace(/\s+/g, " ");
  const issueHeading = async () => (await result().locator("h4", { hasText: "Network review" }).innerText()).trim();
  const equipment = await openDetails(panel, "Equipment and terminals");
  const field = (n, label) => equipment.getByLabel(`nodes ${n} ${label}`, { exact: true });
  const set = async (n, label, value) => type(field(n, label), value);

  // Scroll the table with the real wheel until the wanted cells are inside the visible table and
  // are the topmost element at their centres; take a viewport capture; report where each cell is.
  async function inView(cellLocators) {
    const vp = page.viewportSize();
    const wrap = commTable().locator("xpath=ancestor::div[contains(@class,'industry-table-wrap')]");
    const wb = await wrap.boundingBox();
    const cells = [];
    for (const cell of cellLocators) {
      const b = await cell.boundingBox();
      const top = await cell.evaluate((el) => { const r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return hit === el || el.contains(hit); });
      cells.push({ box: b, text: (await cell.innerText()).trim(), topmost: top,
        inside: !!b && !!wb && b.x >= wb.x - 1 && b.x + b.width <= wb.x + wb.width + 1 && b.y >= 0 && b.y + b.height <= vp.height });
    }
    return { all: cells.every((c) => c.inside && c.topmost), cells: cells.map((c) => ({ text: c.text, x: Math.round(c.box?.x ?? -1), y: Math.round(c.box?.y ?? -1), w: Math.round(c.box?.width ?? 0), inside: c.inside, topmost: c.topmost })), wrap: wb && { x: Math.round(wb.x), w: Math.round(wb.width) } };
  }
  async function scrollTo(rowIndex, cols) {
    const row = commTable().locator("tbody tr").nth(rowIndex);
    await row.evaluate((e) => e.scrollIntoView({ block: "center", inline: "nearest" }));
    await page.waitForTimeout(250);
    const wrap = commTable().locator("xpath=ancestor::div[contains(@class,'industry-table-wrap')]");
    for (let attempt = 0; attempt < 4; attempt++) {
      const wb = await wrap.boundingBox(), rb = await row.boundingBox();
      const boxes = await Promise.all(cols.map((c) => row.locator("th, td").nth(c).boundingBox()));
      const left = Math.min(...boxes.map((b) => b.x)), right = Math.max(...boxes.map((b) => b.x + b.width));
      if (right - left > wb.width - 8) return false;
      let dx = 0;
      if (left < wb.x + 4) dx = left - (wb.x + 4); else if (right > wb.x + wb.width - 4) dx = right - (wb.x + wb.width - 4);
      if (Math.abs(dx) < 2) return true;
      await page.mouse.move(wb.x + wb.width / 2, Math.min(Math.max(rb.y + rb.height / 2, 5), page.viewportSize().height - 60));
      await page.mouse.wheel(dx, 0);
      await page.waitForTimeout(450);
    }
    return true;
  }
  // Shoot the Result and Revision link cells of one row: together if they fit, else one capture each.
  async function shootCells(file, label, rowIndex) {
    const row = commTable().locator("tbody tr").nth(rowIndex);
    const cellsOf = (cols) => cols.map((c) => row.locator("th, td").nth(c));
    const groups = [];
    if (await scrollTo(rowIndex, [COL.result, COL.link])) groups.push({ suffix: "", cols: [COL.result, COL.link] });
    else groups.push({ suffix: "-result", cols: [COL.result] }, { suffix: "-link", cols: [COL.link] });
    const views = [];
    for (const g of groups) {
      await scrollTo(rowIndex, g.cols);
      const v = await inView(cellsOf(g.cols));
      await shot(file.replace(".png", `${g.suffix}.png`), `${label}${g.suffix ? ` (${g.suffix.slice(1)} cell in view)` : " (Result and Revision link cells in view)"}`, { cellsInView: v });
      views.push(v);
    }
    return views;
  }
  const rowIdentityShot = async (file, label, rowIndex) => {
    const row = commTable().locator("tbody tr").nth(rowIndex);
    await scrollTo(rowIndex, [COL.id, COL.design]);
    const v = await inView([row.locator("th, td").nth(COL.id), row.locator("th, td").nth(COL.design)]);
    await shot(file, label, { cellsInView: v });
    return v;
  };
  const viewCheck = (id, file, label, rowIndex) => check(id, async () => { const views = await shootCells(file, label, rowIndex); assert.ok(views.every((v) => v.all), `a target cell was not in view: ${JSON.stringify(views)}`); return { views: views.length, cells: views.flatMap((v) => v.cells.map((c) => c.text)) }; });
  const issueShot = async (file, label) => {
    const li = result().locator("ul.hvac-issues li", { hasText: "tested-other-revision" }).first();
    if (await li.count()) await li.evaluate((e) => e.scrollIntoView({ block: "center" })); else await result().locator("ul.hvac-issues").evaluate((e) => e.scrollIntoView({ block: "center" }));
    await page.waitForTimeout(250);
    await shot(file, label);
  };

  // ---- setup: AHU-1 (design 900 L/s, range 810 to 990) measured on the installed revision ------------
  await set(1, "Measured flow (L/s)", "900");
  await set(1, "Installed revision", "B"); await set(1, "Tested revision", "B");
  await set(1, "Tested on (date)", "2026-10-20"); await set(1, "Test record reference", "QA synthetic balancing sheet 3");

  // 1. Tested on the installed revision: judged against the range.
  await review();
  let rows = await readRows();
  await check("linked-within", async () => {
    assert.equal(rows[0][COL.measured], "900"); assert.equal(rows[0][COL.result], "within-tolerance"); assert.equal(rows[0][COL.link], LINK.linked);
    assert.deepEqual(rows[0].slice(COL.installed, COL.link + 1), ["B", "B", "2026-10-20", "QA synthetic balancing sheet 3", LINK.linked]);
    assert.doesNotMatch(await issuesText(), /tested-other-revision/); return { cells: rows[0] };
  });
  await viewCheck("view-linked-within", "h14-01-linked-within.png", "AHU-1 900 L/s, tested and installed revision B: within-tolerance, Tested on the installed revision", 0);
  await check("view-row-identity", async () => { const v = await rowIdentityShot("h14-01-row-identity.png", "Row identity: the first row is AHU-1 AHU-1 (design 900), the second GR-1 GR-1 (design 450)", 0); assert.ok(v.all, JSON.stringify(v)); return { cells: v.cells.map((c) => c.text) }; });

  await set(1, "Measured flow (L/s)", "700"); await review(); rows = await readRows();
  await check("linked-outside", async () => {
    assert.equal(rows[0][COL.measured], "700"); assert.equal(rows[0][COL.result], "outside-tolerance"); assert.equal(rows[0][COL.link], LINK.linked); return { cells: rows[0] };
  });
  await viewCheck("view-linked-outside", "h14-02-linked-outside.png", "AHU-1 700 L/s on the installed revision B: outside-tolerance, Tested on the installed revision", 0);

  // 2. Tested on another revision (A tested, B installed): not judged, issue raised.
  await set(1, "Measured flow (L/s)", "900"); await set(1, "Tested revision", "A"); await review(); rows = await readRows();
  await check("other-revision-not-judged", async () => { assert.equal(rows[0][COL.measured], "900"); assert.equal(rows[0][COL.range], "810.00 – 990.00"); assert.equal(rows[0][COL.result], "tested-other-revision", "900 L/s is inside 810 to 990 but was taken on another revision"); return { cells: rows[0] }; });
  await check("other-revision-link", async () => { assert.deepEqual(rows[0].slice(COL.installed, COL.link + 1), ["B", "A", "2026-10-20", "QA synthetic balancing sheet 3", LINK.other]); });
  await check("other-revision-issue", async () => {
    const t = await issuesText(); assert.match(t, /AHU-1: tested-other-revision . Measured on revision A but revision B is installed; retest the installed equipment\./);
    const h = await issueHeading(); return { heading: h, issues: t.slice(0, 400) };
  });
  await viewCheck("view-other-revision", "h14-03-other-revision.png", "AHU-1 900 L/s tested on revision A, B installed: tested-other-revision, Tested on another revision", 0);
  await issueShot("h14-04-other-revision-issue.png", "Network review list with AHU-1: tested-other-revision");
  await set(1, "Measured flow (L/s)", "700"); await review(); rows = await readRows();
  await check("other-revision-low-not-judged", async () => { assert.equal(rows[0][COL.measured], "700"); assert.equal(rows[0][COL.result], "tested-other-revision", "700 L/s on another revision must not be called outside-tolerance either"); return { cells: rows[0] }; });

  // 3. Correct the installed revision after the test (B -> A): the result changes and the issue clears.
  await set(1, "Measured flow (L/s)", "900"); await review();
  const beforeRows = await readRows(), beforeIssues = await issuesText();
  await set(1, "Installed revision", "A"); await review();
  rows = await readRows(); const afterIssues = await issuesText();
  await check("correct-installed-status-changes", async () => {
    assert.equal(beforeRows[0][COL.result], "tested-other-revision"); assert.equal(beforeRows[0][COL.link], LINK.other);
    assert.equal(rows[0][COL.result], "within-tolerance"); assert.equal(rows[0][COL.link], LINK.linked); assert.equal(rows[0][COL.installed], "A");
    return { before: beforeRows[0], after: rows[0] };
  });
  await check("correct-installed-issue-clears", async () => {
    assert.match(beforeIssues, /AHU-1: tested-other-revision/, "the issue is raised while the revisions differ"); assert.doesNotMatch(afterIssues, /tested-other-revision/, "the issue clears once the installed revision is corrected");
    return { before: beforeIssues.slice(0, 300), after: afterIssues.slice(0, 300) };
  });
  await viewCheck("view-corrected", "h14-05-corrected-installed-revision.png", "AHU-1 installed revision corrected to A after the test: within-tolerance, Tested on the installed revision", 0);

  // 4. Installed revision unstated (blank): reads Revision not stated.
  await set(1, "Installed revision", ""); await review(); rows = await readRows();
  const unstatedInstalled = rows[0];
  await check("unstated-installed-link", async () => { assert.equal(unstatedInstalled[COL.installed], "Not stated"); assert.equal(unstatedInstalled[COL.tested], "A"); assert.equal(unstatedInstalled[COL.link], LINK.unstated); return { cells: unstatedInstalled }; });
  run.observations.push({ id: "unstated-installed-still-judged", input: "AHU-1 measured 900 L/s (design 900), installed revision blank, tested revision A", resultCell: unstatedInstalled[COL.result], linkCell: unstatedInstalled[COL.link] });
  await viewCheck("view-unstated-installed", "h14-06-unstated-installed.png", "AHU-1 installed revision blank, tested A: Revision not stated", 0);

  // 5. Tested revision unstated: reads Revision not stated.
  await set(1, "Installed revision", "B"); await set(1, "Tested revision", ""); await review(); rows = await readRows();
  const unstatedTested = rows[0];
  await check("unstated-tested-link", async () => { assert.equal(unstatedTested[COL.installed], "B"); assert.equal(unstatedTested[COL.tested], "Not stated"); assert.equal(unstatedTested[COL.link], LINK.unstated); return { cells: unstatedTested }; });
  run.observations.push({ id: "unstated-tested-still-judged", input: "AHU-1 measured 900 L/s (design 900), installed revision B, tested revision blank", resultCell: unstatedTested[COL.result], linkCell: unstatedTested[COL.link] });
  await viewCheck("view-unstated-tested", "h14-07-unstated-tested.png", "AHU-1 installed B, tested revision blank: Revision not stated", 0);

  // 6. Control: a node with no measurement stays Not tested.
  await check("untested-row", async () => { assert.equal(rows[1][COL.id], "GR-1 GR-1"); assert.equal(rows[1][COL.measured], "Not tested"); assert.equal(rows[1][COL.result], "not-tested"); assert.equal(rows[1][COL.link], LINK.none); return { cells: rows[1] }; });

  // ---- export state: AHU-1 other revision, GR-1 linked, a third terminal with the tested revision unstated -----
  await set(1, "Tested revision", "A");
  await set(3, "Measured flow (L/s)", "440"); await set(3, "Installed revision", "C"); await set(3, "Tested revision", "C");
  await set(3, "Tested on (date)", "2026-10-21"); await set(3, "Test record reference", "QA synthetic balancing sheet 4");
  await press(equipment.getByRole("button", { name: "Add terminal" }));
  const thirdId = ((await equipment.locator("fieldset legend").filter({ hasText: "node-" }).last().innerText()).split("·")[0] ?? "").trim();
  await set(4, "Design airflow (L/s)", "200"); await set(4, "Measured flow (L/s)", "150"); await set(4, "Installed revision", "D");
  await set(4, "Tested on (date)", "2026-10-22"); await set(4, "Test record reference", "QA synthetic balancing sheet 5");
  await review(); rows = await readRows();
  evidence.thirdTerminalId ??= thirdId;
  await check("export-state-rows", async () => {
    assert.equal(rows.length, 3); assert.match(thirdId, /^node-[0-9a-f]{8}$/);
    assert.deepEqual([rows[0][COL.measured], rows[0][COL.installed], rows[0][COL.tested], rows[0][COL.link]], ["900", "B", "A", LINK.other]);
    assert.deepEqual([rows[1][COL.measured], rows[1][COL.installed], rows[1][COL.tested], rows[1][COL.link]], ["440", "C", "C", LINK.linked]);
    assert.deepEqual([rows[2][COL.measured], rows[2][COL.installed], rows[2][COL.tested]], ["150", "D", "Not stated"]);
    return { rows };
  });
  const screenResults = rows.map((r) => r[COL.result]);
  run.observations.push({ id: "third-terminal", input: `${thirdId} design 200, measured 150, installed D, tested blank`, resultCell: rows[2][COL.result], linkCell: rows[2][COL.link] });

  // ---- real click: Prepare sealed draft package, then CSV, PDF and sealed JSON downloads -------------
  await press(panel.getByRole("button", { name: "Prepare sealed draft package" }));
  const sealed = panel.locator('section[aria-label="Sealed HVAC draft package"]');
  await sealed.waitFor();
  await sealed.getByRole("button", { name: "Download HVAC CSV" }).scrollIntoViewIfNeeded();
  await shot("h14-08-sealed-package-downloads.png", "Sealed HVAC draft package with the CSV, PDF and sealed JSON download buttons");
  const download = async (name, file) => {
    const [dl] = await Promise.all([page.waitForEvent("download"), sealed.getByRole("button", { name }).click()]);
    const path = join(dlDir, file); await dl.saveAs(path);
    const bytes = readFileSync(path); run.downloads.push({ button: name, suggested: dl.suggestedFilename(), file: `${runsName.replaceAll("\\", "/")}/${spec.name}/downloads/${file}`, bytes: bytes.length, sha256: sha(bytes) });
    return bytes;
  };
  const csvBytes = await download("Download HVAC CSV", "hvac-commissioning-draft.csv");
  const pdfBytes = await download("Download HVAC PDF", "hvac-commissioning-draft.pdf");
  const jsonBytes = await download("Download sealed HVAC JSON", "hvac-commissioning-draft.json");

  const csv = parseCsv(csvBytes.toString("utf8"));
  const header = csv.find((r) => r[0] === "Node" && r.includes("Revision link")) ?? csv.find((r) => r[0] === "Node");
  const col = (name) => header ? header.indexOf(name) : -1;
  const rowFor = (id) => csv.find((r) => r[0] === id && r.length >= 10);
  const num = (v) => Number(v);
  await check("csv-minimum-header", async () => {
    assert.ok(header, "no commissioning header row in the CSV"); assert.ok(col("Minimum L/s (-10%)") >= 0, `header lacks the 10 per cent minimum: ${header}`); assert.ok(col("Maximum L/s (+10%)") >= 0, "header lacks the 10 per cent maximum");
    const a = rowFor("AHU-1"); assert.ok(Math.abs(num(a[col("Minimum L/s (-10%)")]) - 810) < 1e-6 && Math.abs(num(a[col("Maximum L/s (+10%)")]) - 990) < 1e-6); return { header };
  });
  await check("csv-revision-columns", async () => { for (const n of ["Installed revision", "Tested revision", "Tested at", "Test reference", "Revision link"]) assert.ok(col(n) >= 0, `CSV header lacks ${n}: ${header}`); return { header }; });
  const pick = (r, names) => names.map((n) => r?.[col(n)]);
  await check("csv-revision-fields", async () => {
    assert.deepEqual(pick(rowFor("AHU-1"), ["Installed revision", "Tested revision", "Tested at", "Test reference", "Revision link"]), ["B", "A", "2026-10-20", "QA synthetic balancing sheet 3", "other-revision"]);
    assert.deepEqual(pick(rowFor("GR-1"), ["Installed revision", "Tested revision", "Tested at", "Test reference", "Revision link"]), ["C", "C", "2026-10-21", "QA synthetic balancing sheet 4", "linked"]);
    return { ahu: rowFor("AHU-1"), gr: rowFor("GR-1") };
  });
  await check("csv-unstated-row", async () => {
    assert.deepEqual(pick(rowFor(thirdId), ["Installed revision", "Tested revision", "Tested at", "Test reference", "Revision link"]), ["D", "unknown", "2026-10-22", "QA synthetic balancing sheet 5", "not-stated"]); return { row: rowFor(thirdId) };
  });
  await check("csv-result-column", async () => {
    assert.deepEqual([rowFor("AHU-1")?.[col("Status")], rowFor("GR-1")?.[col("Status")], rowFor(thirdId)?.[col("Status")]], ["tested-other-revision", "within-tolerance", "outside-tolerance"]);
    assert.deepEqual([rowFor("AHU-1")?.[col("Status")], rowFor("GR-1")?.[col("Status")], rowFor(thirdId)?.[col("Status")]], screenResults, "the CSV result column must equal the Result column on screen");
    return { status: [rowFor("AHU-1")?.[col("Status")], rowFor("GR-1")?.[col("Status")], rowFor(thirdId)?.[col("Status")]] };
  });
  await check("csv-issue-row", async () => {
    const r = csv.find((x) => x[0] === "tested-other-revision" && x[1] === "AHU-1"); assert.ok(r, "no tested-other-revision issue row in the CSV"); assert.equal(r[2], "Measured on revision A but revision B is installed; retest the installed equipment."); return { row: r };
  });

  let lines = [], pdfAll = "";
  try { lines = await pdfLines(pdfBytes); pdfAll = noSpace(lines.join("")); } catch (e) { evidence.browserErrors.push(`pdf read[${spec.name}]: ${msg(e)}`); }
  await check("pdf-range-sentence", async () => {
    assert.ok(lines.length > 10, "the PDF text could not be read"); assert.ok(pdfAll.includes(noSpace("Declared measurements are compared with the +/-10% design range.")), "the PDF does not state the +/-10% range");
    assert.ok(pdfAll.includes(noSpace("Equipment / terminal schedule: design L/s; allowable test range +/-10%"))); return { lines: lines.length };
  });
  // The row prefix (id, zone, kind, design, range, measured) and the revision tail (installed, tested, date, record, link) are read separately,
  // so the result printed between them does not decide the revision check.
  const pdfPrefix = (id, tag, zone, kind, design, range, measured) => noSpace(`${id} | ${zone} | ${kind} ${tag} | duct | ${design} | ${range} | ${measured} |`);
  const pdfTail = (ir, tr, date, rec, link) => noSpace(`installed rev ${ir} | tested rev ${tr} ${date} ${rec} | ${link}`);
  const pdfRowHas = (prefix, tail) => { const i = pdfAll.indexOf(prefix); return i >= 0 && pdfAll.slice(i, i + 300).includes(tail); };
  await check("pdf-revision-fields", async () => {
    assert.ok(pdfRowHas(pdfPrefix("AHU-1", "AHU-1", "Plant", "equipment", 900, "810.00 to 990.00", 900), pdfTail("B", "A", "2026-10-20", "QA synthetic balancing sheet 3", "other-revision")), "AHU-1 row (revisions, date, record, link) is not in the PDF");
    assert.ok(pdfRowHas(pdfPrefix("GR-1", "GR-1", "West", "diffuser", 450, "405.00 to 495.00", 440), pdfTail("C", "C", "2026-10-21", "QA synthetic balancing sheet 4", "linked")), "GR-1 row is not in the PDF"); return {};
  });
  await check("pdf-result", async () => {
    for (const [id, st] of [["AHU-1", "tested-other-revision"], ["GR-1", "within-tolerance"]]) { const i = pdfAll.indexOf(noSpace(`${id} | `)); assert.ok(i >= 0 && pdfAll.slice(i, i + 160).includes(`|${st}`), `the PDF result for ${id} is not ${st}`); }
    assert.ok(pdfAll.includes(noSpace(`| 150 | outside-tolerance`)), "the PDF result for the third terminal is not outside-tolerance"); return {};
  });
  await check("pdf-unstated-row", async () => {
    assert.ok(pdfRowHas(pdfPrefix(thirdId, "", "Unassigned", "diffuser", 200, "180.00 to 220.00", 150), pdfTail("D", "not stated", "2026-10-22", "QA synthetic balancing sheet 5", "not-stated")), "the unstated-revision row is not in the PDF as not-stated"); return {};
  });
  await check("sealed-package", async () => {
    const pkg = JSON.parse(jsonBytes.toString("utf8"));
    const digest = sha(canon(pkg.content));
    assert.equal(digest, pkg.delivery.contentSha256, "independent SHA-256 of the canonical content must equal the delivery seal");
    const n0 = pkg.content.network.nodes.find((n) => n.id === "AHU-1"), s0 = pkg.content.schedules.commissioning.find((n) => n.id === "AHU-1");
    assert.deepEqual([n0.installedRevision, n0.testedRevision, n0.testedAt, n0.testReference], ["B", "A", "2026-10-20", "QA synthetic balancing sheet 3"]);
    assert.deepEqual([s0.installedRevision, s0.testedRevision, s0.revisionLink], ["B", "A", "other-revision"]);
    const g0 = pkg.content.schedules.commissioning.find((n) => n.id === "GR-1"); assert.deepEqual([g0.installedRevision, g0.testedRevision, g0.revisionLink], ["C", "C", "linked"]);
    const copy = structuredClone(pkg); copy.content.network.nodes.find((n) => n.id === "AHU-1").testedRevision = "B";
    assert.notEqual(sha(canon(copy.content)), pkg.delivery.contentSha256, "a changed tested revision must change the digest");
    return { sha256: digest, state: pkg.delivery.state };
  });

  // ---- save the record, reload, read the stored values back ------------------------------------------
  await press(sealed.getByRole("button", { name: "Save draft record" }));
  await panel.locator('details[aria-label="Saved HVAC records"]').waitFor();
  await page.waitForTimeout(1200);
  await page.reload();
  panel = await openWorksheet();
  const equipment2 = await openDetails(panel, "Equipment and terminals");
  await check("reload-inputs", async () => {
    const f = (n, l) => equipment2.getByLabel(`nodes ${n} ${l}`, { exact: true }).inputValue();
    assert.deepEqual([await f(1, "Measured flow (L/s)"), await f(1, "Installed revision"), await f(1, "Tested revision"), await f(1, "Tested on (date)"), await f(1, "Test record reference")], ["900", "B", "A", "2026-10-20", "QA synthetic balancing sheet 3"]);
    assert.deepEqual([await f(3, "Measured flow (L/s)"), await f(3, "Installed revision"), await f(3, "Tested revision")], ["440", "C", "C"]);
    assert.deepEqual([await f(4, "Installed revision"), await f(4, "Tested revision"), await f(4, "Tested on (date)")], ["D", "", "2026-10-22"]);
  });
  await press(panel.getByRole("button", { name: "Review network and schedules" })); await result().waitFor();
  rows = await readRows();
  await check("reload-link", async () => { assert.deepEqual([rows[0][COL.link], rows[1][COL.link]], [LINK.other, LINK.linked]); return { cells: rows.map((r) => r[COL.link]) }; });
  await check("reload-unstated-link", async () => { assert.equal(rows[2][COL.link], LINK.unstated); return { cell: rows[2][COL.link] }; });
  await check("reload-status", async () => { assert.deepEqual([rows[0][COL.result], rows[1][COL.result], rows[2][COL.result]], ["tested-other-revision", "within-tolerance", "outside-tolerance"]); return { cells: rows.map((r) => r[COL.result]) }; });
  await viewCheck("view-after-reload", "h14-09-after-reload.png", "After a reload: AHU-1 Tested on another revision, GR-1 Tested on the installed revision, third terminal Revision not stated", 0);
  await check("tamper-control-clean", async () => {
    await panel.locator('details[aria-label="Saved HVAC records"]').waitFor();
    assert.match(await panel.locator('details[aria-label="Saved HVAC records"] summary').innerText(), /Saved HVAC records \(1\)/); assert.equal(await panel.locator("p.industry-error").count(), 0, "no error before the tamper");
  });

  // ---- tamper the stored sealed record; the page must refuse it ----------------------------------------
  const tampered = await page.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.startsWith("xray.industry-drafts.v1:"));
    if (!key) return { ok: false, why: "no draft library" };
    const lib = JSON.parse(localStorage.getItem(key)); const form = lib.drafts?.hvac?.form;
    if (!form?.packagesJson) return { ok: false, why: "no stored packages" };
    const records = JSON.parse(form.packagesJson); const node = records[0].content.network.nodes.find((n) => n.id === "AHU-1");
    const before = node.testedRevision; node.testedRevision = "B"; form.packagesJson = JSON.stringify(records);
    localStorage.setItem(key, JSON.stringify(lib)); return { ok: true, before, after: node.testedRevision, key };
  });
  await page.reload();
  panel = await openWorksheet();
  await check("tamper-ui-refused", async () => {
    assert.ok(tampered.ok, `tamper setup failed: ${tampered.why}`);
    const alert = panel.locator("p.industry-error"); await alert.waitFor({ timeout: 15_000 });
    const text = (await alert.innerText()).trim(); assert.match(text, /HVAC schedule no longer matches its inputs|SHA-256 mismatch|does not match its content/);
    assert.equal(await panel.locator('details[aria-label="Saved HVAC records"]').count(), 0, "the tampered record must not be listed");
    return { tampered, alert: text };
  });
  await panel.locator("p.industry-error").evaluate((e) => e.scrollIntoView({ block: "center" })); await page.waitForTimeout(250);
  await shot("h14-10-tampered-record-refused.png", "Stored sealed record edited (tested revision A to B): the page shows HVAC schedule no longer matches its inputs");
  await context.close();
}

let exitFailure = null;
try {
  if (redName) await applyBreak();
  for (const spec of RUNS) {
    try { await runOne(spec); }
    catch (error) { evidence.failures.push({ run: spec.name, error: msg(error) }); await currentContext?.close().catch(() => {}); }
  }
} catch (e) { exitFailure = e; evidence.failures.push({ run: "setup", error: msg(e) }); }
finally { await restoreBreak(); }

for (const r of evidence.runs) { r.failed = r.checks.filter((c) => !c.pass).map((c) => c.id); r.passed = r.checks.filter((c) => c.pass).length; }
if (redName) {
  const want = [...BREAKS[redName].predicted].sort();
  evidence.prediction = evidence.runs.map((r) => ({ run: r.name, predicted: want, failed: [...r.failed].sort(), exact: JSON.stringify([...r.failed].sort()) === JSON.stringify(want) }));
  const restoredOk = evidence.break?.restored?.identical && evidence.break?.restored?.bytesIdentical && evidence.break?.restored?.srcDiff === "" && evidence.break?.restored?.srcStatus === "";
  evidence.result = !exitFailure && evidence.runs.length === RUNS.length && evidence.failures.length === 0 && evidence.prediction.every((p) => p.exact) && restoredOk ? "RED-AS-EXPECTED" : "NOT-AS-EXPECTED";
} else {
  evidence.result = evidence.failures.length === 0 && evidence.runs.length === RUNS.length && evidence.runs.every((r) => r.failed.length === 0) && evidence.browserErrors.length === 0 && evidence.source.srcChanges === "" ? "PASS" : "FAIL";
}
evidence.finishedAt = new Date().toISOString();
const outName = redName ? `h14-installed-revision-red-${redName}.json` : "h14-installed-revision.json";
writeFileSync(join(browserDir, outName), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, passed: r.passed, failed: r.failed, screenshots: r.screenshots.length, downloads: r.downloads.length })), prediction: evidence.prediction, restored: evidence.break?.restored, browserErrors: evidence.browserErrors }, null, 2));
process.exit(evidence.result === "PASS" || evidence.result === "RED-AS-EXPECTED" ? 0 : 1);
