// C-11 parameters (the chief's order of 2026-10-30), browser journey. Four scenarios, each in its own browser context from the loaded demonstration design, driven with real clicks and typing:
//   room      a rectangle room is made from two parameters (Width 4200, Depth 3000) at a typed corner: four walls at the places the parameters give (computed here), a changed Width moves the walls it drives in one step, a door
//             on the room's wall keeps its place, a Width that would put the door outside its wall is refused in a sentence naming the door and the wall and nothing changes, and Undo names the step
//   driven    a driven wall is selected: the inspector says what drives it and offers the parameters; a typed end is refused with the parameters named; Remove constraint frees the wall (and the parameters stay)
//   offset    an offset wall is made from a selected wall (Gap 1000 on its left): it runs parallel at the distance, Gap changed moves it, and a base wall edited by its own end makes the offset wall follow
//   dxf       the design with a room is backed up as JSON: the restore preview names its parameters and constraint and the restore keeps them; it is exported as DXF: the unchanged file restores its parameters
//             and constraint exactly, and a file changed in CAD (a LINE added) is read as geometry with neither
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node c11.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node c11.mjs [http://127.0.0.1:8127/] --expect-red  each scenario against each of its deliberate breaks (restored afterwards): each must fail a check
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, chooseTool, clickPlan, downloadOf, importDxf, marksOf, plan, press, selectionText, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["room", "driven", "offset", "dxf"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "c11.red.json" : "c11.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "parameterSchema.ts", A + "parameters.ts", A + "ParametersSection.tsx", A + "parametersSection.css", A + "ArchitectInspector.tsx", A + "model.ts", A + "batchEdit.ts", A + "editingFeedback.ts", A + "importPreview.ts", A + "exchange.ts"];

/** The rules each scenario proves, each broken on purpose for the red run (one break per run): the scenario must then fail a check. Each text must match exactly once; the file is put back afterwards. */
const BREAKS = {
  room: [
    { file: A + "parameterSchema.ts", from: "[x + w, y + d], [x, y + d]];", to: "[x + w, y + d], [x, y + d + 1]];", what: "the room's last corner is one millimetre off" },
    { file: A + "parameters.ts", from: "  refuseDisplacedOpenings(q, `Making ${param.name} ${mm(value)}`);\n", to: "", what: "a width that puts a door outside its wall is not named" },
    { file: A + "ParametersSection.tsx", from: "run(() => setParameter(project, name, v), undefined, name)", to: "run(() => setParameter(project, name, v + 1), undefined, name)", what: "a parameter's value is stored with a millimetre added" },
    { file: A + "ParametersSection.tsx", from: "aria-invalid={refusalId ? true : undefined}", to: "aria-invalid={undefined}", what: "a refused value is not marked in its box" },
    { file: A + "ParametersSection.tsx", from: '{shownMessage.field ? " What you typed is still in the box." : ""}', to: "", what: "the refusal does not say the typed value is still in the box" },
    { file: A + "ParametersSection.tsx", from: "useEffect(() => setText(shown(value)), [value, revision]);", to: "useEffect(() => setText(shown(value)), [value]);", what: "a refused value stays in its box after another change" },
    { file: A + "editingFeedback.ts", from: 'return "change parameters";', to: 'return "change design settings";', what: "Undo does not name a change of parameters" },
    { file: A + "parameterSchema.ts", from: "wallIds.forEach((wallId, i) => { wall(wallId, \"A rectangle room\"); out.set(wallId, { a: corners[i]!, b: corners[(i + 1) % 4]!, by: c }); });", to: "wallIds.forEach((wallId, i) => { wall(wallId, \"A rectangle room\"); out.set(wallId, { a: corners[i]!, b: corners[(i + 2) % 4]!, by: c }); });", what: "a room's walls run to the wrong corner" },
  ],
  driven: [
    { file: A + "parameterSchema.ts", from: "if (was && (!near(was.a, w.a) || !near(was.b, w.b))) throw Error(drivenSentence(w.name, d.by));\n    w.a = d.a;\n    w.b = d.b;", to: "w.a = d.a;\n    w.b = d.b;", what: "a typed end of a driven wall is quietly put back" },
    { file: A + "ParametersSection.tsx", from: "run(() => removeConstraint(project, driver!.id))", to: "run(() => project)", what: "Remove constraint does nothing" },
    { file: A + "ArchitectInspector.tsx", from: '      <ParametersSection part="object" project={p} selection={picked} levelId={levelId} onChange={onChange} onSelection={onSelection} />\n', to: "", what: "the inspector does not say what drives a wall" },
  ],
  offset: [
    { file: A + "parameterSchema.ts", from: 's = c.side === "left" ? 1 : -1', to: 's = c.side === "left" ? -1 : 1', what: "an offset wall is on the wrong side" },
    { file: A + "model.ts", from: "  settleConstraints(previous, p);\n", to: "", what: "an offset wall does not follow its base wall" },
    { file: A + "parameters.ts", from: "  wall.height = base.height;\n", to: "", what: "an offset wall does not take its base wall's height" },
  ],
  dxf: [
    { file: A + "model.ts", from: "    parameters: z.array(parameterSchema).max(PARAMETER_LIMIT).optional(),\n", to: "", what: "a design cannot hold its parameters" },
    { file: A + "importPreview.ts", from: '    { label: "parameters", count: project.parameters?.length ?? 0, one: "parameter" },\n', to: "", what: "the restore preview does not count parameters" },
  ],
};

const evidence = makeEvidence({ schema: "xray.c11-parameters.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const keep = (vp, name, bytes, what) => {
  const relative = (red ? "runs-red/" : "runs/") + vp.name + "/" + name, path = join(packageDir, relative);
  mkdirSync(join(path, ".."), { recursive: true }); writeFileSync(path, bytes);
  evidence.exports.push({ file: relative, bytes: bytes.length, what });
};

// ---- the page ----------------------------------------------------------------------------------------------------------------------------------
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const inspector = (page) => page.locator("aside.arch-inspector", { has: page.locator(".kicker", { hasText: "PARAMETRIC INSPECTOR" }) });
const panel = (page) => inspector(page).getByTestId("parameters-panel");
const headingOf = async (page) => flat(await inspector(page).locator("header h2").innerText());
const near = (a, b, tolerance = 1e-6) => Math.abs(a - b) <= tolerance;
const nearPt = (a, b) => a && b && near(a[0], b[0]) && near(a[1], b[1]);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const wallById = (p, id) => p.walls.find((w) => w.id === id);
const lengthOf = (w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
/** The corners the rule gives a rectangle room: from the corner along +X by the width, then +Y by the depth (written out here, not read from the app). */
const corners = ([x, y], w, d) => [[x, y], [x + w, y], [x + w, y + d], [x, y + d]];
const ROOM = { corner: [11000, 0], width: 4200, depth: 3000 };

function tools(page) {
  const t = {
    async start() { await openDesignWorkspace(page); },
    async stored() { return storedProject(page); },
    async open() { const d = panel(page); await d.scrollIntoViewIfNeeded(); if (!(await d.evaluate((el) => el.open))) { await d.locator("summary").click(); await page.waitForTimeout(400); } return d; },
    /** Type into a field of the inspector. A parameter's value is offered twice when a driven wall is selected (with the wall and in the Parameters panel), so those lookups name their section. */
    async field(label, text, { enter = false, within = inspector(page) } = {}) { const f = within.getByLabel(label, { exact: true }); await typeInto(page, f, text); await page.keyboard.press(enter ? "Enter" : "Tab"); await page.waitForTimeout(500); },
    async makeRoom({ corner = ROOM.corner, width = ROOM.width, depth = ROOM.depth } = {}) {
      await t.open();
      await t.field("Room corner X mm", String(corner[0])); await t.field("Room corner Y mm", String(corner[1]));
      await t.field("Room width parameter", "Width"); await t.field("Room width mm", String(width)); await t.field("Room depth parameter", "Depth"); await t.field("Room depth mm", String(depth));
      await press(page, inspector(page).getByRole("button", { name: "Make rectangle room", exact: true }));
    },
    async setParameter(name, value) { await t.open(); await t.field(`Parameter ${name} mm`, String(value), { enter: true, within: panel(page) }); },
    async undo() { const b = page.getByRole("button", { name: /^Undo:/ }); const label = flat(await b.innerText()); await press(page, b); return label; },
    async fit() { await chooseTool(page, "Fit"); await page.waitForTimeout(500); },
    async scrollToPlan() { await t.fit(); await plan(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); },
    async scrollToPanel() { await panel(page).evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300); },
    async alerts() { return flat((await page.locator("[role=alert]").allInnerTexts()).join(" | ")); },
    /** Select one object by its row in the Design objects list (a click on the plan near a wall lands on the roof or a grid line). */
    async pick(id) {
      const tree = inspector(page).locator("details.arch-design-tree");
      if (!(await tree.evaluate((el) => el.open))) { await tree.locator("summary").scrollIntoViewIfNeeded(); await tree.locator("summary").click(); await page.waitForTimeout(300); }
      await press(page, tree.locator(`button[data-id="${id}"]`)); await page.waitForTimeout(400);
    },
    /** The ids the Design objects list shows as selected. */
    picked: () => inspector(page).locator('.arch-design-tree button[aria-pressed="true"]').evaluateAll((buttons) => buttons.map((b) => b.getAttribute("data-id"))),
    async reload() {
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
      await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
    },
  };
  return t;
}
const roomWalls = (p) => (p.constraints ?? []).find((c) => c.kind === "rectangle")?.wallIds.map((id) => wallById(p, id));
const roomOk = (p, w, d) => { const ws = roomWalls(p), c = corners(ROOM.corner, w, d); return Boolean(ws) && ws.every((wall, i) => nearPt(wall.a, c[i]) && nearPt(wall.b, c[(i + 1) % 4])); };

// ---- the scenarios ----------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async room({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    const before = await t.stored();
    check("before anything is made the design holds no parameters and no constraint, and the panel is closed and says so", !("parameters" in before) && !("constraints" in before) && /Parameters . 0 parameters . 0 constraints/.test(flat(await panel(page).locator("summary").innerText())), flat(await panel(page).locator("summary").innerText()));
    await t.makeRoom();
    let p = await t.stored();
    check("Make rectangle room adds four walls and one constraint, and creates the parameters Width 4200 and Depth 3000", p.walls.length === before.walls.length + 4 && p.constraints?.length === 1 && same(p.parameters.map((x) => [x.name, x.value]), [["Width", 4200], ["Depth", 3000]]), { walls: p.walls.length, constraints: p.constraints?.length, parameters: p.parameters });
    check("the four walls run corner to corner at the places the rule gives: (11000, 0), (15200, 0), (15200, 3000), (11000, 3000)", roomOk(p, 4200, 3000), roomWalls(p)?.map((w) => [w.a, w.b]));
    check("the panel says 2 parameters and 1 constraint, lists Width and Depth with one constraint each, and names the constraint", /Parameters . 2 parameters . 1 constraint$/.test(flat(await panel(page).locator("summary").innerText())) && (await panel(page).getByTestId("parameter-row").count()) === 2 && /a rectangle room: Width by Depth/.test(flat(await panel(page).innerText())), flat(await panel(page).innerText()).slice(0, 200));
    await t.scrollToPanel();
    await shot(page, vp.name, "01-room-made.png", "the Parameters panel open after Make rectangle room: Width and Depth with their values, one constraint named");
    const revisionsBefore = Object.fromEntries(roomWalls(p).map((w) => [w.id, w.revision]));
    await t.setParameter("Width", 5000);
    p = await t.stored();
    check("Width set to 5000 and Enter moves the walls it drives in the same step: the room is 5000 by 3000 at the same corner", roomOk(p, 5000, 3000) && p.parameters[0].value === 5000, roomWalls(p)?.map((w) => [w.a, w.b]));
    check("the wall on the corner side did not move and kept its revision; the walls that moved have a new one", roomWalls(p)[3].revision === revisionsBefore[roomWalls(p)[3].id] && roomWalls(p)[1].revision > revisionsBefore[roomWalls(p)[1].id], roomWalls(p).map((w) => w.revision));
    await t.scrollToPlan();
    await shot(page, vp.name, "02-room-wider.png", "the room after Width 5000: the right wall and the top wall have moved, the plan draws the wider room");
    const undone = await t.undo();
    p = await t.stored();
    check("Undo names the step (change parameters) and puts Width back to 4200 with the walls", /^Undo: change parameters/.test(undone) && roomOk(p, 4200, 3000), undone);
    // A door on the room's bottom wall, then a Width that would leave it outside its wall.
    await chooseTool(page, "Door"); await clickPlan(page, [ROOM.corner[0] + 3500, ROOM.corner[1]]); await page.keyboard.press("Escape"); await page.waitForTimeout(500);
    p = await t.stored();
    const hosted = p.openings.find((o) => o.wallId === roomWalls(p)[0].id);
    check("a door is placed on the room's first wall near 3500 mm from its start", Boolean(hosted) && near(hosted.offset, 3500, 600), hosted && { offset: hosted.offset, width: hosted.width, tag: hosted.tag });
    await t.setParameter("Width", 3000);
    const refusal = await t.alerts();
    p = await t.stored();
    check("a Width of 3000 would put the door outside its wall: refused in a sentence naming the door and the wall, and the design is unchanged", hosted && new RegExp(`Making Width 3000 mm would put ${hosted.tag} outside Wall \\d+: it needs the wall from [\\d.]+ mm to [\\d.]+ mm and the wall would be 3000 mm long\\. Move or narrow ${hosted.tag} first\\.`).test(refusal) && p.parameters[0].value === 4200 && roomOk(p, 4200, 3000), refusal);
    const widthBox = panel(page).getByLabel("Parameter Width mm", { exact: true });
    const boxState = async () => ({ value: await widthBox.inputValue(), invalid: await widthBox.getAttribute("aria-invalid"), describedBy: flat(await widthBox.evaluate((el) => (el.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent ?? "").join(" "))) });
    const refused = await boxState();
    check("the refused 3000 stays in the Width box marked as not taken: the box is invalid, described by the refusal, and the sentence says what was typed is still in the box", refused.value === "3000" && refused.invalid === "true" && /Making Width 3000 mm would put .* What you typed is still in the box\.$/.test(refused.describedBy), refused);
    await t.scrollToPanel();
    await shot(page, vp.name, "03-door-refusal.png", "Width 3000 refused: the sentence names the door and the wall, says how long the wall would be and that what was typed is still in the box; the Width box keeps 3000, marked invalid; the plan still draws the room 4200 wide");
    await t.setParameter("Depth", 3200);
    p = await t.stored();
    const afterOther = await boxState();
    check("another change accepted (Depth 3200) puts the stored 4200 back in the Width box, no longer invalid, and the refusal is gone", roomOk(p, 4200, 3200) && afterOther.value === "4200" && afterOther.invalid === null && !/would put/.test(await t.alerts()), { box: afterOther, alerts: await t.alerts() });
    await t.setParameter("Width", 6000);
    p = await t.stored();
    check("a Width of 6000 is accepted and the door keeps its place along its wall", roomOk(p, 6000, 3200) && near(p.openings.find((o) => o.id === hosted.id).offset, hosted.offset), p.openings.find((o) => o.id === hosted.id)?.offset);
    await t.reload();
    p = await t.stored();
    check("after a reload the saved design still holds the parameters and the constraint, and the room is where the parameters put it", p.parameters?.length === 2 && p.constraints?.length === 1 && roomOk(p, 6000, 3200));
  },

  async driven({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    await t.makeRoom();
    let p = await t.stored();
    const right = roomWalls(p)[1];
    const ids = roomWalls(p).map((w) => w.id);
    await t.pick(right.id);
    check("the room's right wall is selected from the Design objects list, alone", same(await t.picked(), [right.id]) && /^Selected: 1 wall/.test(await selectionText(page)), { picked: await t.picked(), status: await selectionText(page) });
    const driven = inspector(page).getByTestId("driven-wall");
    check("the inspector says what drives it: a rectangle room, Width by Depth, and offers both parameters with their values", (await driven.count()) === 1 && /driven by a rectangle room: Width by Depth/.test(flat(await driven.innerText())) && (await driven.getByLabel("Parameter Width mm", { exact: true }).inputValue()) === "4200" && (await driven.getByLabel("Parameter Depth mm", { exact: true }).inputValue()) === "3000", flat(await driven.innerText()).slice(0, 160));
    await driven.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);
    await shot(page, vp.name, "04-driven-wall.png", "a driven wall selected: the inspector names the constraint, offers Width and Depth, and Remove constraint");
    await t.field("End Y mm", "4000");
    const refusal = await t.alerts();
    p = await t.stored();
    check("typing another end Y into the driven wall is refused with the parameters named, and the wall does not move", /is driven by the parameters Width and Depth: its ends cannot be changed directly\. Change the parameter, or remove the constraint to edit the wall freely\./.test(refusal) && nearPt(wallById(p, right.id).b, right.b), refusal);
    await t.field("Parameter Depth mm", "3500", { enter: true, within: driven });
    p = await t.stored();
    check("Depth changed from the wall's own inspector moves the room: the right wall now runs 3500 mm", roomOk(p, 4200, 3500) && lengthOf(wallById(p, right.id)) === 3500, roomWalls(p)?.map((w) => [w.a, w.b]));
    await press(page, driven.getByRole("button", { name: "Remove constraint", exact: true }));
    p = await t.stored();
    check("Remove constraint frees the walls where they are: no constraint in the design, both parameters kept, the room as it was", p.constraints === undefined && p.parameters.length === 2 && ids.every((id, i) => { const c = corners(ROOM.corner, 4200, 3500); return nearPt(wallById(p, id).a, c[i]) && nearPt(wallById(p, id).b, c[(i + 1) % 4]); }), { constraints: p.constraints, parameters: p.parameters?.length });
    check("the inspector no longer says the wall is driven", (await inspector(page).getByTestId("driven-wall").count()) === 0);
    await t.field("End Y mm", "4000");
    p = await t.stored();
    check("and the same typed end now moves the wall", near(wallById(p, right.id).b[1], 4000), wallById(p, right.id).b);
  },

  async offset({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    const before = await t.stored();
    const base = before.walls.find((w) => w.a[0] === 9000 && w.b[0] === 9000 && w.a[1] === 0 && w.b[1] === 6000);
    await t.pick(base?.id);
    check("the building's right wall (9000, 0) to (9000, 6000) is selected from the Design objects list, alone", Boolean(base) && same(await t.picked(), [base.id]) && /^Selected: 1 wall/.test(await selectionText(page)), { picked: await t.picked(), status: await selectionText(page) });
    // A new wall takes the level's height (2700, as every wall of the demonstration has): the base wall is given another, so that taking the base wall's height can be seen.
    await t.field("Wall height mm", "3100");
    check("the base wall's height is typed to 3100 (the level's is 2700)", wallById(await t.stored(), base.id).height === 3100, wallById(await t.stored(), base.id).height);
    await t.open();
    await t.field("Offset distance parameter", "Gap"); await t.field("Offset distance mm", "1000");
    await inspector(page).getByLabel("Offset side", { exact: true }).selectOption("left"); await page.waitForTimeout(200);
    await press(page, inspector(page).getByRole("button", { name: "Make offset wall", exact: true }));
    let p = await t.stored();
    const wall = p.walls.find((w) => !before.walls.some((o) => o.id === w.id));
    check("Make offset wall adds a wall and a constraint and the parameter Gap 1000; on the left of a wall running south, as seen on the plan, is the east side: x = 10000", Boolean(wall) && p.constraints?.length === 1 && p.parameters?.[0].name === "Gap" && p.parameters[0].value === 1000 && nearPt(wall.a, [10000, 0]) && nearPt(wall.b, [10000, 6000]), wall && [wall.a, wall.b]);
    check("it has the base wall's height (3100, not the level's 2700) and layers, and is the selected wall, driven (the inspector says so)", wall.height === 3100 && same(wall.layers.map((l) => l.name), base.layers.map((l) => l.name)) && (await inspector(page).getByTestId("driven-wall").count()) === 1 && /driven by an offset wall: Gap to the left/.test(flat(await inspector(page).getByTestId("driven-wall").innerText())), flat(await inspector(page).getByTestId("driven-wall").innerText()).slice(0, 120));
    await t.field("Parameter Gap mm", "1500", { enter: true, within: inspector(page).getByTestId("driven-wall") });
    p = await t.stored();
    check("Gap 1500 moves the offset wall to x = 10500", nearPt(wallById(p, wall.id).a, [10500, 0]) && nearPt(wallById(p, wall.id).b, [10500, 6000]), [wallById(p, wall.id).a, wallById(p, wall.id).b]);
    await t.scrollToPlan();
    await shot(page, vp.name, "05-offset-wall.png", "an offset wall 1500 mm east of the building's right wall, parallel and the same length");
    // The base wall is edited by its own end: the offset wall follows.
    await t.pick(base.id);
    await t.field("End Y mm", "7000");
    p = await t.stored();
    check("the base wall's end typed to 7000 moves the base wall and the offset wall follows: it now ends at (10500, 7000)", nearPt(wallById(p, base.id).b, [9000, 7000]) && nearPt(wallById(p, wall.id).b, [10500, 7000]) && nearPt(wallById(p, wall.id).a, [10500, 0]), [wallById(p, base.id).b, wallById(p, wall.id).b]);
    const undone = await t.undo();
    p = await t.stored();
    check("Undo takes both back in one step", nearPt(wallById(p, base.id).b, [9000, 6000]) && nearPt(wallById(p, wall.id).b, [10500, 6000]) && /^Undo: /.test(undone), undone);
  },

  async dxf({ page, vp, check, keepFile }) {
    const t = tools(page);
    await t.start();
    await t.makeRoom();
    const made = await t.stored();
    // The design backup (JSON) first: its restore preview names the parameters and the constraint the backup brings and the design holds now, and the restore keeps them exactly.
    const backup = await downloadOf(page, page.getByRole("button", { name: "Backup", exact: true }));
    const chooser = page.waitForEvent("filechooser");
    await press(page, page.getByRole("button", { name: "Restore", exact: true }));
    await (await chooser).setFiles(backup.path);
    const dialog = page.getByRole("dialog", { name: "Review design change" });
    await dialog.waitFor({ state: "visible" });
    const preview = dialog.locator("[data-design-backup-preview]");
    const holds = (attr) => preview.locator(`li[${attr}]`).evaluateAll((items, a) => Object.fromEntries(items.map((li) => [li.getAttribute(a), li.textContent.trim()])), attr);
    const incoming = await holds("data-holds"), current = await holds("data-current-holds");
    check("the restore preview of the design's backup names the 2 parameters and the 1 constraint it brings, and the design it would replace holds the same", incoming.parameters === "2 parameters" && incoming.constraints === "1 constraint" && current.parameters === "2 parameters" && current.constraints === "1 constraint", { incoming: { parameters: incoming.parameters, constraints: incoming.constraints }, current: { parameters: current.parameters, constraints: current.constraints } });
    await shot(page, vp.name, "06-backup-preview.png", "the design backup's restore preview: the backup to restore and the current design each hold 2 parameters and 1 constraint");
    await press(page, dialog.getByRole("button", { name: "Confirm design change", exact: true }));
    await page.waitForTimeout(1500);
    const design = await t.stored();
    check("the backup restores the parameters and the constraint exactly, and the room is where they put it", same(design.parameters, made.parameters) && same(design.constraints, made.constraints) && roomOk(design, 4200, 3000) && design.revision > made.revision, { parameters: design.parameters?.length, constraints: design.constraints?.length, revision: [made.revision, design.revision] });
    const exported = await downloadOf(page, page.getByRole("button", { name: "Export DXF", exact: true }));
    keepFile("architect-design-parameters.dxf", readFileSync(exported.path), "the DXF of the design with a rectangle room driven by Width and Depth");
    await importDxf(page, exported.path);
    const restored = await t.stored();
    check("the unchanged file restores the design with its parameters and constraint exactly", same(restored.parameters, design.parameters) && same(restored.constraints, design.constraints) && roomOk(restored, 4200, 3000) && restored.revision > design.revision, { parameters: restored.parameters?.length, constraints: restored.constraints?.length });
    // The walls are written as LWPOLYLINEs; a change made in CAD is stood in for by one LINE added to the ENTITIES section (from (20000, 0) to (21000, 0)), which the embedded model's hash covers.
    const ADDED = "0\nLINE\n8\n0\n10\n20000\n20\n0\n30\n0\n11\n21000\n21\n0\n31\n0\n";
    const edited = exported.text.replace(/(0\nSECTION\n2\nENTITIES\n[\s\S]*?)(0\nENDSEC)/, (_, entities, end) => entities + ADDED + end);
    check("a LINE is added to the file's ENTITIES section", edited !== exported.text && edited.includes(ADDED));
    await importDxf(page, { name: "architect-design-parameters-edited.dxf", mimeType: "application/dxf", buffer: Buffer.from(edited) });
    const q = await t.stored();
    const addedLine = (q.lines ?? []).find((l) => nearPt(l.a, [20000, 0]) && nearPt(l.b, [21000, 0]));
    check("the changed file is read as geometry: it holds the added line, and no parameters and no constraint", Boolean(addedLine) && q.parameters === undefined && q.constraints === undefined, { addedLine: Boolean(addedLine), lines: q.lines?.length, parameters: q.parameters?.length, constraints: q.constraints?.length });
    await t.scrollToPlan();
    await shot(page, vp.name, "07-dxf-read-back.png", "the exported and edited DXF imported: reference geometry with no parameters, the added line to the right of the room");
  },
};

// ---- the run -----------------------------------------------------------------------------------------------------------------------------------
async function withBreak(b, body) {
  if (!b) return body();
  const file = join(repoRoot, b.file), bytes = readFileSync(file), text = bytes.toString("utf8");
  const count = text.split(b.from).length - 1;
  if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${b.file}, found ${count}`);
  try {
    writeFileSync(file, text.replace(b.from, () => b.to));
    await new Promise((r) => setTimeout(r, 2500)); // the dev server reloads the module
    return await body();
  } finally { writeFileSync(file, bytes); await new Promise((r) => setTimeout(r, 2500)); }
}

/** Page text and details go into the evidence as ASCII. */
const ascii = (value) => (typeof value === "string" ? clean(value) : value === undefined ? undefined : JSON.parse(clean(JSON.stringify(value))));

const cases = scenarios.flatMap((name) => (red ? BREAKS[name].map((b) => ({ name, b })) : [{ name, b: null }]));
const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  for (const { name, b } of cases) {
    await withBreak(b, async () => {
      for (const vp of runViewports) {
        const run = { name: `${vp.name}/${name}${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: name, ...(b ? { break: b.what } : {}) };
        evidence.runs.push(run);
        const errors = [];
        const { context, page } = await boot(browser, vp, baseUrl, errors);
        const { check: record, finish: done } = checker(evidence, run);
        const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
        try {
          await SCENARIOS[name]({ page, vp, check, keepFile: (file, bytes, what) => keep(vp, file, bytes, what) });
        } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack);
          check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
        const { total, failed } = done();
        run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${clean(e)}`));
        console.log(`${red ? (failed.length ? "RED  " : "GREEN (not caught!) ") : failed.length ? "FAIL " : "ok   "}${run.name}: ${total - failed.length}/${total} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
        for (const f of failed) console.log(`       - ${clean(f.name)}${process.env.JOURNEY_DEBUG ? " :: " + JSON.stringify(f.detail).slice(0, 400) : ""}`);
        await context.close();
      }
    });
  }
  const failedAll = evidence.checks.filter((c) => !c.ok);
  if (red) { if (!cases.every(({ name, b }) => evidence.checks.some((c) => c.run.includes(`/${name} (${b.what})`) && !c.ok))) throw new Error("a break was not caught by its scenario"); }
  else if (failedAll.length || evidence.browserErrors.length) throw new Error(`${failedAll.length} checks failed, ${evidence.browserErrors.length} browser errors`);
} catch (e) { failure = e; }
await browser.close();
finish(evidence, resultPath, failure);
console.log(failure ? "FAIL: " + clean(failure.message) : red ? "every break was caught" : "PASS: all checks held");
process.exitCode = failure ? 1 : 0;
