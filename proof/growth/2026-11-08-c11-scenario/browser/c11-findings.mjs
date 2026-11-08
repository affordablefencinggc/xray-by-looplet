// C-11, the findings of the 2026-11-08 analysis, ON SCREEN: browser scenario. One scenario in its own browser context, real clicks and typing, every number read back from the saved design. The design is the loaded
// demonstration with four free walls 20 metres east of the building (Wall A (20000, 0) to (24000, 0), Wall B, Wall C, Wall D), written to the browser's storage through the page's own modules with Wall B kept the same
// length as Wall A (4000 mm) and a door D98 on Wall B (3050 to 3950 mm along it); from there the person's own steps:
//   (b) the door: Wall A's end typed in the inspector to make it 3000 long (Wall B follows and D98 would be outside it) is refused in the model's GENERIC sentence, which names neither the door nor the wall; then Wall A's
//       length is driven by a parameter ALen (4000) and ALen typed as 3000: the same shortening is refused in a sentence that names D98, Wall B and what it needs. Two routes, one fact, two sentences.
//   (d) the coordinate limit typed into a wall's inspector fields (the chief's follow-up question after wave 113): Wall C's end X typed as 2000000 (the design holds points from -1,000,000 to 1,000,000 mm). At the model level
//       this gives the schema's error list (revise on a wall end of 2,000,000 mm), but the page words it: ANSWERED, no defect, the inspector refuses in its own sentence (designProblems.ts).
//   (a) the coordinate limit through a parameter, FIXED (wave 113): a rectangle room at (40000, 0) with its floor slab and roof, Width typed as 999999: refused in a sentence naming Width, the wall and the limit.
//   (c) the room as a whole: its four walls, slab and roof selected together (shift-click in the design tree) and the Move panel asked for 1000, 0: refused in a sentence, with no way offered to move the room.
// Findings (b), (c) and (d) are CHARACTERISED: the checks hold the words the page says today, so the day one is fixed this scenario goes red at that check and is updated for it (the chief's wording: "journey updated for").
// Headless Chromium at desktop 1280x800 and tablet 834x1112, and a phone look at 390x844 (the same scenario, to see the sentences wrap).
//
//   node c11-findings.mjs [http://127.0.0.1:8127/]               every check must hold
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, press, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid
const phone = { name: "phone-390x844", width: 390, height: 844 };
const runViewports = [...viewports, phone].filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, "c11-findings.json");
const A = "src/studio/architect/";
const evidence = makeEvidence({ schema: "xray.c11-findings.v1", baseUrl, mode: "green", repoRoot, sourcePaths: [A + "parameters.ts", A + "ParametersSection.tsx", A + "ArchitectInspector.tsx", A + "TransformPanel.tsx", A + "parameterSchema.ts", A + "model.ts"] });
const shot = shotWriter({ packageDir, evidence, red: false });
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const inspector = (page) => page.locator("aside.arch-inspector", { has: page.locator(".kicker", { hasText: "PARAMETRIC INSPECTOR" }) });
const panel = (page) => inspector(page).getByTestId("parameters-panel");
const ID = { A: "relation-wall-a", B: "relation-wall-b", C: "relation-wall-c" };
const LIMIT = "past the 1,000,000 mm a design can reach from its origin.";

/** The design written to the browser's storage through the page's own modules (Wall B kept the same length as Wall A, a door D98 on B), then the Design workspace opened on it. */
async function seed(page) {
  const jobId = await page.evaluate(async () => (await import("/src/studio/store.ts")).useStudio.getState().job.id);
  await page.evaluate(async (id) => {
    const { relationDesign, RELATION_WALLS } = await import("/src/studio/architect/wallRelations.fixture.ts");
    const { addWallRelation } = await import("/src/studio/architect/parameters.ts");
    const { revise } = await import("/src/studio/architect/model.ts");
    let p = relationDesign(id);
    p = addWallRelation(p, { wallId: RELATION_WALLS.B.id, baseWallId: RELATION_WALLS.A.id, relation: "equalLength" }).project;
    const q = structuredClone(p), door = structuredClone(q.openings.find((o) => o.kind === "door"));
    door.id = "scenario-door-d98"; door.wallId = RELATION_WALLS.B.id; door.tag = "D98"; door.offset = 3500; door.width = 900;
    q.openings.push(door);
    p = revise(p, q);
    localStorage.setItem("xray:architect:v1:" + encodeURIComponent(id), JSON.stringify(p));
    localStorage.removeItem("xray:architect:history:v1:" + encodeURIComponent(id));
  }, jobId);
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
  await page.locator("svg.architect-plan").waitFor(); await page.waitForTimeout(800);
}

async function scenario({ page, vp, check }) {
  await page.waitForTimeout(300);
  await seed(page);
  const stored = () => storedProject(page);
  const alerts = async () => flat((await page.locator("[role=alert]").allInnerTexts()).join(" | "));
  const field = async (label, text, { enter = false, within = inspector(page) } = {}) => { const f = within.getByLabel(label, { exact: true }); await typeInto(page, f, text); await page.keyboard.press(enter ? "Enter" : "Tab"); await page.waitForTimeout(600); };
  const openPanel = async () => { const d = panel(page); await d.scrollIntoViewIfNeeded(); if (!(await d.evaluate((el) => el.open))) { await d.locator("summary").click(); await page.waitForTimeout(400); } return d; };
  const openTree = async () => { const tree = inspector(page).locator("details.arch-design-tree"); if (!(await tree.evaluate((el) => el.open))) { await tree.locator("summary").scrollIntoViewIfNeeded(); await tree.locator("summary").click(); await page.waitForTimeout(300); } return tree; };
  const pick = async (id) => { const tree = await openTree(); await press(page, tree.locator(`button[data-id="${id}"]`)); await page.waitForTimeout(400); };
  const pickMany = async (ids) => { await pick(ids[0]); const tree = await openTree(); for (const id of ids.slice(1)) { const b = tree.locator(`button[data-id="${id}"]`); await b.scrollIntoViewIfNeeded(); await b.click({ modifiers: ["Shift"] }); await page.waitForTimeout(250); } };
  const openTransform = async () => { const d = inspector(page).getByTestId("transform-panel"); await d.scrollIntoViewIfNeeded(); if (!(await d.evaluate((el) => el.open))) { await d.locator("summary").click(); await page.waitForTimeout(400); } return d; };
  const wall = (p, id) => p.walls.find((w) => w.id === id);
  const param = (p, name) => p.parameters?.find((x) => x.name === name);
  const length = (w) => Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
  const fieldProblem = async () => flat(await inspector(page).locator("p.arch-field-problem").first().innerText({ timeout: 3000 }).catch(() => ""));

  let p = await stored();
  check("the saved design is the demonstration with Wall A 4000 long, Wall B kept the same length as Wall A (4000), and the door D98 on Wall B spanning 3050 to 3950 mm", length(wall(p, ID.A)) === 4000 && Math.abs(length(wall(p, ID.B)) - 4000) < 1e-6 && (p.openings ?? []).some((o) => o.tag === "D98" && o.wallId === ID.B && o.offset === 3500 && o.width === 900) && (p.constraints ?? []).some((c) => c.kind === "wallRelation" && c.wallId === ID.B && c.relation === "equalLength"), { a: length(wall(p, ID.A)), b: length(wall(p, ID.B)) });

  // (b) 1. The base wall edited: the generic sentence.
  await pick(ID.A);
  const revisionB = (await stored()).revision;
  await field("End X mm", "23000", { enter: true });
  const generic = await fieldProblem();
  p = await stored();
  check("(b) Wall A's end typed as 23000 (making it 3000 long, so Wall B follows and D98 would be outside it) is refused in the model's GENERIC sentence: Opening must fit within its host wall. It names neither the door nor a wall", generic === "Opening must fit within its host wall. What you typed is still in the box." && !/D98|Wall B|Wall A/.test(generic), { generic });
  check("and nothing changed: Wall A is still 4000 long and no step was saved", length(wall(p, ID.A)) === 4000 && p.revision === revisionB, { a: length(wall(p, ID.A)), revision: [revisionB, p.revision] });
  await inspector(page).locator("p.arch-field-problem").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
  await shot(page, vp.name, "01-b-generic-sentence.png", "(b) Wall A's end typed as 23000 in the inspector: refused as 'Opening must fit within its host wall.', naming neither the door nor the wall", null);

  // (b) 2. The same shortening through a parameter: the named sentence.
  const pnl = await openPanel();
  await field("Wall length parameter", "ALen", { within: pnl });
  await press(page, pnl.getByRole("button", { name: "Drive this wall's length", exact: true }));
  p = await stored();
  check("Wall A's length is then driven by a parameter: ALen is 4000 and Wall A keeps its place", param(p, "ALen")?.value === 4000 && length(wall(p, ID.A)) === 4000, { alen: param(p, "ALen") });
  const pnl2 = await openPanel();
  const revisionA = (await stored()).revision;
  await field("Parameter ALen mm", "3000", { enter: true, within: pnl2 });
  const named = await alerts();
  p = await stored();
  check("(b) ALen typed as 3000 (the same shortening) is refused in a sentence that names the door, the wall and what it needs: Making ALen 3000 mm would put D98 outside Wall B: it needs the wall from 3050 mm to 3950 mm and the wall would be 3000 mm long. Move or narrow D98 first.", named === "Making ALen 3000 mm would put D98 outside Wall B: it needs the wall from 3050 mm to 3950 mm and the wall would be 3000 mm long. Move or narrow D98 first. What you typed is still in the box.", { named: named.slice(0, 300) });
  check("and nothing changed: ALen is still 4000, Wall A and Wall B are 4000 long", param(p, "ALen").value === 4000 && length(wall(p, ID.A)) === 4000 && Math.abs(length(wall(p, ID.B)) - 4000) < 1e-6 && p.revision === revisionA, { alen: param(p, "ALen").value, revision: [revisionA, p.revision] });
  await pnl2.getByTestId("parameter-row").filter({ has: page.getByLabel("Parameter ALen mm", { exact: true }) }).scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
  await shot(page, vp.name, "02-b-named-sentence.png", "(b) the same shortening through the parameter ALen typed as 3000: refused in a sentence naming D98, Wall B and the 3050 to 3950 mm it needs", null);

  // (d) A coordinate typed past the limit into a wall's inspector fields.
  await pick(ID.C);
  const revisionC = (await stored()).revision;
  await field("End X mm", "2000000", { enter: true });
  const typedLimit = await fieldProblem();
  p = await stored();
  check("(d) ANSWERED, no defect: Wall C's end X typed as 2000000 (past the 1,000,000 mm limit) is refused in the inspector's own sentence naming the wall, the field and the limit (designProblems.ts words), not the schema's error list: Wall C end X must be 1,000,000 mm or less. The design was not changed.", typedLimit === "Wall C end X must be 1,000,000 mm or less. The design was not changed. What you typed is still in the box." && !/too_big/.test(typedLimit), { typedLimit: typedLimit.slice(0, 260) });
  check("and nothing changed: Wall C still ends at (26000, 3000) and no step was saved", wall(p, ID.C).b[0] === 26000 && wall(p, ID.C).b[1] === 3000 && p.revision === revisionC, { c: wall(p, ID.C).b, revision: [revisionC, p.revision] });
  await inspector(page).locator("p.arch-field-problem").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
  await shot(page, vp.name, "03-d-typed-past-the-limit.png", "(d) Wall C's end X typed as 2000000 in the inspector: refused in the inspector's own sentence, not the schema's error list", null);

  // (a) The room at (40000, 0): Width 999999 through the parameter (fixed), and (c) the room as a whole.
  const pnl3 = await openPanel();
  await field("Room corner X mm", "40000", { within: pnl3 }); await field("Room corner Y mm", "0", { within: pnl3 });
  await press(page, pnl3.locator("form.arch-parameters-room").getByRole("button", { name: "Make rectangle room", exact: true }));
  await press(page, (await openPanel()).getByTestId("constraint-row").last().getByRole("button", { name: /^Add a floor slab to /, exact: false }));
  await press(page, (await openPanel()).getByTestId("constraint-row").last().getByRole("button", { name: /^Add a roof to /, exact: false }));
  p = await stored();
  const room = (p.constraints ?? []).find((c) => c.kind === "rectangle");
  check("a rectangle room at (40000, 0), 4000 by 3000, with its floor slab and roof", !!room && room.origin[0] === 40000 && room.origin[1] === 0 && !!room.slabId && !!room.roofId && param(p, "Width")?.value === 4000, { room });
  const revisionW = p.revision;
  await field("Parameter Width mm", "999999", { enter: true, within: await openPanel() });
  const fixed = await alerts();
  p = await stored();
  check("(a) FIXED in wave 113: Width typed as 999999 is refused in a sentence naming Width, the wall, how far it would reach and the limit, not as an error list", new RegExp(`^Making Width 999999 mm would put the end of Wall \\d+ at x = 1,039,999 mm, ${LIMIT.replaceAll(".", "\\.")} Choose a smaller Width\\. What you typed is still in the box\\.$`).test(fixed) && !/too_big/.test(fixed) && param(p, "Width").value === 4000 && p.revision === revisionW, { fixed: fixed.slice(0, 300) });
  await panel(page).getByTestId("parameter-row").filter({ has: page.getByLabel("Parameter Width mm", { exact: true }) }).scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
  await shot(page, vp.name, "04-a-fixed-sentence.png", "(a) fixed: Width typed as 999999 with the room's corner at x = 40000 is refused in a sentence naming Width, the wall and the limit", null);

  await pickMany([...room.wallIds, room.slabId, room.roofId]);
  const picked = flat(await page.getByTestId("selection-status").innerText({ timeout: 3000 }).catch(() => ""));
  await openTransform();
  await page.getByLabel("Move by", { exact: true }).fill("1000,0"); await page.waitForTimeout(250);
  const t = await openTransform();
  await press(page, t.getByRole("button", { name: "Move" + String.fromCharCode(8230), exact: true })); await page.waitForTimeout(600);
  const pre = page.getByTestId("affected-items-preview");
  await pre.waitFor({ timeout: 10000 }).catch(() => {});
  const preText = flat(await pre.innerText({ timeout: 3000 }).catch(() => ""));
  const after = await stored();
  check("(c) the room's four walls, slab and roof together (selection: " + picked.slice(0, 60) + ") asked to Move by 1000, 0 are refused in the preview in a sentence naming one wall and the parameters, and the only ways offered are to change the parameter or remove the constraint: no way to move the room", /^.*Wall \d+ is driven by the parameters Width and Depth: its ends cannot be changed directly\. Change the parameter, or remove the constraint to edit the wall freely\./.test(preText) && !/move the room/i.test(preText), { picked, preText: preText.slice(0, 300) });
  check("and nothing moved: the room's corner is still (40000, 0) and no step was saved", after.revision === p.revision && (after.constraints ?? []).find((c) => c.kind === "rectangle").origin[0] === 40000, { revision: [p.revision, after.revision] });
  await pre.scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
  await shot(page, vp.name, "05-c-move-the-room-refused.png", "(c) the whole room selected and Move by 1000, 0 asked: refused in the preview, naming one wall and offering only 'change the parameter, or remove the constraint'", null);
}

const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  for (const vp of runViewports) {
    const run = { name: `${vp.name}/findings`, viewport: vp, scenario: "findings" };
    evidence.runs.push(run);
    const errors = [];
    const { context, page } = await boot(browser, vp, baseUrl, errors);
    const { check: record, finish: done } = checker(evidence, run);
    const ascii = (value) => (typeof value === "string" ? clean(value) : value === undefined ? undefined : JSON.parse(clean(JSON.stringify(value))));
    const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
    try { await scenario({ page, vp, check }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
    const { total, failed } = done();
    run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${clean(e)}`));
    console.log(`${failed.length ? "FAIL " : "ok   "}${run.name}: ${total - failed.length}/${total} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
    for (const f of failed) console.log(`       - ${clean(f.name)}${process.env.JOURNEY_DEBUG ? " :: " + String(JSON.stringify(f.detail) ?? "").slice(0, 500) : ""}`);
    await context.close();
  }
  const failedAll = evidence.checks.filter((c) => !c.ok);
  if (failedAll.length || evidence.browserErrors.length) throw new Error(`${failedAll.length} checks failed, ${evidence.browserErrors.length} browser errors`);
} catch (e) { failure = e; }
await browser.close();
finish(evidence, resultPath, failure);
console.log(failure ? "FAIL: " + clean(failure.message) : "PASS: all checks held");
process.exitCode = failure ? 1 : 0;
