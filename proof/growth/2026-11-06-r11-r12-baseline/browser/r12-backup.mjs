// R-12 backup journey (w-services, 2026-10-30): the saved model alignment travels in the project backup.
// Headless Playwright Chromium, desktop 1280x800 and tablet 834x1112, real clicks, typing and the real download and file chooser.
//   node r12-backup.mjs <base url> [--expect-red --red-name=<name>]
// Profile A (sender): the demonstration design shown with "Show my design", Caroline (bundled) as model B, versions, disciplines, origins and
//   Rotation Y typed, Calculate alignment, Save alignment. Backups > Save project backup > Download.
// The downloaded package is read: records.modelFederation is exactly the bytes A stored under its alignment key, holds hashes and names (the
//   Caroline scene SHA-256 among them) and no model bytes.
// Profile B (recipient, a fresh browser profile): Backups > Import backup, the contents list and the restore review name the saved alignment,
//   Restore. In B: Show my design, open Federate model extents: the saved alignment is listed with both models' versions, disciplines, origins,
//   rotation and revisions; B's stored bytes equal A's; Use saved alignment loads Caroline and the fields; Calculate alignment; the known point
//   (Caroline's ground-slab corner) lands at the hand-calculated place, 0.000 m from the drawn corner.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { boot, repoRootOf, sha, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { openDesignWithButton, showDesignWithButton } from "../../2026-10-25-r08-record-restore/browser/button-lib.mjs";

const repoRoot = repoRootOf(import.meta.url), packageDir = join(import.meta.dirname, "..");
const baseUrl = process.argv.find((v) => v.startsWith("http")) ?? "http://127.0.0.1:8131/";
const red = process.argv.includes("--expect-red");
const redName = (process.argv.find((v) => v.startsWith("--red-name=")) ?? "--red-name=red").slice(11);
const runsName = red ? `runs-${redName}` : "runs";
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" }).trim(); } catch { return null; } };
const CAROLINE = "public/models/caroline/source-building.json";
const carolineBytes = readFileSync(join(repoRoot, CAROLINE)), caroline = JSON.parse(carolineBytes.toString("utf8")), carolineSha = sha(carolineBytes);
const A_ORIGIN = [-6, 0, 4], B_ORIGIN = [30, 0.5, -8], B_ROT_Y = 90;
const KNOWN_LOCAL = caroline.objects.find((o) => o.id === "ground-main").positions.slice(3, 6);
const KNOWN_SHARED = [KNOWN_LOCAL[2] + B_ORIGIN[0], KNOWN_LOCAL[1] + B_ORIGIN[1], -KNOWN_LOCAL[0] + B_ORIGIN[2]];
const evidence = { schema: "xray.r12.backup/v1", baseUrl, mode: red ? `expected-red:${redName}` : "green", startedAt: new Date().toISOString(),
  source: { commit: git(["rev-parse", "HEAD"]), srcChanges: git(["status", "--porcelain", "--", "src"]), srcDiff: red ? git(["diff", "--", "src"]) : "" },
  fixtures: { modelB: { path: CAROLINE, sha256: carolineSha, knownPointLocal: KNOWN_LOCAL } }, handCalculation: { knownPointShared: KNOWN_SHARED },
  runs: [], screenshots: [], failures: [], browserErrors: [] };
const DEG = String.fromCharCode(0xb0), DOT = String.fromCharCode(0xb7);
const FEDERATED = 'canvas[aria-label="Federated model view: both models in the shared coordinate frame"]';
const fmt = (v) => { const t = v.toFixed(3); return `${t === "-0.000" ? "0.000" : t} m`; };
const close = (a, b, tol) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) <= tol);

async function openFederation(page) {
  const federation = page.getByTestId("model-federation-controls");
  await federation.scrollIntoViewIfNeeded();
  if (!(await federation.locator("details").evaluate((el) => el.open))) await federation.locator("summary").first().click();
  await page.getByTestId("federation-align").waitFor({ state: "visible" });
}
async function typeInto(page, locator, text) {
  await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.keyboard.press("Control+A"); await page.keyboard.type(String(text));
  assert.equal(await locator.inputValue(), String(text));
}
async function openBackups(page) {
  const direct = page.locator("button.backup-trigger").first();
  if (!(await direct.isVisible().catch(() => false))) { await page.getByRole("button", { name: "Project", exact: true }).first().click(); await page.waitForTimeout(400); }
  await page.locator("button.backup-trigger").first().click();
  await page.getByText("Keep a named copy of this project").waitFor();
}
const storedAlignment = (page) => page.evaluate(() => { const k = Object.keys(localStorage).filter((x) => x.startsWith("xray:model-federation:v1:")); return k.length === 1 ? { key: k[0], raw: localStorage.getItem(k[0]) } : { key: null, raw: null, count: k.length }; });

async function runOne(browser, vp) {
  const errors = [], run = { name: vp.name, checks: [] }; evidence.runs.push(run);
  const check = (id, detail) => run.checks.push({ id, pass: true, ...(detail === undefined ? {} : { detail }) });
  const packagePath = join(packageDir, `.tmp-${vp.name}-package.json`);
  let A = null, B = null;
  const shot = async (page, file, label) => {
    mkdirSync(join(packageDir, runsName, vp.name), { recursive: true });
    const relative = `${runsName}/${vp.name}/${file}`, bytes = await page.screenshot({ path: join(packageDir, relative) });
    evidence.screenshots.push({ file: relative, label, bytes: bytes.length, sha256: sha(bytes) });
  };
  try {
    // ---------------- profile A: the sender
    A = await boot(browser, vp, baseUrl, errors);
    let page = A.page;
    await openDesignWithButton(page);
    await openFederation(page);
    await page.getByTestId("federation-model-b").selectOption("caroline");
    const modelA = page.locator('fieldset[aria-label$="current model federation metadata"]'), modelB = page.locator('fieldset[aria-label$="loaded model federation metadata"]');
    // Wait for Caroline's own identity, not just any two: the previous model B is loaded until the choice takes effect.
    await page.waitForFunction((want) => { const e = [...document.querySelectorAll("[data-federation-identity]")].map((n) => n.getAttribute("data-federation-identity")); return e.length === 2 && /^[a-f0-9]{64}$/.test(e[0]) && e[1] === want; }, carolineSha, { timeout: 60000 });
    const identities = await page.locator("[data-federation-identity]").evaluateAll((nodes) => nodes.map((n) => n.getAttribute("data-federation-identity")));
    assert.equal(identities[1], carolineSha);
    await typeInto(page, modelA.getByLabel("Version", { exact: true }), "Design rev A");
    await typeInto(page, modelA.getByLabel("Discipline", { exact: true }), "Architecture");
    await typeInto(page, modelB.getByLabel("Version", { exact: true }), "Caroline issue 1");
    await typeInto(page, modelB.getByLabel("Discipline", { exact: true }), "Structure");
    for (const [i, axis] of ["X", "Y", "Z"].entries()) {
      if (A_ORIGIN[i]) await typeInto(page, modelA.getByLabel(`Origin ${axis} (m)`, { exact: true }), A_ORIGIN[i]);
      if (B_ORIGIN[i]) await typeInto(page, modelB.getByLabel(`Origin ${axis} (m)`, { exact: true }), B_ORIGIN[i]);
    }
    await typeInto(page, modelB.getByLabel(`Rotation Y (${DEG})`, { exact: true }), B_ROT_Y);
    await page.getByTestId("federation-align").click();
    await page.getByTestId("federation-summary").waitFor({ state: "visible" });
    await page.getByTestId("federation-save").click();
    await page.getByTestId("federation-saved").waitFor({ state: "visible" });
    const sent = await storedAlignment(page);
    assert.ok(sent.raw, "the sender stored one alignment");
    const stored = JSON.parse(sent.raw);
    assert.equal(stored.members[1].sceneSha256, carolineSha);
    run.sentKey = sent.key;
    check("sender-saved-alignment", { key: sent.key, bytes: sent.raw.length });

    await openBackups(page);
    await page.getByLabel("Backup name", { exact: true }).fill("Alignment handoff");
    await page.getByRole("button", { name: "Save project backup" }).click();
    await page.getByText("saved and verified on this device").waitFor({ timeout: 90000 });
    await shot(page, "01-sender-backup-saved.png", "sender: the backup saved and verified");
    if (process.env.R12_DEBUG) console.log(await page.getByRole("button", { name: /Download/ }).evaluateAll((b) => b.map((x) => x.outerHTML.slice(0, 160))));
    const downloadWait = page.waitForEvent("download", { timeout: process.env.R12_DEBUG ? 15000 : 60000 });
    await page.locator(".backup-item").first().getByRole("button", { name: "Download", exact: true }).click();
    if (process.env.R12_DEBUG) { await page.waitForTimeout(3000); console.log("ALERTS", await page.locator('[role="alert"], .backup-notice').allInnerTexts()); }
    const download = await downloadWait;
    await download.saveAs(packagePath);
    const packageText = readFileSync(packagePath, "utf8"), pkg = JSON.parse(packageText);
    run.package = { bytes: packageText.length, sha256: sha(Buffer.from(packageText)), format: pkg.format, hasModelFederation: Object.prototype.hasOwnProperty.call(pkg.records, "modelFederation") };
    assert.equal(pkg.records.modelFederation, sent.raw, "the package holds exactly the bytes the sender stored for the alignment");
    const inPackage = JSON.parse(pkg.records.modelFederation);
    assert.deepEqual(Object.keys(inPackage.members[1]).sort(), ["discipline", "modelId", "origin", "rotationDeg", "sceneSha256", "sourceSha256", "title", "units", "version"], "hashes, names, versions, disciplines, origins and rotations only");
    assert.ok(pkg.records.modelFederation.length < 4096 && !/positions|indices|"objects"/.test(pkg.records.modelFederation), "no model geometry in the record");
    check("package-holds-the-alignment-bytes", run.package);
    await A.context.close(); A = null;

    // ---------------- profile B: the recipient, a fresh browser profile
    B = await boot(browser, vp, baseUrl, errors);
    page = B.page;
    assert.equal((await storedAlignment(page)).raw, null, "the recipient starts with no alignment");
    await openBackups(page);
    await page.locator('input[aria-label="Import project backup file"]').setInputFiles(packagePath);
    await page.getByRole("heading", { name: "Review imported backup" }).waitFor({ timeout: 60000 });
    const contents = (await page.locator('[aria-label="Backup contents review"] > ul > li').allInnerTexts()).map((t) => t.trim());
    run.contents = contents;
    assert.ok(contents.some((t) => /model alignment|modelFederation/i.test(t)), "the contents list names the saved alignment: " + JSON.stringify(contents));
    await page.getByRole("button", { name: "Review restore impact" }).click();
    const restore = page.getByRole("button", { name: "Restore this snapshot and reload" });
    await restore.waitFor({ timeout: 60000 });
    const review = (await page.locator('section[aria-label="Restore impact review"]').innerText()).replace(/\s+/g, " ");
    run.reviewText = review.slice(0, 1500);
    assert.ok(/Saved model alignment/.test(review), "the restore review lists the saved alignment: " + review.slice(0, 400));
    await shot(page, "02-recipient-review-names-the-alignment.png", "recipient (fresh profile): the imported package's contents and restore review name the saved model alignment");
    check("review-names-the-alignment");
    await restore.click();
    await page.waitForLoadState("domcontentloaded");
    const open = page.getByRole("button", { name: "Open workspace" });
    await open.waitFor({ timeout: 90000 });
    await open.click();
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 90000 });
    await page.waitForTimeout(2500);
    const received = await storedAlignment(page);
    run.receivedBytes = received.raw?.length ?? null;
    assert.equal(received.raw, sent.raw, "the recipient's stored alignment is byte-for-byte the sender's");
    assert.equal(received.key, sent.key, "under the same project key");
    check("restored-bytes-equal");

    // In B: the design (restored from the package) shown, the alignment listed and used, the known point checked.
    run.showDesignInB = await showDesignWithButton(page);
    await openFederation(page);
    const saved = page.getByTestId("federation-saved");
    await saved.waitFor({ state: "visible" });
    await saved.getByRole("button", { name: "Use saved alignment", exact: true }).click();
    await page.waitForFunction(() => document.querySelector('[data-federation-saved-member="B"]')?.getAttribute("data-federation-state") === "matches", null, { timeout: 60000 });
    const savedText = (await saved.innerText()).replace(/\s+/g, " ");
    run.savedInB = savedText.slice(0, 800);
    assert.ok(savedText.includes(`version Design rev A ${DOT} Architecture ${DOT} origin ${A_ORIGIN.map(fmt).join(", ")}`), savedText);
    assert.ok(savedText.includes(`version Caroline issue 1 ${DOT} Structure ${DOT} origin ${B_ORIGIN.map(fmt).join(", ")} ${DOT} rotation 0${DEG}, 90${DEG}, 0${DEG} ${DOT} revision ${carolineSha.slice(0, 12)} ${DOT} matches the model loaded now`), savedText);
    const state = {};
    for (const m of ["A", "B"]) state[m] = await page.locator(`[data-federation-saved-member="${m}"]`).getAttribute("data-federation-state");
    run.memberStates = state;
    assert.equal(state.B, "matches", "Caroline (re-supplied from the bundle) matches the saved identity");
    check("saved-alignment-listed-in-recipient", { savedText: run.savedInB, state });
    await saved.scrollIntoViewIfNeeded();
    await shot(page, "03-recipient-saved-alignment.png", "recipient after the restore: the saved alignment with both models' versions, disciplines, origins, rotation and revisions");
    const modelBField = page.locator('fieldset[aria-label$="loaded model federation metadata"]');
    assert.equal(await modelBField.getByLabel("Origin X (m)", { exact: true }).inputValue(), String(B_ORIGIN[0]));
    assert.equal(await modelBField.getByLabel(`Rotation Y (${DEG})`, { exact: true }).inputValue(), String(B_ROT_Y));
    await page.getByTestId("federation-align").click();
    await page.getByTestId("federation-summary").waitFor({ state: "visible" });
    const check_ = page.getByTestId("federation-point-check");
    await check_.scrollIntoViewIfNeeded();
    await page.getByTestId("federation-point-model").selectOption("B");
    for (const [i, axis] of ["X", "Y", "Z"].entries()) await typeInto(page, check_.getByLabel(`Point ${axis} (m)`, { exact: true }), KNOWN_LOCAL[i]);
    await page.getByTestId("federation-point-place").click();
    await page.getByTestId("federated-probe-text").waitFor({ state: "visible" });
    await page.waitForFunction((sel) => !!document.querySelector(sel)?.dataset.federatedProbe, FEDERATED);
    await page.waitForTimeout(500);
    const pointEl = page.getByTestId("federation-point-text");
    const shared = JSON.parse(await pointEl.getAttribute("data-federation-point-shared"));
    const probe = JSON.parse(await page.locator(FEDERATED).getAttribute("data-federated-probe"));
    run.knownPoint = { shared, probe };
    assert.ok(close(shared, KNOWN_SHARED, 1e-9), `the restored alignment places the known point at the hand calculation ${JSON.stringify(KNOWN_SHARED)}: ${JSON.stringify(shared)}`);
    assert.ok(probe.distance < 1e-4, `the drawn corner is where the point lands (${probe.distance} m)`);
    assert.match((await page.getByTestId("federated-probe-text").innerText()).replace(/\s+/g, " "), /nearest drawn vertex of B is 0\.000 m/);
    await page.locator(FEDERATED).scrollIntoViewIfNeeded();
    await shot(page, "04-recipient-known-point.png", "recipient: the restored alignment drives the federated view; the known point lands on Caroline, 0.000 m from the drawn corner");
    check("known-point-from-restored-alignment", run.knownPoint);
    run.checks.push({ id: "all", pass: true });
  } catch (error) {
    evidence.failures.push({ viewport: vp.name, error: String(error?.message ?? error).split("\n").slice(0, 4).join(" ") });
    if (!red) console.error(error);
  } finally {
    evidence.browserErrors.push(...errors.map((e) => `${vp.name}: ${e}`));
    for (const x of [A, B]) await x?.context.close().catch(() => {});
    rmSync(packagePath, { force: true });
  }
}

const browser = await chromium.launch({ headless: true });
try { for (const vp of viewports) await runOne(browser, vp); } finally { await browser.close(); }
evidence.finishedAt = new Date().toISOString();
evidence.result = red ? (evidence.failures.length === viewports.length ? "RED-AS-EXPECTED" : "NOT-RED") : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
writeFileSync(join(import.meta.dirname, red ? `r12-backup-${redName}.json` : "r12-backup-green.json"), JSON.stringify(evidence, null, 2) + "\n");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, browserErrors: evidence.browserErrors.slice(0, 5) }, null, 2));
if (red ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exitCode = 1;
