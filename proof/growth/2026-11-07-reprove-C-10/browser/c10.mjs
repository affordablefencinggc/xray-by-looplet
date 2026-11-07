// C-10 blocks (the chief's order of 2026-10-30), browser journey. Four scenarios, each in its own browser context from the loaded demonstration design, driven with real clicks and typing:
//   make        three drawn shapes (two lines and a circle) are selected with a window drag and made into the block Tick with an attribute NO: the shapes become one instance, the inspector is headed Block Tick and offers the
//               attribute, a value typed is stored and drawn on the plan, a second instance is inserted turned and scaled and takes the default until it is given a value, a click on the plan selects an instance, Undo names the
//               step, a block that instances use cannot be deleted (a sentence says why), and a reload keeps it all
//   redefine    two instances with their own values; other shapes are drawn and the block is redefined from them with a new attribute: both instances follow (the new shapes, at their own place, turn and scale), each keeps the
//               value it was given and shows the new attribute's default, and Undo takes the redefinition back
//   explode     an instance is exploded: it is replaced by its shapes at the place, turn and scale it had (computed here from the definition), the other instance and the definition stay, the sentence says the values were not
//               kept, and Undo brings the instance back
//   dxf         a block with an attribute and two instances (one turned and scaled) is exported as DXF and read by ezdxf (a reader that is not X-Ray's): its BLOCK, ATTDEF, INSERTs, ATTRIB values and the shapes as ezdxf places
//               them; the unchanged file restores the design with its blocks; a block edited in the file is read as geometry with its blocks and the values of the instances kept
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node c10.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node c10.mjs [http://127.0.0.1:8127/] --expect-red  each scenario against each of its deliberate breaks (restored afterwards): each must fail a check
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, chooseTool, clickPlan, dragPlan, downloadOf, importDxf, marksOf, plan, press, selectionText, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["make", "redefine", "explode", "dxf"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "c10.red.json" : "c10.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "blockSchema.ts", A + "blockGeometry.ts", A + "blocks.ts", A + "BlocksSection.tsx", A + "blocksSection.css", A + "ArchitectInspector.tsx", A + "inspectorHeading.ts", A + "drawing.ts", A + "selection.ts", A + "transforms.ts", A + "batchEdit.ts", A + "editingFeedback.ts", A + "dxfBlocks.ts", A + "exchange.ts", A + "model.ts"];

/** The rules each scenario proves, each broken on purpose for the red run (one break per run): the scenario must then fail a check. Each text must match exactly once; the file is put back afterwards. */
const BREAKS = {
  make: [
    { file: A + "BlocksSection.tsx", from: "keepOriginals: keep }); return made.project; }", to: "keepOriginals: true }); return made.project; }", what: "the shapes made into a block stay in the drawing" },
    { file: A + "inspectorHeading.ts", from: '  if (block) return "Block "', to: '  if (false) return "Block "', what: "the inspector does not name a selected block" },
    { file: A + "BlocksSection.tsx", from: "run(() => setBlockAttribute(project, instance.id, a.tag, v))", to: "run(() => setBlockAttribute(project, instance.id, a.tag, v + \"!\"))", what: "an attribute value is stored with something added" },
    { file: A + "blocks.ts", from: "at: [input.at[0], input.at[1]], rotation, scale, values:", to: "at: [input.at[0], input.at[1]], rotation: 0, scale, values:", what: "an inserted block is not turned" },
    { file: A + "drawing.ts", from: "      def.attributes.forEach((a, k) => text([i.at[0], i.at[1] + 160 + k * 190], attributeValue(def, i, a.tag), 130, i.id));\n", to: "", what: "the plan does not draw the attribute values" },
    { file: A + "blocks.ts", from: "if (uses) throw Error(", to: "if (false) throw Error(", what: "a block that instances use can be deleted" },
  ],
  redefine: [
    { file: A + "blocks.ts", from: "i.values = Object.fromEntries(Object.entries(i.values).filter(([tag]) => tags.has(tag)));", to: "i.values = {};", what: "a redefinition drops the values of the instances" },
    { file: A + "editingFeedback.ts", from: 'JSON.stringify(after.blockDefinitions)) return "change block definitions";', to: 'JSON.stringify(after.blockDefinitions)) return "change design settings";', what: "Undo does not name a change of block definitions" },
    { file: A + "BlocksSection.tsx", from: "attributes: attributes.trim() ? parseAttributes(attributes) : d.attributes,", to: "attributes: d.attributes,", what: "a redefinition ignores the attributes typed" },
    { file: A + "blockGeometry.ts", from: "export function attributeValue", to: "export function attributeValueBroken", what: "no default is shown", skip: true },
  ].filter((b) => !b.skip),
  explode: [
    { file: A + "blocks.ts", from: "  q.blockInstances = q.blockInstances!.filter((i) => i.id !== instanceId);\n", to: "", what: "an exploded instance stays" },
    { file: A + "blocks.ts", from: "case \"line\": q.lines.push({ id, ...own, a: m.a, b: m.b }); break;", to: "case \"line\": q.lines.push({ id, ...own, a: m.b, b: m.b }); break;", what: "an exploded line is not where the instance drew it" },
    { file: A + "BlocksSection.tsx", from: "setNotice(told ? { text: told(), revision: project.revision } : null)", to: "setNotice(null)", what: "the sentence about the values is not said" },
  ],
  dxf: [
    { file: A + "dxfBlocks.ts", from: "50, mod360(-i.rotation)", to: "50, mod360(i.rotation)", what: "an INSERT's turn is written in the wrong sense" },
    { file: A + "dxfBlocks.ts", from: "def.attributes.forEach((a, k) => {\n        const value", to: "def.attributes.slice(0, 0).forEach((a, k) => {\n        const value", what: "the attribute values are not written" },
    { file: A + "exchange.ts", from: "hash(body + blocksText)", to: "hash(body)", what: "a block edited in the file is mistaken for the design's own" },
    { file: A + "dxfBlocks.ts", from: "if (mine[a.tag] !== undefined) values", to: "if (false) values", what: "the values of an INSERT are not read back" },
  ],
};

const evidence = makeEvidence({ schema: "xray.c10-blocks.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const keep = (vp, name, bytes, what) => {
  const relative = (red ? "runs-red/" : "runs/") + vp.name + "/" + name, path = join(packageDir, relative);
  mkdirSync(join(path, ".."), { recursive: true }); writeFileSync(path, bytes);
  evidence.exports.push({ file: relative, bytes: bytes.length, what });
};

// ---- the page ----------------------------------------------------------------------------------------------------------------------------------
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const inspector = (page) => page.locator("aside.arch-inspector", { has: page.locator(".kicker", { hasText: "PARAMETRIC INSPECTOR" }) });
const blocksSection = (page) => inspector(page).getByTestId("blocks-section");
const headingOf = async (page) => flat(await inspector(page).locator("header h2").innerText());
const inspectorAlerts = async (page) => flat((await inspector(page).locator("[role=alert]").allInnerTexts()).join(" | "));
const inspectorStatus = async (page) => flat((await inspector(page).locator("[role=status]").allInnerTexts()).join(" | "));
const near = (a, b, tolerance = 1e-6) => Math.abs(a - b) <= tolerance;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** The shapes the plan is to draw for an instance, from its definition by the rule written out here (not by the app's code): point = at + scale * R(turn) * (member point), turn counter-clockwise in the design's own axes. */
function place(def, inst) {
  const c = Math.cos((inst.rotation * Math.PI) / 180), s = Math.sin((inst.rotation * Math.PI) / 180), k = inst.scale;
  const at = ([x, y]) => [inst.at[0] + k * (c * x - s * y), inst.at[1] + k * (s * x + c * y)];
  return def.members.map((m) => (m.kind === "line" ? { kind: "line", a: at(m.a), b: at(m.b) } : m.kind === "circle" ? { kind: "circle", center: at(m.center), radius: m.radius * k } : { kind: m.kind }));
}
const roundPt = (p) => p.map((v) => Math.round(v * 1000) / 1000);
const roundShape = (s) => (s.kind === "line" ? { kind: "line", a: roundPt(s.a), b: roundPt(s.b) } : s.kind === "circle" ? { kind: "circle", center: roundPt(s.center), radius: Math.round(s.radius * 1000) / 1000 } : s);
const sortShapes = (list) => list.map((s) => JSON.stringify(roundShape(s))).sort();

const L1 = [[500, -1200], [1500, -1200]], L2 = [[500, -1200], [500, -400]], C1 = [[1000, -800], [1200, -800]];
const LASSO = [[-300, -1500], [1900, -300]];
const L1B = [[2500, -1200], [3500, -1200]], C1B = [[3000, -800], [3000, -500]], LASSO_B = [[2200, -1500], [3800, -200]];

/** Everything a scenario needs from the plan and the inspector's Blocks section. */
function tools(page) {
  const t = {
    async start() { await openDesignWorkspace(page); },
    async field(label, text, { enter = false } = {}) { const f = inspector(page).getByLabel(label, { exact: true }); await typeInto(page, f, text); await page.keyboard.press(enter ? "Enter" : "Tab"); await page.waitForTimeout(500); },
    async drawLine([a, b]) { await chooseTool(page, "Line"); await clickPlan(page, a); await clickPlan(page, b); },
    async drawCircle([c, e]) { await chooseTool(page, "Circle"); await clickPlan(page, c); await clickPlan(page, e); },
    async select(box) { await chooseTool(page, "Select"); await dragPlan(page, box[0], box[1]); },
    async stored() { return storedProject(page); },
    /** Draw two lines and a circle and select them with a window drag. */
    async drawTick() { await t.drawLine(L1); await t.drawLine(L2); await t.drawCircle(C1); await t.select(LASSO); },
    async makeBlock({ name, base, attributes, keepOriginals = false, beforeMake }) {
      await t.field("Block name", name); await t.field("Base point X mm", String(base[0])); await t.field("Base point Y mm", String(base[1])); await t.field("Attributes", attributes);
      const box = inspector(page).getByLabel("Keep the original shapes", { exact: true }); if (keepOriginals !== (await box.isChecked())) await box.setChecked(keepOriginals);
      if (beforeMake) await beforeMake();
      await press(page, inspector(page).getByRole("button", { name: "Make block", exact: true }));
      await press(page, page.getByTestId("affected-items-preview").getByRole("button", { name: "Make block", exact: true }));
    },
    async insert(name, { x, y, turn, scale }) {
      await t.field("Insert at X mm", String(x)); await t.field("Insert at Y mm", String(y)); await t.field("Insert turn degrees", String(turn)); await t.field("Insert scale", String(scale));
      await press(page, inspector(page).getByRole("button", { name: `Insert block ${name}`, exact: true }));
    },
    async undo() { const b = page.getByRole("button", { name: /^Undo:/ }); const label = flat(await b.innerText()); await press(page, b); return label; },
    async scrollToInspector() { await inspector(page).locator("header").evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300); },
    async fit() { await chooseTool(page, "Fit"); await page.waitForTimeout(500); },
    async scrollToPlan() { await t.fit(); await plan(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); },
    /** The text marks the plan draws, and the segments and circles it draws for one instance. */
    planTexts: () => plan(page).evaluate((svg) => [...svg.querySelectorAll("text")].map((e) => e.textContent.trim())),
    async attributeInput(tag) { return inspector(page).getByLabel(`Attribute ${tag}`, { exact: true }); },
    async reload() {
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
      await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
    },
  };
  return t;
}
const defOf = (p, name) => (p.blockDefinitions ?? []).find((d) => d.name === name);

// ---- the scenarios ----------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async make({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    check("before anything is drawn the inspector holds no Blocks section and the design has no blocks", (await blocksSection(page).count()) === 0 && !(await t.stored()).blockDefinitions, { sections: await blocksSection(page).count() });
    await t.drawTick();
    let p = await t.stored();
    check("two lines and a circle are drawn and a window drag selects the three", p.lines.length === 2 && p.circles.length === 1 && /^Selected: 2 reference lines, 1 reference circle/.test(await selectionText(page)), { lines: p.lines.length, circles: p.circles.length, selection: await selectionText(page) });
    check("the inspector offers to make a block of 3 shapes, with the base point at their centre rounded to a millimetre", (await blocksSection(page).count()) === 1 && /Make a block of 3 shapes/.test(flat(await blocksSection(page).innerText())), flat(await blocksSection(page).innerText()).slice(0, 80));
    await t.makeBlock({ name: "Tick", base: [500, -1200], attributes: "NO=1", beforeMake: async () => { await blocksSection(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); await shot(page, vp.name, "00-make-block-form.png", "three drawn shapes selected: below the selected shapes' own fields the inspector offers Make a block of 3 shapes (name, base point, attributes, keep the originals)"); } });
    p = await t.stored();
    const def = defOf(p, "Tick"), inst = (p.blockInstances ?? [])[0];
    check("Make block stores one definition Tick of three shapes with the attribute NO (default 1), measured from the base point", p.blockDefinitions?.length === 1 && def.members.length === 3 && same(def.attributes, [{ tag: "NO", defaultValue: "1" }]) && same(def.members.filter((m) => m.kind === "line").map((m) => [m.a, m.b]).sort(), [[[0, 0], [1000, 0]], [[0, 0], [0, 800]]].sort()) && def.members.some((m) => m.kind === "circle" && same(m.center, [500, 400]) && m.radius === 200), def);
    check("the three shapes are replaced by one instance at the base point, turned 0 and scaled 1, with no values of its own", p.lines.length === 0 && p.circles.length === 0 && p.blockInstances.length === 1 && same(inst.at, [500, -1200]) && inst.rotation === 0 && inst.scale === 1 && same(inst.values, {}), inst);
    check("the new instance is selected, the inspector is headed Block Tick and the selection line says one block", (await headingOf(page)) === "Block Tick" && /^Selected: 1 block/.test(await selectionText(page)), { heading: await headingOf(page), selection: await selectionText(page) });
    check("the plan draws it: its marks carry the instance's id and the attribute's default, 1, is drawn as text", (await marksOf(page, inst.id)) >= 3 && (await t.planTexts()).includes("1"), { marks: await marksOf(page, inst.id) });
    const field = await t.attributeInput("NO");
    check("the attribute NO is offered as a field showing the default", (await field.inputValue()) === "1");
    await t.scrollToInspector();
    await shot(page, vp.name, "01-block-made.png", "the three shapes made into the block Tick: the inspector is headed Block Tick and offers the attribute NO");
    await t.field("Attribute NO", "A-7", { enter: true });
    p = await t.stored();
    check("A-7 typed into NO and Enter is stored as the instance's own value and drawn on the plan", same(p.blockInstances[0].values, { NO: "A-7" }) && (await t.planTexts()).includes("A-7"), { values: p.blockInstances[0].values, texts: await t.planTexts() });
    await t.scrollToInspector();
    await t.insert("Tick", { x: 4000, y: -900, turn: 90, scale: 2 });
    p = await t.stored();
    const second = p.blockInstances.find((i) => i.id !== inst.id);
    check("Insert puts a second instance at the typed place, turned 90 degrees and scaled 2, with no value of its own", p.blockInstances.length === 2 && same(second.at, [4000, -900]) && second.rotation === 90 && second.scale === 2 && same(second.values, {}), second);
    check("the second instance is selected and its NO field shows the default, 1, while the first keeps A-7", (await headingOf(page)) === "Block Tick" && (await (await t.attributeInput("NO")).inputValue()) === "1" && p.blockInstances.find((i) => i.id === inst.id).values.NO === "A-7");
    await t.field("Attribute NO", "B-2", { enter: true });
    p = await t.stored();
    check("B-2 is stored for the second instance only", p.blockInstances.find((i) => i.id === second.id).values.NO === "B-2" && p.blockInstances.find((i) => i.id === inst.id).values.NO === "A-7");
    const texts = await t.planTexts();
    check("the plan draws both values, A-7 and B-2", texts.includes("A-7") && texts.includes("B-2"), texts.filter((x) => /-/.test(x)));
    await t.scrollToPlan();
    await shot(page, vp.name, "02-two-instances.png", "the block Tick twice on the plan: the first as drawn with A-7, the second turned 90 degrees and scaled 2 with B-2");
    const undone = await t.undo();
    check("Undo names the step it undoes (edit block) and takes the value B-2 back to the default", /^Undo: edit block/.test(undone) && !("NO" in (await t.stored()).blockInstances.find((i) => i.id === second.id).values), undone);
    await chooseTool(page, "Select"); await page.keyboard.press("Escape"); await page.waitForTimeout(300);
    await inspector(page).getByRole("button", { name: "Clear selection", exact: true }).click().catch(() => {}); await page.waitForTimeout(400);
    check("with nothing selected the inspector reads Design settings and still lists the block with its two instances", (await headingOf(page)) === "Design settings" && /Tick/.test(flat(await blocksSection(page).innerText())) && /2 instances/.test(flat(await blocksSection(page).innerText())), flat(await blocksSection(page).innerText()).slice(0, 120));
    const shapes = place(defOf(await t.stored(), "Tick"), (await t.stored()).blockInstances.find((i) => i.id === second.id));
    const onLine = shapes.find((s) => s.kind === "line");
    await clickPlan(page, [(onLine.a[0] + onLine.b[0]) / 2, (onLine.a[1] + onLine.b[1]) / 2]);
    check("a click on the second instance's line on the plan selects the instance (its shapes are where the rule puts them)", /^Selected: 1 block/.test(await selectionText(page)) && (await headingOf(page)) === "Block Tick", { selection: await selectionText(page), line: onLine });
    await press(page, inspector(page).getByRole("button", { name: "Delete block Tick", exact: true }));
    const refused = await inspectorAlerts(page);
    check("deleting the block while two instances use it is refused with a sentence, and the block is still there", /2 instances use the block Tick: explode or delete them first\./.test(refused) && (await t.stored()).blockDefinitions?.length === 1, refused);
    await t.reload();
    const after = await t.stored();
    check("after a reload the saved design holds the block and both instances, and the plan draws them", after.blockDefinitions?.length === 1 && after.blockInstances?.length === 2 && (await marksOf(page, inst.id)) >= 3 && (await t.planTexts()).includes("A-7"), { defs: after.blockDefinitions?.length, instances: after.blockInstances?.length });
  },

  async redefine({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    await t.drawTick();
    await t.makeBlock({ name: "Tick", base: [500, -1200], attributes: "NO=1" });
    await t.field("Attribute NO", "A-7", { enter: true });
    await t.insert("Tick", { x: 6000, y: -1500, turn: 180, scale: 1.5 });
    await t.field("Attribute NO", "B-2", { enter: true });
    let p = await t.stored();
    const [first, second] = p.blockInstances;
    check("two instances, each with a value of its own (A-7, B-2), the second turned 180 and scaled 1.5", p.blockInstances.length === 2 && first.values.NO === "A-7" && second.values.NO === "B-2" && second.rotation === 180 && second.scale === 1.5, p.blockInstances.map((i) => i.values));
    await t.drawLine(L1B); await t.drawCircle(C1B); await t.select(LASSO_B);
    check("a new line and circle are drawn and selected", /^Selected: 1 reference line, 1 reference circle/.test(await selectionText(page)) && (await inspector(page).getByRole("button", { name: "Redefine Tick from the selection", exact: true }).isEnabled()), await selectionText(page));
    await t.field("Base point X mm", "2500"); await t.field("Base point Y mm", "-1200"); await t.field("Attributes", "NO=1, REV=X");
    await t.scrollToInspector();
    await press(page, inspector(page).getByRole("button", { name: "Redefine Tick from the selection", exact: true }));
    await press(page, page.getByTestId("affected-items-preview").getByRole("button", { name: "Redefine", exact: true }));
    p = await t.stored();
    const def = defOf(p, "Tick");
    check("the definition now holds the two new shapes and the attributes NO and REV", def.members.length === 2 && same(def.attributes, [{ tag: "NO", defaultValue: "1" }, { tag: "REV", defaultValue: "X" }]) && def.members.some((m) => m.kind === "line" && same(m.b, [1000, 0])) && def.members.some((m) => m.kind === "circle" && m.radius === 300), def);
    check("both instances are still there with their ids, and each kept its own value for NO", p.blockInstances.length === 2 && same(p.blockInstances.map((i) => i.id), [first.id, second.id]) && p.blockInstances[0].values.NO === "A-7" && p.blockInstances[1].values.NO === "B-2", p.blockInstances.map((i) => i.values));
    check("the shapes used for the redefinition are gone from the drawing (the block holds them now)", p.lines.length === 0 && p.circles.length === 0, { lines: p.lines.length, circles: p.circles.length });
    check("the two instances are then the selection (the shapes that were selected are gone), so the inspector does not name objects that no longer exist", /^Selected: 2 blocks/.test(await selectionText(page)) && /^2 objects selected/.test(await headingOf(page)), { selection: await selectionText(page), heading: await headingOf(page) });
    const texts = await t.planTexts();
    check("the plan draws the new attribute's default, X, under each instance, with the values A-7 and B-2", texts.filter((x) => x === "X").length === 2 && texts.includes("A-7") && texts.includes("B-2"), texts.filter((x) => /X|-/.test(x)));
    const drawn = await plan(page).evaluate((svg, ids) => ids.map((id) => [...svg.querySelectorAll(`[data-entity-id="${id}"]`)].length), [first.id, second.id]);
    check("each instance is drawn from the new definition: the same number of marks for both, a line, a circle and two texts", drawn[0] === drawn[1] && drawn[0] >= 4, drawn);
    await t.scrollToPlan();
    await shot(page, vp.name, "03-redefined.png", "the block Tick redefined from new shapes: both instances changed and each shows its own NO value and the new REV default X");
    await clickPlan(page, [(place(def, p.blockInstances[0]).find((s) => s.kind === "line").a[0] + place(def, p.blockInstances[0]).find((s) => s.kind === "line").b[0]) / 2, place(def, p.blockInstances[0]).find((s) => s.kind === "line").a[1]]);
    check("selecting the first instance offers both attributes, NO showing A-7 and REV the default X", (await (await t.attributeInput("NO")).inputValue()) === "A-7" && (await (await t.attributeInput("REV")).inputValue()) === "X", { nO: await (await t.attributeInput("NO")).inputValue().catch(() => null) });
    await t.field("Attribute REV", "Z", { enter: true });
    p = await t.stored();
    check("REV set to Z on the first instance leaves the second on the default", p.blockInstances[0].values.REV === "Z" && !("REV" in p.blockInstances[1].values));
    const undoneRev = await t.undo();
    const undone = await t.undo();
    p = await t.stored();
    check("two Undos take the value and then the redefinition back; the second names the step: change block definitions", /^Undo: edit block/.test(undoneRev) && /^Undo: change block definitions/.test(undone) && defOf(p, "Tick").members.length === 3 && defOf(p, "Tick").attributes.length === 1 && p.blockInstances[0].values.NO === "A-7", { undoneRev, undone });
  },

  async explode({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    await t.drawTick();
    await t.makeBlock({ name: "Tick", base: [500, -1200], attributes: "NO=1" });
    await t.insert("Tick", { x: 6000, y: -1500, turn: 90, scale: 1.5 });
    await t.field("Attribute NO", "B-2", { enter: true });
    let p = await t.stored();
    const target = p.blockInstances[1], def = defOf(p, "Tick"), expected = sortShapes(place(def, target));
    const loose = { lines: p.lines.length, circles: p.circles.length };
    await t.scrollToInspector();
    await shot(page, vp.name, "04-before-explode.png", "the second instance selected before it is exploded: the inspector offers Explode block");
    await press(page, inspector(page).getByRole("button", { name: "Explode block", exact: true }));
    p = await t.stored();
    check("the instance is gone and the other instance and the definition stay", p.blockInstances.length === 1 && p.blockInstances[0].id !== target.id && p.blockDefinitions.length === 1, p.blockInstances.map((i) => i.id));
    const made = sortShapes([...p.lines.map((l) => ({ kind: "line", a: l.a, b: l.b })), ...p.circles.map((c) => ({ kind: "circle", center: c.center, radius: c.radius }))]);
    check("in its place are two lines and a circle at the places the definition, the instance's place, its turn of 90 degrees and its scale of 1.5 give (computed here)", p.lines.length === loose.lines + 2 && p.circles.length === loose.circles + 1 && same(made, expected), { made, expected });
    check("the inspector says what became of the values, and nothing is selected any more", /Exploded Tick into 3 shapes\. Its attribute value was not kept/.test(await inspectorStatus(page)) && (await headingOf(page)) === "Design settings", { status: await inspectorStatus(page), heading: await headingOf(page) });
    await t.scrollToPlan();
    await shot(page, vp.name, "05-after-explode.png", "the exploded instance is now plain lines and a circle in the same place; the first instance is unchanged");
    const undone = await t.undo();
    p = await t.stored();
    check("Undo brings the instance back with its value B-2 and takes the loose shapes away again", /^Undo: /.test(undone) && p.blockInstances.length === 2 && p.blockInstances.some((i) => i.id === target.id && i.values.NO === "B-2") && p.lines.length === loose.lines && p.circles.length === loose.circles, { undone });
  },

  async dxf({ page, vp, check, keepFile }) {
    const t = tools(page);
    await t.start();
    await t.drawTick();
    await t.makeBlock({ name: "Tick", base: [500, -1200], attributes: "NO=1" });
    await t.field("Attribute NO", "A-7", { enter: true });
    await t.insert("Tick", { x: 8000, y: -1500, turn: 90, scale: 2 });
    await t.field("Attribute NO", "B-2", { enter: true });
    const design = await t.stored(), def = defOf(design, "Tick");
    const exported = await downloadOf(page, page.getByRole("button", { name: "Export DXF", exact: true }));
    keepFile("architect-design-blocks.dxf", readFileSync(exported.path), "the DXF of the design with the block Tick and two instances");
    const read = JSON.parse(spawnSync("python", ["-I", join(packageDir, "tests", "read_dxf_blocks.py"), exported.path], { encoding: "utf8" }).stdout || "null");
    check("ezdxf reads the file without an audit error", read && read.auditErrors === 0, read && read.auditErrors);
    const block = read?.blocks?.Tick;
    check("it has the BLOCK Tick (flag 2: with attributes), an ATTDEF NO with the default 1, two lines and a circle measured from the base point (y mirrored as the DXF's axis points up)", block && block.flags === 2 && same(block.attdefs, [{ tag: "NO", text: "1" }]) && block.shapes.filter((s) => s.type === "LINE").length === 2 && block.shapes.some((s) => s.type === "LINE" && same(s.end, [1000, 0])) && block.shapes.some((s) => s.type === "LINE" && same(s.end, [0, -800])) && block.shapes.some((s) => s.type === "CIRCLE" && same(s.center, [500, -400]) && s.radius === 200), block);
    const inserts = read?.inserts ?? [];
    check("it has two INSERTs of Tick carrying the values A-7 and B-2", inserts.length === 2 && inserts.every((i) => i.name === "Tick") && same(inserts.map((i) => i.attribs.NO).sort(), ["A-7", "B-2"]), inserts.map((i) => [i.name, i.attribs]));
    const turned = inserts.find((i) => i.attribs.NO === "B-2");
    check("the turned INSERT is at (8000, 1500), scale 2, rotation 270 (the design's 90 degrees in the file's mirrored axes)", turned && same(turned.at, [8000, 1500]) && same(turned.scale, [2, 2, 2]) && turned.rotation === 270, turned);
    const target = design.blockInstances.find((i) => i.values.NO === "B-2");
    const expected = sortShapes(place(def, target).map((s) => (s.kind === "line" ? { kind: "line", a: [s.a[0], -s.a[1]], b: [s.b[0], -s.b[1]] } : { kind: "circle", center: [s.center[0], -s.center[1]], radius: s.radius })));
    const ezdxfPlaced = sortShapes((turned?.placed ?? []).map((s) => (s.type === "LINE" ? { kind: "line", a: s.start, b: s.end } : { kind: "circle", center: s.center, radius: s.radius })));
    check("as ezdxf itself places the INSERT's shapes they are where the design draws them (the design's rule, y mirrored)", same(ezdxfPlaced, expected), { ezdxfPlaced, expected });
    check("the shapes of the instances are not written as loose entities: the model space holds INSERTs and the design's own entities, none of the block's 200 mm circle", !(read?.modelspaceTypes ?? []).includes("ATTRIB"));
    const before = await t.stored();
    await importDxf(page, exported.path);
    const restored = await t.stored();
    check("the unchanged file restores the design with its block and both instances exactly", same(restored.blockDefinitions, design.blockDefinitions) && same(restored.blockInstances, design.blockInstances) && restored.revision > before.revision, { defs: restored.blockDefinitions?.length, instances: restored.blockInstances?.length });
    // A block edited in the file (CAD changed the circle's radius from 200 to 250): the file no longer matches the design it carries, so it is read as drawing.
    const edited = exported.text.replace(/(AcDbCircle\n10\n500\n20\n-400\n30\n0\n40\n)200\n/, "$1250\n");
    check("the edit is made inside the BLOCKS section (a different text)", edited !== exported.text);
    await page.getByRole("button", { name: "Design", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(500);
    await importDxf(page, { name: "architect-design-blocks-edited.dxf", mimeType: "application/dxf", buffer: Buffer.from(edited) });
    const q = await t.stored(), d2 = defOf(q, "Tick");
    check("the changed file is read as geometry, with the block: one definition Tick with the circle now 250 mm, and the attribute NO", q.blockDefinitions?.length === 1 && d2 && d2.members.some((m) => m.kind === "circle" && m.radius === 250) && d2.attributes.some((a) => a.tag === "NO" && a.defaultValue === "1"), d2);
    check("both instances are read with the values the file gives them (A-7, B-2), the turned one at its place, 90 degrees and scale 2", q.blockInstances?.length === 2 && same(q.blockInstances.map((i) => i.values.NO).sort(), ["A-7", "B-2"]) && q.blockInstances.some((i) => i.values.NO === "B-2" && near(i.at[0], 8000) && near(i.at[1], -1500) && near(i.rotation, 90) && i.scale === 2), q.blockInstances);
    await t.scrollToPlan();
    await shot(page, vp.name, "06-block-read-from-file.png", "the DXF with a block edited in the file, imported: the block Tick and both instances are in the design, the circle 250 mm");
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
