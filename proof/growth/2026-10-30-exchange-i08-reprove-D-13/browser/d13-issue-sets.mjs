// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-reprove-D-13/browser/d13-issue-sets.mjs. Outputs go to this package. Nothing else changed.
// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-22-d13-batch-issue-sets/browser/d13-issue-sets.mjs. Changes: outputs go to this package; fixtures are read from the original package. Nothing else changed.
// D-13 acceptance: selected sheets export in reviewed order with an issue register. Three sheets are made and reordered, two are
// ticked in the wrong (click) order, the review is read, the issue PDF is downloaded and read with pdf.js (page 1 register, then the
// two sheets in the managed order, the unselected sheet absent), a stale review is refused after an edit, and the recorded issue
// survives a reload.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the B-04, D-14 and D-15 proofs.
// Wave 10 PDF step (2026-10-29, w-plan): step 6 is added after step 5. Rev B of A-101 is issued with a typed sign-off, so Rev A's A-101
// becomes an earlier, superseded issue; each is opened from the revision history ("Inspect layout") and re-exported ("Export issued PDF",
// exportIssuedDrawingPdf, whose sign-off line moved in 795f5b24). Each PDF is read back: the stamp, the sign-off line measured against the
// sheet frame and the scale bar label drawn in the same PDF (inside the frame, its baseline more than 1.5 mm above the frame's bottom edge,
// ending before the scale bar), the line naming the replacement in the margin below the frame, and the embedded fonts; the bottom 50 mm of
// each sheet is drawn to a PNG for inspection. Steps 1 to 5 and their assertions are unchanged.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import pdfLib from "pdf-lib";
import napiCanvas from "@napi-rs/canvas";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), sourcePackage = resolve(dirname(browserDir), "..", "2026-10-22-d13-batch-issue-sets"), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const pdfjs = await import(pathToFileURL(join(repoRoot, "node_modules/pdfjs-dist/legacy/build/pdf.mjs")).href);
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const PURPOSE = "For tender";
const git = args => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = v => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.d13.issue-sets/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src/studio/architect/issueSet.ts", "src/studio/architect/issuedDrawingPdf.ts", "src/studio/architect/issueHistory.ts", "src/studio/architect/ArchitectSheets.tsx"]) },
  purpose: PURPOSE, input: "Playwright locator clicks and typing (CDP input, pointerType mouse); the issued PDF is read with pdfjs-dist", runs: [], browserErrors: [] };
const pngInfo = b => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function pdfPages(path) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(readFileSync(path)), useSystemFonts: true }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) { const page = await doc.getPage(i); const content = await page.getTextContent(); pages.push({ size: [Math.round(page.view[2]), Math.round(page.view[3])], text: content.items.map(t => t.str).join(" ").replace(/\s+/g, " ").trim() }); }
  return pages;
}

// ---- Wave 10 PDF step helpers ----
const { PDFDocument, PDFDict, PDFName } = pdfLib;
const { createCanvas } = napiCanvas;
const MM = 72 / 25.4, mmOf = v => Math.round(v / MM * 100) / 100;
const PURPOSE_B = "For construction", CHECKER = "QA synthetic checker";
// Long enough that the sign-off line is longer than its room on an A3 sheet, so it must be shortened to end before the scale bar.
const LIMITS = "Synthetic geometry check only; not structural, services, fire or code compliance. ".repeat(6).slice(0, 480).trim();

/** The font names of every page (the BaseFont of each font resource), as pdfTestReader.ts reads them. An embedded subset carries a six-letter tag and a plus sign. */
async function pdfFontNames(bytes) {
  const doc = await PDFDocument.load(bytes), names = new Set();
  for (const page of doc.getPages()) {
    const fonts = page.node.Resources()?.lookupMaybe(PDFName.of("Font"), PDFDict);
    if (!fonts) continue;
    for (const key of fonts.keys()) { const base = fonts.lookupMaybe(key, PDFDict)?.get(PDFName.of("BaseFont")); if (base) names.add(String(base).replace(/^\//, "")); }
  }
  return [...names].sort();
}

/**
 * One recreated sheet read back: the drawn paths as page-space bounding boxes (single constructPath boxes through the current transform, as
 * the D-08 harness measures them), the text runs with position and width (pdf.js pieces that touch end to end on one baseline are joined, as
 * pdfTestReader.ts does), the fonts, and the bottom 50 mm of the page drawn to a PNG at 3 px per point.
 */
async function readSheetPdf(bytes) {
  const task = pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, verbosity: 0 });
  const doc = await task.promise;
  try {
    const page = await doc.getPage(1), O = pdfjs.OPS, ol = await page.getOperatorList();
    const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
    let ctm = [1, 0, 0, 1, 0, 0]; const stack = [], paths = [];
    ol.fnArray.forEach((fn, i) => {
      const args = ol.argsArray[i];
      if (fn === O.save) stack.push(ctm); else if (fn === O.restore) ctm = stack.pop() ?? ctm; else if (fn === O.transform) ctm = mul(ctm, args);
      else if (fn === O.constructPath) {
        const [x0, y0, x1, y1] = args[2], at = (x, y) => [ctm[0] * x + ctm[2] * y + ctm[4], ctm[1] * x + ctm[3] * y + ctm[5]], A = at(x0, y0), B = at(x1, y1);
        paths.push({ x0: Math.min(A[0], B[0]), y0: Math.min(A[1], B[1]), x1: Math.max(A[0], B[0]), y1: Math.max(A[1], B[1]) });
      }
    });
    const content = await page.getTextContent({ disableNormalization: true }), runs = [];
    for (const item of content.items) {
      if (!("str" in item) || !item.str) continue;
      const piece = { text: item.str, x: item.transform[4], y: item.transform[5], width: item.width }, last = runs.at(-1);
      if (last && Math.abs(last.y - piece.y) < 0.01 && Math.abs(last.x + last.width - piece.x) < 0.3) { last.text += piece.text; last.width += piece.width; } else runs.push(piece);
    }
    const scale = 3, viewport = page.getViewport({ scale }), canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height)), context = canvas.getContext("2d");
    context.fillStyle = "#ffffff"; context.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: context, viewport }).promise;
    const stripHeight = Math.ceil(50 * MM * scale), strip = createCanvas(canvas.width, stripHeight);
    strip.getContext("2d").drawImage(canvas, 0, canvas.height - stripHeight, canvas.width, stripHeight, 0, 0, canvas.width, stripHeight);
    return { pages: doc.numPages, width: page.view[2], height: page.view[3], paths, runs, fonts: await pdfFontNames(bytes), strip: strip.toBuffer("image/png") };
  } finally { await task.destroy(); }
}

/** The checks on one recreated sheet; returns what was measured, in mm from the page's bottom-left corner. */
function checkRecreatedSheet(pdf, { stamp, signOff, replacement }, label) {
  assert.equal(pdf.pages, 1, `${label}: one sheet`);
  const frames = pdf.paths.filter(p => p.x1 - p.x0 > pdf.width * 0.9 && p.y1 - p.y0 > pdf.height * 0.9 && p.x1 - p.x0 < pdf.width - 1 && p.y1 - p.y0 < pdf.height - 1);
  assert.ok(frames.length, `${label}: the sheet frame is drawn`);
  const frame = frames.sort((a, b) => (b.x1 - b.x0) * (b.y1 - b.y0) - (a.x1 - a.x0) * (a.y1 - a.y0))[0];
  const texts = () => pdf.runs.map(r => r.text).join(" / ").slice(0, 600);
  const stampRun = pdf.runs.find(r => r.text.startsWith(stamp));
  assert.ok(stampRun, `${label}: the stamp starts "${stamp}": ${texts()}`);
  const sign = pdf.runs.find(r => signOff(r.text));
  assert.ok(sign, `${label}: the sign-off line is on the sheet: ${texts()}`);
  const scaleLabel = pdf.runs.find(r => /\bm \/ 1:\d+/.test(r.text));
  assert.ok(scaleLabel, `${label}: the scale bar label is on the sheet: ${texts()}`);
  assert.ok(sign.y - frame.y0 > 1.5 * MM, `${label}: the sign-off baseline is clear above the frame's bottom edge: ${mmOf(sign.y)} mm against ${mmOf(frame.y0)} mm`);
  assert.ok(sign.x > frame.x0 && sign.x + sign.width < frame.x1 && sign.y < frame.y1, `${label}: the sign-off is inside the frame: x ${mmOf(sign.x)} to ${mmOf(sign.x + sign.width)} mm, frame ${mmOf(frame.x0)} to ${mmOf(frame.x1)} mm`);
  assert.ok(sign.x + sign.width < scaleLabel.x - 1 * MM, `${label}: the sign-off ends before the scale bar: ${mmOf(sign.x + sign.width)} mm against ${mmOf(scaleLabel.x)} mm`);
  let replacementRun = null;
  if (replacement) {
    replacementRun = pdf.runs.find(r => r.text.startsWith(replacement));
    assert.ok(replacementRun, `${label}: the line naming the replacement is on the sheet: ${texts()}`);
    assert.ok(replacementRun.y < frame.y0 && replacementRun.y > 0, `${label}: the line naming the replacement is in the margin below the frame: ${mmOf(replacementRun.y)} mm`);
  }
  assert.ok(pdf.fonts.some(n => /^[A-Z]{6}\+LiberationSans-Bold$/.test(n)) && pdf.fonts.some(n => /^[A-Z]{6}\+LiberationSans$/.test(n)), `${label}: the embedded LiberationSans subsets: ${pdf.fonts.join(", ")}`);
  assert.ok(!pdf.fonts.some(n => /Helvetica/.test(n)), `${label}: not the Helvetica fallback: ${pdf.fonts.join(", ")}`);
  return {
    pageMm: [mmOf(pdf.width), mmOf(pdf.height)], frameMm: { left: mmOf(frame.x0), bottom: mmOf(frame.y0), right: mmOf(frame.x1), top: mmOf(frame.y1) },
    stamp: stampRun.text, signOff: { text: sign.text, xMm: mmOf(sign.x), baselineMm: mmOf(sign.y), endMm: mmOf(sign.x + sign.width), clearAboveFrameMm: mmOf(sign.y - frame.y0) },
    scaleLabel: { text: scaleLabel.text, xMm: mmOf(scaleLabel.x), baselineMm: mmOf(scaleLabel.y) },
    replacement: replacementRun && { text: replacementRun.text, baselineMm: mmOf(replacementRun.y) }, fonts: pdf.fonts,
  };
}

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name); mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-d13-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, { headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(20_000);
  page.on("console", m => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", e => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, d) => run.checks.push({ id, pass: true, ...d });
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const panel = page.locator("fieldset.arch-sheet-layout");
  const issueDetails = panel.locator("details.arch-issue-set");
  const shot = async (file, label, target) => {
    await (target ?? issueDetails).evaluate(e => e.scrollIntoView({ block: "start" })); await page.waitForTimeout(250);
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const issues = () => page.evaluate(() => { const k = Object.keys(localStorage).find(key => /^xray:architect:v1:[^:]+$/.test(key)); const v = JSON.parse(localStorage.getItem(k)); return (v.issues ?? []).map(i => ({ purpose: i.purpose, rev: i.designRevision, sheets: i.sheets.map(s => s.number + "|" + s.name) })); });
  const openPanel = async () => {
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.getByRole("button", { name: "Architectural workspace" }).click();
    await page.getByRole("button", { name: "sheets", exact: false }).first().click();
    await panel.waitFor();
  };

  await page.goto(baseUrl); await settle();
  await page.getByRole("button", { name: "Design", exact: true }).first().click();
  await page.getByRole("button", { name: "Architectural workspace" }).click();
  await page.getByRole("button", { name: "Load demonstration" }).click();
  await page.getByRole("button", { name: "sheets", exact: false }).first().click();
  await panel.waitFor();
  // Three sheets: A-101, S-002, S-003; then move S-003 earlier so the managed order is A-101, S-003, S-002.
  await panel.getByRole("button", { name: "Add drawing sheet", exact: true }).click(); await panel.locator("[role=status]", { hasText: "Drawing sheet added" }).waitFor();
  await panel.getByRole("button", { name: "Add drawing sheet", exact: true }).click(); await page.waitForTimeout(400);
  await panel.getByRole("button", { name: "Move sheet earlier", exact: true }).click(); await page.waitForTimeout(400);
  await issueDetails.locator("summary").click();
  const rows = () => issueDetails.locator("ol.arch-issue-list li").evaluateAll(list => list.map(li => li.textContent.replace(/\s+/g, " ").trim()));
  const managed = await rows();
  assert.equal(managed.length, 3);
  assert.deepEqual(managed.map(r => r.split(" ")[0]), ["A-101", "S-003", "S-002"], "the managed order is A-101, S-003, S-002");
  await shot("01-managed-order.png", "Issue panel lists the three sheets in managed order A-101, S-003, S-002");
  check("managed-order", { rows: managed });

  // Tick S-002 first, then A-101: click order is the reverse of the managed order. S-003 stays unselected.
  const box = n => issueDetails.locator("ol.arch-issue-list li").filter({ hasText: n }).locator("input[type=checkbox]");
  await box("S-002").check(); await box("A-101").check();
  await issueDetails.getByLabel("Issue purpose", { exact: true }).fill(PURPOSE);
  await issueDetails.getByRole("button", { name: "Review issue", exact: true }).click();
  const review = issueDetails.locator("[aria-label='Review drawing issue']"); await review.waitFor();
  const reviewed = await review.locator("ol li").evaluateAll(list => list.map(li => li.querySelector("strong").textContent.trim()));
  assert.equal(reviewed.length, 2);
  assert.match(reviewed[0], /^A-101/); assert.match(reviewed[1], /^S-002/);
  assert.match(await review.innerText(), new RegExp(`Purpose: ${PURPOSE}`));
  await shot("02-review.png", "The review lists the two ticked sheets in managed order (A-101 then S-002), not the click order, with the purpose", review);
  check("review-in-managed-order", { reviewed, clickOrder: ["S-002", "A-101"], text: (await review.innerText()).replace(/\s+/g, " ").slice(0, 300) });

  // Stale review: a design edit after the review blocks the issue until it is reviewed again.
  const nameField = panel.getByLabel("Drawing sheet name", { exact: true });
  const original = await nameField.inputValue();
  await nameField.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(original + " edited"); await page.keyboard.press("Tab"); await page.waitForTimeout(400);
  await review.getByRole("alert").waitFor();
  assert.equal(await review.getByRole("button", { name: /^Confirm|^Issue|Export/ }).first().isDisabled(), true, "the stale review cannot be issued");
  await shot("03-stale-review.png", "After a design edit the review says it is stale and the issue button is disabled", review);
  check("stale-review-refused", { alert: await review.getByRole("alert").innerText() });
  await nameField.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(original); await page.keyboard.press("Tab"); await page.waitForTimeout(300);
  await issueDetails.getByRole("button", { name: "Review issue", exact: true }).click(); await review.waitFor();

  // Issue: download and read the PDF.
  const [download] = await Promise.all([page.waitForEvent("download"), review.getByRole("button", { name: /^Confirm|^Issue|Export/ }).first().click()]);
  const file = download.suggestedFilename(), pdfPath = join(runDir, file); await download.saveAs(pdfPath);
  await panel.locator("[role=status]", { hasText: "Issued 2 sheets with an issue register." }).waitFor();
  const pages = await pdfPages(pdfPath);
  assert.equal(pages.length, 3, "register page plus the two issued sheets");
  const register = pages[0].text;
  assert.match(register, /A-101/); assert.match(register, /S-002/); assert.ok(!/S-003/.test(register), "the unselected sheet is not in the register");
  assert.ok(register.indexOf("A-101") < register.indexOf("S-002"), "the register lists A-101 before S-002");
  assert.match(register, new RegExp(PURPOSE));
  assert.match(pages[1].text, /A-101/); assert.match(pages[2].text, /S-002/);
  assert.ok(!pages.some(p => /S-003/.test(p.text)), "S-003 is nowhere in the issued PDF");
  assert.match(file, /\.pdf$/);
  await shot("04-issued.png", "Issued: status line says 2 sheets with an issue register");
  check("issued-pdf", { file, pdfSha256: sha(readFileSync(pdfPath)), pages: pages.map(p => ({ size: p.size, text: p.text.slice(0, 220) })), purpose: PURPOSE });

  // The issue is recorded and survives a reload.
  const recorded = await issues();
  assert.equal(recorded.length, 1); assert.equal(recorded[0].purpose, PURPOSE);
  assert.deepEqual(recorded[0].sheets.map(s => s.split("|")[0]), ["A-101", "S-002"]);
  await page.reload(); await settle(); await openPanel();
  assert.deepEqual(await issues(), recorded);
  const history = await panel.locator("section, details").filter({ hasText: "Drawing revisions" }).first().innerText();
  assert.match(history, /1 issue|Rev A/);
  await shot("05-after-reload.png", "After reload the issue is still in the revision history", panel.locator("details.arch-issue-set"));
  check("issue-recorded-and-persisted", { recorded });

  // 6. Wave 10 PDF step: re-export an earlier issue's sheet from the revision history and read the sign-off line back.
  // Rev B of A-101 alone, with a typed sign-off: Rev A's A-101 becomes an earlier, superseded issue.
  const revisionField = panel.getByLabel("Drawing revision", { exact: true });
  await revisionField.click(); await page.keyboard.press("Control+A"); await page.keyboard.type("B"); await page.keyboard.press("Tab"); await page.waitForTimeout(400);
  if (!(await issueDetails.evaluate(d => d.open))) await issueDetails.locator("summary").click();
  await box("A-101").check(); await box("S-002").uncheck(); await box("S-003").uncheck();
  await issueDetails.getByLabel("Issue purpose", { exact: true }).fill(PURPOSE_B);
  await issueDetails.getByLabel("Checked by", { exact: true }).click(); await page.keyboard.type(CHECKER);
  await issueDetails.getByLabel("Declared limitations", { exact: true }).click(); await page.keyboard.type(LIMITS);
  await issueDetails.getByRole("button", { name: "Review issue", exact: true }).click(); await review.waitFor();
  const reviewB = (await review.innerText()).replace(/\s+/g, " ");
  assert.ok(reviewB.includes(`Purpose: ${PURPOSE_B}. Design revision B`), "the second review is Rev B for construction: " + reviewB.slice(0, 300));
  assert.ok(reviewB.includes(`Checked by ${CHECKER} (typed, not verified). Declared limitations: ${LIMITS}`), "the review carries the typed sign-off: " + reviewB.slice(0, 300));
  const [issueB] = await Promise.all([page.waitForEvent("download"), review.getByRole("button", { name: /^Confirm|^Issue|Export/ }).first().click()]);
  const issueBFile = issueB.suggestedFilename(), issueBPath = join(runDir, issueBFile); await issueB.saveAs(issueBPath);
  await panel.locator("[role=status]", { hasText: /Issued 1 sheets? with an issue register\./ }).waitFor();
  const issueBPages = await pdfPages(issueBPath);
  assert.equal(issueBPages.length, 2, "Rev B: the register page and A-101");
  assert.ok(issueBPages[0].text.includes(CHECKER), "the Rev B register names the checker");
  const historySection = panel.locator("section.arch-issue-history-control");
  const card = rev => historySection.locator(".arch-issue-history-card").filter({ has: page.locator("strong", { hasText: new RegExp(`^Rev ${rev} \\u00b7 `) }) });
  const banner = page.locator(".arch-superseded-banner");
  const exportIssued = async () => {
    const [d] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export issued PDF", exact: true }).click()]);
    const name = d.suggestedFilename(), path = join(runDir, name); await d.saveAs(path); return { name, path };
  };
  const pngRecord = (file, label, bytes) => { writeFileSync(join(runDir, file), bytes); return { file: `runs/${spec.name}/${file}`, label, bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) }; };

  // The earlier issue: Rev A, A-101, superseded, no sign-off recorded.
  await card("A").getByRole("button", { name: "Inspect layout", exact: true }).click();
  await page.getByLabel("Historical sheet", { exact: true }).selectOption({ label: "A-101 - A-101" }); await page.waitForTimeout(300);
  const bannerA = (await banner.innerText()).replace(/\s+/g, " ");
  assert.match(bannerA, /SUPERSEDED REVISION/); assert.match(bannerA, /Rev A \("For tender"\) was superseded by Rev B on \d{4}-\d{2}-\d{2}\./);
  await shot("06-earlier-issue-open.png", "Rev A's A-101 opened from the revision history: superseded by Rev B, Export issued PDF", banner);
  const fileA = await exportIssued();
  assert.match(fileA.name, /^xray-A-101-rev-A-\d{4}-\d{2}-\d{2}-superseded\.pdf$/);
  const pdfA = await readSheetPdf(readFileSync(fileA.path));
  const measuredA = checkRecreatedSheet(pdfA, { stamp: "SUPERSEDED | Rev A | issued ", signOff: t => t === "No professional sign-off recorded for this issue", replacement: "Superseded by Rev B on " }, "Rev A");
  const stripA = pngRecord("07-rev-a-pdf-bottom.png", "Bottom 50 mm of the re-exported Rev A sheet: the sign-off line above the frame, the replacement line below it", pdfA.strip);

  // The later issue: Rev B, A-101, with the typed sign-off, longer than its room.
  await card("B").getByRole("button", { name: "Inspect layout", exact: true }).click();
  await page.getByLabel("Historical sheet", { exact: true }).selectOption({ label: "A-101 - A-101" }); await page.waitForTimeout(300);
  const bannerB = (await banner.innerText()).replace(/\s+/g, " ");
  assert.match(bannerB, /HISTORICAL ISSUE/); assert.match(bannerB, /Viewing issued drawing for Rev B \("For construction"\) issued on \d{4}-\d{2}-\d{2}\./);
  await shot("08-rev-b-open.png", "Rev B's A-101 opened from the revision history: historical issue, Export issued PDF", banner);
  const fileB = await exportIssued();
  assert.match(fileB.name, /^xray-A-101-rev-B-\d{4}-\d{2}-\d{2}-issued\.pdf$/);
  const pdfB = await readSheetPdf(readFileSync(fileB.path));
  const signedPrefix = `Checked by ${CHECKER} (typed, not verified) | Limits: `;
  const measuredB = checkRecreatedSheet(pdfB, { stamp: "HISTORICAL ISSUE | Rev B | issued ", signOff: t => t.startsWith(signedPrefix) }, "Rev B");
  assert.ok(measuredB.signOff.text.endsWith("...") && measuredB.signOff.text.length < signedPrefix.length + LIMITS.length, "a sign-off longer than its room is shortened with an ellipsis: " + measuredB.signOff.text.slice(-40));
  assert.ok((signedPrefix + LIMITS).startsWith(measuredB.signOff.text.slice(0, -3)), "and what is printed is the start of the typed sign-off");
  const stripB = pngRecord("09-rev-b-pdf-bottom.png", "Bottom 50 mm of the re-exported Rev B sheet: the typed sign-off, shortened, above the frame and before the scale bar", pdfB.strip);
  await page.getByRole("button", { name: "Return to live design", exact: true }).click();
  check("earlier-issue-reexported", {
    secondIssue: { purpose: PURPOSE_B, revision: "B", sheets: ["A-101"], checker: CHECKER, limitations: LIMITS, file: issueBFile, pdfSha256: sha(readFileSync(issueBPath)), pages: issueBPages.map(p => ({ size: p.size, text: p.text.slice(0, 260) })) },
    revA: { banner: bannerA, file: fileA.name, pdfSha256: sha(readFileSync(fileA.path)), ...measuredA, render: stripA },
    revB: { banner: bannerB, file: fileB.name, pdfSha256: sha(readFileSync(fileB.path)), ...measuredB, render: stripB },
  });
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "d13-issue-sets.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`D-13 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
