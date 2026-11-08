// DERIVED COPY (N-07 analysis, 2026-11-08): the original phase-schedule.mjs with the look-only multi-view-audit device frame step switched off (`if (false && ...)`): that frame cannot host the application headless (it stalls waiting for the framed page), and the journey stalled there AFTER all of its own checks had passed. Everything before the frame step runs as recorded; the two device-frame captures (07 and 08) are not taken. Exact change in diffs/phase-schedule.mjs.diff. Nothing else differs.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { join, resolve } from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";

const browserDir = import.meta.dirname;
const packageDir = resolve(browserDir, "../..");
const repoRoot = resolve(packageDir, "../../..");
const red = process.argv.includes("--expect-red");
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8101/";
const baselineArg = process.argv.find((arg) => arg.startsWith("--baseline-source="));
const baselineSource = baselineArg?.slice("--baseline-source=".length) ?? null;
const runRoot = join(packageDir, "h1", red ? "runs-red" : "runs-green");
const outputFile = join(browserDir, red ? "expected-red.json" : "green.json");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
];
const runtimeFiles = [
  "src/studio/industries/electrical/ElectricalDraftResult.tsx",
  "src/studio/industries/electrical/LoadScheduleImportBox.tsx",
  "src/studio/industries/electrical/circuitBoardJoin.ts",
  "src/studio/industries/electrical/csvTable.ts",
  "src/studio/industries/industryDrafts.css",
];
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
const git = (args) => {
  try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); }
  catch { return null; }
};
const fileDigests = Object.fromEntries(runtimeFiles.map((path) => [path, digest(readFileSync(join(repoRoot, path)))]));
const evidence = {
  testedCodeCommit: "b614b730c6094de2b12fa9868b89c87b63eecc19",
  schema: "xray.electrical.phase-audit-followups/v1",
  mode: red ? "expected-red" : "green",
  baseUrl,
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  source: {
    branch: git(["branch", "--show-current"]),
    checkoutCommit: git(["rev-parse", "HEAD"]),
    testedCodeCommit: "b614b730c6094de2b12fa9868b89c87b63eecc19",
    runtimeSourceCommit: red ? baselineSource : "b614b730c6094de2b12fa9868b89c87b63eecc19",
    runtimeFileSha256: fileDigests,
    note: red ? "Scoped expected-red mutation is described by the H0 runner; checkout remains the feature proof branch." : "Current integration source at b614b730c6094de2b12fa9868b89c87b63eecc19.",
  },
  input: "Synthetic board DB-1 and pasted CSV rows only. Equipment rating cites SYNTHETIC TEST TABLE - not a standard.",
  runs: [],
  browserErrors: [],
  networkDiagnostics: [],
};

const boardCsv = "board,total ways\nDB-1,6";
const loadCsvOne = [
  "circuit,board,way,load kw,diversity,circuit phase,way phase,device,rating a,rating source,revision",
  "C1,DB-1,1,9,,L1,L1,CB-SYN-1,37,SYNTHETIC TEST TABLE - not a standard,SYNTH-REV-A",
  "C2,DB-1,2,3,,L2,L2,,,,",
  "C3,DB-1,3,6,,3-phase,not stated,,,,",
].join("\n");
const loadCsvTwo = [
  "circuit,board,way,load kw,diversity,circuit phase,way phase,device,rating a,rating source,revision",
  "C4,DB-1,4,1,,L3,L3,,,,",
].join("\n");
const normalize = (text) => text.replace(/\s+/g, " ").trim();

async function journey(spec, browser) {
  const dir = join(runRoot, spec.name);
  mkdirSync(dir, { recursive: true });
  const context = await browser.newContext({ viewport: { width: spec.width, height: spec.height } });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const run = { name: spec.name, viewport: { width: spec.width, height: spec.height }, checks: [], screenshots: [] };
  evidence.runs.push(run);
  page.on("console", (message) => { if (message.type() === "error") evidence.browserErrors.push("console[" + spec.name + "]: " + message.text() + " location=" + JSON.stringify(message.location())); });
  page.on("response", (response) => { if (response.status() >= 400) evidence.browserErrors.push("response[" + spec.name + "]: " + response.status() + " " + response.url()); });
  page.on("requestfailed", (request) => evidence.networkDiagnostics.push("requestfailed[" + spec.name + "]: " + request.url() + " " + request.failure()?.errorText));
  page.on("pageerror", (error) => evidence.browserErrors.push("page[" + spec.name + "]: " + error.message));
  const click = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); };
  const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.fill(value); };
  const check = (id, facts = {}) => run.checks.push({ id, pass: true, ...facts });
  const openElectrical = async () => {
    await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
    const workbench = page.locator(".industry-workbench");
    await workbench.waitFor();
    if (!(await workbench.evaluate((element) => element.hasAttribute("open")))) await click(workbench.locator(":scope > summary"));
    await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
    const form = workbench.locator('form[data-electrical-worksheet="true"]');
    await form.waitFor();
    return form;
  };
  const waitSaved = () => page.waitForFunction(
    () => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved",
    null,
    { timeout: 30000 },
  );
  const rowCounts = async (form) => Promise.all([
    form.locator('fieldset:has(> legend:text-matches("^Circuit load [0-9]+$"))').count(),
    form.locator('fieldset:has(> legend:text-matches("^Circuit way [0-9]+$"))').count(),
    form.locator('fieldset:has(> legend:text-matches("^Board [0-9]+$"))').count(),
  ]);
  const capture = async (file, label, target, horizontal = 0) => {
    await target.evaluate((element) => element.scrollIntoView({ block: "center", inline: "nearest" }));
    const scroll = await target.evaluate((element, left) => {
      element.scrollLeft = left;
      return { clientWidth: element.clientWidth, scrollWidth: element.scrollWidth, scrollLeft: element.scrollLeft };
    }, horizontal);
    const bytes = await page.screenshot({ path: join(dir, file), animations: "disabled" });
    assert.ok(bytes.length > 24 && bytes[0] === 0x89 && bytes.toString("ascii", 1, 4) === "PNG");
    const prefix = red ? "runs-red/" : "runs-green/";
    run.screenshots.push({
      file: prefix + spec.name + "/" + file,
      label,
      bytes: bytes.length,
      sha256: digest(bytes),
      width: bytes.readUInt32BE(16),
      height: bytes.readUInt32BE(20),
      scroll,
    });
  };
  const importBoard = async (form) => {
    const box = form.locator("[data-board-import]");
    await fill(box.getByLabel("Boards CSV (paste)", { exact: true }), boardCsv);
    await click(box.getByRole("button", { name: "Import boards", exact: true }));
    assert.equal(await box.locator("[data-board-import-status]").getAttribute("data-board-import-status"), "imported");
    check("synthetic-board-imported", { boardId: "DB-1", totalWays: 6 });
  };
  const importLoads = async (form, csv) => {
    const box = form.locator("[data-load-schedule-import]");
    await fill(box.getByLabel("Circuit loads CSV (paste)", { exact: true }), csv);
    await click(box.getByRole("button", { name: "Import circuit loads", exact: true }));
    return { box, status: await box.locator("[data-load-import-status]").getAttribute("data-load-import-status") };
  };
  const setThreshold = async (form) => {
    const board = form.locator('fieldset:has(> legend:text-is("Board 1"))');
    await fill(board.getByLabel("Largest connected-phase imbalance limit (%, 0 to 100)", { exact: true }), "20");
    await fill(board.getByLabel("Largest connected-phase imbalance limit (%, 0 to 100) source reference", { exact: true }), "SYNTHETIC DESIGN NOTE N-02");
  };
  const sourceField = (form, number) => form
    .locator('fieldset:has(> legend:text-is("Circuit load ' + number + '"))')
    .getByLabel("Connected load (kW) source reference", { exact: true });

  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.waitForSelector('.workbench[data-hydration-status="ready"]', { timeout: 60000 });
  let form = await openElectrical();
  await importBoard(form);
  const first = await importLoads(form, loadCsvOne);
  assert.equal(first.status, "imported");
  check("first-pasted-batch-imported", { source: await sourceField(form, 1).inputValue(), rows: await rowCounts(form) });

  if (red) {
    const second = await importLoads(form, loadCsvTwo);
    assert.equal(second.status, "refused", "the baseline must expose duplicate pasted CSV source-name refusal");
    assert.deepEqual(await rowCounts(form), [3, 3, 1]);
    check("second-pasted-batch-refused-on-baseline", { status: second.status, refusal: normalize(await second.box.innerText()).slice(0, 320) });
    await capture("01-second-paste-refused.png", "The baseline refuses a second distinct pasted CSV batch because both use the same source name", second.box);
    await setThreshold(form);
    await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
    const phaseRegion = form.locator("[data-electrical-phase-load]");
    await phaseRegion.waitFor();
    assert.equal(await phaseRegion.locator("table").count(), 1);
    const regionMetrics = await phaseRegion.evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
      tableWidth: element.querySelector("table")?.getBoundingClientRect().width ?? 0,
      thresholdSourcePresent: element.innerText.includes("SYNTHETIC DESIGN NOTE N-02"),
    }));
    assert.ok(regionMetrics.scrollWidth > regionMetrics.clientWidth, "baseline phase table must overflow its visible region: " + JSON.stringify(regionMetrics));
    assert.equal(regionMetrics.thresholdSourcePresent, true);
    check("baseline-phase-table-columns-overflow", regionMetrics);
    await capture("02-phase-table-overflow-left.png", "The baseline phase table starts at the left while threshold and result columns extend beyond the worksheet width", phaseRegion);
    const join = form.locator('[data-electrical-section="circuit-board-join"]');
    const joinText = normalize(await join.innerText());
    assert.ok(joinText.includes("The load schedule and the board schedule name the same circuits on the same boards."), joinText);
    assert.equal(await join.locator("[data-electrical-phase-unknown]").count(), 0);
    check("baseline-join-omits-unknown-phase-disclosure", { headline: joinText.slice(0, 230), phaseUnknownCount: 0 });
    await waitSaved();
    await capture("03-phase-unknown-not-disclosed.png", "The baseline says the schedules agree while C3 way phase is not stated", join);
    const pageMetrics = await page.evaluate(() => ({ viewportWidth: innerWidth, documentWidth: document.documentElement.scrollWidth }));
    assert.ok(pageMetrics.documentWidth <= pageMetrics.viewportWidth, "no page-wide horizontal overflow: " + JSON.stringify(pageMetrics));
    check("no-page-width-horizontal-overflow", pageMetrics);
  } else {
    const sourceOne = await sourceField(form, 1).inputValue();
    assert.equal(sourceOne, "Imported from pasted CSV 1, line 2");
    const second = await importLoads(form, loadCsvTwo);
    assert.equal(second.status, "imported", "a second distinct pasted CSV batch must be accepted");
    assert.deepEqual(await rowCounts(form), [4, 4, 1]);
    const sourceFour = await sourceField(form, 4).inputValue();
    assert.equal(sourceFour, "Imported from pasted CSV 2, line 2");
    check("two-pasted-batches-have-distinct-sources", { first: sourceOne, second: sourceFour });
    await setThreshold(form);
    await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));

    const phaseRegion = form.locator("[data-electrical-phase-load]");
    const boardRegion = form.locator("[data-electrical-board-ways]");
    const equipmentRegion = form.locator("[data-electrical-way-equipment]");
    const join = form.locator('[data-electrical-section="circuit-board-join"]');
    await phaseRegion.waitFor();
    await boardRegion.waitFor();
    await equipmentRegion.waitFor();
    await join.waitFor();

    const phaseText = normalize(await phaseRegion.innerText());
    for (const expected of [
      "Board DB-1", "Circuits on this board C1, C2, C3, C4", "Connected load including fed boards 19 kW", "Demand Unknown",
      "L1 connected 11 kW", "L2 connected 5 kW", "L3 connected 3 kW",
      "Largest imbalance 72.7% (L1 to L3)", "Your threshold 20%",
      "Threshold source SYNTHETIC DESIGN NOTE N-02", "Within threshold No", "All boards total",
    ]) assert.ok(phaseText.includes(expected), "phase cards missing " + expected + ": " + phaseText);
    const phaseMetrics = await phaseRegion.evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
      cardMetrics: Array.from(element.querySelectorAll(".electrical-schedule-card")).map((card) => ({ clientWidth: card.clientWidth, scrollWidth: card.scrollWidth })),
    }));
    assert.ok(phaseMetrics.scrollWidth <= phaseMetrics.clientWidth + 1, "phase cards must fit without horizontal scrolling: " + JSON.stringify(phaseMetrics));
    assert.ok(phaseMetrics.cardMetrics.every((item) => item.scrollWidth <= item.clientWidth + 1), "phase card content must fit: " + JSON.stringify(phaseMetrics));
    check("phase-card-values-and-no-horizontal-scroll", { text: phaseText, metrics: phaseMetrics });
    await capture("01-phase-load-cards.png", "Connected and demand totals, L1/L2/L3, imbalance, threshold, source and judgement fit on cards", phaseRegion);

    const boardText = normalize(await boardRegion.innerText());
    for (const expected of ["Board DB-1", "Total ways 6", "Used 4", "Spare 2", "Spare way numbers 5, 6"]) {
      assert.ok(boardText.includes(expected), "board way card missing " + expected + ": " + boardText);
    }
    const equipmentText = normalize(await equipmentRegion.innerText());
    for (const expected of [
      "DB-1 way 1 - C1", "Phase L1", "Device CB-SYN-1", "Rating (A) 37",
      "Rating source SYNTHETIC TEST TABLE - not a standard", "Revision SYNTH-REV-A",
      "Row source Imported from pasted CSV 1, line 2",
      "DB-1 way 3 - C3", "Phase not stated", "Row source Imported from pasted CSV 1, line 4",
    ]) assert.ok(equipmentText.includes(expected), "equipment card missing " + expected + ": " + equipmentText);
    const boardMetrics = await Promise.all([boardRegion, equipmentRegion].map((locator) => locator.evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
      cards: Array.from(element.querySelectorAll(".electrical-schedule-card")).map((card) => ({ clientWidth: card.clientWidth, scrollWidth: card.scrollWidth })),
    }))));
    assert.ok(boardMetrics.every((item) => item.scrollWidth <= item.clientWidth + 1 && item.cards.every((card) => card.scrollWidth <= card.clientWidth + 1)), "way cards must fit without horizontal scrolling: " + JSON.stringify(boardMetrics));
    check("board-way-equipment-sources-and-no-horizontal-scroll", { boardText, equipmentText, metrics: boardMetrics });
    await capture("02-board-total-and-spares.png", "The board card shows total ways, used ways, spare ways and spare numbers", boardRegion.locator(".electrical-schedule-card").first());
    await capture("03-way-equipment-record.png", "The first way card shows phase, device, rating, synthetic source, revision and row source", equipmentRegion.locator(".electrical-schedule-card").first());

    const joinText = normalize(await join.innerText());
    const unknownText = normalize(await join.locator("[data-electrical-phase-unknown]").innerText());
    assert.ok(joinText.includes("phase agreement could not be checked"), joinText);
    assert.ok(unknownText.includes("Phase comparison for circuit C3 at board DB-1 way 3 could not be checked: circuit phase 3-phase, way phase not stated."), unknownText);
    check("phase-unknown-is-explicit-and-named", { headline: joinText.slice(0, 250), details: unknownText });
    await waitSaved();
    await capture("04-phase-unknown-disclosed.png", "The join says phase agreement could not be checked and names C3, DB-1 way 3 and both phase states", join);

    const pageMetrics = await page.evaluate(() => ({
      viewportWidth: innerWidth,
      documentWidth: document.documentElement.scrollWidth,
      phaseRegionWidth: document.querySelector("[data-electrical-phase-load]")?.scrollWidth,
      phaseRegionClient: document.querySelector("[data-electrical-phase-load]")?.clientWidth,
    }));
    assert.ok(pageMetrics.documentWidth <= pageMetrics.viewportWidth, "no page-wide horizontal overflow: " + JSON.stringify(pageMetrics));
    check("no-page-width-horizontal-overflow", pageMetrics);

    await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
    await page.waitForSelector('.workbench[data-hydration-status="ready"]', { timeout: 60000 });
    form = await openElectrical();
    assert.deepEqual(await rowCounts(form), [4, 4, 1]);
    assert.equal(await sourceField(form, 1).inputValue(), "Imported from pasted CSV 1, line 2");
    assert.equal(await sourceField(form, 4).inputValue(), "Imported from pasted CSV 2, line 2");
    await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
    const unknownAfterReload = normalize(await form.locator('[data-electrical-section="circuit-board-join"] [data-electrical-phase-unknown]').innerText());
    assert.ok(unknownAfterReload.includes("C3 at board DB-1 way 3"), unknownAfterReload);
    check("distinct-sources-and-unknown-phase-survive-reload", {});
  }
  if (false && spec.name === "desktop-1280x800") {
    const injectPath = "C:/Users/danie/.codex/skills/multi-view-audit/inject.js";
    await page.addScriptTag({ path: injectPath });
    const device = page.frameLocator('iframe[title="Multi-view audit device frame"]');
    await page.waitForFunction(() => {
      const frame = document.querySelector('iframe[title="Multi-view audit device frame"]');
      try {
        const doc = frame?.contentDocument;
        return Boolean(doc?.querySelector('.workbench[data-hydration-status="ready"]') || doc?.querySelector('[data-workspace-access="read-only"]'));
      }
      catch { return false; }
    }, null, { timeout: 60000 });
    let deviceBody = normalize(await device.locator("body").innerText());
    let readOnlyLease = /Project is currently open in another window \(Read-Only Mode\)/.test(deviceBody);
    let deviceRows = null;
    let devicePhaseCount = 0;
    let deviceHasCalculatedResult = false;
    if (!readOnlyLease) {
      await device.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
      const deviceWorkbench = device.locator(".industry-workbench");
      await deviceWorkbench.waitFor();
      if (!(await deviceWorkbench.evaluate((element) => element.hasAttribute("open")))) {
        await deviceWorkbench.locator(":scope > summary").click();
      }
      await deviceWorkbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
      const deviceForm = deviceWorkbench.locator('form[data-electrical-worksheet="true"]');
      await deviceForm.waitFor();
      deviceRows = await rowCounts(deviceForm);
      assert.deepEqual(deviceRows, [4, 4, 1], "multi-view device should load the saved synthetic electrical schedule");
      const devicePhase = deviceForm.locator("[data-electrical-phase-load]");
      devicePhaseCount = await devicePhase.count();
      const devicePhaseText = devicePhaseCount ? normalize(await devicePhase.innerText()) : "";
      deviceHasCalculatedResult = [
        "Connected load 19 kW", "L1 connected 11 kW", "L2 connected 5 kW", "L3 connected 3 kW",
        "Largest imbalance 72.7% (L1 to L3)", "Within threshold No",
      ].every((value) => devicePhaseText.includes(value));
      if (devicePhaseCount) assert.equal(deviceHasCalculatedResult, true, "saved multi-view result totals should match the synthetic schedule");
    }
    const mvaCapture = async (kind, filename) => {
      await page.evaluate((name) => window.__mva[name](), kind);
      await page.waitForFunction(() => {
        const frame = document.querySelector('iframe[title="Multi-view audit device frame"]');
        try {
          const doc = frame?.contentDocument;
          return Boolean(doc?.querySelector('.workbench[data-hydration-status="ready"]') || doc?.querySelector('[data-workspace-access="read-only"]'));
        } catch { return false; }
      }, null, { timeout: 60000 });
      deviceBody = normalize(await device.locator("body").innerText());
      readOnlyLease = /Project is currently open in another window \(Read-Only Mode\)/.test(deviceBody);
      const metrics = await device.locator("html").evaluate((element) => ({ width: element.clientWidth, height: element.clientHeight }));
      const file = join(runRoot, spec.name, filename);
      const masks = readOnlyLease ? [device.locator('section[aria-label="Workspace recovery"] p[role="status"]')] : [];
      const bytes = await page.screenshot({ path: file, animations: "disabled", mask: masks, maskColor: "#1f2937" });
      run.screenshots.push({
        file: (red ? "runs-red" : "runs-green") + "/" + spec.name + "/" + filename,
        label: readOnlyLease
          ? "Desktop N-07 result beside " + kind + " frame blocked by the existing read-only workspace lease; lease id masked"
          : "Desktop N-07 result with read-only multi-view " + kind + " frame",
        bytes: bytes.length,
        sha256: digest(bytes),
        width: bytes.readUInt32BE(16),
        height: bytes.readUInt32BE(20),
        deviceViewport: metrics,
      });
      evidence.mvaAudit ??= [];
      evidence.mvaAudit.push({
        device: kind,
        viewport: metrics,
        status: readOnlyLease ? "blocked by existing read-only workspace lease; takeover was not attempted" : "device view open",
        textExcerpt: deviceBody.replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, "[lease id masked]").slice(0, 360),
        savedScheduleRows: deviceRows,
        calculatedResultVisible: devicePhaseCount > 0,
        calculatedResultValuesMatch: deviceHasCalculatedResult,
        readOnlyLease,
      });
    };
    await mvaCapture("phone", "07-mva-phone-read-only.png");
    await mvaCapture("tablet", "08-mva-tablet-read-only.png");
    await page.evaluate(() => window.__mva.close());
  }
  await context.close();
}

mkdirSync(runRoot, { recursive: true });
const browser = await chromium.launch({ headless: true });
try {
  for (const spec of viewports) await journey(spec, browser);
} finally {
  await browser.close();
}
evidence.finishedAt = new Date().toISOString();
evidence.result = red ? "EXPECTED RED: baseline exhibits three independently observed follow-up defects" : "PASS";
evidence.screenshots = evidence.runs.flatMap((run) => run.screenshots);
writeFileSync(outputFile, JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({
  result: evidence.result,
  source: evidence.source,
  runs: evidence.runs.map((run) => ({ name: run.name, checks: run.checks.length, screenshots: run.screenshots.length })),
  browserErrors: evidence.browserErrors.length,
  outputFile,
}, null, 2));
if (evidence.browserErrors.length > 0) process.exitCode = 1;
