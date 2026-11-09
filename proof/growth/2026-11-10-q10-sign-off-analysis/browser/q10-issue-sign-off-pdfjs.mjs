import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { inflateSync } from "node:zlib";
import { openSyntheticDrawing } from "../../2026-10-22-x-assistant-fixture/fixture.mjs";

const browserDir = import.meta.dirname;
const packageDir = dirname(browserDir);
const repoRoot = resolve(packageDir, "..", "..", "..");
const resultPath = join(browserDir, "q10-issue-sign-off-pdfjs.json");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const rel = "proof/growth/2026-10-22-q10-issue-sign-off/fixtures/";
const fixtures = {};
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const sha = (b) => createHash("sha256").update(b).digest("hex");
const evidence = {
  schema: "xray.q10.issue-sign-off/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, p]) => [k, { path: p, sha256: sha(readFileSync(join(repoRoot, p))) }])),
  runs: [], screenshots: [], browserErrors: [], result: "RUNNING",
};
const clean = (t) => String(t ?? "").replace(/[–—]/g, "-").replace(/·/g, "|").replace(/×/g, "x")
  .replace(/→/g, "->").replace(/…/g, "...").replace(/[^\x09\x0A\x0D\x20-\x7E]/g, "?");
let browser = null;
// Provenance: the commit this run executed against and any uncommitted change to the code paths it exercises.
const SOURCE_PATHS = [
  "src/studio/architect/issueSet.ts",
  "src/studio/architect/issueHistory.ts",
  "src/studio/architect/sheets.ts",
  "src/studio/architect/issuedDrawingPdf.ts",
  "src/studio/architect/ArchitectSheets.tsx",
  "src/studio/architect/issueSignOff.test.ts"
];
evidence.source = (() => {
  const repoRootDir = fileURLToPath(new URL("../../../../", import.meta.url));
  const git = (args) => { try { return execFileSync("git", args, { cwd: repoRootDir, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
  return { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), changes: git(["status", "--porcelain", "--", ...SOURCE_PATHS]) ?? "" };
})();

async function shot(page, run, file, kind, selector) {
  if (selector) await page.evaluate((s) => document.querySelector(s)?.scrollIntoView({ block: "start" }), selector);
  await page.waitForTimeout(250);
  const relative = "runs/" + run + "/" + file, path = join(packageDir, relative);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, fullPage: false }), vp = page.viewportSize();
  assert.equal(bytes.readUInt32BE(16), vp.width);
  assert.equal(bytes.readUInt32BE(20), vp.height);
  evidence.screenshots.push({ kind, file: relative, viewport: vp, bytes: bytes.length, sha256: sha(bytes) });
}

// CHANGED (wk-r14, Q-10 analysis): the original reader below matched Tj strings in inflated streams; the issue PDFs now embed Type0 fonts (glyph ids, not characters), so it reads nothing.
// This copy reads the text with pdfjs-dist (the same package the viewer uses), which maps glyphs back through the font's ToUnicode table.
const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
const pdfText = async (bytes) => {
  const doc = await getDocument({ data: new Uint8Array(bytes), standardFontDataUrl: new URL("../../../../node_modules/pdfjs-dist/standard_fonts/", import.meta.url).href, verbosity: 0 }).promise;
  const out = [];
  for (let n = 1; n <= doc.numPages; n++) out.push((await (await doc.getPage(n)).getTextContent()).items.map((i) => i.str).join(" "));
  return out.join(" ").replace(/\s+/g, " ");
};
const CHECKER = "A. Synthetic Checker", LIMITS = "Geometry only; not structural, not code compliance";

try {
  evidence.checks = [];
  browser = await chromium.launch({ headless: true });
  for (const vp of viewports) {
    const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, acceptDownloads: true });
    const page = await context.newPage(), errors = [];
    page.setDefaultTimeout(60_000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    const found = {};
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(1500);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Load demonstration" }).click();
    await page.waitForTimeout(2000);
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click();
    await page.waitForTimeout(1200);
    await page.getByText(/^Issue a drawing set/).first().click();
    await page.waitForTimeout(600);
    const issue = page.locator("details", { hasText: "Issue purpose" }).last();
    await issue.locator('input[type="checkbox"]').first().check();

    // 0. Typing into the prefilled Issue purpose replaces it (a real click, then real key presses), instead of being added to it.
    const purposeBox = issue.locator(".arch-issue-purpose-input");
    await purposeBox.click();
    await page.keyboard.type("For design review");
    assert.equal(await purposeBox.inputValue(), "For design review", "typing replaces the prefilled purpose");
    found["purpose typing"] = "typing into the prefilled Issue purpose replaces it";

    // 1. A name without limitations is refused in words and no review is made.
    await page.getByLabel("Checked by", { exact: true }).fill(CHECKER);
    await page.getByRole("button", { name: "Review issue" }).click();
    await page.waitForTimeout(500);
    assert.match(await page.locator("body").innerText(), /State what this check does not cover, or clear the checker name\./);
    assert.equal(await page.locator('[aria-label="Review drawing issue"]').count(), 0, "no review was made");
    found["name alone refused"] = "refused in words";

    // 2. Both given: the review states the declared sign-off, and exports carry it.
    await page.getByLabel("Declared limitations", { exact: true }).fill(LIMITS);
    await page.getByRole("button", { name: "Review issue" }).click();
    const review = page.locator('[aria-label="Review drawing issue"]');
    await review.waitFor();
    assert.match((await review.locator("[data-sign-off]").innerText()).replace(/\s+/g, " "), new RegExp("Checked by " + CHECKER + " \\(typed, not verified\\)\\. Declared limitations: " + LIMITS));
    await shot(page, vp.name, "01-review-shows-sign-off.png", "the issue review states the checker, that the name is typed and not verified, and the declared limitations", '[aria-label="Review drawing issue"]');
    const [dl1] = await Promise.all([page.waitForEvent("download", { timeout: 90_000 }), review.getByRole("button", { name: "Export issue PDF" }).click()]);
    const registerText = (await pdfText(readFileSync(await dl1.path())));
    assert.ok(registerText.includes("CHECKED BY: " + CHECKER + " (name typed by the issuer; not an authenticated identity). DECLARED LIMITATIONS: " + LIMITS), "the issue register page prints the sign-off");
    await page.waitForTimeout(1500);
    found["signed issue"] = "review states it; the exported register page prints the checker, the limitations and 'not an authenticated identity'";

    // 3. The history card keeps it, and the recreated issued sheet prints it.
    const card = page.locator(".arch-issue-history-card").first();
    await card.scrollIntoViewIfNeeded();
    const cardText = (await card.locator("[data-sign-off]").innerText()).replace(/\s+/g, " ");
    assert.match(cardText, new RegExp("Checked by " + CHECKER + " \\(typed, not verified\\) on 20\\d\\d-\\d\\d-\\d\\d\\. Declared limitations: " + LIMITS));
    await shot(page, vp.name, "02-history-keeps-sign-off.png", "the issue history card keeps the checker, the date and the limitations", ".arch-issue-history-card");
    await card.getByRole("button", { name: "Inspect layout" }).click();
    await page.waitForTimeout(1500);
    const [dl2] = await Promise.all([page.waitForEvent("download", { timeout: 90_000 }), page.getByRole("button", { name: "Export issued PDF" }).click()]);
    assert.ok((await pdfText(readFileSync(await dl2.path()))).includes("Checked by " + CHECKER + " (typed, not verified) | Limits: " + LIMITS), "the recreated issued sheet prints the sign-off");
    found["recreated sheet"] = "the issued sheet PDF recreated from the saved issue prints the checker and limitations";

    // 4. An issue with no sign-off says so on screen and in the PDF.
    await page.getByRole("button", { name: "Close inspection" }).click().catch(() => {});
    await page.getByLabel("Checked by", { exact: true }).fill("");
    await page.getByLabel("Declared limitations", { exact: true }).fill("");
    await issue.locator('input[type="checkbox"]').first().check().catch(() => {});
    await page.getByRole("button", { name: "Review issue" }).click();
    await review.waitFor();
    assert.match(await review.locator("[data-sign-off]").innerText(), /No professional sign-off will be recorded/);
    const [dl3] = await Promise.all([page.waitForEvent("download", { timeout: 90_000 }), review.getByRole("button", { name: "Export issue PDF" }).click()]);
    assert.match((await pdfText(readFileSync(await dl3.path()))), /NO PROFESSIONAL SIGN-OFF RECORDED FOR THIS ISSUE\. No checker or limitations were declared\./);
    await page.waitForTimeout(1500);
    const marks = await page.locator(".arch-issue-history-card [data-sign-off]").evaluateAll((els) => els.map((e) => e.getAttribute("data-sign-off")));
    assert.deepEqual(marks.sort(), ["declared", "none"], "one issue is signed and the newer one says it is not");
    found["unsigned issue"] = "says so in the review, in the PDF and in the history";

    // 5. It survives a reload.
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 120_000 });
    await page.waitForTimeout(2500);
    await page.getByRole("button", { name: "Design", exact: true }).first().click();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click();
    await page.waitForTimeout(1200);
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click();
    await page.waitForTimeout(1200);
    assert.deepEqual((await page.locator(".arch-issue-history-card [data-sign-off]").evaluateAll((els) => els.map((e) => e.getAttribute("data-sign-off")))).sort(), ["declared", "none"]);
    found["reload"] = "both issues keep their sign-off state";

    evidence.checks.push({ viewport: vp.name, found });
    evidence.runs.push({ name: vp.name, viewport: { width: vp.width, height: vp.height }, browserErrors: errors });
    evidence.browserErrors.push(...errors.map((x) => vp.name + ": " + clean(x)));
    console.log("[" + vp.name + "] " + JSON.stringify(found).slice(0, 600));
    await context.close();
  }
  assert.deepEqual(evidence.browserErrors, [], "no browser errors");
  evidence.result = "PASS";
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.log("Q-10 PASS");
} catch (error) {
  evidence.result = "FAIL";
  evidence.failure = clean(error instanceof Error ? error.message : error);
  evidence.finishedAt = new Date().toISOString();
  writeFileSync(resultPath, JSON.stringify(evidence, null, 2) + String.fromCharCode(10));
  console.error(evidence.failure);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
