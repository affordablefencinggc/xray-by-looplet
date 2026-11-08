// C-11 wall length (a parameter drives the length of an existing wall), browser journey. One scenario in its own browser context from the loaded demonstration design, real clicks and typing:
//   length  the building's right wall (9000, 0) to (9000, 6000) is selected: the Parameters panel offers "Drive the length of" it with the current length filled in; Drive this wall's length makes the parameter Length 6000
//           and one constraint, the wall unchanged; the inspector says its length is driven and that it can still be moved or turned; Length set to 8000 lengthens it along its own direction in one step that Undo
//           names; a typed end is refused with the wall length named; the Move panel moves it 500 mm with its length kept; Rotate turns it 90 degrees and Length then lengthens it along the new direction; Scale is
//           refused in the preview with the wall length named; the constraint survives a reload; Remove constraint frees the wall where it is and the same typed end then moves it
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node wall-length.mjs [http://127.0.0.1:8127/]               green run: every check must hold
//   node wall-length.mjs [http://127.0.0.1:8127/] --expect-red  against each deliberate break (restored afterwards): each must fail a check
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, press, selectionText, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "wall-length.red.json" : "wall-length.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "parameterSchema.ts", A + "parameters.ts", A + "ParametersSection.tsx"];
const BREAKS = [
  { file: A + "parameterSchema.ts", from: "const d = value(c.lengthParam);", to: "const d = 1;", what: "the wall's length ignores the parameter" },
  { file: A + "parameterSchema.ts", from: "w.a[1] + (dy / len) * d]", to: "w.a[1] + 0 * d]", what: "the wall is lengthened along the x axis, not its own direction" },
  { file: A + "parameterSchema.ts", from: "out.set(c.wallId, { a: [w.a[0], w.a[1]],", to: "out.set(c.wallId, { a: [0, 0],", what: "a moved wall is put back at the origin" },
  { file: A + "parameterSchema.ts", from: 'by.kind === "wallLength" ? "length" : "ends"', to: '"ends"', what: "a refused typed end says ends for a length-driven wall" },
  { file: A + "ParametersSection.tsx", from: "run(() => addWallLength(project, { wallId: wall.id, lengthName, length: typed(lengthValue) }).project)", to: "run(() => project)", what: "Drive this wall's length does nothing" },
  { file: A + "ParametersSection.tsx", from: "useEffect(() => setLengthValue(wall ? shown(wallLengthNow) : \"\"), [wall?.id, wallLengthNow]); // eslint-disable-line react-hooks/exhaustive-deps", to: "", what: "the wall's current length is not filled in" },
  { file: A + "ParametersSection.tsx", from: "You can still move or turn the wall; change the parameter here to lengthen or shorten it, or remove the constraint to edit the wall freely.", to: "Its ends follow the parameters.", what: "the inspector does not say the wall can still be moved or turned" },
];

const evidence = makeEvidence({ schema: "xray.c11-wall-length.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const near = (a, b, tolerance = 1e-6) => Math.abs(a - b) <= tolerance;
const nearPt = (a, b, tolerance = 1e-6) => Array.isArray(a) && near(a[0], b[0], tolerance) && near(a[1], b[1], tolerance);
const lengthOf = (w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
const wallById = (p, id) => p.walls.find((w) => w.id === id);
const inspector = (page) => page.locator("aside.arch-inspector", { has: page.locator(".kicker", { hasText: "PARAMETRIC INSPECTOR" }) });
const panel = (page) => inspector(page).getByTestId("parameters-panel");

async function wallLength({ page, vp, check }) {
  await openDesignWorkspace(page);
  const stored = () => storedProject(page);
  const alerts = async () => flat((await page.locator("[role=alert]").allInnerTexts()).join(" | "));
  const field = async (label, text, { enter = false, within = inspector(page) } = {}) => { const f = within.getByLabel(label, { exact: true }); await typeInto(page, f, text); await page.keyboard.press(enter ? "Enter" : "Tab"); await page.waitForTimeout(500); };
  const openPanel = async () => { const d = panel(page); await d.scrollIntoViewIfNeeded(); if (!(await d.evaluate((el) => el.open))) { await d.locator("summary").click(); await page.waitForTimeout(400); } return d; };
  const pick = async (id) => {
    const tree = inspector(page).locator("details.arch-design-tree");
    if (!(await tree.evaluate((el) => el.open))) { await tree.locator("summary").scrollIntoViewIfNeeded(); await tree.locator("summary").click(); await page.waitForTimeout(300); }
    await press(page, tree.locator(`button[data-id="${id}"]`)); await page.waitForTimeout(400);
  };
  const undo = async () => { const b = page.getByRole("button", { name: /^Undo:/ }); const label = flat(await b.innerText()); await press(page, b); await page.waitForTimeout(500); return label; };
  const driven = inspector(page).getByTestId("driven-wall");
  const openTransform = async () => { const d = inspector(page).getByTestId("transform-panel"); await d.scrollIntoViewIfNeeded(); if (!(await d.evaluate((el) => el.open))) { await d.locator("summary").click(); await page.waitForTimeout(400); } return d; };
  const apply = async (ask, label) => { const t = await openTransform(); await press(page, t.getByRole("button", { name: ask, exact: true })); await page.waitForTimeout(500); const pre = page.getByTestId("affected-items-preview"); await pre.waitFor(); return { pre, go: async () => { await pre.getByRole("button", { name: label, exact: true }).click(); await page.waitForTimeout(800); } }; };

  const before = await stored();
  const wall = before.walls.find((w) => w.a[0] === 9000 && w.b[0] === 9000 && w.a[1] === 0 && w.b[1] === 6000);
  await pick(wall?.id);
  check("the building's right wall (9000, 0) to (9000, 6000) is selected from the Design objects list, alone", Boolean(wall) && /^Selected: 1 wall/.test(await selectionText(page)), await selectionText(page));
  await openPanel();
  const form = inspector(page).locator("form.arch-parameters-length");
  check("the Parameters panel offers to drive the length of the selected wall, with its current length 6000 filled in", (await form.count()) === 1 && /Drive the length of/.test(flat(await form.innerText())) && (await form.getByLabel("Wall length mm", { exact: true }).inputValue()) === "6000", { text: flat(await form.innerText()).slice(0, 120), value: await form.getByLabel("Wall length mm", { exact: true }).inputValue().catch(() => null) });

  // 1. Make the constraint.
  await field("Wall length parameter", "Length");
  await press(page, form.getByRole("button", { name: "Drive this wall's length", exact: true }));
  let p = await stored();
  check("Drive this wall's length adds one constraint and the parameter Length 6000, and the wall has not moved", p.constraints?.length === 1 && p.constraints[0].kind === "wallLength" && p.constraints[0].wallId === wall.id && p.parameters?.length === 1 && p.parameters[0].name === "Length" && p.parameters[0].value === 6000 && nearPt(wallById(p, wall.id).a, [9000, 0]) && nearPt(wallById(p, wall.id).b, [9000, 6000]), { constraints: p.constraints, parameters: p.parameters, wall: [wallById(p, wall.id).a, wallById(p, wall.id).b] });
  const says = flat(await driven.innerText().catch(() => ""));
  check("the inspector says the wall's length is driven by a wall length: Length, that it can still be moved or turned, and offers the parameter with its value", (await driven.count()) === 1 && /length is driven by a wall length: Length/.test(says) && /You can still move or turn the wall/.test(says) && (await driven.getByLabel("Parameter Length mm", { exact: true }).inputValue()) === "6000", says.slice(0, 200));
  await driven.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  await shot(page, vp.name, "01-driven-length.png", "the right wall selected after Drive this wall's length: the inspector says its length is driven by Length and offers the parameter and Remove constraint", null);

  // 2. Change the parameter.
  const revision = wallById(p, wall.id).revision;
  await field("Parameter Length mm", "8000", { enter: true, within: driven });
  p = await stored();
  check("Length set to 8000 lengthens the wall along its own direction in one step: it now runs (9000, 0) to (9000, 8000), a new revision", nearPt(wallById(p, wall.id).a, [9000, 0]) && nearPt(wallById(p, wall.id).b, [9000, 8000]) && wallById(p, wall.id).revision > revision && p.parameters[0].value === 8000, [wallById(p, wall.id).a, wallById(p, wall.id).b]);
  const label = await undo();
  p = await stored();
  check("Undo names the step (change parameters) and puts Length and the wall back to 6000", /^Undo: change parameters/.test(label) && p.parameters[0].value === 6000 && nearPt(wallById(p, wall.id).b, [9000, 6000]), { label, length: p.parameters[0].value });

  // 3. A typed end is refused (Undo clears the selection, so the wall is picked again).
  await pick(wall.id);
  await field("End Y mm", "7000");
  const refusal = await alerts();
  p = await stored();
  check("typing another end Y is refused with the wall length named, and the wall does not move", /is driven by the wall length Length: its length cannot be changed directly\. Change the parameter, or remove the constraint to edit the wall freely\./.test(refusal) && nearPt(wallById(p, wall.id).b, [9000, 6000]), { refusal, b: wallById(p, wall.id).b });

  // 4. Move and turn are allowed.
  await pick(wall.id);
  let step;
  await openTransform();
  await page.getByLabel("Move by", { exact: true }).fill("500,0"); await page.waitForTimeout(200);
  step = await apply("Move…", "Move");
  await step.go();
  p = await stored();
  check("the Move panel moves the wall 500 mm east with its length kept: (9500, 0) to (9500, 6000), and the constraint is still there", nearPt(wallById(p, wall.id).a, [9500, 0]) && nearPt(wallById(p, wall.id).b, [9500, 6000]) && p.constraints?.length === 1, [wallById(p, wall.id).a, wallById(p, wall.id).b]);
  await openTransform();
  await page.getByLabel("About the point", { exact: true }).fill("9500,0"); await page.getByLabel("Rotate by degrees", { exact: true }).fill("90"); await page.waitForTimeout(200);
  step = await apply("Rotate…", "Rotate");
  await step.go();
  p = await stored();
  const turned = wallById(p, wall.id);
  check("Rotate turns it 90 degrees about its start with its length kept: it now runs along the x axis, 6000 long, from the same start", nearPt(turned.a, [9500, 0], 1e-6) && near(lengthOf(turned), 6000, 1e-6) && near(turned.b[1], 0, 1e-6) && Math.abs(turned.b[0] - 9500) > 5999, [turned.a, turned.b]);
  await pick(wall.id);
  await field("Parameter Length mm", "7000", { enter: true, within: driven });
  p = await stored();
  check("Length set to 7000 now lengthens the wall along its new direction: 7000 long from the same start, still on the x axis", nearPt(wallById(p, wall.id).a, [9500, 0]) && near(lengthOf(wallById(p, wall.id)), 7000, 1e-6) && near(wallById(p, wall.id).b[1], 0, 1e-6), [wallById(p, wall.id).a, wallById(p, wall.id).b]);

  // 5. Scale is refused in the preview.
  await openTransform();
  await page.getByLabel("Scale by factor", { exact: true }).fill("2"); await page.waitForTimeout(200);
  step = await apply("Scale…", "Scale");
  const preText = flat(await step.pre.innerText());
  check("Scale by 2 is refused in the preview with the wall length named, and nothing changes", /driven by the wall length Length/.test(preText) && near(lengthOf(wallById(await stored(), wall.id)), 7000, 1e-6), preText.slice(0, 240));
  await step.pre.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  await shot(page, vp.name, "02-scale-refused.png", "the Scale preview for the length-driven wall: refused in words naming the wall length", null);
  await step.pre.getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(300);

  // 6. Reload, then free the wall.
  await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
  p = await stored();
  check("after a reload the design still holds the parameter Length 7000 and the wall-length constraint", p.parameters?.[0]?.value === 7000 && p.constraints?.[0]?.kind === "wallLength", { parameters: p.parameters, constraints: p.constraints });
  await pick(wall.id);
  await press(page, inspector(page).getByTestId("driven-wall").getByRole("button", { name: "Remove constraint", exact: true }));
  p = await stored();
  check("Remove constraint frees the wall where it is (7000 long on the x axis), keeps the parameter and leaves no constraint", p.constraints === undefined && p.parameters.length === 1 && near(lengthOf(wallById(p, wall.id)), 7000, 1e-6), { constraints: p.constraints, length: lengthOf(wallById(p, wall.id)) });
  await field("End X mm", "12000");
  p = await stored();
  check("and a typed end now moves the wall: its end X is 12000", near(wallById(p, wall.id).b[0], 12000), wallById(p, wall.id).b);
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
        const run = { name: `${vp.name}/wall-length${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: "wall-length", ...(b ? { break: b.what } : {}) };
        evidence.runs.push(run);
        const errors = [];
        const { context, page } = await boot(browser, vp, baseUrl, errors);
        const { check: record, finish: done } = checker(evidence, run);
        const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
        try { await wallLength({ page, vp, check }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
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
