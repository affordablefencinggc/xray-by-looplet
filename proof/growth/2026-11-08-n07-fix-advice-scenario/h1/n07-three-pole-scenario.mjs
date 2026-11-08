// DERIVED COPY (N-07 fix, 2026-11-08), journey updated for the shorter advice sentence: the join no longer says "or identify the 3-pole device in the way equipment fields", so the one check that asserted that text (step 1) now asserts "record three ways, one each for L1, L2 and L3." and that "3-pole" is absent from the join section. Nothing else differs from the analysis scenario; exact change in diffs/n07-three-pole-scenario.mjs.diff. The comment block below is the analysis's original and describes the sentence as it was before this fix.
// N-07 analysis (2026-11-08): one scenario on screen. The join says, for a three-phase circuit whose way phase is not stated, "record three ways, one each for L1, L2 and L3, or identify the 3-pole device in the
// way equipment fields". This shows what a person meets when they follow that advice with real typing and clicks. The worksheet is seeded through its own saved-draft storage (the form comes from the
// application's own schema): board DB-1, circuits C1, C2 and C4 on their ways, and C3 (6 kW, three-phase) on ONE way, the way phase not stated, with the 3-pole device ALREADY recorded in the way's equipment
// fields. Step 1: Calculate: the page says the phase comparison "could not be checked" and repeats the advice to identify the 3-pole device, while the way card beside it shows that device. Step 2: follow the other
// half of the advice by typing: the existing way gets phase L1, two more ways are added for C3 (ways 4 and 5, phases L2 and L3). Step 3: Calculate: the join now says the phases agree, and the board section
// lists "Circuit C3 is placed on more than one way ... which shows here by design" as a finding. No source file is changed; the checks hold today's words, so the day either is fixed the scenario goes red at
// the marked checks and is updated for it.
//
// Usage: node n07-three-pole-scenario.mjs <baseUrl>      (headless; desktop 1280x800, tablet 834x1112 and a phone look 390x844; captures in runs/<viewport>/)
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { hostname } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { createEmptyElectricalAssignment, createEmptyElectricalForm, createEmptyElectricalLoad, electricalFormSchema } from "../../../../src/studio/industries/electrical/electricalForm.ts";

const h1Dir = import.meta.dirname;
const repoRoot = resolve(h1Dir, "..", "..", "..", "..");
const baseUrl = process.argv.find((arg) => arg.startsWith("http")) ?? "http://127.0.0.1:8127/";
const runRoot = join(h1Dir, "runs");
const viewports = [
  { name: "desktop-1280x800", width: 1280, height: 800 },
  { name: "tablet-834x1112", width: 834, height: 1112 },
  { name: "phone-look-390x844", width: 390, height: 844 },
];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20000 }).trim(); } catch { return null; } };
const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");
const op = (value, source = "SYNTHETIC scenario figure") => ({ value, sourceReference: source });
const blank = () => ({ value: "", sourceReference: "" });

function seedForm() {
  const f = createEmptyElectricalForm();
  f.boards = [{ boardId: "DB-1", totalWays: "12", sourceReference: "SYNTHETIC board schedule", phaseBalanceThreshold: op("20", "SYNTHETIC threshold, not a standard"), feedType: "not stated", feedFromBoardId: "", feedDiversityFactor: blank(), incomingSubmainDropV: blank() }];
  const loads = [["C1", "9", "L1"], ["C2", "3", "L2"], ["C4", "1", "L3"], ["C3", "6", "3-phase"]];
  f.loads = loads.map(([circuitId, kw, phase]) => ({ ...createEmptyElectricalLoad(), circuitId, boardId: "DB-1", phase, connectedKw: op(kw, "SYNTHETIC load schedule") }));
  const way = (circuitId, wayNumber, phase, extra = {}) => ({ ...createEmptyElectricalAssignment(), boardId: "DB-1", circuitId, wayNumber, phase, sourceReference: "SYNTHETIC way row", ...extra });
  f.assignments = [
    way("C1", "1", "L1"), way("C2", "2", "L2"), way("C4", "6", "L3"),
    way("C3", "3", "not stated", { deviceId: "3P-MCB-1", equipmentRatingA: op("25", "SYNTHETIC TEST TABLE - not a standard"), equipmentRevision: "SYNTH-REV-A" }),
  ];
  return electricalFormSchema.parse(f);
}

const evidence = {
  schema: "xray.electrical.n07-three-pole-scenario/v1",
  startedAt: new Date().toISOString(),
  host: hostname(),
  node: process.version,
  baseUrl,
  headless: true,
  source: { branch: git(["branch", "--show-current"]), commit: git(["rev-parse", "HEAD"]) },
  fixture: "Synthetic board DB-1 (12 ways), circuits C1, C2, C4 and a three-phase C3 (6 kW); the equipment rating's source is labelled not a standard; no source plan, no external standard.",
  runs: [],
  browserErrors: [],
  httpFailures: [],
};

async function click(locator) { await locator.scrollIntoViewIfNeeded(); await locator.click(); }
async function fill(locator, value) { await locator.scrollIntoViewIfNeeded(); await locator.fill(value); }
async function openElectrical(page) {
  await click(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
  const workbench = page.locator(".industry-workbench");
  await workbench.waitFor();
  if (!(await workbench.evaluate((element) => element.hasAttribute("open")))) await click(workbench.locator(":scope > summary"));
  await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
  const form = page.locator('form[data-electrical-worksheet="true"]');
  await form.waitFor();
  return form;
}
async function waitSaved(page) {
  await page.waitForFunction(() => document.querySelector('[data-draft-industry="electrical"]')?.getAttribute("data-draft-save") === "saved", null, { timeout: 30000 });
}
async function capture(page, run, viewport, file, label) {
  const path = join(runRoot, viewport.name, file);
  mkdirSync(dirname(path), { recursive: true });
  const bytes = await page.screenshot({ path, animations: "disabled" });
  const item = { file: `runs/${viewport.name}/${file}`, label, width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), bytes: bytes.length, sha256: sha256(bytes) };
  assert.deepEqual([item.width, item.height], [viewport.width, viewport.height]);
  run.screenshots.push(item);
}
const norm = (text) => text.replace(/\s+/g, " ").trim();

async function journey(browser, viewport) {
  const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height } });
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const run = { viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const check = (id, pass, detail) => { run.checks.push({ id, pass: !!pass, ...(detail === undefined ? {} : { detail }) }); assert.ok(pass, `${viewport.name}: ${id}${detail === undefined ? "" : " " + JSON.stringify(detail)}`); };
  page.on("response", (response) => { if (response.status() >= 400) evidence.httpFailures.push({ viewport: viewport.name, status: response.status(), url: response.url() }); });
  page.on("console", (message) => { if (message.type() === "error" && !message.text().startsWith("Failed to load resource:")) evidence.browserErrors.push(`${viewport.name} console: ${message.text()}`); });
  page.on("pageerror", (error) => evidence.browserErrors.push(`${viewport.name} page: ${error.message}`));

  await page.goto(baseUrl, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
  check("browser-is-headless", /HeadlessChrome|headless/i.test(await page.evaluate(() => navigator.userAgent)));
  let form = await openElectrical(page);
  await click(form.getByRole("button", { name: "Add listed circuit", exact: true }));
  await waitSaved(page);
  const seeded = await page.evaluate((formJson) => {
    const key = Object.keys(localStorage).find((candidate) => candidate.startsWith("xray.industry-drafts.v1:"));
    if (!key) return false;
    const library = JSON.parse(localStorage.getItem(key));
    library.drafts.electrical.form = JSON.parse(formJson);
    localStorage.setItem(key, JSON.stringify(library));
    return true;
  }, JSON.stringify(seedForm()));
  check("seed-written-to-the-saved-draft", seeded);
  await page.reload({ waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60000 });
  form = await openElectrical(page);

  const join = form.locator('[data-electrical-section="circuit-board-join"]');
  const boardSection = form.locator('[data-electrical-section="board-schedule"]');
  const noOverflow = async (label) => {
    const metrics = await page.evaluate(() => ({
      page: document.documentElement.scrollWidth - window.innerWidth,
      regions: Array.from(document.querySelectorAll("[data-electrical-board-ways], [data-electrical-way-equipment]")).map((region) => region.scrollWidth - region.clientWidth),
    }));
    check(`${label}-no-sideways-overflow-of-the-page-or-the-schedule-cards`, metrics.page <= 1 && metrics.regions.every((value) => value <= 1), metrics);
  };

  // Step 1: C3 on one way, phase not stated, the 3-pole device recorded
  await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  await join.waitFor();
  const join1 = norm(await join.innerText());
  check("one-way-the-page-says-phase-agreement-could-not-be-checked", /phase agreement could not be checked because one or more circuit or way phases are not stated/.test(join1), join1.slice(0, 260));
  check("one-way-the-page-advises-three-ways-and-no-longer-a-3-pole-device", /record three ways, one each for L1, L2 and L3\./.test(join1) && !/3-pole/.test(join1) && /C3 at board DB-1 way 3/.test(join1), join1.slice(0, 520));
  const wayCard = norm(await form.locator('[data-electrical-way-equipment] article', { hasText: "DB-1 way 3 - C3" }).innerText());
  check("one-way-the-way-card-beside-it-already-shows-the-3-pole-device (this pair goes red the day a recorded device clears the message)", /Device 3P-MCB-1/.test(wayCard) && /Rating \(A\) 25/.test(wayCard) && /Revision SYNTH-REV-A/.test(wayCard), wayCard);
  await join.scrollIntoViewIfNeeded();
  await noOverflow("one-way");
  await capture(page, run, viewport, "01-one-way-device-recorded-still-cannot-be-checked.png", "C3 on one way with the 3-pole device recorded: the join still says it could not be checked and repeats the advice");

  // Step 2: follow the other half of the advice by typing: way 3 gets L1, two more ways for C3 (4 and 5, L2 and L3)
  await form.locator('select[id$="-way-3-phase"]').selectOption("L1");
  for (const [index, wayNumber, phase] of [[4, "4", "L2"], [5, "5", "L3"]]) {
    await click(form.getByRole("button", { name: "Add circuit way", exact: true }));
    await form.locator(`input[id$="-way-${index}-board"]`).waitFor();
    await fill(form.locator(`input[id$="-way-${index}-board"]`), "DB-1");
    await fill(form.locator(`input[id$="-way-${index}-circuit"]`), "C3");
    await fill(form.locator(`input[id$="-way-${index}-number"]`), wayNumber);
    await form.locator(`select[id$="-way-${index}-phase"]`).selectOption(phase);
  }
  await waitSaved(page);
  await click(form.getByRole("button", { name: "Calculate electrical draft", exact: true }));
  await join.waitFor();
  await boardSection.waitFor();
  const join2 = norm(await join.innerText());
  check("three-ways-the-join-says-the-phases-agree", /name the same circuits on the same boards, and the stated circuit and way phases agree/.test(join2) && /No issues reported by this check/.test(join2), join2.slice(0, 360));
  const boardText = norm(await boardSection.innerText());
  check("three-ways-the-board-card-counts-six-used-and-six-spare", /Board DB-1 Total ways 12 Used 6 Spare 6/.test(boardText), boardText.slice(0, 200));
  check("three-ways-the-board-section-lists-C3-on-several-ways-as-a-finding (goes red the day a correct three-way arrangement is accepted)", /Circuit C3 is placed on more than one way\. A device that takes several ways needs one entry per way, which shows here by design\./.test(boardText), boardText.slice(-300));
  await noOverflow("three-ways");
  await boardSection.locator("li", { hasText: "Circuit C3 is placed on more than one way" }).scrollIntoViewIfNeeded();
  await capture(page, run, viewport, "02-three-ways-phases-agree-but-board-section-lists-C3-on-several-ways.png", "C3 on three ways L1 L2 L3: the join says the phases agree, the board section lists C3 on several ways");
  await join.scrollIntoViewIfNeeded();
  await capture(page, run, viewport, "03-three-ways-the-join-section.png", "C3 on three ways: the join section says the phases agree");
  await context.close();
  return run;
}

mkdirSync(runRoot, { recursive: true });
const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  for (const viewport of viewports) await journey(browser, viewport);
} catch (error) { failure = error; }
await browser.close();
evidence.finishedAt = new Date().toISOString();
evidence.verdict = failure ? "failed" : "passed";
evidence.failure = failure ? String(failure.message ?? failure) : null;
evidence.summary = evidence.runs.map((run) => ({ viewport: run.viewport.name, checks: run.checks.length, passed: run.checks.filter((c) => c.pass).length, screenshots: run.screenshots.length }));
writeFileSync(join(h1Dir, "results.json"), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ verdict: evidence.verdict, failure: evidence.failure, summary: evidence.summary, browserErrors: evidence.browserErrors.length, httpFailures: evidence.httpFailures.length }, null, 2));
if (failure || evidence.browserErrors.length || evidence.httpFailures.length) process.exit(1);
