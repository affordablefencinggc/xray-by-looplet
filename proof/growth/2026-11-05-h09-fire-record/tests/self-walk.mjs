// H-09 self-walk (wk-h09, 2026-11-05): empty, blank reviewer or date, whitespace-only and padded basis parts, upper and lower case, and a huge edition,
// on the live fire worksheet at desktop 1280x800 and tablet 834x1112 (headless installed Chrome, real clicks and key presses, fresh profile per size).
// Every case records what the page actually did (observations); the few assertions are on behaviour the register wording promises.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { chromium } from "playwright";

const testsDir = import.meta.dirname, packageDir = dirname(testsDir);
const baseUrl = process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "http://127.0.0.1:8125/";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const squash = (t) => t.replace(/\s+/g, " ").trim();
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = { schema: "xray.fire.self-walk/v1", baseUrl, startedAt: new Date().toISOString(), runs: [], browserErrors: [], failures: [] };
const BASIS = { standard: "QA synthetic sprinkler standard", edition: "Edition 3 (2025)", jurisdiction: "QA synthetic state" };

async function runOne(spec) {
  const runDir = join(packageDir, "runs-selfwalk", spec.name); mkdirSync(runDir, { recursive: true });
  const run = { name: spec.name, cases: [], screenshots: [] }; evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(mkdtempSync(join(tmpdir(), "xray-h09-walk-")), { headless: true, channel: "chrome", viewport: spec.viewport, args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"] });
  const page = context.pages()[0] ?? await context.newPage(); page.setDefaultTimeout(20_000);
  page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const press = async (l) => { await l.scrollIntoViewIfNeeded(); await l.click(); await page.waitForTimeout(200); };
  const type = async (l, v) => { await l.scrollIntoViewIfNeeded(); await l.click(); await l.press("Control+A"); if (v === "") await l.press("Backspace"); else await l.pressSequentially(v, { delay: 2 }); await page.waitForTimeout(60); };
  let form;
  const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
  const open = async () => {
    await page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 60_000 });
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
    const wb = page.locator(".industry-workbench"); await wb.waitFor(); if (!(await wb.evaluate((e) => e.open))) await press(wb.locator("> summary"));
    await wb.getByLabel("Industry worksheet", { exact: true }).selectOption("fire"); form = wb.locator("form[data-fire-worksheet]"); await form.waitFor();
  };
  const calc = async () => { await press(form.getByRole("button", { name: "Calculate fire draft", exact: true })); await page.waitForTimeout(250); };
  const textOf = async (l) => ((await l.count()) ? squash(await l.first().innerText()) : "");
  const basisLine = () => textOf(form.locator("[data-fire-basis]")), reviewLine = () => textOf(form.locator("[data-fire-review]"));
  const alertText = () => textOf(section("Review").getByRole("alert"));
  const setBasis = async (part, v) => type(section("Design basis").getByLabel({ standard: "Standard", edition: "Edition", jurisdiction: "Jurisdiction" }[part], { exact: true }), v);
  const record = async (name, date) => { const r = section("Review"); await type(r.getByLabel("Reviewer (typed, not verified)", { exact: true }), name); await type(r.getByLabel("Review date", { exact: true }), date); await press(r.getByRole("button", { name: "Record review of these figures", exact: true })); };
  const shot = async (file, label) => { const b = await page.screenshot({ path: join(runDir, file) }); run.screenshots.push({ file: `runs-selfwalk/${spec.name}/${file}`, label, sha256: sha(b), viewport: page.viewportSize() }); };
  const note = (id, detail) => run.cases.push({ id, ...detail });
  const saveState = () => page.locator(".industry-draft-host").first().getAttribute("data-draft-save");

  await page.goto(baseUrl); await open();

  // a. empty: nothing entered
  await calc();
  const emptyResult = await textOf(form.locator("[data-fire-result]"));
  await record("QA Reviewer", "2026-11-05");
  const emptyAlert = await alertText();
  note("empty", { calculate: emptyResult, recordReview: emptyAlert, reviewRecordShown: await form.locator("[data-fire-review-record]").count() });
  assert.match(emptyResult, /Nothing entered yet\./); assert.equal(emptyAlert, "Enter the figures before recording a review.");

  // figures for the remaining cases: one zone, one head, one demand
  const z1 = section("Zone 1");
  await type(z1.getByLabel("Zone", { exact: true }), "Z1"); await type(z1.getByLabel("Zone area (m2)", { exact: true }), "100"); await z1.getByLabel("Zone area (m2) source reference", { exact: true }).fill("QA plan");
  await press(form.getByRole("button", { name: "Add head", exact: true })); const h1 = section("Head 1");
  await type(h1.getByLabel("Head", { exact: true }), "H1"); await type(h1.getByLabel("Head zone", { exact: true }), "Z1"); await type(h1.getByLabel("Head coverage (m2)", { exact: true }), "100"); await h1.getByLabel("Head coverage (m2) source reference", { exact: true }).fill("QA sheet");
  await calc();
  note("coverage-only-no-basis", { basisLine: await basisLine(), reviewLine: await reviewLine() });

  // b. blank reviewer, blank date
  for (const part of ["standard", "edition", "jurisdiction"]) await setBasis(part, BASIS[part]);
  await record("", "2026-11-05"); const noName = await alertText();
  await record("QA Reviewer", ""); const noDate = await alertText();
  note("blank-reviewer-and-date", { noName, noDate, reviewRecordShown: await form.locator("[data-fire-review-record]").count() });
  assert.equal(noName, "Enter the reviewer's name before recording a review."); assert.equal(noDate, "Enter the review date before recording a review.");

  // c. a coverage-only worksheet (no demand) can be reviewed and keeps its edition
  await record("QA Reviewer", "2026-11-05"); await calc();
  note("coverage-only-reviewed", { basisLine: await basisLine(), reviewLine: await reviewLine() });
  assert.equal(await basisLine(), `Worked to ${BASIS.standard}, ${BASIS.edition}, ${BASIS.jurisdiction} (as you state it).`); assert.match(await reviewLine(), /^Reviewed by QA Reviewer on 2026-11-05/);

  // d. whitespace-only, padded and re-cased basis parts
  await setBasis("edition", "   "); await calc();
  note("whitespace-only-edition", { basisLine: await basisLine(), reviewLine: await reviewLine() });
  assert.equal(await basisLine(), "Design basis: not stated.");
  await setBasis("edition", `  ${BASIS.edition}  `); await calc();
  note("padded-edition", { basisLine: await basisLine(), reviewLine: await reviewLine() });
  await setBasis("edition", BASIS.edition.toLowerCase()); await calc();
  note("lower-case-edition", { basisLine: await basisLine(), reviewLine: await reviewLine() });
  assert.match(await reviewLine(), /^Review out of date/);
  await setBasis("edition", BASIS.edition); await calc();

  // e. a huge edition: 1000 characters (the limit), then 1001
  const big1000 = "E".repeat(1000), big1001 = "E".repeat(1001);
  await section("Design basis").getByLabel("Edition", { exact: true }).fill(big1000); await page.waitForTimeout(200); await calc();
  const at1000 = { basisLineLength: (await basisLine()).length, basisLineHasEdition: (await basisLine()).includes(big1000), review: (await reviewLine()).slice(0, 60), save: await saveState() };
  note("edition-1000-chars", at1000);
  await section("Design basis").getByLabel("Edition", { exact: true }).fill(big1001); await page.waitForTimeout(500);
  const alertHost = await textOf(page.locator(".industry-draft-host > .industry-error"));
  const saveAt1001 = await saveState();
  const canStillType = await section("Design basis").getByLabel("Edition", { exact: true }).isDisabled().then((d) => !d).catch(() => false);
  await page.locator(".industry-draft-host > .industry-error").first().evaluate((e) => e.scrollIntoView({ block: "center" })).catch(() => {}); await page.waitForTimeout(300);
  await shot("selfwalk-edition-1001.png", "Edition of 1001 characters typed into the Edition field");
  note("edition-1001-chars", { hostAlert: alertHost, save: saveAt1001, fieldStillEnabled: canStillType, statusLine: await textOf(page.locator(".industry-draft-host [role=status]")) });
  await context.close();
}
for (const spec of RUNS) { try { await runOne(spec); } catch (e) { evidence.failures.push({ run: spec.name, error: String(e?.message ?? e).split("\n").slice(0, 4).join(" ") }); } }
evidence.result = evidence.failures.length === 0 && evidence.browserErrors.length === 0 ? "PASS" : "FAIL";
evidence.finishedAt = new Date().toISOString();
writeFileSync(join(packageDir, "browser", "h09-self-walk.json"), JSON.stringify(evidence, null, 2) + "\n", "utf8");
console.log(JSON.stringify({ result: evidence.result, failures: evidence.failures, browserErrors: evidence.browserErrors, runs: evidence.runs.map((r) => ({ name: r.name, cases: r.cases })) }, null, 2));
process.exit(evidence.result === "PASS" ? 0 : 1);
