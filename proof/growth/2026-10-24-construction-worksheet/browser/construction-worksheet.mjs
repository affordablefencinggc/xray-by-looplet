// Construction worksheet acceptance (RFI register draft screen): the worksheet opens under Estimate >
// Industry worksheets, takes the current drawing revisions and RFIs, and reports counts and dated findings.
// What this journey proves: the as-of date is the one typed (nothing reads the clock), a question asked on a
// superseded revision and an open question past its due date are each reported in a sentence, a half-filled
// row is refused with a plain sentence, a result disappears the moment an input changes, and the draft
// survives a reload.
// Real pointer events (Playwright locator clicks) in installed Chrome with an isolated on-disk profile, at
// desktop 1280x800 and tablet 834x1112.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";

const browserDir = import.meta.dirname, packageDir = dirname(browserDir), repoRoot = resolve(packageDir, "..", "..", "..");
const baseUrl = process.argv[2] ?? "http://127.0.0.1:8080/";
const RUNS = [{ name: "desktop-1280x800", viewport: { width: 1280, height: 800 } }, { name: "tablet-834x1112", viewport: { width: 834, height: 1112 } }];
const git = (args) => { try { return execFileSync("git", args, { cwd: repoRoot, encoding: "utf8", timeout: 20_000 }).trim(); } catch { return null; } };
const sha = (v) => createHash("sha256").update(v).digest("hex");
const evidence = {
  schema: "xray.construction.worksheet/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: {
    commit: git(["rev-parse", "HEAD"]),
    srcChanges: git(["status", "--porcelain", "--", "src/studio/industries/construction", "src/studio/industries/draftStorage.ts", "src/studio/industries/IndustryDraftWorkbench.tsx"]),
  },
  input: "Playwright locator clicks, which dispatch trusted mouse events at the control's position; no touch or tap events; an isolated on-disk persistent profile in installed Chrome.",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-construction-profile-"));
  const run = { name: spec.name, viewport: spec.viewport, checks: [], screenshots: [] };
  evidence.runs.push(run);
  const context = await chromium.launchPersistentContext(profile, {
    headless: true, channel: "chrome", viewport: spec.viewport, acceptDownloads: true,
    args: ["--no-first-run", "--no-default-browser-check", "--disable-dev-shm-usage"],
  });
  const page = context.pages()[0] ?? await context.newPage();
  page.setDefaultTimeout(20_000);
  page.on("console", (m) => { if (m.type() === "error") evidence.browserErrors.push(`console[${spec.name}]: ${m.text()}`); });
  page.on("pageerror", (e) => evidence.browserErrors.push(`page[${spec.name}]: ${e.message}`));
  const check = (id, detail) => run.checks.push({ id, pass: true, ...detail });
  const settle = () => page.locator('.workbench[data-hydration-status="ready"]').waitFor({ timeout: 30_000 });
  const shot = async (file, label, target, block = "start") => {
    if (target) { await target.evaluate((e, b) => e.scrollIntoView({ block: b }), block); await page.waitForTimeout(250); }
    const bytes = await page.screenshot({ path: join(runDir, file) });
    run.screenshots.push({ file: `runs/${spec.name}/${file}`, label, viewport: page.viewportSize(), bytes: bytes.length, sha256: sha(bytes), ...pngInfo(bytes) });
  };
  const press = async (locator) => { await locator.scrollIntoViewIfNeeded(); await locator.click(); await page.waitForTimeout(200); };
  const fill = async (locator, value) => { await locator.scrollIntoViewIfNeeded(); await locator.fill(value); await page.waitForTimeout(80); };
  let form;
  const section = (legend) => form.locator(`fieldset:has(> legend:text-is("${legend}"))`);
  const addRow = async (buttonName, legend) => {
    await press(form.getByRole("button", { name: buttonName, exact: true }));
    const added = section(legend);
    await added.waitFor({ timeout: 20_000 });
    return added;
  };
  const openWorksheet = async () => {
    await press(page.getByLabel("Main workflow").getByRole("button", { name: "Estimate", exact: true }));
    const workbench = page.locator(".industry-workbench");
    await workbench.waitFor({ timeout: 20_000 });
    const open = await workbench.evaluate((el) => el.hasAttribute("open"));
    if (!open) await press(workbench.locator("> summary"));
    await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("construction");
    form = workbench.locator("form[data-construction-worksheet]");
    await form.waitFor();
    return workbench;
  };
  const calculate = async () => { await press(form.getByRole("button", { name: "Calculate construction draft", exact: true })); };
  const sectionText = async (name) => (await form.locator(`[data-construction-section="${name}"]`).innerText()).replace(/\s+/g, " ");

  await page.goto(baseUrl);
  await settle();
  const workbench = await openWorksheet();
  check("worksheet-opens", { worksheet: "construction", summary: (await workbench.locator("> summary").innerText()).replace(/\s+/g, " ") });
  assert.equal(await form.locator("[data-construction-result]").count(), 0, "no result before anything is calculated");
  check("no-result-before-calculating", {});
  await shot("01-empty-worksheet.png", "the construction worksheet as it opens: nothing entered, no result", form);

  // 1. As of 2026-10-20, drawing A-101 is at revision C.
  await fill(form.getByLabel("RFI as-of date", { exact: true }), "2026-10-20");
  const drawing = await addRow("Add current drawing", "Current drawing 1");
  await fill(drawing.getByLabel("Current drawing", { exact: true }), "A-101");
  await fill(drawing.getByLabel("Current drawing revision", { exact: true }), "C");

  // 2. RFI-1: open, due 2026-10-10, asked on revision B (superseded) = overdue by 10 days and on an old revision.
  //    RFI-2: answered on revision C, no findings.
  const rfi1 = await addRow("Add RFI", "RFI 1");
  await fill(rfi1.getByLabel("RFI", { exact: true }), "RFI-1");
  await fill(rfi1.getByLabel("RFI subject", { exact: true }), "Slab edge detail");
  await fill(rfi1.getByLabel("RFI raised by", { exact: true }), "Site");
  await fill(rfi1.getByLabel("RFI raised date", { exact: true }), "2026-10-01");
  await fill(rfi1.getByLabel("RFI drawing", { exact: true }), "A-101");
  await fill(rfi1.getByLabel("RFI drawing revision", { exact: true }), "B");
  await fill(rfi1.getByLabel("RFI due date (optional)", { exact: true }), "2026-10-10");
  const rfi2 = await addRow("Add RFI", "RFI 2");
  await fill(rfi2.getByLabel("RFI", { exact: true }), "RFI-2");
  await fill(rfi2.getByLabel("RFI subject", { exact: true }), "Door schedule");
  await fill(rfi2.getByLabel("RFI raised by", { exact: true }), "Site");
  await fill(rfi2.getByLabel("RFI raised date", { exact: true }), "2026-10-02");
  await fill(rfi2.getByLabel("RFI drawing", { exact: true }), "A-101");
  await fill(rfi2.getByLabel("RFI drawing revision", { exact: true }), "C");
  await rfi2.getByLabel("RFI status", { exact: true }).selectOption("answered");
  await fill(rfi2.getByLabel("RFI answered by", { exact: true }), "Architect");
  await fill(rfi2.getByLabel("RFI answered date", { exact: true }), "2026-10-05");
  await fill(rfi2.getByLabel("RFI response", { exact: true }), "See detail 4");
  await shot("02-filled-worksheet.png", "the as-of date, the current drawing and two RFIs entered, not yet calculated", form.locator("legend", { hasText: "RFI register" }));

  await calculate();
  await form.locator("[data-construction-result]").waitFor();
  const rfiText = await sectionText("rfi-register");
  assert.match(rfiText, /As of 2026-10-20: 1 open, 1 answered, 0 closed\./, `counts in: ${rfiText}`);
  assert.match(rfiText, /RFI RFI-1 was asked on drawing A-101 revision B, but the current revision is C\./, `superseded in: ${rfiText}`);
  assert.match(rfiText, /RFI RFI-1 was due on 2026-10-10 and is still open, 10 days overdue\./, `overdue in: ${rfiText}`);
  assert.ok(!/RFI-2 was/.test(rfiText), "the clean RFI is not reported");
  assert.ok(!/superseded-revision|overdue \(|\{|undefined|NaN/.test(rfiText), "no raw issue kind or JSON in the result");
  check("superseded-and-overdue-in-words", { counts: "1 open, 1 answered, 0 closed", rfi1: "revision B against current C; 10 days overdue as of the typed date", rfi2: "no findings" });
  await shot("03-result.png", "the RFI register: counts, a question on a superseded revision and an overdue open question, each in a sentence", form.locator("[data-construction-result]"));

  // 2b. Submittal register: SUB-1 goes Architect then Engineer, review due 2026-10-10. Revision 0 was sent back; revision 1 was
  //     sent with the same file, "reviewed" by the Engineer before it was submitted, and by a Stranger who is not on the route.
  const hash = "a".repeat(64);
  await fill(form.getByLabel("Submittal as-of date", { exact: true }), "2026-10-20");
  const sub1 = await addRow("Add submittal", "Submittal 1");
  await fill(sub1.getByLabel("Submittal", { exact: true }), "SUB-1");
  await fill(sub1.getByLabel("Submittal title", { exact: true }), "Window shop drawings");
  await fill(sub1.getByLabel("Submittal review route", { exact: true }), "Architect, Engineer");
  await fill(sub1.getByLabel("Submittal review due date (optional)", { exact: true }), "2026-10-10");
  const addSubmission = async (index, revision, on) => {
    const row = await addRow("Add submission", `Submission ${index}`);
    await fill(row.getByLabel("Submission submittal", { exact: true }), "SUB-1");
    await fill(row.getByLabel("Submission revision", { exact: true }), revision);
    await fill(row.getByLabel("Submission submitted date", { exact: true }), on);
    await fill(row.getByLabel("Submission file fingerprint (SHA-256)", { exact: true }), hash);
  };
  await addSubmission(1, "0", "2026-10-01");
  await addSubmission(2, "1", "2026-10-08");
  const addReview = async (index, revision, who, on, outcome) => {
    const row = await addRow("Add review", `Review ${index}`);
    await fill(row.getByLabel("Review submittal", { exact: true }), "SUB-1");
    await fill(row.getByLabel("Review revision", { exact: true }), revision);
    await fill(row.getByLabel("Reviewer", { exact: true }), who);
    await fill(row.getByLabel("Review date", { exact: true }), on);
    await row.getByLabel("Review outcome", { exact: true }).selectOption(outcome);
  };
  await addReview(1, "0", "Architect", "2026-10-03", "revise-and-resubmit");
  await addReview(2, "1", "Engineer", "2026-10-07", "approved");
  await addReview(3, "1", "Stranger", "2026-10-09", "approved");
  await calculate();
  await form.locator("[data-construction-result]").waitFor();
  const sr = await sectionText("submittal-register");
  assert.match(sr, /SUB-1 2 In review/, `status row in: ${sr}`);
  assert.match(sr, /Submittal SUB-1 revision 1 has the same file fingerprint as the one before it, so the file did not change\./, `same-file in: ${sr}`);
  assert.match(sr, /Submittal SUB-1 revision 1 is dated as reviewed by Engineer before it was submitted\./, `early review in: ${sr}`);
  assert.match(sr, /Submittal SUB-1 revision 1 was reviewed by Stranger, who is not on the review route\./, `not-on-route in: ${sr}`);
  assert.match(sr, /Submittal SUB-1 had its review due on 2026-10-10 and is still in review, 10 days overdue\./, `overdue in: ${sr}`);
  assert.ok(!/same-file-resubmitted|reviewer-not-on-route|reviewed-before-submitted|\{|undefined/.test(sr), "no raw issue kind or JSON in the submittal result");
  check("submittal-findings-in-words", { status: "SUB-1 in review after 2 submissions", issues: "same file fingerprint; Engineer reviewed before submission; Stranger not on route; 10 days overdue" });
  await shot("03b-submittal-result.png", "the submittal register: status, an unchanged resubmitted file, an early review, a reviewer off the route and an overdue review, each in a sentence", form.locator('[data-construction-section="submittal-register"]'));

  // 2c. Inspection test plan: only the Engineer may release a hold. Hold H1 was completed at 05:00 UTC and "released" at
  //     10:00+10:00, which is 00:00 UTC, BEFORE it was completed even though the text "10:00" sorts after "05:00". The Witness step S2
  //     was then recorded as done past the hold.
  await fill(form.getByLabel("Inspection plan", { exact: true }), "ITP-1");
  await fill(form.getByLabel("People who may release a hold", { exact: true }), "Engineer");
  const addItpStep = async (index, id, description, kind, completedAt, completedBy, releasedBy = "", releasedAt = "") => {
    const row = await addRow("Add step", `Step ${index}`);
    await fill(row.getByLabel("Step", { exact: true }), id);
    await fill(row.getByLabel("Step description", { exact: true }), description);
    await row.getByLabel("Step type", { exact: true }).selectOption(kind);
    await fill(row.getByLabel("Step completed at", { exact: true }), completedAt);
    await fill(row.getByLabel("Step completed by", { exact: true }), completedBy);
    if (releasedBy) await fill(row.getByLabel("Step released by", { exact: true }), releasedBy);
    if (releasedAt) await fill(row.getByLabel("Step released at", { exact: true }), releasedAt);
  };
  await addItpStep(1, "S1", "Check formwork", "surveillance", "2026-10-20T08:00:00+10:00", "Foreman");
  await addItpStep(2, "H1", "Pre-pour hold", "hold", "2026-10-20T05:00:00Z", "Foreman", "Engineer", "2026-10-20T10:00:00+10:00");
  await addItpStep(3, "S2", "Pour", "witness", "2026-10-20T11:00:00+10:00", "Foreman");
  await calculate();
  await form.locator("[data-construction-result]").waitFor();
  const itp = await sectionText("inspection-test-plan");
  assert.match(itp, /3 steps, 1 hold point\. Work after hold point H1 is blocked until it is completed and released\./, `blocked summary in: ${itp}`);
  assert.match(itp, /Hold point H1 is dated as released before it was completed\. The hold stays in force\./, `released-before-completed in: ${itp}`);
  assert.match(itp, /Step S2 is recorded as done while hold point H1 before it has not been released\./, `done-past-hold in: ${itp}`);
  assert.ok(!/released-before-completed|step-done-past|\{|undefined/.test(itp), "no raw issue kind or JSON in the inspection result");
  check("hold-blocks-later-work-and-times-compared-as-moments", { summary: "3 steps, 1 hold, blocked at H1", release: "10:00+10:00 is 00:00 UTC, before the 05:00 UTC completion", later: "S2 done past the hold" });
  await shot("03c-inspection-result.png", "the inspection test plan: blocked at hold H1, a release dated before the completion across time zones, and later work done past the hold, each in a sentence", form.locator('[data-construction-section="inspection-test-plan"]'));

  // 2d. As-built redlines: S-101 is at revision B with wall-1, wall-2 and door-1. R1 moves wall-1 (clean). R2 also moves wall-1
  //     (conflicts with R1). R3 marks up revision A (superseded). R4 changes wall-9, which is not in the drawing.
  const abDrawing = await addRow("Add as-built drawing", "As-built drawing 1");
  await fill(abDrawing.getByLabel("As-built drawing", { exact: true }), "S-101");
  await fill(abDrawing.getByLabel("As-built drawing revision", { exact: true }), "B");
  await fill(abDrawing.getByLabel("As-built drawing objects", { exact: true }), "wall-1, wall-2, door-1");
  const addRedline = async (index, id, revision, change, object, from, to) => {
    const row = await addRow("Add redline", `Redline ${index}`);
    await fill(row.getByLabel("Redline", { exact: true }), id);
    await fill(row.getByLabel("Redline drawing", { exact: true }), "S-101");
    await fill(row.getByLabel("Redline drawing revision", { exact: true }), revision);
    await row.getByLabel("Redline change", { exact: true }).selectOption(change);
    if (object) await fill(row.getByLabel("Redline object", { exact: true }), object);
    if (from) { await fill(row.getByLabel("Redline from x", { exact: true }), from[0]); await fill(row.getByLabel("Redline from y", { exact: true }), from[1]); }
    if (to) { await fill(row.getByLabel("Redline to x", { exact: true }), to[0]); await fill(row.getByLabel("Redline to y", { exact: true }), to[1]); }
    await fill(row.getByLabel("Redline captured by", { exact: true }), "Foreman");
    await fill(row.getByLabel("Redline captured at", { exact: true }), "2026-10-20T09:00:00+10:00");
  };
  await addRedline(1, "R1", "B", "move", "wall-1", ["0", "0"], ["1.5", "-2"]);
  await addRedline(2, "R2", "B", "move", "wall-1", ["0", "0"], ["9", "9"]);
  await addRedline(3, "R3", "A", "remove", "door-1", null, null);
  await addRedline(4, "R4", "B", "move", "wall-9", ["0", "0"], ["1", "1"]);
  await calculate();
  await form.locator("[data-construction-result]").waitFor();
  const ab = await sectionText("as-built-markup");
  assert.match(ab, /4 redlines, 2 linked to a current drawing and object\./, `as-built counts in: ${ab}`);
  assert.match(ab, /Redline R3 marks up drawing S-101 revision A, but the current revision is B\. It is not linked\./, `superseded in: ${ab}`);
  assert.match(ab, /Redline R4 changes object wall-9, which is not in that drawing\. It is not linked\./, `target missing in: ${ab}`);
  assert.match(ab, /Redlines R1, R2 all change object wall-1\. They are reported, not merged\./, `conflict in: ${ab}`);
  assert.ok(!/superseded-revision|target-not-in-drawing|conflicting-redlines|\{|undefined/.test(ab), "no raw issue kind or JSON in the as-built result");
  check("redline-findings-in-words", { counts: "4 redlines, 2 linked", r3: "revision A against current B", r4: "wall-9 not in the drawing", conflict: "R1 and R2 both change wall-1, reported not merged" });
  await shot("03d-as-built-result.png", "as-built redlines: counts, a redline on a superseded revision, one naming an object that is not in the drawing, and two conflicting redlines, each in a sentence", form.locator('[data-construction-section="as-built-markup"]'));

  // 2e. Delivery receiving: PO-1 orders 100 lm of TIMBER-90 and 10 box of NAIL-60 (and, wrongly, 5 ea of TIMBER-90 again). D1 delivers
  //     60 lm timber with 5 rejected and the nails in "ea"; D2 delivers 45 lm timber. Timber is complete (105 - 5 = 100);
  //     the nails are in the wrong unit and are not counted, so 10 box are still outstanding.
  const po = await addRow("Add order", "Order 1");
  await fill(po.getByLabel("Order", { exact: true }), "PO-1");
  await fill(po.getByLabel("Order date", { exact: true }), "2026-10-10");
  const addOrderLine = async (index, item, unit, qty) => {
    const row = await addRow("Add order line", `Order line ${index}`);
    await fill(row.getByLabel("Order line order", { exact: true }), "PO-1");
    await fill(row.getByLabel("Order line item", { exact: true }), item);
    await fill(row.getByLabel("Order line unit", { exact: true }), unit);
    await fill(row.getByLabel("Order line ordered quantity", { exact: true }), qty);
  };
  await addOrderLine(1, "TIMBER-90", "lm", "100");
  await addOrderLine(2, "NAIL-60", "box", "10");
  await addOrderLine(3, "TIMBER-90", "ea", "5");
  const addDocket = async (index, no, on) => {
    const row = await addRow("Add docket", `Docket ${index}`);
    await fill(row.getByLabel("Docket", { exact: true }), no);
    await fill(row.getByLabel("Docket order", { exact: true }), "PO-1");
    await fill(row.getByLabel("Docket delivered date", { exact: true }), on);
    await fill(row.getByLabel("Docket received by", { exact: true }), "Storeman");
  };
  await addDocket(1, "D1", "2026-10-12");
  await addDocket(2, "D2", "2026-10-14");
  const addDocketLine = async (index, docket, item, unit, delivered, rejected) => {
    const row = await addRow("Add docket line", `Docket line ${index}`);
    await fill(row.getByLabel("Docket line docket", { exact: true }), docket);
    await fill(row.getByLabel("Docket line item", { exact: true }), item);
    await fill(row.getByLabel("Docket line unit", { exact: true }), unit);
    await fill(row.getByLabel("Docket line delivered quantity", { exact: true }), delivered);
    await fill(row.getByLabel("Docket line rejected quantity", { exact: true }), rejected);
  };
  await addDocketLine(1, "D1", "TIMBER-90", "lm", "60", "5");
  await addDocketLine(2, "D1", "NAIL-60", "ea", "10", "0");
  await addDocketLine(3, "D2", "TIMBER-90", "lm", "45", "0");
  await calculate();
  await form.locator("[data-construction-result]").waitFor();
  const dv = await sectionText("delivery-receiving");
  assert.match(dv, /TIMBER-90 lm 100 105 5 100 0 Complete/, `timber row in: ${dv}`);
  assert.match(dv, /NAIL-60 box 10 0 0 0 10 Short/, `nail row in: ${dv}`);
  assert.match(dv, /Order PO-1 lists item TIMBER-90 in lm and again in ea\. The second line is not added, because the units cannot be summed\./, `unit conflict in: ${dv}`);
  assert.match(dv, /Docket D1 lists item NAIL-60 in ea but the order has it in box\. It is not counted and not converted\./, `docket unit in: ${dv}`);
  assert.ok(!/order-line-unit-conflict|unit-differs-from-order|\{|undefined|NaN/.test(dv), "no raw issue kind or JSON in the delivery result");
  check("delivery-units-never-mixed-or-converted", { timber: "ordered 100 lm, 105 delivered, 5 rejected, 100 accepted: complete", nails: "docket in ea against an order in box: not counted, 10 box outstanding", orderedTwice: "TIMBER-90 ordered again in ea is reported, not added" });
  await shot("03e-delivery-result.png", "delivery receiving: timber complete after rejections, the nails not counted because the docket is in another unit, and an item ordered in two units reported, each in a sentence", form.locator('[data-construction-section="delivery-receiving"]'));

  // 2f. Crew timesheets: Sam 8 + 20 = 28 hours on 2026-10-20, both on FRAME (over 24 hours, and FRAME twice that day); Alex 7.25 on FRAME and
  //     1.5 on PAINT. FRAME has 40 m2 installed (35.25 hours, 1.135 per hour); PAINT has no installed quantity (Unknown, not zero); an
  //     installed quantity is also given for GHOST, which nobody worked on.
  const addTimesheetEntry = async (index, id, worker, date, code, hours) => {
    const row = await addRow("Add timesheet entry", `Timesheet entry ${index}`);
    await fill(row.getByLabel("Timesheet entry", { exact: true }), id);
    await fill(row.getByLabel("Timesheet worker", { exact: true }), worker);
    await fill(row.getByLabel("Timesheet date", { exact: true }), date);
    await fill(row.getByLabel("Timesheet cost code", { exact: true }), code);
    await fill(row.getByLabel("Timesheet hours", { exact: true }), hours);
  };
  await addTimesheetEntry(1, "E1", "Sam", "2026-10-20", "FRAME", "8");
  await addTimesheetEntry(2, "E2", "Alex", "2026-10-20", "FRAME", "7.25");
  await addTimesheetEntry(3, "E3", "Sam", "2026-10-20", "FRAME", "20");
  await addTimesheetEntry(4, "E4", "Alex", "2026-10-21", "PAINT", "1.5");
  const addOutput = async (index, code, unit, qty) => {
    const row = await addRow("Add output", `Output ${index}`);
    await fill(row.getByLabel("Output cost code", { exact: true }), code);
    await fill(row.getByLabel("Output unit", { exact: true }), unit);
    if (qty) await fill(row.getByLabel("Output installed quantity (optional)", { exact: true }), qty);
  };
  await addOutput(1, "FRAME", "m2", "40");
  await addOutput(2, "GHOST", "m2", "5");
  await calculate();
  await form.locator("[data-construction-result]").waitFor();
  const ts = await sectionText("crew-timesheets");
  assert.match(ts, /36\.75 hours in total\./, `total hours in: ${ts}`);
  assert.match(ts, /FRAME 35\.25 m2 40 1\.135/, `FRAME row in: ${ts}`);
  assert.match(ts, /PAINT 1\.5 Unknown Unknown Unknown/, `PAINT row (no installed quantity is Unknown) in: ${ts}`);
  assert.match(ts, /Sam has 28 hours recorded on 2026-10-20, more than the 24 hours in a day\./, `over 24 hours in: ${ts}`);
  assert.match(ts, /Sam has more than one entry for cost code FRAME on 2026-10-20\./, `repeat in: ${ts}`);
  assert.match(ts, /An installed quantity is given for cost code GHOST, but no timesheet entry uses that cost code\./, `ghost in: ${ts}`);
  assert.ok(!/worker-over-24|same-worker-day|output-for-unknown|\{|undefined|NaN/.test(ts), "no raw issue kind or JSON in the timesheet result");
  check("hours-exact-productivity-unknown-not-zero", { frame: "35.25 hours, 40 m2, 1.135 per hour", paint: "1.5 hours, installed and per hour Unknown", issues: "Sam 28 hours in a day; FRAME entered twice; GHOST has no hours" });
  await shot("03f-timesheet-result.png", "crew timesheets: exact hours, productivity only where a quantity was entered, a worker over 24 hours, a repeated entry and an output for an unused cost code", form.locator('[data-construction-section="crew-timesheets"]'));

  // 2g. Permits and observations, as of 2026-10-22: hot work permit P1 covers 2026-10-20 to 2026-10-22 but "extinguisher" is not acknowledged.
  //     W1 (2026-10-21) needs hot work, so it relies on that permit; W2 (2026-10-25) is outside the permit. O1 is low and 10 days overdue,
  //     O2 is high and open, O3 is closed with an evidence fingerprint.
  await fill(form.getByLabel("Site safety as-of date", { exact: true }), "2026-10-22");
  const permitRow = await addRow("Add permit", "Permit 1");
  await fill(permitRow.getByLabel("Permit", { exact: true }), "P1");
  await fill(permitRow.getByLabel("Permit type", { exact: true }), "hot work");
  await fill(permitRow.getByLabel("Permit holder", { exact: true }), "Welder");
  await fill(permitRow.getByLabel("Permit issued by", { exact: true }), "Supervisor");
  await fill(permitRow.getByLabel("Permit valid from", { exact: true }), "2026-10-20");
  await fill(permitRow.getByLabel("Permit valid to", { exact: true }), "2026-10-22");
  await fill(permitRow.getByLabel("Permit conditions", { exact: true }), "fire watch; extinguisher");
  await fill(permitRow.getByLabel("Permit conditions acknowledged", { exact: true }), "fire watch");
  const addSafetyWork = async (index, id, description, date) => {
    const row = await addRow("Add work", `Work ${index}`);
    await fill(row.getByLabel("Work", { exact: true }), id);
    await fill(row.getByLabel("Work description", { exact: true }), description);
    await fill(row.getByLabel("Work date", { exact: true }), date);
    await fill(row.getByLabel("Work permit types needed", { exact: true }), "hot work");
  };
  await addSafetyWork(1, "W1", "Weld brackets", "2026-10-21");
  await addSafetyWork(2, "W2", "Weld handrails", "2026-10-25");
  const addObservation = async (index, id, raised, severity, description, due, closed) => {
    const row = await addRow("Add observation", `Observation ${index}`);
    await fill(row.getByLabel("Observation", { exact: true }), id);
    await fill(row.getByLabel("Observation raised date", { exact: true }), raised);
    await fill(row.getByLabel("Observation raised by", { exact: true }), "Inspector");
    await row.getByLabel("Observation severity", { exact: true }).selectOption(severity);
    await fill(row.getByLabel("Observation description", { exact: true }), description);
    if (due) await fill(row.getByLabel("Observation corrective action due date (optional)", { exact: true }), due);
    if (closed) {
      await fill(row.getByLabel("Observation closed date", { exact: true }), "2026-10-19");
      await fill(row.getByLabel("Observation closed by", { exact: true }), "Foreman");
      await fill(row.getByLabel("Observation closing evidence fingerprint (SHA-256)", { exact: true }), "c".repeat(64));
    }
  };
  await addObservation(1, "O1", "2026-10-18", "low", "Loose cable", "2026-10-12", false);
  await addObservation(2, "O2", "2026-10-18", "high", "Unguarded edge", "", false);
  await addObservation(3, "O3", "2026-10-18", "low", "Spill", "", true);
  await calculate();
  await form.locator("[data-construction-result]").waitFor();
  const sf = await sectionText("site-safety");
  assert.match(sf, /As of 2026-10-22: 1 permit, 2 open and 1 closed observations\./, `counts in: ${sf}`);
  assert.match(sf, /Permit P1: the condition "extinguisher" has not been acknowledged\./, `condition in: ${sf}`);
  assert.match(sf, /Work W1 needs a hot work permit\. P1 covers its date, but not every condition on it has been acknowledged, so the work cannot rely on it yet\./, `reliance in: ${sf}`);
  assert.match(sf, /Work W2 needs a hot work permit, but none of that type covers its date\./, `uncovered in: ${sf}`);
  assert.match(sf, /Observation O1 \(low severity\) had its corrective action due on 2026-10-12 and is still open, 10 days overdue\./, `overdue in: ${sf}`);
  assert.match(sf, /Observation O2 is high severity and still open\./, `high in: ${sf}`);
  assert.ok(!/work-relies|permit-condition|open-high|\{|undefined/.test(sf), "no raw issue kind or JSON in the safety result");
  check("permit-reliance-and-open-observations-in-words", { permit: "P1 covers 2026-10-20 to 22 but extinguisher is not acknowledged", w1: "relies on P1, cannot yet", w2: "no permit covers 2026-10-25", observations: "O1 10 days overdue, O2 high and open, O3 closed with evidence" });
  await shot("03g-safety-result.png", "permits and observations: a permit with an unacknowledged condition that work cannot yet rely on, work outside any permit, an overdue and a high-severity open observation, each in a sentence", form.locator('[data-construction-section="site-safety"]'));

  // 2h. Progress claims: PIPE 100 m at 12.50 and CONC 10.5 m3 at 300.10. Claim 1 (to 2026-09-30): PIPE 40, CONC 5 = 500.00 + 1500.50.
  //     Claim 2 (to 2026-10-31): PIPE 70, CONC not restated (carried at 5, flagged): this claim 375.00. Claim 3 (to 2026-11-30): PIPE 110, over
  //     the contract quantity of 100: shown and reported, not capped.
  const addClaimItem = async (index, code, unit, qty, rate) => {
    const row = await addRow("Add contract item", `Contract item ${index}`);
    await fill(row.getByLabel("Contract item", { exact: true }), code);
    await fill(row.getByLabel("Contract item unit", { exact: true }), unit);
    await fill(row.getByLabel("Contract item contract quantity", { exact: true }), qty);
    await fill(row.getByLabel("Contract item rate", { exact: true }), rate);
  };
  await addClaimItem(1, "PIPE", "m", "100", "12.50");
  await addClaimItem(2, "CONC", "m3", "10.5", "300.10");
  const addClaim = async (index, number, end) => {
    const row = await addRow("Add claim", `Claim ${index}`);
    await fill(row.getByLabel("Claim number", { exact: true }), number);
    await fill(row.getByLabel("Claim period end", { exact: true }), end);
  };
  await addClaim(1, "1", "2026-09-30");
  await addClaim(2, "2", "2026-10-31");
  await addClaim(3, "3", "2026-11-30");
  const addClaimLine = async (index, claimNumber, item, qty) => {
    const row = await addRow("Add claim line", `Claim line ${index}`);
    await fill(row.getByLabel("Claim line claim", { exact: true }), claimNumber);
    await fill(row.getByLabel("Claim line item", { exact: true }), item);
    await fill(row.getByLabel("Claim line cumulative quantity", { exact: true }), qty);
  };
  await addClaimLine(1, "1", "PIPE", "40");
  await addClaimLine(2, "1", "CONC", "5");
  await addClaimLine(3, "2", "PIPE", "70");
  await addClaimLine(4, "3", "PIPE", "110");
  await calculate();
  await form.locator("[data-construction-result]").waitFor();
  const pc = await sectionText("progress-claims");
  assert.match(pc, /Claim 1, to 2026-09-30: this claim 2000\.50, cumulative 2000\.50/, `claim 1 in: ${pc}`);
  assert.match(pc, /Claim 2, to 2026-10-31: this claim 375\.00, cumulative 2375\.50/, `claim 2 in: ${pc}`);
  assert.match(pc, /Claim 3, to 2026-11-30: this claim 500\.00, cumulative 2875\.50/, `claim 3 in: ${pc}`);
  assert.match(pc, /PIPE m 110 40 110% 1375\.00 500\.00/, `over-contract row shown, not capped, in: ${pc}`);
  assert.match(pc, /Claim 2 does not restate item CONC\. It is carried at the previous claim's figure, not treated as zero\./, `not restated in: ${pc}`);
  assert.match(pc, /Claim 3 states more complete for item PIPE than the contract quantity\. It is shown, not capped\./, `over contract in: ${pc}`);
  assert.ok(!/item-not-restated|claimed-more|\{|undefined|NaN/.test(pc), "no raw issue kind or JSON in the claims result");
  check("claims-exact-cents-and-carried-not-zero", { claim1: "2000.50 = 500.00 + 1500.50", claim2: "375.00, CONC carried at 5 and flagged", claim3: "PIPE 110 of 100 shown as 110% and reported, not capped" });
  await shot("03h-claims-result.png", "progress claims: exact amounts, an item not restated and carried rather than zeroed, and an over-claim shown and reported, each in a sentence", form.locator('[data-construction-section="progress-claims"]'));

  // 2i. Temporary works and lifts. TW-1 has no checker; TW-2 was approved on 2026-10-25, after it was first used (2026-10-20). Crane C1 chart:
  //     10 m 8000 kg, 20 m 4000 kg, 30 m 2000 kg. L1 at 18 m, hook load 3500 kg, reads the 20 m figure: 87.5 percent, within. L2 at 25 m reads the
  //     30 m figure (2000 kg, never interpolated, so the lower): hook load 2050 kg is over. L3 at 35 m is beyond the chart. Crane C2 holds 1000.4 kg
  //     at 20 m and L4 lifts exactly 1000.1 + 0.2 + 0.1 kg: exactly at capacity, which floating point would call over.
  const addTwItem = async (index, id, checkedBy, approvedOn) => {
    const row = await addRow("Add temporary works item", `Temporary works item ${index}`);
    await fill(row.getByLabel("Temporary works item", { exact: true }), id);
    await fill(row.getByLabel("Temporary works description", { exact: true }), "Slab edge propping");
    await fill(row.getByLabel("Temporary works designed by", { exact: true }), "Designer");
    if (checkedBy) await fill(row.getByLabel("Temporary works checked by (optional)", { exact: true }), checkedBy);
    await fill(row.getByLabel("Temporary works approved by (optional)", { exact: true }), "Engineer");
    await fill(row.getByLabel("Temporary works approval date (optional)", { exact: true }), approvedOn);
    await fill(row.getByLabel("Temporary works first used on", { exact: true }), "2026-10-20");
  };
  await addTwItem(1, "TW-1", "", "2026-10-18");
  await addTwItem(2, "TW-2", "Checker", "2026-10-25");
  for (const [index, id] of [[1, "C1"], [2, "C2"]]) {
    const row = await addRow("Add crane", `Crane ${index}`);
    await fill(row.getByLabel("Crane", { exact: true }), id);
  }
  const addChartPoint = async (index, crane, radius, capacity) => {
    const row = await addRow("Add chart point", `Chart point ${index}`);
    await fill(row.getByLabel("Chart point crane", { exact: true }), crane);
    await fill(row.getByLabel("Chart point radius (m)", { exact: true }), radius);
    await fill(row.getByLabel("Chart point capacity (kg)", { exact: true }), capacity);
  };
  await addChartPoint(1, "C1", "10", "8000");
  await addChartPoint(2, "C1", "20", "4000");
  await addChartPoint(3, "C1", "30", "2000");
  await addChartPoint(4, "C2", "20", "1000.4");
  const addTwLift = async (index, id, crane, radius, load, rigging, hook) => {
    const row = await addRow("Add lift", `Lift ${index}`);
    await fill(row.getByLabel("Lift", { exact: true }), id);
    await fill(row.getByLabel("Lift crane", { exact: true }), crane);
    await fill(row.getByLabel("Lift radius (m)", { exact: true }), radius);
    await fill(row.getByLabel("Lift load (kg)", { exact: true }), load);
    await fill(row.getByLabel("Lift rigging mass (kg)", { exact: true }), rigging);
    await fill(row.getByLabel("Lift hook block mass (kg)", { exact: true }), hook);
  };
  await addTwLift(1, "L1", "C1", "18", "3000", "200", "300");
  await addTwLift(2, "L2", "C1", "25", "1800", "150", "100");
  await addTwLift(3, "L3", "C1", "35", "1000", "0", "0");
  await addTwLift(4, "L4", "C2", "20", "1000.1", "0.2", "0.1");
  await calculate();
  await form.locator("[data-construction-result]").waitFor();
  const tw = await sectionText("temporary-works-lifts");
  assert.match(tw, /L1 3500 4000 87\.5% Yes/, `L1 in: ${tw}`);
  assert.match(tw, /L2 2050 2000 102\.5% No/, `L2 over capacity in: ${tw}`);
  assert.match(tw, /L3 1000 Unknown Unknown Unknown/, `L3 beyond the chart in: ${tw}`);
  assert.match(tw, /L4 1000\.4 1000\.4 100% Yes/, `L4 exactly at capacity in: ${tw}`);
  assert.match(tw, /Temporary works item TW-1 has no checker, or the checker is the same person as the designer\./, `checker in: ${tw}`);
  assert.match(tw, /Temporary works item TW-2 was approved on 2026-10-25, after it was first relied on \(2026-10-20\)\./, `approval date in: ${tw}`);
  assert.match(tw, /Lift L2 has a hook load of 2050 kg, over the 2000 kg the chart gives\./, `over in: ${tw}`);
  assert.match(tw, /Lift L3 is at 35 m, beyond the last radius on the crane's load chart\. No capacity is assumed\./, `beyond in: ${tw}`);
  assert.ok(!/not-independently|approved-after|lift-over|radius-beyond|\{|undefined|NaN/.test(tw), "no raw issue kind or JSON in the temporary works result");
  check("lift-capacity-never-interpolated-and-exact-at-limit", { l1: "3500 of 4000 kg, 87.5 percent, within", l2: "25 m reads the 30 m figure 2000 kg: 2050 kg is over", l3: "35 m is beyond the chart: Unknown", l4: "1000.1 + 0.2 + 0.1 = 1000.4 kg is exactly at capacity: within", approvals: "TW-1 no checker; TW-2 approved after first use" });
  await shot("03i-temporary-works-result.png", "temporary works and lifts: an unchecked item, an approval after first use, a lift read at the lower chart figure and over, a radius beyond the chart, and a lift exactly at capacity", form.locator('[data-construction-section="temporary-works-lifts"]'));

  // 2j. Offline field package: the crew needs A-101 at revision B, A-102 at revision C and checklist CL-1 at revision A. The package holds A-101 at
  //     revision A (wrong revision), no A-102 (missing), CL-1 whose file no longer matches the fingerprint recorded at assembly, and an extra EXTRA-1.
  const fp = (c) => c.repeat(64);
  const addRequired = async (index, id, kind, revision) => {
    const row = await addRow("Add required item", `Required item ${index}`);
    await fill(row.getByLabel("Required item", { exact: true }), id);
    await row.getByLabel("Required item type", { exact: true }).selectOption(kind);
    await fill(row.getByLabel("Required item revision", { exact: true }), revision);
  };
  await addRequired(1, "A-101", "drawing", "B");
  await addRequired(2, "A-102", "drawing", "C");
  await addRequired(3, "CL-1", "checklist", "A");
  const addBundled = async (index, id, revision, hash, size) => {
    const row = await addRow("Add bundled item", `Bundled item ${index}`);
    await fill(row.getByLabel("Bundled item", { exact: true }), id);
    await fill(row.getByLabel("Bundled item revision", { exact: true }), revision);
    await fill(row.getByLabel("Bundled item size (bytes)", { exact: true }), size);
    await fill(row.getByLabel("Bundled item fingerprint (SHA-256)", { exact: true }), hash);
  };
  await addBundled(1, "A-101", "A", fp("a"), "1000");
  await addBundled(2, "CL-1", "A", fp("b"), "500");
  await addBundled(3, "EXTRA-1", "A", fp("c"), "200");
  const addAssemblyFingerprint = async (index, id, hash) => {
    const row = await addRow("Add assembly fingerprint", `Assembly fingerprint ${index}`);
    await fill(row.getByLabel("Assembly fingerprint item", { exact: true }), id);
    await fill(row.getByLabel("Assembly fingerprint (SHA-256)", { exact: true }), hash);
  };
  await addAssemblyFingerprint(1, "A-101", fp("a"));
  await addAssemblyFingerprint(2, "CL-1", fp("d"));
  await calculate();
  await form.locator("[data-construction-result]").waitFor();
  const op = await sectionText("offline-package");
  assert.match(op, /3 required, 3 bundled, 1700 bytes in total\. The package is not complete\./, `counts in: ${op}`);
  assert.match(op, /A-101 is in the package at revision A, but revision B is required\./, `wrong revision in: ${op}`);
  assert.match(op, /A-102 is required offline but is not in the package\./, `missing in: ${op}`);
  assert.match(op, /CL-1 in the package does not match the fingerprint recorded when the package was assembled, so the file has changed since\./, `hash in: ${op}`);
  assert.match(op, /EXTRA-1 is in the package but is not on the required list\./, `extra in: ${op}`);
  assert.ok(!/wrong-revision|missing-from-package|hash-mismatch|not-required|\{|undefined/.test(op), "no raw issue kind or JSON in the offline result");
  check("offline-package-gaps-in-words", { counts: "3 required, 3 bundled, 1700 bytes, not complete", wrongRevision: "A-101 at A, B required", missing: "A-102", changed: "CL-1 no longer matches its assembly fingerprint", extra: "EXTRA-1" });
  await shot("03j-offline-package-result.png", "offline field package: a wrong revision, a missing item, a file changed since assembly and an extra item, each in a sentence", form.locator('[data-construction-section="offline-package"]'));

  // 2k. Offline synchronisation: the server holds R1 at version 3 and R2 at version 1. Tablet-1 and Tablet-2 both change R1 from version 3 with
  //     different content (they disagree, neither applied). Tablet-3 edits R2 from version 0 with different content (conflict). Tablet-4 pushes R2
  //     from version 0 but its content already matches the server (stale, nothing lost). Tablet-5 pushes a record the server does not have.
  const addSyncServer = async (index, id, version, hash) => {
    const row = await addRow("Add server record", `Server record ${index}`);
    await fill(row.getByLabel("Server record", { exact: true }), id);
    await fill(row.getByLabel("Server record version", { exact: true }), version);
    await fill(row.getByLabel("Server record fingerprint (SHA-256)", { exact: true }), hash);
  };
  await addSyncServer(1, "R1", "3", "a".repeat(64));
  await addSyncServer(2, "R2", "1", "b".repeat(64));
  const addSyncPush = async (index, device, record, base, hash) => {
    const row = await addRow("Add push", `Push ${index}`);
    await fill(row.getByLabel("Push device", { exact: true }), device);
    await fill(row.getByLabel("Push record", { exact: true }), record);
    await fill(row.getByLabel("Push edited from version", { exact: true }), base);
    await fill(row.getByLabel("Push edit time", { exact: true }), "2026-10-20T09:00:00+10:00");
    await fill(row.getByLabel("Push fingerprint (SHA-256)", { exact: true }), hash);
  };
  await addSyncPush(1, "Tablet-1", "R1", "3", "c".repeat(64));
  await addSyncPush(2, "Tablet-2", "R1", "3", "d".repeat(64));
  await addSyncPush(3, "Tablet-3", "R2", "0", "e".repeat(64));
  await addSyncPush(4, "Tablet-4", "R2", "0", "b".repeat(64));
  await addSyncPush(5, "Tablet-5", "R9", "0", "f".repeat(64));
  await calculate();
  await form.locator("[data-construction-result]").waitFor();
  const sy = await sectionText("sync-conflicts");
  assert.match(sy, /3 pushes need a person to resolve them\. Both versions are kept\./, `summary in: ${sy}`);
  assert.match(sy, /Tablet-1 R1 Disagrees with another device: not applied/, `disagree row in: ${sy}`);
  assert.match(sy, /Tablet-3 R2 Conflict: edited from an old version/, `conflict row in: ${sy}`);
  assert.match(sy, /Tablet-4 R2 Stale, nothing lost/, `stale row in: ${sy}`);
  assert.match(sy, /Tablet-5 R9 Rejected: record not on the server/, `unknown row in: ${sy}`);
  assert.match(sy, /Tablet-1 and Tablet-2 each changed record R1 from the current version, with different content\. Neither is applied; a person must choose\./, `disagree sentence in: ${sy}`);
  assert.match(sy, /Tablet-3 edited record R2 from version 0, but the server has moved on to version 1 with different content\. Both versions are kept for a person to resolve\./, `conflict sentence in: ${sy}`);
  assert.ok(!/devices-disagree|conflict-stale|fast-forward|\{|undefined/.test(sy), "no raw issue kind or JSON in the sync result");
  check("sync-conflicts-never-merged-or-won", { summary: "3 pushes need a person", disagree: "Tablet-1 and Tablet-2 on R1", conflict: "Tablet-3 on R2 from version 0", stale: "Tablet-4 matches the server: nothing lost", unknown: "Tablet-5 on R9 rejected" });
  await shot("03k-sync-result.png", "offline synchronisation: two devices that disagree, an edit from an old version, a harmless stale push and an unknown record, never merged and no winner chosen", form.locator('[data-construction-section="sync-conflicts"]'));

  // 2l. Daily site reports: DSR-1 for SITE-A on 2026-10-20 has labour 3 x 7.1 h + 1 x 0.2 h (21.5 h, which floating point would give as
  //     21.499999999999996), plant 0.1 h + 0.2 h (0.3 h), a work record, no weather stated (Unknown, not zero), and a photo captured on 2026-10-19.
  //     DSR-2 is a second report for the same site and date with weather stated (2.5 h lost) and nothing else.
  const addDsrReport = async (index, id, conditions, lost) => {
    const row = await addRow("Add report", `Report ${index}`);
    await fill(row.getByLabel("Report", { exact: true }), id);
    await fill(row.getByLabel("Report site", { exact: true }), "SITE-A");
    await fill(row.getByLabel("Report date", { exact: true }), "2026-10-20");
    await fill(row.getByLabel("Report created at", { exact: true }), "2026-10-20T17:00:00+10:00");
    await fill(row.getByLabel("Report author", { exact: true }), "Foreman");
    await fill(row.getByLabel("Report author role", { exact: true }), "Site supervisor");
    if (conditions) await fill(row.getByLabel("Report weather conditions (optional)", { exact: true }), conditions);
    if (lost) await fill(row.getByLabel("Report weather hours lost (optional)", { exact: true }), lost);
  };
  await addDsrReport(1, "DSR-1", "", "");
  await addDsrReport(2, "DSR-2", "Rain", "2.5");
  const addDsrLabour = async (index, trade, workers, hours) => {
    const row = await addRow("Add labour line", `Labour line ${index}`);
    await fill(row.getByLabel("Labour line report", { exact: true }), "DSR-1");
    await fill(row.getByLabel("Labour line trade", { exact: true }), trade);
    await fill(row.getByLabel("Labour line workers", { exact: true }), workers);
    await fill(row.getByLabel("Labour line hours each", { exact: true }), hours);
  };
  await addDsrLabour(1, "Carpenter", "3", "7.1");
  await addDsrLabour(2, "Labourer", "1", "0.2");
  const addDsrPlant = async (index, item, hours) => {
    const row = await addRow("Add plant line", `Plant line ${index}`);
    await fill(row.getByLabel("Plant line report", { exact: true }), "DSR-1");
    await fill(row.getByLabel("Plant line item", { exact: true }), item);
    await fill(row.getByLabel("Plant line hours", { exact: true }), hours);
  };
  await addDsrPlant(1, "Excavator", "0.1");
  await addDsrPlant(2, "Roller", "0.2");
  const dsrWork = await addRow("Add work record", "Work record 1");
  await fill(dsrWork.getByLabel("Work record report", { exact: true }), "DSR-1");
  await fill(dsrWork.getByLabel("Work record description", { exact: true }), "Frame level 1 walls");
  const dsrPhoto = await addRow("Add attachment", "Attachment 1");
  await fill(dsrPhoto.getByLabel("Attachment report", { exact: true }), "DSR-1");
  await fill(dsrPhoto.getByLabel("Attachment", { exact: true }), "P1");
  await fill(dsrPhoto.getByLabel("Attachment file name", { exact: true }), "P1.jpg");
  await fill(dsrPhoto.getByLabel("Attachment author", { exact: true }), "Foreman");
  await fill(dsrPhoto.getByLabel("Attachment captured at", { exact: true }), "2026-10-19T09:30:00+10:00");
  await fill(dsrPhoto.getByLabel("Attachment fingerprint (SHA-256)", { exact: true }), "a".repeat(64));
  await calculate();
  await form.locator("[data-construction-result]").waitFor();
  const dr = await sectionText("daily-site-reports");
  assert.match(dr, /DSR-1 SITE-A 2026-10-20 Foreman 21\.5 0\.3 Unknown 1/, `DSR-1 row (exact hours, weather Unknown) in: ${dr}`);
  assert.match(dr, /DSR-2 SITE-A 2026-10-20 Foreman 0 0 2\.5 0/, `DSR-2 row in: ${dr}`);
  assert.match(dr, /Site SITE-A has more than one report for 2026-10-20 \(DSR-1, DSR-2\)\./, `duplicate site date in: ${dr}`);
  assert.match(dr, /Report DSR-1: attachment P1 was captured at 2026-10-19T09:30:00\+10:00, which is not on the report's date\./, `attachment date in: ${dr}`);
  assert.match(dr, /Report DSR-2 has no labour, plant or work records\./, `empty report in: ${dr}`);
  assert.ok(!/duplicate-site-date|attachment-captured|report-without|\{|undefined|NaN/.test(dr), "no raw issue kind or JSON in the daily report result");
  check("daily-report-hours-exact-weather-unknown-not-zero", { dsr1: "21.5 labour hours, 0.3 plant hours, weather Unknown", dsr2: "weather 2.5 hours lost, empty", issues: "same site and date twice; photo from the day before; empty report" });
  await shot("03l-daily-reports-result.png", "daily site reports: exact hours, weather Unknown unless stated, two reports for one site and date, a photo from another day and an empty report, each in a sentence", form.locator('[data-construction-section="daily-site-reports"]'));

  // 2m. Punch list, as of 2026-10-22: T1 is open, assigned and 10 days overdue; T2 is in progress with no one assigned; T3 is closed with who, when and a
  //     piece of evidence. A fourth task set to closed with no closure details is refused in a sentence, then removed.
  await fill(form.getByLabel("Punch list as-of date", { exact: true }), "2026-10-22");
  const addPunchTask = async (index, id, title, area, assignee, due, status) => {
    const row = await addRow("Add task", `Task ${index}`);
    await fill(row.getByLabel("Task", { exact: true }), id);
    await fill(row.getByLabel("Task title", { exact: true }), title);
    await fill(row.getByLabel("Task area", { exact: true }), area);
    if (assignee) await fill(row.getByLabel("Task assigned to (optional)", { exact: true }), assignee);
    if (due) await fill(row.getByLabel("Task due date (optional)", { exact: true }), due);
    await row.getByLabel("Task status", { exact: true }).selectOption(status);
    return row;
  };
  await addPunchTask(1, "T1", "Patch plaster", "Level 1", "Sam", "2026-10-12", "open");
  await addPunchTask(2, "T2", "Touch up paint", "Level 2", "", "", "in-progress");
  const closedTask = await addPunchTask(3, "T3", "Fix door", "Level 1", "Sam", "", "closed");
  await fill(closedTask.getByLabel("Task closed by", { exact: true }), "Foreman");
  await fill(closedTask.getByLabel("Task closed at", { exact: true }), "2026-10-20T15:00:00+10:00");
  const proof = await addRow("Add evidence", "Evidence 1");
  await fill(proof.getByLabel("Evidence task", { exact: true }), "T3");
  await fill(proof.getByLabel("Evidence", { exact: true }), "P1");
  await fill(proof.getByLabel("Evidence author", { exact: true }), "Foreman");
  await fill(proof.getByLabel("Evidence captured at", { exact: true }), "2026-10-20T14:50:00+10:00");
  await fill(proof.getByLabel("Evidence fingerprint (SHA-256)", { exact: true }), "a".repeat(64));
  await calculate();
  await form.locator("[data-construction-result]").waitFor();
  const pl = await sectionText("punch-list");
  assert.match(pl, /As of 2026-10-22: 1 open, 1 in progress, 1 closed\./, `counts in: ${pl}`);
  assert.match(pl, /Task T1 was due on 2026-10-12 and is still open, 10 days overdue\./, `overdue in: ${pl}`);
  assert.match(pl, /Task T2 is still open and has no one assigned\./, `unassigned in: ${pl}`);
  assert.ok(!/unassigned-open-task|overdue \(|\{|undefined|NaN/.test(pl), "no raw issue kind or JSON in the punch list result");
  check("punch-list-overdue-unassigned-and-closed-with-evidence", { counts: "1 open, 1 in progress, 1 closed", t1: "10 days overdue", t2: "no one assigned", t3: "closed by Foreman with one piece of evidence" });
  await shot("03m-punch-list-result.png", "the punch list: counts, an overdue task and an unassigned task, each in a sentence", form.locator('[data-construction-section="punch-list"]'));
  const unfinished = await addPunchTask(4, "T4", "Seal window", "Level 3", "Sam", "", "closed");
  await calculate();
  const punchError = form.locator("[data-construction-error]");
  await punchError.waitFor();
  assert.equal((await punchError.innerText()).trim(), "Task 4: a closed task needs who closed it and when.");
  check("closing-without-details-refused-in-plain-words", { message: "Task 4: a closed task needs who closed it and when." });
  await press(unfinished.getByRole("button", { name: "Remove task 4", exact: true }));
  await calculate();
  await form.locator("[data-construction-result]").waitFor();

  // 3. Editing any input removes the result at once.
  await fill(rfi1.getByLabel("RFI subject", { exact: true }), "Slab edge detail 2");
  assert.equal(await form.locator("[data-construction-result]").count(), 0, "the result must disappear when an input changes");
  check("result-disappears-on-edit", {});
  await fill(rfi1.getByLabel("RFI subject", { exact: true }), "Slab edge detail");

  // 4. A half-filled RFI row is refused with one plain sentence naming the row and the field.
  const rfi3 = await addRow("Add RFI", "RFI 3");
  await fill(rfi3.getByLabel("RFI", { exact: true }), "RFI-3");
  await calculate();
  const error = form.locator("[data-construction-error]");
  await error.waitFor();
  const message = (await error.innerText()).trim();
  assert.equal(message, "RFI 3 subject: enter the identifier.");
  assert.equal(await form.locator("[data-construction-result]").count(), 0, "no result is shown beside an error");
  check("half-filled-row-refused-in-plain-words", { message });
  await shot("04-plain-error.png", "a half-filled RFI refused with a plain sentence, no result beside it", error, "center");

  // 5. A date that is not a real calendar date is refused in words.
  await press(rfi3.getByRole("button", { name: "Remove RFI 3", exact: true }));
  await fill(form.getByLabel("RFI as-of date", { exact: true }), "2026-02-30");
  await calculate();
  await error.waitFor();
  assert.equal((await error.innerText()).trim(), "RFI register as-of date: that is not a real calendar date.");
  check("impossible-date-refused-in-words", { message: "RFI register as-of date: that is not a real calendar date." });
  await fill(form.getByLabel("RFI as-of date", { exact: true }), "2026-10-20");

  // 6. The draft survives a reload.
  await page.waitForTimeout(600);
  await page.reload();
  await settle();
  await openWorksheet();
  assert.equal(await form.getByLabel("RFI as-of date", { exact: true }).inputValue(), "2026-10-20");
  assert.equal(await section("Current drawing 1").getByLabel("Current drawing revision", { exact: true }).inputValue(), "C");
  assert.equal(await section("RFI 1").getByLabel("RFI drawing revision", { exact: true }).inputValue(), "B");
  assert.equal(await section("RFI 2").getByLabel("RFI status", { exact: true }).inputValue(), "answered");
  assert.equal(await section("RFI 2").getByLabel("RFI response", { exact: true }).inputValue(), "See detail 4");
  assert.equal(await section("Submittal 1").getByLabel("Submittal review route", { exact: true }).inputValue(), "Architect, Engineer");
  assert.equal(await section("Submission 2").getByLabel("Submission revision", { exact: true }).inputValue(), "1");
  assert.equal(await section("Review 1").getByLabel("Review outcome", { exact: true }).inputValue(), "revise-and-resubmit");
  assert.equal(await form.getByLabel("People who may release a hold", { exact: true }).inputValue(), "Engineer");
  assert.equal(await section("Step 2").getByLabel("Step released at", { exact: true }).inputValue(), "2026-10-20T10:00:00+10:00");
  assert.equal(await section("Step 3").getByLabel("Step type", { exact: true }).inputValue(), "witness");
  assert.equal(await section("As-built drawing 1").getByLabel("As-built drawing objects", { exact: true }).inputValue(), "wall-1, wall-2, door-1");
  assert.equal(await section("Redline 1").getByLabel("Redline to y", { exact: true }).inputValue(), "-2");
  assert.equal(await section("Redline 3").getByLabel("Redline change", { exact: true }).inputValue(), "remove");
  assert.equal(await section("Order line 3").getByLabel("Order line unit", { exact: true }).inputValue(), "ea");
  assert.equal(await section("Docket 2").getByLabel("Docket delivered date", { exact: true }).inputValue(), "2026-10-14");
  assert.equal(await section("Docket line 1").getByLabel("Docket line rejected quantity", { exact: true }).inputValue(), "5");
  assert.equal(await section("Timesheet entry 2").getByLabel("Timesheet hours", { exact: true }).inputValue(), "7.25");
  assert.equal(await section("Output 2").getByLabel("Output cost code", { exact: true }).inputValue(), "GHOST");
  assert.equal(await section("Output 2").getByLabel("Output installed quantity (optional)", { exact: true }).inputValue(), "5");
  assert.equal(await section("Permit 1").getByLabel("Permit conditions acknowledged", { exact: true }).inputValue(), "fire watch");
  assert.equal(await section("Work 2").getByLabel("Work date", { exact: true }).inputValue(), "2026-10-25");
  assert.equal(await section("Observation 2").getByLabel("Observation severity", { exact: true }).inputValue(), "high");
  assert.equal(await section("Contract item 2").getByLabel("Contract item rate", { exact: true }).inputValue(), "300.10");
  assert.equal(await section("Claim 3").getByLabel("Claim period end", { exact: true }).inputValue(), "2026-11-30");
  assert.equal(await section("Claim line 4").getByLabel("Claim line cumulative quantity", { exact: true }).inputValue(), "110");
  assert.equal(await section("Temporary works item 2").getByLabel("Temporary works approval date (optional)", { exact: true }).inputValue(), "2026-10-25");
  assert.equal(await section("Chart point 4").getByLabel("Chart point capacity (kg)", { exact: true }).inputValue(), "1000.4");
  assert.equal(await section("Lift 4").getByLabel("Lift load (kg)", { exact: true }).inputValue(), "1000.1");
  assert.equal(await section("Required item 3").getByLabel("Required item type", { exact: true }).inputValue(), "checklist");
  assert.equal(await section("Bundled item 2").getByLabel("Bundled item size (bytes)", { exact: true }).inputValue(), "500");
  assert.equal(await section("Assembly fingerprint 2").getByLabel("Assembly fingerprint (SHA-256)", { exact: true }).inputValue(), "d".repeat(64));
  assert.equal(await section("Server record 2").getByLabel("Server record version", { exact: true }).inputValue(), "1");
  assert.equal(await section("Push 3").getByLabel("Push edited from version", { exact: true }).inputValue(), "0");
  assert.equal(await section("Push 5").getByLabel("Push record", { exact: true }).inputValue(), "R9");
  assert.equal(await section("Labour line 1").getByLabel("Labour line hours each", { exact: true }).inputValue(), "7.1");
  assert.equal(await section("Report 2").getByLabel("Report weather hours lost (optional)", { exact: true }).inputValue(), "2.5");
  assert.equal(await section("Attachment 1").getByLabel("Attachment captured at", { exact: true }).inputValue(), "2026-10-19T09:30:00+10:00");
  assert.equal(await section("Task 1").getByLabel("Task due date (optional)", { exact: true }).inputValue(), "2026-10-12");
  assert.equal(await section("Task 3").getByLabel("Task status", { exact: true }).inputValue(), "closed");
  assert.equal(await section("Evidence 1").getByLabel("Evidence task", { exact: true }).inputValue(), "T3");
  check("draft-survives-reload", { restored: "as-of dates, current drawing, both RFIs with their status and response, the submittal with its route, submissions and reviews, the inspection plan with its releasers and steps, the as-built drawing and redlines, the orders, order lines, dockets and docket lines, the timesheet entries and outputs, the permit, work and observations, the contract items, claims and claim lines, the temporary works items, cranes, chart points and lifts, the offline package lists, the server records and pushes, the daily reports with their labour, plant, work and attachments, the punch list tasks and evidence" });
  await shot("05-after-reload.png", "the same worksheet after a reload", form);
  await context.close();
}

for (const spec of RUNS) await runOne(spec);
evidence.finishedAt = new Date().toISOString();
assert.equal(evidence.browserErrors.length, 0, `browser errors: ${evidence.browserErrors.join(" | ")}`);
evidence.result = "PASS";
writeFileSync(join(browserDir, "construction-worksheet.json"), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ result: evidence.result, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
