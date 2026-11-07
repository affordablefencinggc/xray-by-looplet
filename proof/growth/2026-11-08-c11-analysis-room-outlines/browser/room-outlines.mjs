// C-11, a rectangle room's floor slab and roof follow it: browser journey. One scenario in its own browser context from the loaded demonstration design, real clicks and typing:
//   room     a rectangle room is made at (12000, 0), 4000 by 3000 (parameters Width and Depth); Add floor slab and Add roof in the constraint list put a slab and a roof on its four corners, name them as the drawing tools do and
//            select them, and the inspector says the slab (the roof) follows the room and offers Width and Depth; Width set to 6500 in the inspector moves the walls, the slab and the roof together in one step that Undo names
//            (change parameters) and gives back; the Move panel on the slab is refused in the preview with the parameters named and nothing changes; after a reload the binding is still there; deleting the slab (Delete key and
//            the preview) lets go of it, the room keeps its roof and the roof still follows; Release roof leaves an ordinary roof that stays put when Width changes
// The expected corners are written out in this file from the room's origin and the typed width and depth, and read back from the saved design and from the rectangles the plan draws (the walls', the slab's and the roof's).
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node room-outlines.mjs [http://127.0.0.1:8127/]               green run: every check must hold
//   node room-outlines.mjs [http://127.0.0.1:8127/] --expect-red  against each deliberate break (restored afterwards): each must fail a check
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, chooseTool, plan, press, selectionText, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "room-outlines.red.json" : "room-outlines.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "parameterSchema.ts", A + "parameters.ts", A + "ParametersSection.tsx", A + "parametersSection.css", A + "entityNames.ts"];
const BREAKS = [
  { file: A + "parameterSchema.ts", from: "const corners = rectangleCorners(c, width.value, depth.value);", to: "const corners = rectangleCorners(c, width.value, depth.value + 1000);", what: "a room's slab and roof are worked out 1000 mm deeper than the room" },
  { file: A + "parameterSchema.ts", from: "if (was && !sameOutline(was.points, o.points)) throw Error(drivenOutlineSentence(o.name, d.what, d.by));", to: "", what: "an edited slab or roof outline is not refused but put back" },
  { file: A + "parameterSchema.ts", from: "    o.points = d.points;\n  }\n}", to: "  }\n}", what: "a slab and a roof do not follow a parameter change" },
  { file: A + "parameterSchema.ts", from: "    if (c.slabId && gone.has(c.slabId)) delete c.slabId;", to: "    if (c.slabId && gone.has(c.slabId)) delete c.roofId;", what: "deleting the slab lets go of the room's roof instead" },
  { file: A + "parameters.ts", from: "q.slabs.push({ ...base, thickness: 150, offset: 0, material: \"Concrete\" });", to: "q.slabs.push({ ...base, thickness: 300, offset: 0, material: \"Concrete\" });", what: "the new slab has not the drawing tools' thickness" },
  { file: A + "ParametersSection.tsx", from: "onClick={() => { let made: ReturnType<typeof addRoomOutline> | undefined; run(() => { made = addRoomOutline(project, c.id, kind); return made.project; }, () => { if (made && onSelection) onSelection([made.id]); }); }}", to: "onClick={() => run(() => project)}", what: "Add floor slab and Add roof do nothing" },
  { file: A + "ParametersSection.tsx", from: "<p>This {word} follows the rectangle room {outlineRoom.widthParam} by {outlineRoom.depthParam}: its outline is the room's four corners, so it changes with the parameters. Change them here, release it from the room to edit its outline freely, or remove the room's constraint.</p>", to: "", what: "the inspector does not say a slab or roof follows its room" },
];

const evidence = makeEvidence({ schema: "xray.c11-room-outlines.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const near = (a, b, tolerance = 1e-6) => Math.abs(a - b) <= tolerance;
const nearPt = (a, b, tolerance = 1e-6) => Array.isArray(a) && near(a[0], b[0], tolerance) && near(a[1], b[1], tolerance);
const samePts = (a, b) => Array.isArray(a) && a.length === b.length && a.every((pt, i) => nearPt(pt, b[i]));
const corners = (x, y, w, d) => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];
const inspector = (page) => page.locator("aside.arch-inspector", { has: page.locator(".kicker", { hasText: "PARAMETRIC INSPECTOR" }) });
const panel = (page) => inspector(page).getByTestId("parameters-panel");

async function room({ page, vp, check }) {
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
  const openTransform = async () => { const d = inspector(page).getByTestId("transform-panel"); await d.scrollIntoViewIfNeeded(); if (!(await d.evaluate((el) => el.open))) { await d.locator("summary").click(); await page.waitForTimeout(400); } return d; };
  const slabs = (p) => p.slabs.filter((s) => s.name !== "Ground slab"), roofs = (p) => p.roofs.filter((r) => r.name !== "Main roof");
  const wallCorners = (p, c) => c.wallIds.map((id) => p.walls.find((w) => w.id === id).a);
  /** The size, in design millimetres, of the geometry the plan draws for that id (the SVG's own bounding box of its marks, strokes left out): the plan's x runs to the right and its y down the page, as the design's do. */
  const drawn = async (id) => { const els = plan(page).locator(`[data-entity-id="${id}"]`); const n = await els.count(); if (!n) return null; let w = 0, h = 0; for (let i = 0; i < n; i++) { const b = await els.nth(i).evaluate((el) => { const r = el.getBBox(); return { w: r.width, h: r.height }; }); w = Math.max(w, b.w); h = Math.max(h, b.h); } return { w, h, n }; };

  const before = await stored();
  // 1. The room.
  const open = await openPanel();
  await field("Room corner X mm", "12000"); await field("Room corner Y mm", "0");
  await press(page, open.locator("form.arch-parameters-room").getByRole("button", { name: "Make rectangle room", exact: true }));
  let p = await stored();
  const c0 = p.constraints?.[0];
  check("Make rectangle room at (12000, 0), 4000 by 3000, adds four walls, the parameters Width 4000 and Depth 3000 and one rectangle constraint with no slab and no roof", p.constraints?.length === 1 && c0.kind === "rectangle" && c0.slabId === undefined && c0.roofId === undefined && p.walls.length === before.walls.length + 4 && p.parameters.map((x) => `${x.name}=${x.value}`).join() === "Width=4000,Depth=3000" && samePts(wallCorners(p, c0), corners(12000, 0, 4000, 3000)), { constraint: c0, parameters: p.parameters });
  const row = () => open.getByTestId("constraint-row").first();
  check("the constraint list says: a rectangle room: Width by Depth, and offers Add floor slab and Add roof", /a rectangle room: Width by Depth$/.test(flat(await row().locator("span").first().innerText())) && (await row().getByRole("button", { name: /^Add a floor slab to /, exact: false }).count()) === 1 && (await row().getByRole("button", { name: /^Add a roof to /, exact: false }).count()) === 1, flat(await row().innerText()));

  // 2. The floor slab.
  await row().scrollIntoViewIfNeeded();
  await press(page, row().getByRole("button", { name: /^Add a floor slab to /, exact: false }));
  p = await stored();
  const slab = slabs(p)[0], c1 = p.constraints[0];
  check("Add floor slab puts a new slab on the room's four corners (12000, 0) (16000, 0) (16000, 3000) (12000, 3000), named Slab 2 as the Slab tool would, 150 mm of concrete, and the room names it", slabs(p).length === 1 && samePts(slab.points, corners(12000, 0, 4000, 3000)) && slab.name === "Slab 2" && slab.thickness === 150 && slab.material === "Concrete" && c1.slabId === slab.id && c1.roofId === undefined, { slab, constraint: c1 });
  check("and the slab's corners are the room's walls' corners as stored (the walls start where the slab does)", samePts(slab.points, wallCorners(p, c1)));
  const outline = inspector(page).getByTestId("driven-outline");
  const says = flat(await outline.innerText().catch(() => ""));
  check("the slab is selected and the inspector says: this floor slab follows the rectangle room Width by Depth, offers Width 4000 and Depth 3000 and Release floor slab", (await outline.count()) === 1 && /This floor slab follows the rectangle room Width by Depth: its outline is the room's four corners/.test(says) && (await outline.getByLabel("Parameter Width mm", { exact: true }).inputValue()) === "4000" && (await outline.getByLabel("Parameter Depth mm", { exact: true }).inputValue()) === "3000" && (await outline.getByRole("button", { name: "Release floor slab", exact: true }).count()) === 1 && /^Selected: 1 slab/.test(await selectionText(page)), { says: says.slice(0, 200), selection: await selectionText(page) });
  const slabSize = await drawn(slab.id);
  check("the plan draws the slab as a 4000 by 3000 mm shape (the SVG's own measure of the marks it draws for it)", !!slabSize && near(slabSize.w, 4000, 1) && near(slabSize.h, 3000, 1), slabSize);
  await outline.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  await shot(page, vp.name, "01-slab-follows-room.png", "the new floor slab selected: the inspector says it follows the rectangle room, offers Width and Depth and Release floor slab", null);

  // 3. The roof.
  const panelNow = await openPanel();
  await press(page, panelNow.getByTestId("constraint-row").first().getByRole("button", { name: /^Add a roof to /, exact: false }));
  p = await stored();
  const roof = roofs(p)[0], c2 = p.constraints[0];
  check("Add roof puts a new roof on the same four corners, named Roof 2, 450 mm eaves, four edges at 22.5 degrees, and the room names it too", roofs(p).length === 1 && samePts(roof.points, corners(12000, 0, 4000, 3000)) && roof.name === "Roof 2" && roof.eaves === 450 && roof.edges.length === 4 && roof.edges.every((e) => e.pitch === 22.5 && e.gable === false) && c2.roofId === roof.id && c2.slabId === slab.id, { roof, constraint: c2 });
  check("the constraint list now says: a rectangle room: Width by Depth, with its floor slab and roof, and offers to release each", /a rectangle room: Width by Depth, with its floor slab and roof/.test(flat(await panelNow.getByTestId("constraint-row").first().innerText())) && (await panelNow.getByTestId("constraint-row").first().getByRole("button", { name: /^Release the floor slab of /, exact: false }).count()) === 1 && (await panelNow.getByTestId("constraint-row").first().getByRole("button", { name: /^Release the roof of /, exact: false }).count()) === 1, flat(await panelNow.getByTestId("constraint-row").first().innerText()));
  const roofOutline = inspector(page).getByTestId("driven-outline");
  check("the roof is selected and the inspector says this roof follows the room", /This roof follows the rectangle room Width by Depth/.test(flat(await roofOutline.innerText().catch(() => ""))) && /^Selected: 1 roof/.test(await selectionText(page)), await selectionText(page));
  await panelNow.getByTestId("constraint-row").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  await shot(page, vp.name, "02-constraint-list.png", "the Parameters panel after Add floor slab and Add roof: the room described with its floor slab and roof, and a release button for each", null);

  // 4. A parameter change moves all three; Undo gives them back.
  const revision = p.revision, wallRev = p.walls.find((w) => w.id === c2.wallIds[0]).revision;
  await field("Parameter Width mm", "6500", { enter: true, within: roofOutline });
  p = await stored();
  const wide = corners(12000, 0, 6500, 3000);
  check("Width set to 6500 in the roof's inspector moves the four walls, the slab and the roof together: all three on (12000, 0) (18500, 0) (18500, 3000) (12000, 3000)", samePts(wallCorners(p, p.constraints[0]), wide) && samePts(slabs(p)[0].points, wide) && samePts(roofs(p)[0].points, wide), { walls: wallCorners(p, p.constraints[0]), slab: slabs(p)[0].points, roof: roofs(p)[0].points });
  check("it was one saved step, and the slab's and the roof's other fields are as they were (thickness, material, eaves, pitches)", p.revision === revision + 1 && p.walls.find((w) => w.id === c2.wallIds[0]).revision > wallRev && slabs(p)[0].thickness === 150 && slabs(p)[0].material === "Concrete" && roofs(p)[0].eaves === 450 && roofs(p)[0].edges.every((e) => e.pitch === 22.5), { revision: p.revision, was: revision });
  const widened = await drawn(slab.id);
  check("the plan now draws the slab as a 6500 by 3000 mm shape (what the screen draws, not just the stored numbers)", !!widened && near(widened.w, 6500, 1) && near(widened.h, 3000, 1), { before: slabSize, after: widened });
  await chooseTool(page, "Fit"); await page.waitForTimeout(500);
  await plan(page).scrollIntoViewIfNeeded(); await page.waitForTimeout(1200);
  await shot(page, vp.name, "03-room-after-width.png", "the plan and the live 3D view after Width 6500: the room's walls are wider and so is its roof, which follows them", null);
  const label = await undo();
  p = await stored();
  check("Undo names the step (change parameters) and puts the walls, the slab and the roof back on 4000 by 3000", /^Undo: change parameters/.test(label) && samePts(wallCorners(p, p.constraints[0]), corners(12000, 0, 4000, 3000)) && samePts(slabs(p)[0].points, corners(12000, 0, 4000, 3000)) && samePts(roofs(p)[0].points, corners(12000, 0, 4000, 3000)) && p.parameters[0].value === 4000, { label, width: p.parameters[0].value });

  // 5. The slab cannot be moved on its own.
  await pick(slab.id);
  await openTransform();
  await page.getByLabel("Move by", { exact: true }).fill("500,0"); await page.waitForTimeout(200);
  const t = await openTransform();
  await press(page, t.getByRole("button", { name: "Move" + String.fromCharCode(8230), exact: true })); await page.waitForTimeout(500);
  const pre = page.getByTestId("affected-items-preview");
  await pre.waitFor({ timeout: 10000 }).catch(async () => { await page.screenshot({ path: join(packageDir, "debug-no-preview.png") }); check("the Move preview appeared", false, { transform: flat(await t.innerText()).slice(0, 400), alerts: await alerts(), selection: await selectionText(page) }); });
  const preText = flat(await pre.innerText({ timeout: 3000 }).catch(() => ""));
  p = await stored();
  check("the Move panel on the slab is refused in the preview in a sentence naming the room's parameters, and nothing changes", /Slab 2 is driven by the parameters Width and Depth: its outline cannot be changed directly\. Change the parameter, or release the slab from the room to edit it freely\./.test(preText) && samePts(slabs(p)[0].points, corners(12000, 0, 4000, 3000)), preText.slice(0, 260));
  await pre.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  await shot(page, vp.name, "04-move-refused.png", "the Move preview for the floor slab: refused in words naming the room's parameters", null);
  await pre.getByRole("button", { name: "Cancel", exact: true }).click(); await page.waitForTimeout(300);
  // The slab's own vertex fields refuse too, in the same words.
  const vertices = inspector(page).locator("details", { has: page.locator("summary", { hasText: "Boundary vertices" }) });
  await vertices.scrollIntoViewIfNeeded(); if (!(await vertices.evaluate((el) => el.open))) { await vertices.locator("summary").click(); await page.waitForTimeout(300); }
  await field("Vertex 3 X", "17000", { within: vertices });
  const refusedVertex = await alerts();
  p = await stored();
  check("typing another X for the slab's third vertex is refused in the same sentence, and the slab does not change", /Slab 2 is driven by the parameters Width and Depth: its outline cannot be changed directly/.test(refusedVertex) && samePts(slabs(p)[0].points, corners(12000, 0, 4000, 3000)), { refusedVertex: refusedVertex.slice(0, 260) });
  await vertices.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
  await shot(page, vp.name, "05-vertex-refused.png", "a typed X for the floor slab's third vertex: refused in words naming the room's parameters, the slab unchanged", null);

  // 6. A reload.
  await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
  p = await stored();
  check("after a reload the room still names its slab and its roof, and both are on the corners", p.constraints?.[0]?.slabId === slab.id && p.constraints[0].roofId === roof.id && samePts(slabs(p)[0].points, corners(12000, 0, 4000, 3000)) && samePts(roofs(p)[0].points, corners(12000, 0, 4000, 3000)), p.constraints);

  // 7. Delete the slab: the room stays, with its roof, and the roof still follows.
  await pick(slab.id);
  await press(page, inspector(page).getByRole("button", { name: /^Delete selected/ })); await page.waitForTimeout(800);
  p = await stored();
  check("deleting the slab (Delete selected element in the inspector) removes the slab only: the room keeps its roof and four walls and has no slab",slabs(p).length === 0 && p.constraints?.length === 1 && p.constraints[0].slabId === undefined && p.constraints[0].roofId === roof.id && roofs(p).length === 1 && p.walls.length === before.walls.length + 4, p.constraints);
  const panel2 = await openPanel();
  check("the constraint list says: with its roof, and offers Add floor slab again", /a rectangle room: Width by Depth, with its roof/.test(flat(await panel2.getByTestId("constraint-row").first().innerText())) && (await panel2.getByTestId("constraint-row").first().getByRole("button", { name: /^Add a floor slab to /, exact: false }).count()) === 1, flat(await panel2.getByTestId("constraint-row").first().innerText()));
  await field("Parameter Width mm", "5000", { enter: true, within: panel2 });
  p = await stored();
  check("Width set to 5000 in the Parameters panel still moves the roof with the walls: all on (12000, 0) (17000, 0) (17000, 3000) (12000, 3000)", samePts(roofs(p)[0].points, corners(12000, 0, 5000, 3000)) && samePts(wallCorners(p, p.constraints[0]), corners(12000, 0, 5000, 3000)), { roof: roofs(p)[0].points });

  // 8. Release the roof: an ordinary roof that stays where it is.
  await press(page, panel2.getByTestId("constraint-row").first().getByRole("button", { name: /^Release the roof of /, exact: false }));
  p = await stored();
  check("Release roof keeps the roof where it is (on 5000 by 3000) and the room no longer names it", p.constraints[0].roofId === undefined && roofs(p).length === 1 && samePts(roofs(p)[0].points, corners(12000, 0, 5000, 3000)), p.constraints);
  await field("Parameter Width mm", "4500", { enter: true, within: await openPanel() });
  p = await stored();
  check("Width set to 4500 now moves the walls and leaves the released roof on 5000 by 3000", samePts(wallCorners(p, p.constraints[0]), corners(12000, 0, 4500, 3000)) && samePts(roofs(p)[0].points, corners(12000, 0, 5000, 3000)), { roof: roofs(p)[0].points });
  check("no refusal or alert was left on the page at the end", (await alerts()) === "", await alerts());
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
        const run = { name: `${vp.name}/room-outlines${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: "room-outlines", ...(b ? { break: b.what } : {}) };
        evidence.runs.push(run);
        const errors = [];
        const { context, page } = await boot(browser, vp, baseUrl, errors);
        const { check: record, finish: done } = checker(evidence, run);
        const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
        try { await room({ page, vp, check }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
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
