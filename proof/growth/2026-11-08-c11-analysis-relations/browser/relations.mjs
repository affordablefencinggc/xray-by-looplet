// C-11, wall relations (a wall kept parallel or perpendicular to another wall, the same length as it, or joined to it): browser journey. Two scenarios, each in its own browser context. The design is the loaded demonstration with four
// free walls 20 metres east of the building (Wall A (20000, 0) to (24000, 0); Wall B (20500, 2000) to (22000, 2800); Wall C (26000, 0) to (26000, 3000); Wall D (28000, 500) to (28900, 1700)), written to the browser's storage through
// the page's own fixture module; from there everything is real clicks and typing, and every number is read back from the saved design.
//   parallel  Wall B is selected: the panel offers "Relate Wall B to another wall" with nothing chosen, Joined to adds the two end choices and Parallel to takes them away, Make relation with no wall chosen is refused in a sentence;
//             Parallel to Wall A turns B to run east along A with its 1700 kept (one step, Undo names it); the inspector says what is kept and offers Select Wall A; A's end typed to (23000, 4000) turns A and B follows in the same
//             step ((20500, 2000) to (21520, 3360)); Undo puts both back; a typed end of B that would turn it is refused naming the relation, a typed end along its own line is taken; A turned again, B follows; the Scale panel lengthens
//             B along its line (allowed), Rotate on B alone is refused in the preview, Move is allowed; a reload keeps the relation; Remove constraint frees B where it is and the same typed end then moves it
//   chain     relations made in the reverse of their dependency order (B joined by its start to A's end; A the same length as C; C perpendicular to D, to D's right as C ran): the Parameters panel lists them in words and does not offer a
//             relation for a wall that is driven; Scale lengthens C on its own line and A and then B follow in the same step; D (free, the root) turned east turns C with it; a typed length of A, a typed start of B and a typed end that turns C
//             are each refused naming the relation; a relation that would make D depend on B is refused as a circle in a sentence naming the walls; removing A's relation frees A and B still follows A; the relations survive a reload
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node relations.mjs [http://127.0.0.1:8127/]               green run: every check must hold
//   node relations.mjs [http://127.0.0.1:8127/] --expect-red  against each deliberate break (restored afterwards): each must fail a check
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, chooseTool, plan, press, selectionText, storedProject, toClient, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid: a viewport name part, or a scenario name
const runViewports = viewports.filter((v) => !only || v.name.includes(only) || !viewports.some((w) => w.name.includes(only)));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "relations.red.json" : "relations.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "parameterSchema.ts", A + "parameters.ts", A + "ParametersSection.tsx", A + "parametersSection.css", A + "wallRelations.fixture.ts"];
const WITH_JOURNEY_BREAKS = [
  { file: A + "parameterSchema.ts", from: "const s = c.sense ?? 1, ux", to: "const s = 1, ux", what: "a stored sense is ignored: a wall always runs to the left of a perpendicular base" },
  { file: A + "parameterSchema.ts", from: "b: [w.a[0] + (wx / wl) * bl, w.a[1] + (wy / wl) * bl], by: c };", to: "b: [w.a[0] + (bx / bl) * bl, w.a[1] + (by / bl) * bl], by: c };", what: "a wall of the same length takes the base wall's direction too" },
  { file: A + "parameterSchema.ts", from: "const a: Point = c.end === \"a\" ? [at[0], at[1]]", to: "const a: Point = c.end === \"b\" ? [at[0], at[1]]", what: "a joined wall's start does not move to the base wall's end" },
  { file: A + "parameterSchema.ts", from: "const waitsFor = (c: Constraint, baseId: string) => !out.has(baseId) &&", to: "const waitsFor = (c: Constraint, baseId: string) => false &&", what: "a wall does not wait for a base wall that another constraint still has to place" },
  { file: A + "parameterSchema.ts", from: "if (was && (!near(was.a, w.a) || !near(was.b, w.b))) throw Error(drivenSentence(w.name, d.by, draft));", to: "if (false) throw Error(drivenSentence(w.name, d.by, draft));", what: "an edit of what a constraint fixes is not refused" },
  { file: A + "parameterSchema.ts", from: "that end cannot be moved directly. Move the ${endWord(by.baseEnd)} of ${base}", to: "that end cannot be moved directly. Move ${base}", what: "the joined refusal does not say which end of the base wall to move" },
  { file: A + "parameters.ts", from: "if (dependsOn(p, base.id, w.id)) throw Error(", to: "if (false) throw Error(", what: "a relation that would make two walls depend on each other is not noticed" },
  { file: A + "parameters.ts", from: "...(sensed ? { sense: relationSense(input.relation as \"parallel\" | \"perpendicular\", w, base) } : {}),", to: "...(sensed ? { sense: 1 as const } : {}),", what: "a relation always records that the wall runs the same way, or to the left" },
  { file: A + "ParametersSection.tsx", from: "run(() => addWallRelation(project, { wallId: wall.id, baseWallId: relationBase, relation, ...(relation === \"joined\" ? { end: relationEnd, baseEnd: relationBaseEnd } : {}) }).project)", to: "run(() => project)", what: "Make relation does nothing" },
  { file: A + "ParametersSection.tsx", from: "...(relation === \"joined\" ? { end: relationEnd, baseEnd: relationBaseEnd } : {})", to: "...({})", what: "the ends to join are not sent" },
  { file: A + "ParametersSection.tsx", from: "onClick={() => onSelection([driver.baseWallId])}", to: "onClick={() => onSelection([driver.id])}", what: "Select the base wall selects the driven wall again" },
  { file: A + "ParametersSection.tsx", from: "onClick={() => run(() => removeConstraint(project, driver.id))}>Remove constraint</button>\n      </section>\n    );\n  }\n  if (part === \"object\")", to: "onClick={() => {}}>Remove constraint</button>\n      </section>\n    );\n  }\n  if (part === \"object\")", what: "Remove constraint on a related wall does nothing" },
];
const BREAKS = WITH_JOURNEY_BREAKS;

const evidence = makeEvidence({ schema: "xray.c11-relations.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const ELLIPSIS = String.fromCharCode(8230);
const nearN = (a, b, tolerance = 1e-6) => Math.abs(a - b) <= tolerance;
const nearPt = (a, b, tolerance = 1e-6) => Array.isArray(a) && nearN(a[0], b[0], tolerance) && nearN(a[1], b[1], tolerance);
const lengthOf = (w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
const inspector = (page) => page.locator("aside.arch-inspector", { has: page.locator(".kicker", { hasText: "PARAMETRIC INSPECTOR" }) });
const panel = (page) => inspector(page).getByTestId("parameters-panel");

// The four free walls as the fixture seeds them. The expected numbers below are worked out here from these and the relations, not read from the application.
const FREE = {
  A: { id: "relation-wall-a", a: [20000, 0], b: [24000, 0] },
  B: { id: "relation-wall-b", a: [20500, 2000], b: [22000, 2800] },
  C: { id: "relation-wall-c", a: [26000, 0], b: [26000, 3000] },
  D: { id: "relation-wall-d", a: [28000, 500], b: [28900, 1700] },
};
const wallOf = (p, key) => p.walls.find((w) => w.id === FREE[key].id);
const is = (p, key, a, b, tolerance = 1e-6) => nearPt(wallOf(p, key).a, a, tolerance) && nearPt(wallOf(p, key).b, b, tolerance);
const where = (p) => Object.fromEntries(Object.keys(FREE).map((k) => [k, [wallOf(p, k).a, wallOf(p, k).b]]));
const relationOf = (p, key) => (p.constraints ?? []).find((c) => c.kind === "wallRelation" && c.wallId === FREE[key].id);

/** The design written to the browser's storage through the page's own fixture module, then the Design workspace opened on it. */
async function seed(page) {
  const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
  await page.evaluate(async (id) => {
    const { relationDesign } = await import("/src/studio/architect/wallRelations.fixture.ts");
    localStorage.setItem("xray:architect:v1:" + encodeURIComponent(id), JSON.stringify(relationDesign(id)));
    localStorage.removeItem("xray:architect:history:v1:" + encodeURIComponent(id));
  }, jobId);
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
  await plan(page).waitFor(); await page.waitForTimeout(800);
}
/** The same after a reload (the saved design is already there). */
async function reopen(page) {
  await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
  await plan(page).waitFor(); await page.waitForTimeout(800);
}

function tools(page) {
  const stored = () => storedProject(page);
  const alerts = async () => flat((await page.locator("[role=alert]").allInnerTexts()).join(" | "));
  const field = async (label, text, { enter = false, within = inspector(page) } = {}) => { const f = within.getByLabel(label, { exact: true }); await typeInto(page, f, text); await page.keyboard.press(enter ? "Enter" : "Tab"); await page.waitForTimeout(500); };
  const openPanel = async () => { const d = panel(page); await d.scrollIntoViewIfNeeded(); if (!(await d.evaluate((el) => el.open))) { await d.locator("summary").click(); await page.waitForTimeout(400); } return d; };
  const pick = async (id) => {
    const tree = inspector(page).locator("details.arch-design-tree");
    if (!(await tree.evaluate((el) => el.open))) { await tree.locator("summary").scrollIntoViewIfNeeded(); await tree.locator("summary").click(); await page.waitForTimeout(300); }
    await press(page, tree.locator(`button[data-id="${id}"]`)); await page.waitForTimeout(400);
  };
  const undoLabel = async () => flat(await page.getByRole("button", { name: /^Undo:/ }).innerText());
  const undo = async () => { const b = page.getByRole("button", { name: /^Undo:/ }); const label = flat(await b.innerText()); await press(page, b); await page.waitForTimeout(500); return label; };
  const driven = inspector(page).getByTestId("driven-wall");
  const form = () => inspector(page).locator("form.arch-parameters-relation");
  const openTransform = async () => { const d = inspector(page).getByTestId("transform-panel"); await d.scrollIntoViewIfNeeded(); if (!(await d.evaluate((el) => el.open))) { await d.locator("summary").click(); await page.waitForTimeout(400); } return d; };
  const apply = async (ask, label) => { const t = await openTransform(); await press(page, t.getByRole("button", { name: ask, exact: true })); await page.waitForTimeout(500); const pre = page.getByTestId("affected-items-preview"); await pre.waitFor(); return { pre, go: async () => { await pre.getByRole("button", { name: label, exact: true }).click(); await page.waitForTimeout(800); }, cancel: async () => { await pre.getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(300); } }; };
  /** Select a free wall and make a relation for it with the panel's form. */
  async function relate(key, { relation, base, end, baseEnd }) {
    await pick(FREE[key].id);
    await openPanel();
    const f = form();
    await f.getByLabel("Wall relation", { exact: true }).selectOption(relation);
    await f.getByLabel("Relation base wall", { exact: true }).selectOption(FREE[base].id);
    if (relation === "joined") { await f.getByLabel("Relation wall end", { exact: true }).selectOption(end); await f.getByLabel("Relation base end", { exact: true }).selectOption(baseEnd); }
    await press(page, f.getByRole("button", { name: "Make relation", exact: true }));
  }
  const fit = async () => { await chooseTool(page, "Fit"); await page.waitForTimeout(500); await plan(page).scrollIntoViewIfNeeded(); await page.waitForTimeout(1200); };
  /** The plan panned (a right drag, as a person does) to put the middle of the free walls in the middle of the plan, then zoomed (the wheel) about it, so a capture shows them large. */
  const zoomOnFree = async () => {
    const from = await toClient(page, [24500, 1800]);
    const mid = await plan(page).evaluate((svg) => { const r = svg.getBoundingClientRect(); return { x: r.x + r.width / 2 }; });
    await page.mouse.move(from.x, from.y); await page.mouse.down({ button: "right" });
    await page.mouse.move((from.x + mid.x) / 2, from.y, { steps: 6 }); await page.mouse.move(mid.x, from.y, { steps: 6 });
    await page.mouse.up({ button: "right" }); await page.waitForTimeout(500);
    await plan(page).evaluate((svg, c) => { for (let i = 0; i < 8; i++) svg.dispatchEvent(new WheelEvent("wheel", { deltaY: -100, clientX: c.x, clientY: c.y, bubbles: true, cancelable: true })); }, { x: mid.x, y: from.y });
    await page.waitForTimeout(900);
  };
  return { stored, alerts, field, openPanel, pick, undoLabel, undo, driven, form, openTransform, apply, relate, fit, zoomOnFree };
}

async function parallel({ page, vp, check }) {
  const t = tools(page);
  await seed(page);
  let p = await t.stored();
  check("the saved design is the demonstration with the four free walls A, B, C and D where they were seeded, and no constraint", p.constraints === undefined && is(p, "A", FREE.A.a, FREE.A.b) && is(p, "B", FREE.B.a, FREE.B.b) && is(p, "C", FREE.C.a, FREE.C.b) && is(p, "D", FREE.D.a, FREE.D.b), where(p));

  // 1. The form.
  await t.pick(FREE.B.id);
  check("Wall B is selected from the Design objects list, alone", /^Selected: 1 wall/.test(await selectionText(page)), await selectionText(page));
  const pnl = await t.openPanel();
  const form = t.form();
  const relationBox = form.getByLabel("Wall relation", { exact: true }), baseBox = form.getByLabel("Relation base wall", { exact: true });
  check("the Parameters panel offers a relation for the selected wall: Relate Wall B to another wall, Parallel to, no other wall chosen yet, and no end choices", (await form.count()) === 1 && /Relate Wall B to another wall/.test(flat(await form.innerText())) && (await relationBox.inputValue()) === "parallel" && (await baseBox.inputValue()) === "" && (await form.getByLabel("Relation wall end", { exact: true }).count()) === 0, { text: flat(await form.innerText()).slice(0, 140) });
  await relationBox.selectOption("joined");
  check("choosing Joined to adds the two end choices (the end of Wall B to join, and the other wall's end)", (await form.getByLabel("Relation wall end", { exact: true }).count()) === 1 && (await form.getByLabel("Relation base end", { exact: true }).count()) === 1);
  await relationBox.selectOption("parallel");
  check("choosing Parallel to again takes them away", (await form.getByLabel("Relation wall end", { exact: true }).count()) === 0 && (await form.getByLabel("Relation base end", { exact: true }).count()) === 0);
  check("the other-wall choice lists the other walls of the level by name (Wall A, Wall C and Wall D among them) and not Wall B itself", await baseBox.evaluate((el, id) => { const names = [...el.options].map((o) => o.textContent); return names.includes("Wall A") && names.includes("Wall C") && names.includes("Wall D") && !names.includes("Wall B") && ![...el.options].some((o) => o.value === id); }, FREE.B.id), await baseBox.evaluate((el) => [...el.options].map((o) => o.textContent)));

  // 2. Nothing chosen is refused.
  const revision0 = p.revision;
  await press(page, form.getByRole("button", { name: "Make relation", exact: true }));
  const said = await t.alerts();
  p = await t.stored();
  check("Make relation with no other wall chosen is refused in a sentence (Choose the wall it is to be related to.) and nothing is saved", /Choose the wall it is to be related to\./.test(said) && p.constraints === undefined && p.revision === revision0, { said: said.slice(0, 200), revision: p.revision });

  // 3. Wall B parallel to Wall A.
  await baseBox.selectOption(FREE.A.id);
  await press(page, form.getByRole("button", { name: "Make relation", exact: true }));
  p = await t.stored();
  const c = relationOf(p, "B");
  check("Make relation stores one wall relation, Wall B parallel to Wall A running the same way (sense 1), and Wall B now runs (20500, 2000) to (22200, 2000): east along Wall A with its length 1700 kept", p.constraints?.length === 1 && c?.relation === "parallel" && c.baseWallId === FREE.A.id && c.sense === 1 && is(p, "B", [20500, 2000], [22200, 2000]) && is(p, "A", FREE.A.a, FREE.A.b) && nearN(lengthOf(wallOf(p, "B")), 1700), { constraints: p.constraints, walls: where(p) });
  check("it was one saved step that Undo names (add constraint)", p.revision === revision0 + 1 && /^Undo: add constraint/.test(await t.undoLabel()), { before: revision0, after: p.revision, label: await t.undoLabel() });
  const says = flat(await t.driven.innerText().catch(() => ""));
  check("the inspector says Wall B is kept parallel to Wall A and its direction follows Wall A, that it can still be moved or lengthened along its line, and offers Select Wall A and Remove constraint", (await t.driven.count()) === 1 && /This wall is kept parallel to Wall A: its direction follows Wall A\./.test(says) && /You can still move the wall or lengthen it along its line/.test(says) && (await t.driven.getByRole("button", { name: "Select Wall A", exact: true }).count()) === 1 && (await t.driven.getByRole("button", { name: "Remove constraint", exact: true }).count()) === 1, says.slice(0, 280));
  check("the Constraints list says it in words: a wall relation: Wall B parallel to Wall A", /a wall relation: Wall B parallel to Wall A/.test(flat(await pnl.getByTestId("constraint-row").first().innerText())), flat(await pnl.getByTestId("constraint-row").first().innerText()));
  check("and a wall that is driven is not offered a second relation: the form is gone", (await t.form().count()) === 0);
  await t.driven.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  await shot(page, vp.name, "01-parallel-made.png", "Wall B selected after Make relation (Parallel to Wall A): the inspector says what the relation keeps and what stays free, and offers Select Wall A and Remove constraint", null);

  // 4. Turn Wall A: Wall B follows in the same step.
  await press(page, t.driven.getByRole("button", { name: "Select Wall A", exact: true }));
  check("Select Wall A selects the base wall: the inspector shows Wall A", (await inspector(page).getByLabel("Wall name", { exact: true }).inputValue()) === "Wall A" && (await t.driven.count()) === 0, await inspector(page).getByLabel("Wall name", { exact: true }).inputValue());
  await t.field("End X mm", "23000");
  p = await t.stored();
  check("Wall A's end X typed as 23000 shortens it to 3000 (a free wall) and Wall B, still parallel, does not move", is(p, "A", [20000, 0], [23000, 0]) && is(p, "B", [20500, 2000], [22200, 2000]), where(p));
  const revision1 = p.revision;
  await t.field("End Y mm", "4000");
  p = await t.stored();
  check("its end Y typed as 4000 turns it to run along (0.6, 0.8) and Wall B follows in the same step: still starting at (20500, 2000), still 1700 long, now ending at (21520, 3360)", is(p, "A", [20000, 0], [23000, 4000]) && is(p, "B", [20500, 2000], [21520, 3360]) && nearN(lengthOf(wallOf(p, "B")), 1700) && p.revision === revision1 + 1, { walls: where(p), before: revision1, after: p.revision });
  await t.fit(); await t.zoomOnFree();
  await shot(page, vp.name, "02-parallel-turned.png", "the plan and the live 3D view after Wall A was turned to run along (0.6, 0.8): Wall B, kept parallel, turned with it", null);
  const label = await t.undo();
  p = await t.stored();
  check("one Undo puts Wall A back to (23000, 0) and Wall B back to (22200, 2000) together, with the relation still there", is(p, "A", [20000, 0], [23000, 0]) && is(p, "B", [20500, 2000], [22200, 2000]) && p.constraints?.length === 1, { label, walls: where(p) });

  // 5. Edits of Wall B.
  await t.pick(FREE.B.id);
  await t.field("End Y mm", "2500");
  const refusal = await t.alerts();
  p = await t.stored();
  check("a typed end Y that would turn Wall B is refused naming the relation (Wall B is kept parallel to Wall A: its direction cannot be changed directly. Turn Wall A, or remove the relation to edit Wall B freely.) and Wall B does not move", /Wall B is kept parallel to Wall A: its direction cannot be changed directly\. Turn Wall A, or remove the relation to edit Wall B freely\./.test(refusal) && is(p, "B", [20500, 2000], [22200, 2000]), { refusal: refusal.slice(0, 260), walls: where(p) });
  await page.getByText("Turn Wall A, or remove the relation", { exact: false }).first().scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(200);
  await shot(page, vp.name, "03-parallel-refused.png", "a typed end of Wall B that would turn it, refused in words naming the relation and what to do", null);
  await t.field("End X mm", "23000");
  p = await t.stored();
  check("a typed end X along Wall B's own line is taken: Wall B is now (20500, 2000) to (23000, 2000), 2500 long, and still parallel to Wall A", is(p, "B", [20500, 2000], [23000, 2000]) && p.constraints?.length === 1, where(p));

  // 6. A turns again; the Scale, Rotate and Move panels.
  await t.pick(FREE.A.id);
  await t.field("End Y mm", "4000");
  p = await t.stored();
  check("Wall A turned again to (23000, 4000): Wall B keeps its start and its length 2500 and runs along (0.6, 0.8): it ends at (22000, 4000)", is(p, "A", [20000, 0], [23000, 4000]) && is(p, "B", [20500, 2000], [22000, 4000]), where(p));
  await t.pick(FREE.B.id);
  await t.openTransform();
  await page.getByLabel("About the point", { exact: true }).fill("20500,2000"); await page.getByLabel("Scale by factor", { exact: true }).fill("2"); await page.waitForTimeout(200);
  let step = await t.apply("Scale" + ELLIPSIS, "Scale");
  await step.go();
  p = await t.stored();
  check("Scale by 2 about Wall B's start lengthens it along its line (allowed): 5000 long, (20500, 2000) to (23500, 6000), and the relation is still there", is(p, "B", [20500, 2000], [23500, 6000]) && p.constraints?.length === 1, where(p));
  await t.openTransform();
  await page.getByLabel("About the point", { exact: true }).fill("20500,2000"); await page.getByLabel("Rotate by degrees", { exact: true }).fill("10"); await page.waitForTimeout(200);
  step = await t.apply("Rotate" + ELLIPSIS, "Rotate");
  const preText = flat(await step.pre.innerText());
  check("Rotate on Wall B alone is refused in the preview naming the relation, and nothing changes", /Wall B is kept parallel to Wall A: its direction cannot be changed directly/.test(preText) && is(await t.stored(), "B", [20500, 2000], [23500, 6000]), preText.slice(0, 240));
  await step.pre.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  await step.cancel();
  await t.openTransform();
  await page.getByLabel("Move by", { exact: true }).fill("500,0"); await page.waitForTimeout(200);
  step = await t.apply("Move" + ELLIPSIS, "Move");
  await step.go();
  p = await t.stored();
  check("Move by 500, 0 moves Wall B east with its direction and length kept: (21000, 2000) to (24000, 6000), and the relation is still there", is(p, "B", [21000, 2000], [24000, 6000]) && p.constraints?.length === 1, where(p));

  // 7. A reload, then free the wall.
  await reopen(page);
  p = await t.stored();
  check("after a reload the design still holds the relation (Wall B parallel to Wall A, sense 1) and Wall B where it was", p.constraints?.length === 1 && relationOf(p, "B")?.relation === "parallel" && relationOf(p, "B")?.sense === 1 && is(p, "B", [21000, 2000], [24000, 6000]), { constraints: p.constraints, walls: where(p) });
  await t.pick(FREE.B.id);
  await press(page, t.driven.getByRole("button", { name: "Remove constraint", exact: true }));
  p = await t.stored();
  check("Remove constraint frees Wall B where it is and leaves no constraint", p.constraints === undefined && is(p, "B", [21000, 2000], [24000, 6000]), { constraints: p.constraints, walls: where(p) });
  await t.field("End Y mm", "2500");
  p = await t.stored();
  check("and the end Y that was refused is now taken: Wall B ends at (24000, 2500)", is(p, "B", [21000, 2000], [24000, 2500]), where(p));
}

async function chain({ page, vp, check }) {
  const t = tools(page);
  await seed(page);
  let p = await t.stored();
  check("the saved design is the demonstration with the four free walls where they were seeded, and no constraint", p.constraints === undefined && is(p, "A", FREE.A.a, FREE.A.b) && is(p, "D", FREE.D.a, FREE.D.b), where(p));

  // 1. Three relations, made in the reverse of their dependency order: B joined to A, A the same length as C, C perpendicular to D.
  let revision = p.revision;
  await t.relate("B", { relation: "joined", base: "A", end: "a", baseEnd: "b" });
  p = await t.stored();
  let c = relationOf(p, "B");
  check("Wall B joined by its start to the end of Wall A: B's start goes to A's end (24000, 0) and its end (22000, 2800) stays", c?.relation === "joined" && c.end === "a" && c.baseEnd === "b" && c.baseWallId === FREE.A.id && c.sense === undefined && is(p, "B", [24000, 0], [22000, 2800]) && is(p, "A", FREE.A.a, FREE.A.b) && p.revision === revision + 1, { constraint: c, walls: where(p) });
  revision = p.revision;
  await t.relate("A", { relation: "equalLength", base: "C" });
  p = await t.stored();
  c = relationOf(p, "A");
  check("Wall A the same length as Wall C (3000): A keeps its start and direction and is now (20000, 0) to (23000, 0), and Wall B's start follows A's end to (23000, 0) in the same step", c?.relation === "equalLength" && c.baseWallId === FREE.C.id && is(p, "A", [20000, 0], [23000, 0]) && is(p, "B", [23000, 0], [22000, 2800]) && p.revision === revision + 1, { constraint: c, walls: where(p) });
  revision = p.revision;
  await t.relate("C", { relation: "perpendicular", base: "D" });
  p = await t.stored();
  c = relationOf(p, "C");
  // D runs (0.6, 0.8); its left is (0.8, -0.6); C ran south (0, 1), to D's right (dot -0.6), so it keeps running to D's right: (-0.8, 0.6) for 3000 from (26000, 0).
  check("Wall C perpendicular to Wall D: C ran to D's right, so sense -1, and C keeps its start and length 3000 and runs (-0.8, 0.6): (26000, 0) to (23600, 1800)", c?.relation === "perpendicular" && c.baseWallId === FREE.D.id && c.sense === -1 && is(p, "C", [26000, 0], [23600, 1800], 1e-6) && nearN(lengthOf(wallOf(p, "C")), 3000) && p.revision === revision + 1, { constraint: c, walls: where(p) });
  check("Wall A and Wall B are unchanged by it (A keeps its length 3000, B's start is A's end)", is(p, "A", [20000, 0], [23000, 0]) && is(p, "B", [23000, 0], [22000, 2800]), where(p));

  // 2. The panel lists them in words and does not offer a relation for a driven wall.
  const pnl = await t.openPanel();
  const rows = (await pnl.getByTestId("constraint-row").allInnerTexts()).map(flat).join(" | ");
  check("the Constraints list says each relation in words (joined by its start to the end of Wall A; the same length as Wall C; perpendicular to Wall D)", /a wall relation: Wall B joined by its start to the end of Wall A/.test(rows) && /a wall relation: Wall A the same length as Wall C/.test(rows) && /a wall relation: Wall C perpendicular to Wall D/.test(rows) && (await pnl.getByTestId("constraint-row").count()) === 3, rows);
  await t.pick(FREE.A.id);
  const drivenA = flat(await t.driven.innerText().catch(() => ""));
  check("Wall A (driven) is not offered a relation, and the inspector says it is kept the same length as Wall C: its length follows Wall C", (await t.form().count()) === 0 && /This wall is kept the same length as Wall C: its length follows Wall C\. You can still move or turn the wall\./.test(drivenA), drivenA.slice(0, 240));
  await t.pick(FREE.B.id);
  const drivenB = flat(await t.driven.innerText().catch(() => ""));
  check("the inspector says Wall B's start is joined to the end of Wall A and follows it, and that the other end is its own", /The start of this wall is joined to the end of Wall A and follows it\. The other end is the wall's own/.test(drivenB), drivenB.slice(0, 240));

  // 3. Scale lengthens Wall C on its own line: A and then B follow in the same step.
  await t.pick(FREE.C.id);
  await t.openTransform();
  revision = (await t.stored()).revision;
  await page.getByLabel("About the point", { exact: true }).fill("26000,0"); await page.getByLabel("Scale by factor", { exact: true }).fill("2"); await page.waitForTimeout(200);
  const step = await t.apply("Scale" + ELLIPSIS, "Scale");
  await step.go();
  p = await t.stored();
  check("Scale by 2 about Wall C's start lengthens it along its direction to 6000: (26000, 0) to (21200, 3600); Wall A, the same length, is 6000 long: (20000, 0) to (26000, 0); Wall B's start follows A's end to (26000, 0); all in ONE saved step", is(p, "C", [26000, 0], [21200, 3600]) && is(p, "A", [20000, 0], [26000, 0]) && is(p, "B", [26000, 0], [22000, 2800]) && p.revision === revision + 1 && p.constraints?.length === 3, { walls: where(p), before: revision, after: p.revision });
  await t.fit(); await t.zoomOnFree();
  await shot(page, vp.name, "04-chain-scaled.png", "the plan and the live 3D view after Wall C was scaled to 6000: Wall A (the same length) and Wall B (joined to A's end) followed in the same step", null);
  const label = await t.undo();
  p = await t.stored();
  check("one Undo puts all three walls back (C 3000 long, A 3000, B's start at (23000, 0))", is(p, "C", [26000, 0], [23600, 1800]) && is(p, "A", [20000, 0], [23000, 0]) && is(p, "B", [23000, 0], [22000, 2800]), { label, walls: where(p) });
  // Scale again (the Undo cleared the selection) so the rest runs on the long chain.
  await t.pick(FREE.C.id);
  await t.openTransform();
  await page.getByLabel("About the point", { exact: true }).fill("26000,0"); await page.getByLabel("Scale by factor", { exact: true }).fill("2"); await page.waitForTimeout(200);
  const again = await t.apply("Scale" + ELLIPSIS, "Scale");
  await again.go();

  // 4. The root turns: D (free) typed to run east turns C with it.
  await t.pick(FREE.D.id);
  await t.field("End X mm", "29500");
  await t.field("End Y mm", "500");
  p = await t.stored();
  check("Wall D (free) typed to end at (29500, 500) runs east, 1500 long; Wall C, perpendicular to D and to its right, now runs south, 6000 long: (26000, 0) to (26000, 6000); Wall A and Wall B are unchanged", is(p, "D", [28000, 500], [29500, 500]) && is(p, "C", [26000, 0], [26000, 6000], 1e-6) && is(p, "A", [20000, 0], [26000, 0]) && is(p, "B", [26000, 0], [22000, 2800]), where(p));

  // 5. Refusals, each naming the relation.
  await t.pick(FREE.A.id);
  await t.field("End X mm", "25000");
  let refusal = await t.alerts();
  p = await t.stored();
  check("a typed length of Wall A is refused: Wall A is kept the same length as Wall C: its length cannot be changed directly. Change Wall C, or remove the relation to edit Wall A freely. Wall A does not move", /Wall A is kept the same length as Wall C: its length cannot be changed directly\. Change Wall C, or remove the relation to edit Wall A freely\./.test(refusal) && is(p, "A", [20000, 0], [26000, 0]), { refusal: refusal.slice(0, 260), walls: where(p) });
  await page.getByText("Change Wall C, or remove the relation", { exact: false }).first().scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(200);
  await shot(page, vp.name, "05-chain-refused.png", "a typed end of Wall A (kept the same length as Wall C) refused in words naming the relation and the wall to change", null);
  await t.pick(FREE.B.id);
  await t.field("Start X mm", "100");
  refusal = await t.alerts();
  p = await t.stored();
  check("a typed start of Wall B is refused: The start of Wall B is joined to the end of Wall A: that end cannot be moved directly. Move the end of Wall A, or remove the relation to edit Wall B freely. Wall B does not move", /The start of Wall B is joined to the end of Wall A: that end cannot be moved directly\. Move the end of Wall A, or remove the relation to edit Wall B freely\./.test(refusal) && is(p, "B", [26000, 0], [22000, 2800]), { refusal: refusal.slice(0, 280), walls: where(p) });
  await t.field("End X mm", "21000");
  p = await t.stored();
  check("but Wall B's free end can be typed: its end X 21000 moves it to (26000, 0) to (21000, 2800)", is(p, "B", [26000, 0], [21000, 2800]), where(p));
  await t.pick(FREE.C.id);
  await t.field("End X mm", "25000");
  refusal = await t.alerts();
  p = await t.stored();
  check("a typed end of Wall C that would turn it is refused: Wall C is kept perpendicular to Wall D: its direction cannot be changed directly. Turn Wall D, or remove the relation to edit Wall C freely. Wall C does not move", /Wall C is kept perpendicular to Wall D: its direction cannot be changed directly\. Turn Wall D, or remove the relation to edit Wall C freely\./.test(refusal) && is(p, "C", [26000, 0], [26000, 6000], 1e-6), { refusal: refusal.slice(0, 280), walls: where(p) });

  // 6. A circle.
  await t.relate("D", { relation: "parallel", base: "B" });
  const circle = await t.alerts();
  p = await t.stored();
  check("making free Wall D parallel to Wall B is refused as a circle in a sentence naming both walls (Wall B already depends on Wall D, and they would depend on each other in a circle), and nothing changes", /Wall D cannot be kept in a relation to Wall B: Wall B already depends on Wall D, and they would depend on each other in a circle\./.test(circle) && p.constraints?.length === 3 && is(p, "D", [28000, 500], [29500, 500]), { circle: circle.slice(0, 260), constraints: p.constraints?.length });

  // 7. Freeing Wall A: B still follows A.
  await t.pick(FREE.A.id);
  await press(page, t.driven.getByRole("button", { name: "Remove constraint", exact: true }));
  p = await t.stored();
  check("Remove constraint on Wall A frees it where it is (6000 long) and leaves two relations", p.constraints?.length === 2 && relationOf(p, "A") === undefined && is(p, "A", [20000, 0], [26000, 0]), { constraints: p.constraints?.length, walls: where(p) });
  await t.field("End X mm", "25000");
  p = await t.stored();
  check("and a typed end of Wall A is now taken: A is (20000, 0) to (25000, 0) and Wall B, joined to A's end, follows: its start is (25000, 0)", is(p, "A", [20000, 0], [25000, 0]) && is(p, "B", [25000, 0], [21000, 2800]), where(p));

  // 8. A reload.
  await reopen(page);
  p = await t.stored();
  check("after a reload the design holds the two relations that are left (Wall B joined to Wall A by start and end; Wall C perpendicular to Wall D, sense -1) and every wall where it was", p.constraints?.length === 2 && relationOf(p, "B")?.relation === "joined" && relationOf(p, "C")?.sense === -1 && is(p, "A", [20000, 0], [25000, 0]) && is(p, "B", [25000, 0], [21000, 2800]) && is(p, "C", [26000, 0], [26000, 6000]) && is(p, "D", [28000, 500], [29500, 500]), { constraints: p.constraints?.length, walls: where(p) });
}

const SCENARIOS = [["parallel", parallel], ["chain", chain]];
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
        for (const [scenario, body] of SCENARIOS) {
          if (only && !viewports.some((w) => w.name.includes(only)) && scenario !== only) continue;
          const run = { name: `${vp.name}/${scenario}${b ? ` (${b.what})` : ""}`, viewport: vp, scenario, ...(b ? { break: b.what } : {}) };
          evidence.runs.push(run);
          const errors = [];
          const { context, page } = await boot(browser, vp, baseUrl, errors);
          const { check: record, finish: done } = checker(evidence, run);
          const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
          try { await body({ page, vp, check }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
          const { total, failed } = done();
          run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${clean(e)}`));
          console.log(`${red ? (failed.length ? "RED  " : "held ") : failed.length ? "FAIL " : "ok   "}${run.name}: ${total - failed.length}/${total} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
          for (const f of failed) console.log(`       - ${clean(f.name)}${process.env.JOURNEY_DEBUG ? " :: " + String(JSON.stringify(f.detail) ?? "").slice(0, 400) : ""}`);
          await context.close();
        }
      }
    });
    // A break only has to be caught by the scenarios that reach it: a scenario that does not reach it holds.
    if (b) {
      const wentRed = new Set(evidence.checks.filter((c) => c.run.includes(`(${b.what})`) && !c.ok).map((c) => c.run)), all = evidence.runs.filter((r) => r.break === b.what).length;
      console.log(`${wentRed.size ? "CAUGHT" : "NOT CAUGHT"}: ${b.what} (${wentRed.size} of ${all} runs went red)`);
    }
  }
  const failedAll = evidence.checks.filter((c) => !c.ok);
  if (red) { if (!cases.every(({ b }) => evidence.checks.some((c) => c.run.includes(`(${b.what})`) && !c.ok))) throw new Error("a break was not caught"); }
  else if (failedAll.length || evidence.browserErrors.length) throw new Error(`${failedAll.length} checks failed, ${evidence.browserErrors.length} browser errors`);
} catch (e) { failure = e; }
await browser.close();
finish(evidence, resultPath, failure);
console.log(failure ? "FAIL: " + clean(failure.message) : red ? "every break was caught" : "PASS: all checks held");
process.exitCode = failure ? 1 : 0;
