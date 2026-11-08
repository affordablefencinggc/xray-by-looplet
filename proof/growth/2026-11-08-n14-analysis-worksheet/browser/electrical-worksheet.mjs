// Electrical worksheet acceptance (N-02, N-03, N-07 draft screen): the worksheet opens under
// Estimate > Industry worksheets, takes voltage drop runs, circuit loads and a board with its ways,
// and reports draft arithmetic. The fail-closed behaviour is what this journey proves: a drop over
// the entered limit says No, an unsupplied diversity factor makes demand read "Unknown" rather than
// zero, a way used twice is reported in words, a half-filled row is refused with a plain message, and
// a result disappears the moment an input changes. The draft survives a reload.
// Real pointer events (Playwright locator clicks) in installed Chrome with an isolated on-disk
// profile, at desktop 1280x800 and tablet 834x1112.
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
  schema: "xray.electrical.worksheet/v1", baseUrl, startedAt: new Date().toISOString(), host: hostname(), node: process.version,
  source: {
    commit: git(["rev-parse", "HEAD"]),
    srcChanges: git(["status", "--porcelain", "--", "src/studio/industries/electrical", "src/studio/industries/draftStorage.ts", "src/studio/industries/IndustryDraftWorkbench.tsx"]),
  },
  input: "Playwright locator clicks, which dispatch trusted mouse events at the control's position; no touch or tap events; an isolated on-disk persistent profile in installed Chrome.",
  runs: [], browserErrors: [],
};
const pngInfo = (b) => { assert.ok(b.length > 24 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG"); return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) }; };

async function runOne(spec) {
  const runDir = join(packageDir, "runs", spec.name);
  mkdirSync(runDir, { recursive: true });
  const profile = mkdtempSync(join(tmpdir(), "xray-electrical-profile-"));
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
    await workbench.getByLabel("Industry worksheet", { exact: true }).selectOption("electrical");
    form = workbench.locator("form[data-electrical-worksheet]");
    await form.waitFor();
    return workbench;
  };
  const calculate = async () => { await press(form.getByRole("button", { name: "Calculate electrical draft", exact: true })); };
  const sectionText = async (name) => (await form.locator(`[data-electrical-section="${name}"]`).innerText()).replace(/\s+/g, " ");

  await page.goto(baseUrl);
  await settle();
  const workbench = await openWorksheet();
  check("worksheet-opens", { worksheet: "electrical", summary: (await workbench.locator("> summary").innerText()).replace(/\s+/g, " ") });
  assert.equal(await form.locator("[data-electrical-result]").count(), 0, "no result before anything is calculated");
  check("no-result-before-calculating", {});
  await shot("01-empty-worksheet.png", "the electrical worksheet as it opens: nothing entered, no result", form);

  // 1. Voltage drop: 4 mV/A.m x 20 A x 50 m = 4 V on 230 V, inside a 5 percent limit.
  const run1 = section("Run 1");
  await fill(run1.getByLabel("Circuit", { exact: true }), "C1");
  const operand = async (scope, label, value, ref = "QA synthetic cable table") => {
    await fill(scope.getByLabel(label, { exact: true }), value);
    await fill(scope.getByLabel(`${label} source reference`, { exact: true }), ref);
  };
  await operand(run1, "Nominal voltage (V)", "230");
  await operand(run1, "Load current (A)", "20");
  await operand(run1, "Route length (m)", "50");
  await operand(run1, "Cable drop (mV per amp per metre)", "4");
  await operand(run1, "Allowed drop (% of nominal)", "5", "QA synthetic design brief");
  // 2. A second run, long enough to fail its limit: 4 mV/A.m x 20 A x 500 m = 40 V = 17.39 percent.
  const run2 = await addRow("Add voltage drop run", "Run 2");
  await fill(run2.getByLabel("Circuit", { exact: true }), "C2");
  await operand(run2, "Nominal voltage (V)", "230");
  await operand(run2, "Load current (A)", "20");
  await operand(run2, "Route length (m)", "500");
  await operand(run2, "Cable drop (mV per amp per metre)", "4");
  await operand(run2, "Allowed drop (% of nominal)", "5", "QA synthetic design brief");

  // 3. Load schedule: C1 has a diversity factor, C2 does not, so board demand must read Unknown.
  const load1 = await addRow("Add circuit load", "Circuit load 1");
  await fill(load1.getByLabel("Circuit", { exact: true }), "C1");
  await fill(load1.getByLabel("Board", { exact: true }), "DB-1");
  await operand(load1, "Connected load (kW)", "10", "QA synthetic load schedule");
  await operand(load1, "Diversity factor (0 to 1, optional)", "0.5", "QA synthetic design basis");
  const load2 = await addRow("Add circuit load", "Circuit load 2");
  await fill(load2.getByLabel("Circuit", { exact: true }), "C2");
  await fill(load2.getByLabel("Board", { exact: true }), "DB-1");
  await operand(load2, "Connected load (kW)", "4", "QA synthetic load schedule");

  // 4. A board with 6 ways and two circuits placed on the same way.
  const board = await addRow("Add board", "Board 1");
  await fill(board.getByLabel("Board", { exact: true }), "DB-1");
  await fill(board.getByLabel("Total ways", { exact: true }), "6");
  await fill(board.getByLabel("Source reference for the number of ways", { exact: true }), "QA synthetic board schedule");
  const way1 = await addRow("Add circuit way", "Circuit way 1");
  await fill(way1.getByLabel("Board", { exact: true }), "DB-1");
  await fill(way1.getByLabel("Circuit", { exact: true }), "C1");
  await fill(way1.getByLabel("Way number", { exact: true }), "1");
  const way2 = await addRow("Add circuit way", "Circuit way 2");
  await fill(way2.getByLabel("Board", { exact: true }), "DB-1");
  await fill(way2.getByLabel("Circuit", { exact: true }), "C2");
  await fill(way2.getByLabel("Way number", { exact: true }), "1");
  // 5. Lighting: 4 x 4000 lm x 0.6 x 0.8 / 20 m2 = 384 lux. R1 meets 300, R2 has no utilisation factor so
  //    its average must read Unknown, R3 asks for 400 and falls short with a sentence.
  const fixtureType = await addRow("Add fixture type", "Fixture type 1");
  await fill(fixtureType.getByLabel("Fixture type", { exact: true }), "LED-A");
  await operand(fixtureType, "Light output (lumens)", "4000", "QA synthetic fixture data sheet");
  const addRoom = async (index, id, target, utilisation) => {
    const room = await addRow("Add room", `Room ${index}`);
    await fill(room.getByLabel("Room", { exact: true }), id);
    await fill(room.getByLabel("Fixture type used", { exact: true }), "LED-A");
    await fill(room.getByLabel("Number of fixtures", { exact: true }), "4");
    await operand(room, "Room area (m2)", "20", "QA synthetic room schedule");
    await operand(room, "Target (lux)", target, "QA synthetic design brief");
    if (utilisation) await operand(room, "Utilisation factor (0 to 1, optional)", utilisation, "QA synthetic design basis");
    await operand(room, "Maintenance factor (0 to 1, optional)", "0.8", "QA synthetic design basis");
    return room;
  };
  await addRoom(1, "R1", "300", "0.6");
  await addRoom(2, "R2", "300", "");
  await addRoom(3, "R3", "400", "0.6");
  // 6. Protection: circuit C1 has a 16 A design current, a 25 A cable and a 6 kA fault level. Device D1 is
  //    rated 10 A (below the design current); D2 is rated 20 A with only 4.5 kA breaking capacity and sits
  //    downstream of D1, so it is not rated below its upstream device either.
  const protectedCircuit = await addRow("Add protected circuit", "Protected circuit 1");
  await fill(protectedCircuit.getByLabel("Circuit", { exact: true }), "C1");
  await operand(protectedCircuit, "Design current (A)", "16", "QA synthetic load schedule");
  await operand(protectedCircuit, "Cable capacity (A)", "25", "QA synthetic cable table");
  await operand(protectedCircuit, "Fault level (kA)", "6", "QA synthetic fault study");
  const addDevice = async (index, id, upstream, rating, breaking) => {
    const device = await addRow("Add device", `Device ${index}`);
    await fill(device.getByLabel("Device", { exact: true }), id);
    await fill(device.getByLabel("Protects circuit", { exact: true }), "C1");
    if (upstream) await fill(device.getByLabel("Upstream device (blank if none)", { exact: true }), upstream);
    await operand(device, "Rating (A)", rating, "QA synthetic data sheet");
    await operand(device, "Breaking capacity (kA)", breaking, "QA synthetic data sheet");
  };
  await addDevice(1, "D1", "", "10", "10");
  await addDevice(2, "D2", "D1", "20", "4.5");
  // 7. Earthing: a 1.5 mm2 conductor against a 2.5 mm2 minimum, an electrode at 12 ohm against a limit of 10,
  //    and a bond named "gas" that is required but only recorded as "Gas" (names match as exact text).
  const earthed = await addRow("Add earthed circuit", "Earthed circuit 1");
  await fill(earthed.getByLabel("Circuit", { exact: true }), "C1");
  await operand(earthed, "Required minimum (mm2)", "2.5", "QA synthetic design basis");
  await operand(earthed, "Protective conductor installed (mm2, optional)", "1.5", "QA synthetic cable schedule");
  const electrode = await addRow("Add electrode", "Electrode 1");
  await fill(electrode.getByLabel("Electrode", { exact: true }), "E1");
  await operand(electrode, "Resistance (ohm)", "12", "QA synthetic earth test");
  await operand(electrode, "Limit (ohm)", "10", "QA synthetic design basis");
  await press(form.getByRole("button", { name: "Add required bond", exact: true }));
  await fill(form.getByLabel("Required bond 1", { exact: true }), "water");
  await press(form.getByRole("button", { name: "Add required bond", exact: true }));
  await fill(form.getByLabel("Required bond 2", { exact: true }), "gas");
  await press(form.getByRole("button", { name: "Add recorded bond", exact: true }));
  await fill(form.getByLabel("Recorded bond 1", { exact: true }), "water");
  await press(form.getByRole("button", { name: "Add recorded bond", exact: true }));
  await fill(form.getByLabel("Recorded bond 2", { exact: true }), "Gas");
  // 8. Test records: insulation on C1 must be at least 1 MOhm and the one result is 0.5 (fails); the loop test is
  //    required but has no result; the instrument's calibration fell due the day before the test.
  const req1 = await addRow("Add required test", "Required test 1");
  await fill(req1.getByLabel("Circuit", { exact: true }), "C1");
  await fill(req1.getByLabel("Test", { exact: true }), "insulation");
  await fill(req1.getByLabel("Unit", { exact: true }), "MOhm");
  await operand(req1, "Limit", "1", "QA synthetic project test schedule");
  const req2 = await addRow("Add required test", "Required test 2");
  await fill(req2.getByLabel("Circuit", { exact: true }), "C1");
  await fill(req2.getByLabel("Test", { exact: true }), "loop");
  await req2.getByLabel("Result must be", { exact: true }).selectOption("at-most");
  await fill(req2.getByLabel("Unit", { exact: true }), "Ohm");
  await operand(req2, "Limit", "1.5", "QA synthetic project test schedule");
  const res1 = await addRow("Add test result", "Test result 1");
  await fill(res1.getByLabel("Result", { exact: true }), "R1");
  await fill(res1.getByLabel("Result circuit", { exact: true }), "C1");
  await fill(res1.getByLabel("Result test", { exact: true }), "insulation");
  await fill(res1.getByLabel("Measured value", { exact: true }), "0.5");
  await fill(res1.getByLabel("Measured unit", { exact: true }), "MOhm");
  await fill(res1.getByLabel("Test date (YYYY-MM-DD)", { exact: true }), "2026-10-20");
  await fill(res1.getByLabel("Tested by", { exact: true }), "QA Tester");
  await fill(res1.getByLabel("Instrument used", { exact: true }), "I1");
  const inst1 = await addRow("Add instrument", "Instrument 1");
  await fill(inst1.getByLabel("Instrument", { exact: true }), "I1");
  await fill(inst1.getByLabel("Calibration due (YYYY-MM-DD)", { exact: true }), "2026-10-19");
  // 9. Solar, battery and charging: 14 modules at 45 V is 630 V against a 600 V inverter limit; a 13.5 kWh battery
  //    at 0.9 usable; two 7.4 kW chargers at 0.5 simultaneity (7.4 kW) against a 6 kW supply.
  const inverter1 = await addRow("Add inverter", "Inverter 1");
  await fill(inverter1.getByLabel("Inverter", { exact: true }), "INV1");
  await operand(inverter1, "Maximum DC voltage (V)", "600", "QA synthetic inverter data sheet");
  await operand(inverter1, "Maximum DC power (kW)", "6.6", "QA synthetic inverter data sheet");
  await operand(inverter1, "AC rating (kW)", "5", "QA synthetic inverter data sheet");
  const string1 = await addRow("Add string", "String 1");
  await fill(string1.getByLabel("String", { exact: true }), "S1");
  await fill(string1.getByLabel("Connected to inverter", { exact: true }), "INV1");
  await fill(string1.getByLabel("Modules in series", { exact: true }), "14");
  await operand(string1, "Module power (W)", "400", "QA synthetic module data sheet");
  await operand(string1, "Module voltage at the coldest temperature (V)", "45", "QA synthetic design basis");
  const battery1 = await addRow("Add battery", "Battery 1");
  await fill(battery1.getByLabel("Battery", { exact: true }), "B1");
  await operand(battery1, "Nominal capacity (kWh)", "13.5", "QA synthetic battery data sheet");
  await operand(battery1, "Usable fraction (0 to 1)", "0.9", "QA synthetic battery data sheet");
  for (const [index, id] of [[1, "EV1"], [2, "EV2"]]) {
    const charger = await addRow("Add EV charger", `EV charger ${index}`);
    await fill(charger.getByLabel("Charger", { exact: true }), id);
    await operand(charger, "Charger rating (kW)", "7.4", "QA synthetic charger data sheet");
  }
  await operand(form, "Supply available to the chargers (kW, optional)", "6", "QA synthetic supply study");
  await operand(form, "Share of charger rating running at once (0 to 1, optional)", "0.5", "QA synthetic design basis");
  // 10. Containment: R1 carries C1 and C2 with a 2 m allowance over 12.4 m + 3.1 m = 17.5 m; R2 carries C1 over 5 m with no
  //     allowance. C1 travels both in series (22.5 m, order 23 m); C2 is 17.5 m (order 18 m).
  const addRoute = async (index, id, circuits, allowance) => {
    const route = await addRow("Add route", `Route ${index}`);
    await fill(route.getByLabel("Route", { exact: true }), id);
    await fill(route.getByLabel("Route circuits", { exact: true }), circuits);
    if (allowance) await operand(route, "Route allowance (m, optional)", allowance, "QA synthetic allowance note");
  };
  await addRoute(1, "R1", "C1, C2", "2");
  await addRoute(2, "R2", "C1", "");
  const addSegment = async (index, routeId, id, length) => {
    const segment = await addRow("Add segment", `Segment ${index}`);
    await fill(segment.getByLabel("Segment route", { exact: true }), routeId);
    await fill(segment.getByLabel("Segment", { exact: true }), id);
    await operand(segment, "Segment length (m)", length, "QA synthetic route drawing");
  };
  await addSegment(1, "R1", "S1", "12.4");
  await addSegment(2, "R1", "S2", "3.1");
  await addSegment(3, "R2", "S1", "5");
  // 11. Circuit identity: L1 and L2 on DB-1. Drawing E-01 puts L2 on DB-2 (mismatch); schedule S-01 mentions L1 and an unlisted L9,
  //     so L2 is on no schedule.
  const addListed = async (index, id) => {
    const circuit = await addRow("Add listed circuit", `Listed circuit ${index}`);
    await fill(circuit.getByLabel("Listed circuit", { exact: true }), id);
    await fill(circuit.getByLabel("Listed circuit board", { exact: true }), "DB-1");
    await fill(circuit.getByLabel("Listed circuit description", { exact: true }), "QA synthetic circuit");
    await fill(circuit.getByLabel("Listed circuit source reference", { exact: true }), "QA synthetic circuit list");
  };
  await addListed(1, "L1");
  await addListed(2, "L2");
  const addDocument = async (index, kind, id) => {
    const document = await addRow("Add drawing or schedule", `Drawing or schedule ${index}`);
    await document.getByLabel("Document type", { exact: true }).selectOption(kind);
    await fill(document.getByLabel("Document", { exact: true }), id);
    await fill(document.getByLabel("Document revision", { exact: true }), "A");
  };
  await addDocument(1, "drawing", "E-01");
  await addDocument(2, "schedule", "S-01");
  const addMention = async (index, doc, circuit, board) => {
    const mention = await addRow("Add mention", `Mention ${index}`);
    await fill(mention.getByLabel("Mention document", { exact: true }), doc);
    await fill(mention.getByLabel("Mention circuit", { exact: true }), circuit);
    await fill(mention.getByLabel("Mention board", { exact: true }), board);
  };
  await addMention(1, "E-01", "L1", "DB-1");
  await addMention(2, "E-01", "L2", "DB-2");
  await addMention(3, "S-01", "L1", "DB-1");
  await addMention(4, "S-01", "L9", "DB-1");
  await shot("02-filled-worksheet.png", "the first voltage drop run with its values and source references entered, not yet calculated", run1);

  await calculate();
  await form.locator("[data-electrical-result]").waitFor();
  const vd = await sectionText("voltage-drop");
  assert.match(vd, /C1 4 1\.739 5 Yes/, `voltage drop for C1 in: ${vd}`);
  assert.match(vd, /C2 40 17\.391 5 No/, `voltage drop for C2 in: ${vd}`);
  check("voltage-drop-inside-and-outside-limit", { c1: "4 V, 1.739 percent, within 5 percent: Yes", c2: "40 V, 17.391 percent, over 5 percent: No" });
  const ls = await sectionText("load-schedule");
  assert.match(ls, /DB-1 C1, C2 14 Unknown/, `load schedule in: ${ls}`);
  assert.match(ls, /Total 14 Unknown/, `load total in: ${ls}`);
  check("demand-unknown-not-zero", { board: "connected 14 kW, demand Unknown because C2 has no diversity factor" });
  const bs = await sectionText("board-schedule");
  assert.match(bs, /DB-1 6 1 5 2, 3, 4, 5, 6/, `board schedule in: ${bs}`);
  assert.match(bs, /Board DB-1 way 1 is used by C1 and C2\./, `way clash in: ${bs}`);
  check("board-spares-and-way-clash-in-words", { spares: "5 spare ways, numbers 2 to 6", clash: "Board DB-1 way 1 is used by C1 and C2." });
  assert.ok(!/way-used-twice|\{/.test(bs), "no raw issue kind or JSON in the result");
  const lt = await sectionText("lighting");
  assert.match(lt, /R1 384 300 Yes/, `lighting R1 in: ${lt}`);
  assert.match(lt, /R2 Unknown 300 Unknown/, `lighting R2 in: ${lt}`);
  assert.match(lt, /R3 384 400 No/, `lighting R3 in: ${lt}`);
  assert.match(lt, /Room R3: the average is 384 lux, below your target of 400 lux\./, `lighting sentence in: ${lt}`);
  assert.match(lt, /Room R2: no result, because the utilisation or maintenance factor was not entered\. It is not assumed to be 1\./, `unknown sentence in: ${lt}`);
  assert.ok(!/average-lux-below-target|factors-missing|\{/.test(lt), "no raw issue kind or JSON in the lighting result");
  check("lighting-meets-unknown-and-short-in-words", { r1: "384 lux, target 300: Yes", r2: "Unknown, because no utilisation factor was entered", r3: "384 lux against 400: No, with a sentence" });
  const pt = await sectionText("protection");
  assert.match(pt, /Device D1 is rated 10 A, below the circuit design current of 16 A\./, `protection design current in: ${pt}`);
  assert.match(pt, /Device D2 has a breaking capacity of 4\.5 kA, below the stated fault level of 6 kA\./, `protection breaking capacity in: ${pt}`);
  assert.match(pt, /Device D2 \(20 A\) is not rated below its upstream device D1 \(10 A\)\./, `protection upstream in: ${pt}`);
  assert.match(pt, /not a coordination study/i, `protection says what it is not in: ${pt}`);
  assert.ok(!/rating-below-design-current|breaking-capacity-below|downstream-rating|\{/.test(pt), "no raw issue kind or JSON in the protection result");
  check("protection-disagreements-in-words", { d1: "10 A below 16 A design current", d2: "4.5 kA below 6 kA fault level; 20 A not below upstream 10 A" });
  const et = await sectionText("earthing");
  assert.match(et, /Circuit C1: the protective conductor is 1\.5 mm2, below your required minimum of 2\.5 mm2\./, `earthing conductor in: ${et}`);
  assert.match(et, /Electrode E1: 12 ohm is above your limit of 10 ohm\./, `earthing electrode in: ${et}`);
  assert.match(et, /gas is on your list of required bonds but is not recorded as bonded\./, `earthing required bond in: ${et}`);
  assert.match(et, /Gas is recorded as bonded but is not on your list of required bonds\./, `earthing recorded bond in: ${et}`);
  assert.match(et, /selects no conductor and designs no earthing/, `earthing says what it is not in: ${et}`);
  assert.ok(!/protective-conductor-below|electrode-resistance|required-bond-not|\{/.test(et), "no raw issue kind or JSON in the earthing result");
  check("earthing-disagreements-in-words", { conductor: "1.5 mm2 below 2.5", electrode: "12 ohm above 10", bonds: "gas required but only Gas recorded, matched as exact text" });
  const th = await sectionText("test-handover");
  assert.match(th, /Handover not complete: 0 of 2 required tests are recorded, inside your limit, in your unit and with an in-date instrument\./, `handover summary in: ${th}`);
  assert.match(th, /Test result R1: 0\.5 is not at least your limit of 1\./, `handover limit in: ${th}`);
  assert.match(th, /Test result R1: instrument I1 was due for calibration on 2026-10-19, before the test on 2026-10-20\./, `handover calibration in: ${th}`);
  assert.match(th, /The loop test on circuit C1 is required but has no result\./, `handover missing result in: ${th}`);
  assert.match(th, /is not a certificate/, `handover says what it is not in: ${th}`);
  assert.ok(!/result-fails-limit|instrument-calibration|required-test-has|\{/.test(th), "no raw issue kind or JSON in the handover result");
  check("handover-incomplete-in-words", { summary: "0 of 2 required tests", reasons: "0.5 not at least 1; instrument due 2026-10-19 before the 2026-10-20 test; loop test has no result" });
  const en = await sectionText("energy-system");
  assert.match(en, /INV1 5\.6 1\.12/, `energy inverter table in: ${en}`);
  assert.match(en, /String S1: 630 V at the coldest temperature is above the inverter maximum of 600 V\./, `energy string voltage in: ${en}`);
  assert.match(en, /Usable battery energy: B1 12\.15 kWh\./, `energy battery in: ${en}`);
  assert.match(en, /Chargers: 14\.8 kW rated in total\. Load at your simultaneity: 7\.4 kW\./, `energy charger load in: ${en}`);
  assert.match(en, /The chargers need 7\.4 kW at your simultaneity, above the supply of 6 kW\./, `energy charger supply in: ${en}`);
  assert.match(en, /shown, not judged/, `energy says the ratio is not judged in: ${en}`);
  assert.ok(!/string-voltage-above|charger-load-above|\{/.test(en), "no raw issue kind or JSON in the energy result");
  check("energy-system-disagreements-in-words", { string: "630 V above the 600 V limit", ratio: "1.12 shown not judged", battery: "12.15 kWh usable", chargers: "7.4 kW load above the 6 kW supply" });
  const ct = await sectionText("containment");
  assert.match(ct, /R1 15\.5 2 17\.5 C1, C2/, `R1 route row in: ${ct}`);
  assert.match(ct, /R2 5 0 5 C1/, `R2 route row (no allowance is zero) in: ${ct}`);
  assert.match(ct, /C1 R1, R2 22\.5 23/, `C1 in series over both routes in: ${ct}`);
  assert.match(ct, /C2 R1 17\.5 18/, `C2 circuit row in: ${ct}`);
  assert.ok(!/\{|undefined|NaN/.test(ct), "no raw JSON or undefined in the containment result");
  check("containment-series-lengths-round-up", { r1: "15.5 m + 2 m allowance = 17.5 m", c1: "17.5 + 5 = 22.5 m, order 23 m", c2: "17.5 m, order 18 m" });
  await shot("03h-containment.png", "containment routes: segment and allowance totals, a circuit in series over two routes, order length rounded up", form.locator("[data-electrical-section=\"containment\"]"));
  const ci = await sectionText("circuit-identity");
  assert.match(ci, /2 circuits in the list\. The drawings, schedules and circuit list do not all agree\./, `identity summary in: ${ci}`);
  assert.match(ci, /E-01 puts circuit L2 on board DB-2, but the circuit list puts it on board DB-1\./, `mismatch sentence in: ${ci}`);
  assert.match(ci, /S-01 mentions circuit L9, which is not in the circuit list\./, `unknown sentence in: ${ci}`);
  assert.match(ci, /Circuit L2 does not appear on any schedule\./, `no-schedule sentence in: ${ci}`);
  assert.ok(!/board-mismatch|unknown-circuit|not-on-any|\{|undefined/.test(ci), "no raw issue kind or JSON in the identity result");
  check("circuit-identity-disagreements-in-words", { mismatch: "E-01 shows L2 on DB-2, list says DB-1", unknown: "S-01 mentions L9", missing: "L2 on no schedule" });
  await shot("03k-identity.png", "circuit identity: a board mismatch, an unlisted circuit and a circuit on no schedule, each in a sentence", form.locator("[data-electrical-section=\"circuit-identity\"]"));
  await shot("03g-energy.png", "solar, battery and charging: a string over the inverter voltage limit, usable battery energy, and charger load above the supply", form.locator("[data-electrical-section=\"energy-system\"]"));
  await shot("03f-handover.png","test records: the handover is not complete, with each reason in a sentence", form.locator("[data-electrical-section=\"test-handover\"]"));
  await shot("03e-earthing.png","earthing: a conductor below the minimum, an electrode above its limit, and bond names that do not match, in sentences", form.locator("[data-electrical-section=\"earthing\"]"));
  await shot("03d-protection.png","protection: three disagreements between the figures entered, in plain sentences, and what the check is not", form.locator("[data-electrical-section=\"protection\"]"));
  await shot("03c-lighting.png","lighting: one room meets its target, one is Unknown for a missing factor, one falls short", form.locator("[data-electrical-section=\"lighting\"]"));
  await shot("03-result.png", "voltage drop inside and outside the limit, and demand Unknown", form.locator("[data-electrical-result]"));
  await shot("03b-board-ways.png", "board spares and the way used twice, in words", form.locator("[data-electrical-section=\"board-schedule\"]"));

  // 4b. Circuits against board ways: the load schedule (C1, C2 on DB-1) agrees with the ways (C1, C2 on DB-1) as entered. Then
  //     two deliberate disagreements, each restored afterwards.
  const jb = await sectionText("circuit-board-join");
  assert.match(jb, /The load schedule and the board schedule name the same circuits on the same boards\./, `join agrees in: ${jb}`);
  check("circuits-and-ways-agree", { join: "C1 and C2 on DB-1 in both records" });
  await shot("03i-join-agree.png", "circuits against board ways: both records name the same circuits on the same boards", form.locator("[data-electrical-section=\"circuit-board-join\"]"));
  await fill(way2.getByLabel("Board", { exact: true }), "DB-9");
  await calculate();
  await form.locator("[data-electrical-result]").waitFor();
  const jb2 = await sectionText("circuit-board-join");
  assert.match(jb2, /do not agree\./, `join disagrees in: ${jb2}`);
  assert.match(jb2, /Circuit C2 belongs to board DB-1 in the load schedule, but way 1 on board DB-9 is given to it\./, `other-board sentence in: ${jb2}`);
  await fill(way2.getByLabel("Board", { exact: true }), "DB-1");
  await fill(way2.getByLabel("Circuit", { exact: true }), "C7");
  await calculate();
  await form.locator("[data-electrical-result]").waitFor();
  const jb3 = await sectionText("circuit-board-join");
  assert.match(jb3, /Way 1 on board DB-1 is given to circuit C7, which is not in the load schedule\./, `unknown-circuit sentence in: ${jb3}`);
  assert.match(jb3, /Circuit C2 is on board DB-1 in the load schedule but has no way in the board schedule\./, `no-way sentence in: ${jb3}`);
  assert.ok(!/assigned-to-other-board|circuit-has-no-way|\{/.test(jb2 + jb3), "no raw issue kind or JSON in the join result");
  check("circuit-board-disagreements-in-words", { otherBoard: "C2 is DB-1 in the load schedule but way 1 is on DB-9", unknownCircuit: "C7 is not in the load schedule", noWay: "C2 has no way" });
  await shot("03j-join-disagree.png", "circuits against board ways: a circuit on another board, an unknown circuit and a circuit with no way, each in a sentence", form.locator("[data-electrical-section=\"circuit-board-join\"]"));
  await fill(way2.getByLabel("Circuit", { exact: true }), "C2");
  await calculate();
  await form.locator("[data-electrical-result]").waitFor();

  // 5. Editing any input removes the result at once, so a stale result never stays on screen.
  await fill(run1.getByLabel("Route length (m)", { exact: true }), "51");
  assert.equal(await form.locator("[data-electrical-result]").count(), 0, "the result must disappear when an input changes");
  check("result-disappears-on-edit", {});
  await fill(run1.getByLabel("Route length (m)", { exact: true }), "50");

  // 6. A half-filled row is refused with one plain sentence naming the row and the field.
  const run3 = await addRow("Add voltage drop run", "Run 3");
  await fill(run3.getByLabel("Circuit", { exact: true }), "C3");
  await calculate();
  const error = form.locator("[data-electrical-error]");
  await error.waitFor();
  const message = (await error.innerText()).trim();
  assert.equal(message, "Voltage drop run 3 nominal voltage: enter the value.");
  assert.equal(await form.locator("[data-electrical-result]").count(), 0, "no result is shown beside an error");
  check("half-filled-row-refused-in-plain-words", { message });
  await shot("04-plain-error.png", "a half-filled row refused with a plain sentence, no result beside it", error, "center");
  await press(run3.getByRole("button", { name: "Remove run 3", exact: true }));

  // 7. The draft survives a reload: the same inputs are in the same fields.
  await page.waitForTimeout(600);
  await page.reload();
  await settle();
  await openWorksheet();
  assert.equal(await section("Run 1").getByLabel("Circuit", { exact: true }).inputValue(), "C1");
  assert.equal(await section("Run 2").getByLabel("Route length (m)", { exact: true }).inputValue(), "500");
  assert.equal(await section("Circuit load 2").getByLabel("Diversity factor (0 to 1, optional)", { exact: true }).inputValue(), "");
  assert.equal(await section("Board 1").getByLabel("Total ways", { exact: true }).inputValue(), "6");
  assert.equal(await section("Circuit way 2").getByLabel("Way number", { exact: true }).inputValue(), "1");
  assert.equal(await section("Fixture type 1").getByLabel("Fixture type", { exact: true }).inputValue(), "LED-A");
  assert.equal(await section("Room 2").getByLabel("Utilisation factor (0 to 1, optional)", { exact: true }).inputValue(), "");
  assert.equal(await section("Room 3").getByLabel("Target (lux)", { exact: true }).inputValue(), "400");
  assert.equal(await section("Device 2").getByLabel("Upstream device (blank if none)", { exact: true }).inputValue(), "D1");
  assert.equal(await section("Protected circuit 1").getByLabel("Cable capacity (A)", { exact: true }).inputValue(), "25");
  assert.equal(await form.getByLabel("Recorded bond 2", { exact: true }).inputValue(), "Gas");
  assert.equal(await section("Electrode 1").getByLabel("Limit (ohm)", { exact: true }).inputValue(), "10");
  assert.equal(await section("Required test 2").getByLabel("Result must be", { exact: true }).inputValue(), "at-most");
  assert.equal(await section("Instrument 1").getByLabel("Calibration due (YYYY-MM-DD)", { exact: true }).inputValue(), "2026-10-19");
  assert.equal(await section("String 1").getByLabel("Modules in series", { exact: true }).inputValue(), "14");
  assert.equal(await form.getByLabel("Share of charger rating running at once (0 to 1, optional)", { exact: true }).inputValue(), "0.5");
  assert.equal(await section("Route 1").getByLabel("Route circuits", { exact: true }).inputValue(), "C1, C2");
  assert.equal(await section("Segment 2").getByLabel("Segment length (m)", { exact: true }).inputValue(), "3.1");
  assert.equal(await section("Listed circuit 2").getByLabel("Listed circuit", { exact: true }).inputValue(), "L2");
  assert.equal(await section("Drawing or schedule 2").getByLabel("Document type", { exact: true }).inputValue(), "schedule");
  assert.equal(await section("Mention 4").getByLabel("Mention circuit", { exact: true }).inputValue(), "L9");
  check("draft-survives-reload", { restored: "circuits, route lengths, the blank diversity factor, ways, the fixture type, the room with a blank utilisation factor" });
  await shot("05-after-reload.png", "the same worksheet after a reload", form);
  await context.close();
}

for (const spec of RUNS) await runOne(spec);
evidence.finishedAt = new Date().toISOString();
assert.equal(evidence.browserErrors.length, 0, `browser errors: ${evidence.browserErrors.join(" | ")}`);
evidence.result = "PASS";
writeFileSync(join(browserDir, "electrical-worksheet.json"), JSON.stringify(evidence, null, 2));
console.log(JSON.stringify({ result: evidence.result, runs: evidence.runs.map((r) => ({ name: r.name, checks: r.checks.length, screenshots: r.screenshots.length })), browserErrors: evidence.browserErrors.length }, null, 2));
