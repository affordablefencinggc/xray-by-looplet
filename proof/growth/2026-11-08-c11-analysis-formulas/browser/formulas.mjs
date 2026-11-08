// C-11, formulas for parameters: browser journey. One scenario in its own browser context from the loaded demonstration design, real clicks and typing:
//   formulas  a rectangle room at (12000, 0), 4000 by 3000, with its floor slab and roof; Depth is given the formula Width * 0.5 in its Formula box (value 2000, the room 4000 by 2000, slab and roof with it, the value box read-only and
//             saying where it comes from); Width set to 6000 gives Depth 3000 and moves walls, slab and roof together in one step that Undo names (change parameters) and gives back; a formula with a name that is not a parameter, one that
//             gives 0 mm and a circle are each refused in a sentence beside the box with the typed text kept and nothing changed; Width cannot be deleted while a formula uses it; a new parameter Gap = ceil(Width * 0.07, 50) takes
//             its value from the formula; Width set to 5000 gives Depth 2500 and Gap 350 (5000 * 0.07 is 350.00000000000006 in floating point and still rounds to 350, not 400); the formulas survive a reload; emptying Depth's formula box makes it a
//             plain number again (2500 kept, typeable), and Width then no longer moves it while Gap still follows (ceil(420, 50) = 450)
// The expected numbers are written out in this file from the typed sizes and the formulas, and read back from the saved design (walls, slab and roof corners, the parameters' values and formulas).
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node formulas.mjs [http://127.0.0.1:8127/]               green run: every check must hold
//   node formulas.mjs [http://127.0.0.1:8127/] --expect-red  against each deliberate break (restored afterwards): each must fail a check
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, chooseTool, plan, press, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "formulas.red.json" : "formulas.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "parameterFormulas.ts", A + "parameterSchema.ts", A + "parameters.ts", A + "ParametersSection.tsx", A + "parametersSection.css"];
const BREAKS = [
  { file: A + "parameterFormulas.ts", from: "if (n.op === \"*\") return a * b;", to: "if (n.op === \"*\") return a + b;", what: "a product is worked out as a sum" },
  { file: A + "parameterSchema.ts", from: "x.value = worked.get(x.name.toLowerCase())!;", to: "void worked;", what: "the value a formula gives is not stored" },
  { file: A + "parameterFormulas.ts", from: "if (visiting.includes(key)) {", to: "if (false) {", what: "a circle of formulas is not noticed" },
  { file: A + "parameterFormulas.ts", from: "Math.ceil(args[0]! / step - 1e-9) * step", to: "Math.ceil(args[0]! / step) * step", what: "ceil lets floating point noise push a multiple up a step" },
  { file: A + "parameters.ts", from: "  if (users.length) throw Error(`${param.name} is used by the formula of", to: "  if (false) throw Error(`${param.name} is used by the formula of", what: "a parameter a formula uses can be deleted" },
  { file: A + "parameters.ts", from: "    delete target.formula;\n    return revise(p, q);", to: "    return revise(p, q);", what: "emptying the formula box does not take the formula off" },
  { file: A + "ParametersSection.tsx", from: "readOnly={formula !== undefined}", to: "readOnly={false}", what: "the value of a parameter that has a formula can be typed over" },
  { file: A + "ParametersSection.tsx", from: "onKeyDown={(event) => { if (event.key === \"Enter\") { event.preventDefault(); take(); } }} />\n    </label>\n  );\n}\n\n/**\n * C-11 in the right-hand inspector", to: "onKeyDown={() => {}} />\n    </label>\n  );\n}\n\n/**\n * C-11 in the right-hand inspector", what: "Enter does not take the formula" },
];

const evidence = makeEvidence({ schema: "xray.c11-formulas.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const nearN = (a, b, tolerance = 1e-6) => Math.abs(a - b) <= tolerance;
const nearPt = (a, b, tolerance = 1e-6) => Array.isArray(a) && nearN(a[0], b[0], tolerance) && nearN(a[1], b[1], tolerance);
const samePts = (a, b) => Array.isArray(a) && a.length === b.length && a.every((pt, i) => nearPt(pt, b[i]));
const corners = (x, y, w, d) => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];
const inspector = (page) => page.locator("aside.arch-inspector", { has: page.locator(".kicker", { hasText: "PARAMETRIC INSPECTOR" }) });
const panel = (page) => inspector(page).getByTestId("parameters-panel");

async function formulas({ page, vp, check }) {
  await openDesignWorkspace(page);
  const stored = () => storedProject(page);
  const alerts = async () => flat((await page.locator("[role=alert]").allInnerTexts()).join(" | "));
  const openPanel = async () => { const d = panel(page); await d.scrollIntoViewIfNeeded(); if (!(await d.evaluate((el) => el.open))) { await d.locator("summary").click(); await page.waitForTimeout(400); } return d; };
  const field = async (label, text, { enter = false, within = inspector(page) } = {}) => { const f = within.getByLabel(label, { exact: true }); await typeInto(page, f, text); await page.keyboard.press(enter ? "Enter" : "Tab"); await page.waitForTimeout(500); };
  const undo = async () => { const b = page.getByRole("button", { name: /^Undo:/ }); const label = flat(await b.innerText()); await press(page, b); await page.waitForTimeout(500); return label; };
  const param = (p, name) => p.parameters.find((x) => x.name === name);
  const roomOf = (p) => p.constraints.find((c) => c.kind === "rectangle");
  const wallCorners = (p) => roomOf(p).wallIds.map((id) => p.walls.find((w) => w.id === id).a);
  const slabOf = (p) => p.slabs.find((s) => s.id === roomOf(p).slabId), roofOf = (p) => p.roofs.find((r) => r.id === roomOf(p).roofId);
  const all = (p, w, d) => samePts(wallCorners(p), corners(12000, 0, w, d)) && samePts(slabOf(p).points, corners(12000, 0, w, d)) && samePts(roofOf(p).points, corners(12000, 0, w, d));
  const rowOf = (pnl, name) => pnl.getByTestId("parameter-row").filter({ has: page.getByLabel(`Parameter ${name} mm`, { exact: true }) });

  // 0. The room, with its slab and roof.
  const open = await openPanel();
  await field("Room corner X mm", "12000"); await field("Room corner Y mm", "0");
  await press(page, open.locator("form.arch-parameters-room").getByRole("button", { name: "Make rectangle room", exact: true }));
  await press(page, open.getByTestId("constraint-row").first().getByRole("button", { name: /^Add a floor slab to /, exact: false }));
  const pnl = await openPanel();
  await press(page, pnl.getByTestId("constraint-row").first().getByRole("button", { name: /^Add a roof to /, exact: false }));
  let p = await stored();
  check("a rectangle room at (12000, 0), 4000 by 3000, with its floor slab and roof, and the parameters Width 4000 and Depth 3000 as plain numbers", all(p, 4000, 3000) && param(p, "Width").value === 4000 && param(p, "Depth").value === 3000 && p.parameters.every((x) => x.formula === undefined), { parameters: p.parameters });

  // The panel stays one details with one summary (the 2026-10-30 journeys find it with panel.locator("summary")); what a formula can use is a toggle button.
  const help = pnl.getByRole("button", { name: "What a formula can use", exact: true });
  check("the panel is one details with one summary, and What a formula can use is a toggle button, closed until pressed", (await pnl.locator("summary").count()) === 1 && (await help.getAttribute("aria-expanded")) === "false" && (await pnl.locator("p.arch-parameters-help").count()) === 0, { summaries: await pnl.locator("summary").count() });
  await press(page, help);
  check("pressing it says what a formula can use: ceil(Width, 600) rounds Width up to a multiple of 600", (await help.getAttribute("aria-expanded")) === "true" && /ceil\(Width, 600\) rounds Width up to a multiple of 600/.test(flat(await pnl.locator("p.arch-parameters-help").innerText())), { text: flat(await pnl.locator("p.arch-parameters-help").innerText().catch(() => "")).slice(0, 160) });

  // 1. A formula for Depth.
  const revision0 = p.revision;
  await field("Parameter Depth formula", "Width * 0.5", { enter: true, within: pnl });
  p = await stored();
  check("Depth given the formula Width * 0.5 stores it and takes the value 2000, and the walls, the slab and the roof follow: all on 4000 by 2000", param(p, "Depth").formula === "Width * 0.5" && param(p, "Depth").value === 2000 && param(p, "Width").formula === undefined && all(p, 4000, 2000), { depth: param(p, "Depth"), walls: wallCorners(p) });
  const depthBox = pnl.getByLabel("Parameter Depth mm", { exact: true });
  const depthRow = flat(await rowOf(pnl, "Depth").innerText().catch(() => ""));
  check("Depth's value box is read-only, holds 2000 and its label says = Width * 0.5; Width's row says it is used by the formula of Depth", (await depthBox.getAttribute("readonly")) !== null && (await depthBox.inputValue()) === "2000" && /Depth mm = Width \* 0\.5/.test(depthRow) && /used by the formula of Depth/.test(flat(await rowOf(pnl, "Width").innerText())), { depthRow, widthRow: flat(await rowOf(pnl, "Width").innerText()) });
  check("it was one saved step", p.revision === revision0 + 1, { before: revision0, after: p.revision });

  // 2. Width changes: Depth follows, with the walls, the slab and the roof, in one step.
  const revision1 = p.revision;
  await field("Parameter Width mm", "6000", { enter: true, within: pnl });
  p = await stored();
  check("Width set to 6000 gives Depth 3000 by its formula, and the walls, the slab and the roof are all on 6000 by 3000", param(p, "Width").value === 6000 && param(p, "Depth").value === 3000 && all(p, 6000, 3000), { width: param(p, "Width").value, depth: param(p, "Depth").value });
  check("all of it was ONE saved step", p.revision === revision1 + 1, { before: revision1, after: p.revision });
  await chooseTool(page, "Fit"); await page.waitForTimeout(500);
  await plan(page).scrollIntoViewIfNeeded(); await page.waitForTimeout(1200);
  await shot(page, vp.name, "02-room-after-width.png", "the plan and the live 3D view after Width 6000: Depth followed by its formula and the room, its slab and its roof are bigger together", null);
  const label = await undo();
  p = await stored();
  check("Undo names the step (change parameters) and puts Width 4000, Depth 2000 and the room back", /^Undo: change parameters/.test(label) && param(p, "Width").value === 4000 && param(p, "Depth").value === 2000 && all(p, 4000, 2000), { label });

  // 3. Refusals.
  const pnl3 = await openPanel();
  const depthFormula = pnl3.getByLabel("Parameter Depth formula", { exact: true });
  await field("Parameter Depth formula", "Widht * 2", { enter: true, within: pnl3 });
  let said = await alerts();
  p = await stored();
  check("a formula with a name that is not a parameter is refused: The formula of Depth, \"Widht * 2\", uses Widht, which is not a parameter. What you typed is still in the box, marked invalid, and Depth keeps Width * 0.5", /The formula of Depth, "Widht \* 2", uses Widht, which is not a parameter\./.test(said) && (await depthFormula.inputValue()) === "Widht * 2" && (await depthFormula.getAttribute("aria-invalid")) === "true" && param(p, "Depth").formula === "Width * 0.5" && param(p, "Depth").value === 2000, { said: said.slice(0, 240) });
  check("the refusal is shown in Depth's own row, under its boxes, not at the top of the panel", (await rowOf(pnl3, "Depth").getByRole("alert").count()) === 1, { inDepthRow: await rowOf(pnl3, "Depth").getByRole("alert").count() });
  await field("Parameter Depth formula", "Width - 4000", { enter: true, within: pnl3 });
  said = await alerts();
  p = await stored();
  check("a formula that gives 0 mm is refused: gives 0 mm: a parameter is from 1 to 1,000,000 mm, and nothing changes", /gives 0 mm: a parameter is from 1 to 1,000,000 mm\./.test(said) && param(p, "Depth").formula === "Width * 0.5" && all(p, 4000, 2000), { said: said.slice(0, 240) });
  await field("Parameter Width formula", "Depth * 2", { enter: true, within: pnl3 });
  said = await alerts();
  p = await stored();
  check("a formula that would make Width and Depth work each other out is refused in a sentence naming both, and nothing changes", /Width and Depth work each other out in a circle \(Width = Depth \* 2; Depth = Width \* 0\.5\)\./.test(said) && param(p, "Width").formula === undefined && param(p, "Width").value === 4000, { said: said.slice(0, 260) });
  check("that refusal is shown in Width's row, and Depth's box has gone back to its stored formula Width * 0.5 (the earlier refused text is not left lying in it)", (await rowOf(pnl3, "Width").getByRole("alert").count()) === 1 && (await depthFormula.inputValue()) === "Width * 0.5" && (await pnl3.getByLabel("Parameter Width formula", { exact: true }).inputValue()) === "Depth * 2", { depthBox: await depthFormula.inputValue() });
  await rowOf(pnl3, "Width").scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  await shot(page, vp.name, "03-circle-refused.png", "Width given the formula Depth * 2 while Depth is Width * 0.5: refused in words naming both parameters, the typed text kept in the box", null);

  // 4. Width cannot be deleted while a formula uses it.
  await press(page, pnl3.getByRole("button", { name: "Delete parameter Width", exact: true }));
  said = await alerts();
  p = await stored();
  check("Delete on Width is refused: Width is used by the formula of Depth: change or take off that formula first, and Width is still there", /Width is used by the formula of Depth: change or take off that formula first\./.test(said) && !!param(p, "Width") && (await rowOf(pnl3, "Width").getByRole("alert").count()) === 1, { said: said.slice(0, 200) });

  // 5. A new parameter that is a formula.
  const pnl5 = await openPanel();
  const add = pnl5.locator("form.arch-parameters-add");
  await field("New parameter name", "Gap", { within: pnl5 });
  await field("New parameter formula", "ceil(Width * 0.07, 50)", { within: pnl5 });
  check("with a formula typed, the new parameter's value box is off (the formula decides)", await add.getByLabel("New parameter value mm", { exact: true }).isDisabled());
  await press(page, add.getByRole("button", { name: "Add parameter", exact: true }));
  p = await stored();
  check("Add parameter makes Gap with the formula ceil(Width * 0.07, 50): 4000 * 0.07 is 280, rounded up to a multiple of 50 is 300", param(p, "Gap")?.formula === "ceil(Width * 0.07, 50)" && param(p, "Gap")?.value === 300, { gap: param(p, "Gap") });

  // 6. Width 5000: Depth and Gap follow.
  await field("Parameter Width mm", "5000", { enter: true, within: pnl5 });
  p = await stored();
  check("Width set to 5000 gives Depth 2500 and Gap 350 (5000 * 0.07 is 350.00000000000006 in floating point and still rounds to 350, not 400), and the room is 5000 by 2500", param(p, "Depth").value === 2500 && param(p, "Gap").value === 350 && all(p, 5000, 2500), { depth: param(p, "Depth").value, gap: param(p, "Gap").value });
  await rowOf(pnl5, "Gap").scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  await shot(page, vp.name, "01-formula-rows.png", "the Parameters panel with Width 5000 and the formula parameters Depth = Width * 0.5 (2500) and Gap = ceil(Width * 0.07, 50) (350), their value boxes read-only and Width's row saying it is used by their formulas", null);

  // 7. A reload.
  await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
  p = await stored();
  const pnl7 = await openPanel();
  check("after a reload the design still holds the formulas (Depth = Width * 0.5, Gap = ceil(Width * 0.07, 50)) and their values, and Depth's value box is still read-only", param(p, "Depth").formula === "Width * 0.5" && param(p, "Depth").value === 2500 && param(p, "Gap").formula === "ceil(Width * 0.07, 50)" && param(p, "Gap").value === 350 && (await pnl7.getByLabel("Parameter Depth mm", { exact: true }).getAttribute("readonly")) !== null, { depth: param(p, "Depth"), gap: param(p, "Gap") });

  // 8. Taking a formula off.
  await field("Parameter Depth formula", "", { enter: true, within: pnl7 });
  p = await stored();
  const boxNow = pnl7.getByLabel("Parameter Depth mm", { exact: true });
  check("emptying Depth's formula box makes it a plain number again: no formula, 2500 kept, and its value box can be typed in", param(p, "Depth").formula === undefined && param(p, "Depth").value === 2500 && (await boxNow.getAttribute("readonly")) === null, { depth: param(p, "Depth") });
  await field("Parameter Depth mm", "2000", { enter: true, within: pnl7 });
  await field("Parameter Width mm", "6000", { enter: true, within: pnl7 });
  p = await stored();
  check("Depth typed as 2000 stays 2000 when Width becomes 6000 (it no longer follows), the room is 6000 by 2000 with its slab and roof, and Gap still follows: ceil(420, 50) = 450", param(p, "Depth").value === 2000 && all(p, 6000, 2000) && param(p, "Gap").value === 450, { depth: param(p, "Depth").value, gap: param(p, "Gap").value });
  check("no refusal or alert is left on the page at the end", (await alerts()) === "", await alerts());
}

async function withBreak(b, body) {
  if (!b) return body();
  const file = join(repoRoot, b.file), bytes = readFileSync(file), source = bytes.toString("utf8");
  const count = source.split(b.from).length - 1;
  if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${b.file}, found ${count}`);
  try { writeFileSync(file, source.replace(b.from, () => b.to)); await new Promise((r) => setTimeout(r, 2500)); return await body(); }
  finally { writeFileSync(file, bytes); await new Promise((r) => setTimeout(r, 2500)); }
}
const ascii = (value) => (typeof value === "string" ? clean(value) : value === undefined ? undefined : JSON.parse(clean(JSON.stringify(value))));
const cases = red ? BREAKS.map((b) => ({ b })) : [{ b: null }];
const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  for (const { b } of cases) {
    await withBreak(b, async () => {
      for (const vp of runViewports) {
        const run = { name: `${vp.name}/formulas${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: "formulas", ...(b ? { break: b.what } : {}) };
        evidence.runs.push(run);
        const errors = [];
        const { context, page } = await boot(browser, vp, baseUrl, errors);
        const { check: record, finish: done } = checker(evidence, run);
        const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
        try { await formulas({ page, vp, check }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
        const { total, failed } = done();
        run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${clean(e)}`));
        console.log(`${red ? (failed.length ? "RED  " : "GREEN (not caught!) ") : failed.length ? "FAIL " : "ok   "}${run.name}: ${total - failed.length}/${total} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
        for (const f of failed) console.log(`       - ${clean(f.name)}${process.env.JOURNEY_DEBUG ? " :: " + String(JSON.stringify(f.detail) ?? "").slice(0, 400) : ""}`);
        await context.close();
      }
    });
  }
  const failedAll = evidence.checks.filter((c) => !c.ok);
  if (red) { if (!cases.every(({ b }) => evidence.checks.some((c) => c.run.includes(`(${b.what})`) && !c.ok))) throw new Error("a break was not caught"); }
  else if (failedAll.length || evidence.browserErrors.length) throw new Error(`${failedAll.length} checks failed, ${evidence.browserErrors.length} browser errors`);
} catch (e) { failure = e; }
await browser.close();
finish(evidence, resultPath, failure);
console.log(failure ? "FAIL: " + clean(failure.message) : red ? "every break was caught" : "PASS: all checks held");
process.exitCode = failure ? 1 : 0;
