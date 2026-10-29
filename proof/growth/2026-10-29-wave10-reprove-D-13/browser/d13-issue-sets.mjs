// Re-proof copy (2026-10-29, w-reprove) of proof/growth/2026-10-28-reprove-D-13/browser/d13-issue-sets.mjs. Outputs go to this package. Nothing else changed.
// Re-proof copy (2026-10-28, w-reprove) of proof/growth/2026-10-22-d13-batch-issue-sets/browser/d13-issue-sets.mjs. Changes: outputs go to this package; fixtures are read from the original package. Nothing else changed.
// D-13 acceptance: selected sheets export in reviewed order with an issue register. Three sheets are made and reordered, two are
// ticked in the wrong (click) order, the review is read, the issue PDF is downloaded and read with pdf.js (page 1 register, then the
// two sheets in the managed order, the unselected sheet absent), a stale review is refused after an edit, and the recorded issue
// survives a reload.
// vibespace-fallback: an on-disk isolated persistent profile in installed Chrome (launchPersistentContext), as in the B-04, D-14 and D-15 proofs.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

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
  await context.close();
}
try { for (const spec of RUNS) await runOne(spec); }
finally { evidence.finishedAt = new Date().toISOString(); writeFileSync(join(browserDir, "d13-issue-sets.json"), JSON.stringify(evidence, null, 2) + "\n"); }
assert.deepEqual(evidence.browserErrors, []);
console.log(`D-13 acceptance passed at ${RUNS.map(r => r.name).join(" and ")}.`);
