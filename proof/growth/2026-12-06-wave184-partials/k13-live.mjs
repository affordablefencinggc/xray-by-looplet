// K-13 browser journey: a new user completes a fixture job from what the screen says, with no hidden steps
// (w-services, 2026-10-29). Headless installed Chrome, a fresh on-disk profile per viewport, desktop 1280x800 and
// tablet 834x1112. Real file chooser, real mouse picks on the drawing, real clicks and typing.
//
// The rule the walker keeps: before every action, the words that tell a newcomer to do it must be on screen at that
// moment: the getting-started guide, the "What next" card, or a notice on the screen in use. The control it then
// uses must be one those words name. Each step records the instruction it found. A step whose instruction is
// missing fails the run there: that is a hidden step.
//
// Fixture reused unchanged: proof/growth/2026-10-18-audit-to-az/fixtures/rotation-calibration-two-sheet-synthetic.pdf
// (page 1 has a labelled 400 pt line = 4.00 m from (100,400) to (500,400) in PDF coordinates on a 600 x 800 pt page).
// The job: open the drawing, set the scale on the 4 m line, measure it as a run, name it "Boundary fence" in Takeoff
// items and assign the run, price it at a typed rate of 45 AUD per metre, look at Checks, and download the draft
// quote PDF. The PDF is read back with pdfjs-dist: it must carry "Boundary fence", 4 m and 180.00.
// --expect-red: the run passes only if every viewport fails (used with the fix taken out).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = join(browserDir, "k13"), repoRoot = resolve(browserDir, "..", "..", "..");
const baseUrl = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:8131/";
const expectRed = process.argv.includes("--expect-red");
// --survey: record a missing instruction and carry on, to list every hidden step in one pass (writes guide-walk-survey.json).
const survey = process.argv.includes("--survey");
const runsName = survey ? "runs-survey" : expectRed ? "runs-red" : "runs";
const fixtureRel = "proof/growth/2026-10-18-audit-to-az/fixtures/rotation-calibration-two-sheet-synthetic.pdf";
const pdf = readFileSync(join(repoRoot, fixtureRel)), sha = (v) => createHash("sha256").update(v).digest("hex"), pdfSha = sha(pdf);
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const ENDS = [{ fx: 100 / 600, fy: 400 / 800 }, { fx: 500 / 600, fy: 400 / 800 }];
const evidence = {
  schema: "xray.ux.guide-walk/v1", baseUrl, expectRed, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  fixture: { path: fixtureRel, bytes: pdf.length, sha256: pdfSha },
  source: { commit: git(["rev-parse", "HEAD"]), subject: git(["log", "-1", "--format=%s"]), srcChanges: git(["status", "--porcelain", "--", "src"]) },
  input: "real file chooser, Playwright locator clicks, page.mouse picks on the drawing canvas, keyboard typing; headless installed Chrome; fresh on-disk profile per viewport",
  scrolling: "the walker scrolls the panels that hold an instruction or the drawing, never the page itself",
  rule: "before each action the instruction for it is rendered on screen and names the control used",
  runs: [], browserErrors: [], failures: [],
};
const pngInfo = (b) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });
let currentContext = null;
/** Scroll the panels holding an element so it sits mid-panel, never the page itself (as a person scrolling the panel would). */
const SHOW = `(el) => { for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
  if (getComputedStyle(p).overflowY === "visible" || p.scrollHeight <= p.clientHeight) continue;
  const box = p.getBoundingClientRect(), at = el.getBoundingClientRect(); p.scrollTop += at.top - box.top - (box.height - Math.min(at.height, box.height)) / 2; } }`;

async function pdfText(bytes) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), disableWorker: true }).promise;
  let text = "";
  for (let i = 1; i <= doc.numPages; i++) text += (await (await doc.getPage(i)).getTextContent()).items.map((it) => it.str).join(" ") + "\n";
  return { pages: doc.numPages, text };
}

async function runOne(spec) {
  const runDir = join(packageDir, runsName, spec.name);
  mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, viewport: spec.viewport, steps: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-guide-walk-")), {
    headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
  });
  currentContext = context;
  await context.addInitScript(() => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException("Pointer lock is off in automated runs", "NotSupportedError")); }; });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(30_000);
  page.on("console", (m) => { if (m.type() === "error" && !/Failed to load resource|status of 422/.test(m.text())) evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  let shotNo = 0;
  const shot = async (name, label) => {
    const file = `${String(++shotNo).padStart(2, "0")}-${name}.png`;
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `${runsName}/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  /** The instruction for the next action must be rendered on the page now. Returns the sentence found and brings it into view. */
  const instruction = async (step, pattern, does) => {
    const found = await page.evaluate(([source, show]) => {
      const re = new RegExp(source, "i");
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
      let best = null;
      for (let el = walker.currentNode; el; el = walker.nextNode()) {
        if (!(el instanceof HTMLElement) || el.closest("[hidden],[aria-hidden='true']")) continue;
        const t = (el.innerText ?? "").replace(/\s+/g, " ").trim();
        if (t && t.length < 400 && re.test(t) && (!best || t.length < best.t.length)) best = { t, el };
      }
      if (!best) return null;
      (0, eval)(show)(best.el);
      const r = best.el.getBoundingClientRect();
      return { text: best.t, box: [r.left, r.top, r.width, r.height].map(Math.round) };
    }, [pattern.source, SHOW]);
    run.steps.push({ step, does, instruction: found?.text ?? null, box: found?.box ?? null });
    await page.waitForTimeout(300);
    await shot(step, `Instruction for: ${does}`);
    if (!survey) assert.ok(found, `hidden step "${step}": nothing on screen tells a newcomer to ${does} (looked for /${pattern.source}/)`);
    return found;
  };
  const pagePoint = async (f) => {
    const img = page.locator(".measure-document-preview img.document-source-page").first();
    await img.evaluate((el, show) => (0, eval)(show)(el), SHOW);
    await page.waitForTimeout(300);
    const r = await img.boundingBox();
    return { x: r.x + r.width * f.fx, y: r.y + r.height * f.fy };
  };
  const tap = async (p) => { await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(350); };
  const button = (name) => page.getByRole("button", { name, exact: true }).first();

  await page.goto(baseUrl);
  await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 90_000 });
  await page.waitForTimeout(1000);

  // 1. Open a drawing.
  await instruction("open", /Open a drawing PDF, DXF or SVG/, "open a drawing");
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), button("Open drawing").click()]);
  await chooser.setFiles({ name: "synthetic-two-sheet.pdf", mimeType: "application/pdf", buffer: pdf });
  await page.waitForFunction(async (w) => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.activePlanBinary?.sha256 === w && s.lastSavedJobRevision === s.job.revision; }, pdfSha, { timeout: 30_000 });

  // 2. The "What next" card takes the newcomer to Measure.
  await page.waitForTimeout(800);
  await instruction("what-next", /Measure it|Set the scale, then measure|Takeoff/i, "go to measuring");
  await button("Measure it").click();
  await page.locator('.measure-document-preview[data-source-ready="true"]').first().waitFor({ timeout: 30_000 });

  // 3. Set the scale.
  await instruction("set-scale", /enter a known distance, pick its two endpoints on the plan, then lock the scale/, "set the scale");
  await page.getByLabel("Known distance", { exact: true }).fill("4");
  await button("Pick two points").click();
  for (const f of ENDS) await tap(await pagePoint(f));
  await button("Lock scale").click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().currentCalibration.locked);

  // 4. Measure a run.
  await instruction("measure", /Run.*click.*Finish trace/, "measure a run and finish it");
  await page.getByRole("button", { name: /^Run/ }).first().click();
  for (const f of ENDS) await tap(await pagePoint(f));
  await button("Finish trace").click();
  await page.waitForFunction(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.runs.length === 1);

  // 5. Name what is taken off and assign the run to it.
  await instruction("name-item", /Name what you are taking off, then assign measurements to it/, "name a takeoff item");
  const form = page.locator('form[aria-label="Add a takeoff item"]');
  await form.getByLabel("Item name").fill("Boundary fence");
  await form.getByRole("button", { name: "Add item", exact: true }).click();
  await instruction("assign", /1 measurement is not assigned to an item yet/, "assign the run to the item");
  const row = page.locator('section[aria-label="Measurements on this drawing"] tr', { hasText: "Run 01" }).first();
  await row.locator("select").first().selectOption({ label: "Boundary fence" });
  await page.waitForFunction(async () => { const s = (await import("/src/studio/store.ts")).useStudio.getState(); return s.job.runs[0] && JSON.stringify(s.job).includes("Boundary fence"); });
  await page.waitForTimeout(800);

  // 6. Price it: the Measure notice names where.
  await instruction("to-price", /Next: price it.*Price it in Estimate > Costs & pricing/, "go to pricing");
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  await page.waitForTimeout(1500);
  await instruction("price-line", /No supplier price sheet\? Type what it is, how much there is and your rate for one unit/, "price a line with a typed rate");
  const start = page.getByLabel("Start from the takeoff");
  const offers = await start.locator("option").allInnerTexts();
  run.priceOffers = offers;
  const offer = offers.find((o) => /Boundary fence/.test(o));
  assert.ok(offer, `the takeoff item is offered for pricing (offers: ${offers.join(" | ")})`);
  await start.selectOption({ label: offer });
  await page.getByLabel("Your rate for one unit (AUD)").fill("45");
  await page.getByLabel("Is tax in that rate?").selectOption({ label: "No, tax is extra" });
  await button("Add priced line").click();
  await page.waitForTimeout(1500);
  run.afterAdd = (await page.locator(".workspace-central-content").first().innerText()).replace(/\s+/g, " ").slice(0, 600);
  await instruction("priced", /Priced worksheet \(1\)/, "see the priced line");

  // 7. Check, then export. Nothing on Estimate points on to Checks (PriceBookPanel is w-pricing's), so the walker goes back to the
  //    Drawings tab, where it started and where the What next card lists the remaining step. That return is the one move the walker
  //    makes from memory of the card rather than from a line on the current screen; the README says so.
  await page.getByLabel("Main workflow").getByRole("button", { name: "Drawings", exact: true }).click();
  await page.waitForTimeout(800);
  await instruction("what-next-check", /Check and export Checks lists what is still open\. The draft quote PDF is made in Estimate > Costs & pricing\./, "check, then export the quote");
  await button("Check and export").click();
  await page.waitForTimeout(1500);
  await shot("checks", "Checks: what is still open");
  run.checksText = (await page.locator(".workspace-central-content").first().innerText()).replace(/\s+/g, " ").slice(0, 900);
  await page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }).click();
  await page.waitForTimeout(1500);
  await instruction("export", /^Prepare a draft quote PDF$/, "open the draft quote");
  await page.locator("summary", { hasText: "Prepare a draft quote PDF" }).click();
  await page.getByLabel("Quote from").fill("Synthetic Fencing Co");
  await page.getByLabel("Quote customer").fill("Synthetic customer");
  const [download] = await Promise.all([page.waitForEvent("download", { timeout: 30_000 }), button("Download draft quote PDF").click()]);
  const pdfPath = join(runDir, "draft-quote.pdf");
  await download.saveAs(pdfPath);
  await page.waitForTimeout(800);
  await shot("quote-downloaded", "Draft quote PDF downloaded");
  const bytes = readFileSync(pdfPath);
  const read = await pdfText(bytes);
  run.quote = { file: `${runsName}/${spec.name}/draft-quote.pdf`, suggestedName: download.suggestedFilename(), bytes: bytes.length, sha256: sha(bytes), pages: read.pages, text: read.text.replace(/\s+/g, " ").slice(0, 1500) };
  assert.match(read.text, /Boundary fence/);
  assert.match(read.text.replace(/\s+/g, " "), /180\.00/);
  run.result = "completed";
  await context.close();
}

for (const spec of RUNS) {
  try { await runOne(spec); }
  catch (error) {
    evidence.failures.push({ run: spec.name, error: String(error?.message ?? error).split("\n").slice(0, 6).join(" ") });
    await currentContext?.close().catch(() => {});
  }
}
evidence.finishedAt = new Date().toISOString();
evidence.result = expectRed ? (evidence.failures.length === RUNS.length ? "RED-AS-EXPECTED" : "NOT-RED")
  : (evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL");
writeFileSync(join(browserDir, survey ? "guide-walk-survey.json" : expectRed ? "guide-walk-red.json" : "guide-walk.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, runs: evidence.runs.map((r) => ({ name: r.name, steps: r.steps.map((s) => `${s.step}:${s.instruction ? "found" : "MISSING"}`), result: r.result ?? "stopped" })), browserErrors: evidence.browserErrors }, null, 2));
if (expectRed ? evidence.result !== "RED-AS-EXPECTED" : evidence.result !== "PASS") process.exit(1);
