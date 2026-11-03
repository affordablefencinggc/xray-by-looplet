import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../../../../");
const pkg = resolve(root, "proof/growth/2026-10-30-electrical-n05-lighting");
const branch = "feature/electrical-n05-lighting-reproof";
const feature = "2f6e58023edc0aaf96ef9d1e0f85fe0367d6847f";
const baseline = "7ffa125d3ef542b6fa724e1fe6419f0ed91a7561";
const files = [
  "src/studio/industries/electrical/ElectricalDraftPanel.tsx",
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/electricalForm.ts",
  "src/studio/industries/electrical/electricalIssueText.ts",
  "src/studio/industries/electrical/lightingCheck.ts",
];
const mode = process.argv[2];
assert.ok(mode === "expected-red" || mode === "green", "Usage: node run-browser.mjs expected-red|green [previewPort]");
const expectedSource = mode === "expected-red" ? baseline : feature;
assert.equal(execFileSync("git", ["branch", "--show-current"], { cwd: root, encoding: "utf8" }).trim(), branch);
const proofBranchHead = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
execFileSync("git", ["merge-base", "--is-ancestor", feature, proofBranchHead], { cwd: root });
for (const path of files) {
  const actual = readFileSync(resolve(root, path));
  const expected = execFileSync("git", ["show", expectedSource + ":" + path], { cwd: root, maxBuffer: 16 * 1024 * 1024 });
  assert.equal(actual.toString("utf8"), expected.toString("utf8"), path + " does not match expected " + mode + " source");
}

const previewPort = Number(process.argv[3] || "8135");
const runSuffix = process.argv[4] || "r1";
assert.match(runSuffix, /^[a-z0-9-]+$/);
const baseUrl = "http://127.0.0.1:" + previewPort + "/";
const outputDir = resolve(pkg, "h1/runs-" + (mode === "expected-red" ? "red" : "green") + "-" + runSuffix);
assert.equal(existsSync(outputDir), false, "Refusing to overwrite " + outputDir);
mkdirSync(outputDir, { recursive: true });
const sha = bytes => createHash("sha256").update(bytes).digest("hex");
const captures = [];
const mvaAudit = [];
const browserErrors = [];
const sourcePin = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const specs = mode === "green" ? [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "phone-390x844", width: 390, height: 844 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
] : [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];

const browser = await chromium.launch({ headless: true, args: ["--disable-dev-shm-usage"] });
try {
  for (const spec of specs) {
    const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height }, deviceScaleFactor: 1, locale: "en-AU" });
    await context.addInitScript(() => {
      Element.prototype.requestPointerLock = function requestPointerLock() {
        return Promise.reject(new DOMException("Pointer lock is disabled in automated proof", "NotSupportedError"));
      };
    });
    const page = await context.newPage();
    page.on("console", message => { if (message.type() === "error") browserErrors.push({ viewport: spec.name, kind: "console", message: message.text() }); });
    page.on("pageerror", error => browserErrors.push({ viewport: spec.name, kind: "pageerror", message: error.message }));
    await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60_000 });

    const projectName = "Synthetic N-05 " + spec.name;
    await page.getByRole("button", { name: "Project name: Untitled project. Click to rename.", exact: true }).click();
    await page.locator("section.project-details input").fill(projectName);
    await page.locator("section.project-details form button:first-of-type").click();
    await page.waitForFunction(() => [...document.querySelectorAll(".project-details [role=status]")]
      .some(node => node.textContent?.includes("Project name saved on this device")), null, { timeout: 60_000 });
    await page.getByRole("button", { name: "Close Project", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector("dialog[open]"), null, { timeout: 30_000 });

    const seeded = await page.evaluate(({ mode, projectName }) => {
      const job = JSON.parse(localStorage.getItem("xray:fencing-job:v2") || "null");
      if (!job?.id || job.name !== projectName) throw new Error("Synthetic project was not saved.");
      const oldFixture = mode === "expected-red"
        ? { fixtureTypeId: "LED-SYN-1", luminousFluxLm: { value: "4000", sourceReference: "Synthetic fixture reference case, revision A" } }
        : { fixtureTypeId: "LED-OLD", luminousFluxLm: { value: "5000", sourceReference: "Synthetic manually entered fixture data" } };
      const form = {
        voltageRuns: [], loads: [], boards: [], assignments: [],
        fixtureTypes: [oldFixture],
        fixtureTable: { tableId: "SYNTHETIC-LIGHTING", revision: "A", sourceReference: "Synthetic fixture reference case - not approved photometry" },
        rooms: [{
          roomId: "Room-SYN-1",
          areaM2: { value: "20", sourceReference: "Synthetic room schedule" },
          targetLux: { value: "300", sourceReference: "Synthetic design brief" },
          fixtureTypeId: "LED-SYN-1",
          fixtureCount: "4",
          utilisationFactor: { value: "0.6", sourceReference: "Synthetic calculation basis" },
          maintenanceFactor: { value: "0.8", sourceReference: "Synthetic calculation basis" },
          ...(mode === "green" ? {
            measuredAverageLux: { value: "", sourceReference: "" },
            referenceToleranceLux: { value: "", sourceReference: "" },
          } : {}),
        }],
        protectionCircuits: [], protectionDevices: [], protectionCurveTable: null, protectionCurveLastUsed: null,
        earthingCircuits: [], electrodes: [], earthingTestPoints: [], requiredBonds: [], recordedBonds: [],
        testRequirements: [], testResults: [], testInstruments: [],
        energyInverters: [], energyStrings: [], energyBatteries: [], energyChargers: [],
        identityCircuits: [], identityDocuments: [], identityReferences: [], containmentRoutes: [], containmentSegments: [],
        chargerSupplyKw: { value: "", sourceReference: "" }, chargerSimultaneity: { value: "", sourceReference: "" }, calculated: false,
      };
      const formKey = "xray.industry-drafts.v1:" + job.id;
      const library = { format: "xray.industry-drafts/1", projectId: job.id, revision: 1, drafts: { electrical: { revision: 1, form } } };
      localStorage.setItem(formKey, JSON.stringify(library));
      localStorage.setItem("xray:industry-worksheet:v1", JSON.stringify({ industry: "electrical", open: true }));
      return { projectId: job.id, formKey };
    }, { mode, projectName });

    await page.locator('nav[aria-label="Main workflow"] .workflow-main-tabs button:nth-child(5)').click();
    const workbench = page.locator(".industry-workbench");
    await workbench.waitFor({ state: "visible", timeout: 30_000 });
    if (!(await workbench.evaluate(element => element.open))) await workbench.locator(":scope > summary").click();
    await workbench.locator('select[aria-label="Industry worksheet"]').selectOption("electrical");
    await page.locator('form[data-electrical-worksheet="true"]').waitFor({ timeout: 30_000 });
    await page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved", null, { timeout: 60_000 });

    if (mode === "expected-red") {
      assert.equal(await page.locator("[data-lighting-fixture-import]").count(), 0, "Baseline unexpectedly has a fixture table CSV importer.");
      assert.equal(await page.locator('input[id$="-room-0-measured-average-value"]').count(), 0, "Baseline unexpectedly has measured-average fields.");
      await page.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
      const lighting = page.locator('[data-electrical-section="lighting"]');
      await lighting.waitFor({ timeout: 30_000 });
      const resultText = await lighting.innerText();
      assert.ok(resultText.includes("384") && resultText.includes("300") && resultText.includes("Yes"), "Baseline synthetic lumen-method result was not retained.");
      assert.ok(resultText.includes("no measured illuminance or reference case was checked"), "Baseline limitation text was not visible.");
      await page.evaluate(() => document.querySelector('[data-electrical-section="lighting"]')?.scrollIntoView({ block: "center" }));
      await capture(page, spec.name + "/01-baseline-without-import-or-reference.png", spec);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      assert.equal(overflow, false, "Baseline page has horizontal overflow.");
    } else {
      await page.locator('input[id$="-lighting-fixture-table-id"]').fill("SYNTHETIC-LIGHTING");
      await page.locator('input[id$="-lighting-fixture-table-revision"]').fill("A");
      await page.locator('input[id$="-lighting-fixture-table-source"]').fill("Synthetic fixture reference case - not approved photometry");
      const csv = page.locator("[data-lighting-fixture-import] textarea");
      await csv.fill("fixture type id,luminous flux lm\nLED-BAD,3000\nLED-BAD,2500");
      await page.getByRole("button", { name: "Import fixture types", exact: true }).click();
      await page.waitForFunction(() => document.querySelector("[data-lighting-fixture-import-status]")?.getAttribute("data-lighting-fixture-import-status") === "refused", null, { timeout: 20_000 });
      assert.ok((await page.locator("[data-lighting-fixture-import]").innerText()).includes("Line 3: fixture type id"), "Duplicate fixture row was not named.");
      assert.equal(await page.locator('input[id$="-ft-0-id"]').inputValue(), "LED-OLD", "A refused CSV changed the existing fixture list.");
      await page.locator("[data-lighting-fixture-import]").scrollIntoViewIfNeeded();
      await capture(page, spec.name + "/01-invalid-fixture-csv-refused.png", spec);

      await csv.fill("fixture type id,luminous flux lm\nLED-SYN-1,4000");
      await page.getByRole("button", { name: "Import fixture types", exact: true }).click();
      await page.waitForFunction(() => document.querySelector("[data-lighting-fixture-import-status]")?.getAttribute("data-lighting-fixture-import-status") === "imported", null, { timeout: 20_000 });
      assert.equal(await page.locator('input[id$="-ft-0-id"]').inputValue(), "LED-SYN-1");
      assert.equal(await page.locator('input[id$="-ft-0-lm-value"]').inputValue(), "4000");
      assert.equal(await page.locator('input[id$="-ft-0-lm-ref"]').inputValue(), "Synthetic fixture reference case - not approved photometry; Imported from pasted CSV 1, line 2");

      await page.locator('input[id$="-room-0-measured-average-value"]').fill("390");
      await page.locator('input[id$="-room-0-measured-average-ref"]').fill("Synthetic measured-average case A");
      await page.locator('input[id$="-room-0-reference-tolerance-value"]').fill("6");
      await page.locator('input[id$="-room-0-reference-tolerance-ref"]').fill("Synthetic explicit tolerance case A");
      await page.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
      const roomResults = page.locator("[data-electrical-lighting-room-results]");
      await roomResults.waitFor({ timeout: 30_000 });
      let rowText = await roomResults.locator("[data-electrical-lighting-room-row]").first().innerText();
      assert.ok(rowText.includes("Room-SYN-1") && rowText.includes("384") && rowText.includes("300") && rowText.includes("390 lux") && rowText.includes("6 lux") && rowText.includes("Within supplied tolerance; difference -6 lux."), "The sourced boundary comparison is not visible in the result row.");
      assert.ok((await page.locator("[data-electrical-lighting-fixture-types]").innerText()).includes("Imported from pasted CSV 1, line 2"), "Fixture table line source was lost in the result.");
      await roomResults.scrollIntoViewIfNeeded();
      await capture(page, spec.name + "/02-calculated-boundary-match.png", spec);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth), false, "Calculated page has horizontal overflow.");

      await page.locator('input[id$="-room-0-reference-tolerance-value"]').fill("5");
      await page.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
      await page.waitForFunction(() => document.querySelector('[data-electrical-section="lighting"]')?.innerText.includes("more than the supplied tolerance of 5 lux"), null, { timeout: 30_000 });
      const finding = await page.locator('[data-electrical-section="lighting"]').innerText();
      assert.ok(finding.includes("Outside supplied tolerance; difference -6 lux."), "The outside-tolerance case was not displayed.");
      await page.evaluate(() => document.querySelector('[data-electrical-section="lighting"]')?.scrollIntoView({ block: "center" }));
      await capture(page, spec.name + "/03-outside-tolerance-finding.png", spec);

      await page.locator('input[id$="-room-0-reference-tolerance-value"]').fill("6");
      await page.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
      await page.waitForFunction(() => document.querySelector('[data-electrical-section="lighting"]')?.innerText.includes("Within supplied tolerance; difference -6 lux."), null, { timeout: 30_000 });
      await page.reload({ waitUntil: "domcontentloaded", timeout: 60_000 });
      await page.waitForSelector('[data-hydration-status="ready"]', { timeout: 60_000 });
      await page.locator('nav[aria-label="Main workflow"] .workflow-main-tabs button:nth-child(5)').click();
      const reloadedWorkbench = page.locator(".industry-workbench");
      await reloadedWorkbench.waitFor({ state: "visible", timeout: 30_000 });
      if (!(await reloadedWorkbench.evaluate(element => element.open))) await reloadedWorkbench.locator(":scope > summary").click();
      await reloadedWorkbench.locator('select[aria-label="Industry worksheet"]').selectOption("electrical");
      await page.locator('form[data-electrical-worksheet="true"]').waitFor({ timeout: 30_000 });
      await page.waitForFunction(() => document.querySelector('input[id$="-ft-0-lm-ref"]')?.value.includes("Imported from pasted CSV 1, line 2"), null, { timeout: 60_000 });
      await page.getByRole("button", { name: "Calculate electrical draft", exact: true }).click();
      await page.waitForFunction(() => document.querySelector('[data-electrical-section="lighting"]')?.innerText.includes("Within supplied tolerance; difference -6 lux."), null, { timeout: 30_000 });
      assert.equal(await page.locator('input[id$="-room-0-measured-average-value"]').inputValue(), "390");
      assert.equal(await page.locator('input[id$="-room-0-reference-tolerance-value"]').inputValue(), "6");
      await page.evaluate(() => document.querySelector('[data-electrical-section="lighting"]')?.scrollIntoView({ block: "center" }));
      await capture(page, spec.name + "/04-reloaded-source-and-reference.png", spec);

      if (spec.name === "desktop-1280x800") {
        const mvaSource = readFileSync("C:/Users/danie/.agents/skills/multi-view-audit/inject.js", "utf8");
        await page.evaluate(source => (0, eval)(source), mvaSource);
        await page.waitForFunction(() => {
          const frame = document.querySelector("#__multi_view_audit iframe");
          const frameDoc = frame?.contentDocument;
          const ready = !!frameDoc?.querySelector('[data-hydration-status="ready"]')
            || !!frameDoc?.querySelector('[data-electrical-section="lighting"]')
            || frameDoc?.body?.innerText.includes("Read-Only Mode");
          return !!frame && frameDoc?.readyState === "complete" && frame.contentWindow.innerWidth === 390 && ready;
        }, null, { timeout: 60_000 });
        const phone = await page.evaluate(() => {
          const frame = document.querySelector("#__multi_view_audit iframe");
          const text = frame?.contentDocument?.body?.innerText ?? "";
          return { width: frame?.contentWindow?.innerWidth ?? null, lightingVisible: !!frame?.contentDocument?.querySelector('[data-electrical-section="lighting"]'), readOnly: text.includes("Read-Only Mode"), excerpt: text.slice(0, 500) };
        });
        await capture(page, spec.name + "/05-mva-phone.png", spec);
        await page.evaluate(() => window.__mva.tablet());
        await page.waitForFunction(() => {
          const frame = document.querySelector("#__multi_view_audit iframe");
          const frameDoc = frame?.contentDocument;
          const ready = !!frameDoc?.querySelector('[data-hydration-status="ready"]')
            || !!frameDoc?.querySelector('[data-electrical-section="lighting"]')
            || frameDoc?.body?.innerText.includes("Read-Only Mode");
          return window.__mva?.state().device === "tablet" && !!frame && frameDoc?.readyState === "complete" && frame.contentWindow.innerWidth === 820 && ready;
        }, null, { timeout: 60_000 });
        const tablet = await page.evaluate(() => {
          const frame = document.querySelector("#__multi_view_audit iframe");
          const text = frame?.contentDocument?.body?.innerText ?? "";
          return { width: frame?.contentWindow?.innerWidth ?? null, lightingVisible: !!frame?.contentDocument?.querySelector('[data-electrical-section="lighting"]'), readOnly: text.includes("Read-Only Mode"), excerpt: text.slice(0, 500) };
        });
        await capture(page, spec.name + "/06-mva-tablet.png", spec);
        await page.evaluate(() => window.__mva.close());
        mvaAudit.push({ viewport: spec.name, phone, tablet });
      }
    }
    const errorsForViewport = browserErrors.filter(error => error.viewport === spec.name);
    assert.deepEqual(errorsForViewport, [], "Browser errors occurred at " + spec.name);
    await context.close();
  }
} finally {
  await browser.close();
}

const output = resolve(pkg, "h1/browser-" + (mode === "expected-red" ? "expected-red" : "green") + "-" + runSuffix + ".json");
assert.equal(existsSync(output), false, "Refusing to overwrite " + output);
writeFileSync(output, JSON.stringify({
  schema: "xray.electrical.n05-browser-proof/v1",
  mode,
  result: mode === "expected-red" ? "EXPECTED RED: the N-05 CSV import and supplied reference comparison are absent at the baseline" : "PASS",
  startedAt: new Date().toISOString(),
  node: process.version,
  source: { branch, proofBranchHead, integrationBaseline: baseline, featureCommit: feature, browserSource: expectedSource, sourceFilesMatchPinnedBlobs: true, files },
  browserErrors,
  captures,
  mvaAudit,
}, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ mode, source: expectedSource, captureCount: captures.length, browserErrors, output }, null, 2));

async function capture(page, relative, spec) {
  const file = resolve(outputDir, relative);
  assert.equal(existsSync(file), false, "Refusing to overwrite " + file);
  mkdirSync(dirname(file), { recursive: true });
  const bytes = await page.screenshot({ path: file, fullPage: false, animations: "disabled" });
  captures.push({ viewport: spec.name, viewportSize: { width: spec.width, height: spec.height }, file: relative, bytes: bytes.length, sha256: sha(bytes) });
}
