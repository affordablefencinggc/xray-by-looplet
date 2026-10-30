// The polyline and spline editor in the right-hand inspector, and the free-dimension rule for issues and the revision delta: browser journey. Four scenarios, each in its own browser context from the loaded
// demonstration design, driven with real clicks and typing:
//   polyline    a closed polyline is drawn: the inspector beside the plan is headed Polyline (it said Design settings), the editor is part of it and nowhere else on the page, points are typed and added and taken out,
//               Closed is unticked and ticked, Clear selection puts Design settings back and takes the editor away, the inspector's delete button deletes it and an Undo brings it back
//   spline      a polyline and a spline are drawn: the inspector is headed Spline, control points and the tolerance are typed, the refusals (a tolerance out of range, fewer than four control points) are said in the
//               inspector, selecting the polyline again heads it Polyline, and a wall has no editor and its own name
//   freedim     two free dimensions are drawn and the drawing set is issued (Rev A); then one is changed (its offset), one is deleted and one is drawn; the Revision Delta, Rev A against the current design, lists
//               the free dimensions added, removed and changed; a second issue (Rev B) is made and Rev A against Rev B lists the same, and neither says a list was not recorded
//   unrecorded  an issue made on a design with no free dimensions stores the list, empty (the rule of 2026-10-30); then the list is taken out of an issue in the saved design, the page is reloaded (an issue made
//               before the rule): the delta says in one line under the drafting annotations "Free dimensions were not recorded in Rev A", names both issues when both lack it, and when a free dimension is drawn
//               afterwards does not call it added (the earlier list is not assumed empty)
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node inspector.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node inspector.mjs [http://127.0.0.1:8127/] --expect-red  each scenario against each of its deliberate breaks (restored afterwards): each must fail a check
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, chooseTool, clickPlan, dragPlan, plan, press, selectionText, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["polyline", "spline", "freedim", "unrecorded"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "inspector.red.json" : "inspector.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "draftingCurves.ts", A + "DraftingEditor.tsx", A + "DraftingInspector.tsx", A + "ArchitectInspector.tsx", A + "issueHistory.ts", A + "annotationDelta.ts", A + "ArchitectSheets.tsx", A + "ArchitectWorkspace.tsx"];

/** The rules each scenario proves, each broken on purpose for the red run (one break per run): the scenario must then fail a check. Each text must match exactly once; the file is put back afterwards. */
const BREAKS = {
  polyline: [
    { file: A + "ArchitectInspector.tsx", from: "      {curve && <DraftingEditor project={p} selected={selected} onChange={onChange} />}\n", to: "", what: "the inspector does not mount the editor" },
    { file: A + "ArchitectInspector.tsx", from: "(curve?.heading ?? room?.name ?? \"Design settings\")", to: "(room?.name ?? \"Design settings\")", what: "the inspector does not name the curve" },
    { file: A + "DraftingInspector.tsx", from: "  return null;\n}", to: "  return <section data-testid=\"drafting-inspector\" aria-label=\"Selected polyline\" />;\n}", what: "the old mount in the drawing column shows a section again" },
  ],
  spline: [
    { file: A + "draftingCurves.ts", from: "kind: \"spline\", heading: \"Spline\"", to: "kind: \"spline\", heading: \"Polyline\"", what: "a spline is headed Polyline" },
    { file: A + "draftingCurves.ts", from: "  return spline ? { kind: \"spline\", heading: \"Spline\", object: spline } : null;", to: "  return null;", what: "a spline is not found by its id" },
    { file: A + "DraftingEditor.tsx", edit: (text) => messageAfterTheList(text), what: "the refusal comes after the list of points" },
    { file: A + "draftingEditor.css", from: "  position: sticky;\n  top: 0;\n  z-index: 2;\n", to: "", what: "the refusal does not stick to the top of the inspector's scroll" },
    { file: A + "draftingEditor.css", from: "  display: grid;\n  grid-template-columns: 1fr 1fr;\n  align-items: end;\n", to: "  display: flex;\n  flex-wrap: wrap;\n  align-items: end;\n", what: "a point's two fields are stacked again" },
  ],
  freedim: [
    { file: A + "annotationDelta.ts", from: "splines: 'Spline', freeDimensions: 'Free dimension',", to: "splines: 'Spline',", what: "free dimensions are not compared" },
    { file: A + "annotationDelta.ts", from: "  if (key === 'freeDimensions') return [", to: "  if (false) return [", what: "an added free dimension is listed field by field" },
  ],
  unrecorded: [
    { file: A + "issueHistory.ts", from: "    freeDimensions: structuredClone(project.freeDimensions ?? []),\n", to: "    ...(project.freeDimensions?.length ? { freeDimensions: structuredClone(project.freeDimensions) } : {}),\n", what: "a design with no free dimensions stores no list" },
    { file: A + "annotationDelta.ts", from: "(key === 'freeDimensions' && 'schema' in source)", to: "key === 'freeDimensions'", what: "an issue's missing free-dimension list is read as empty" },
    { file: A + "annotationDelta.ts", from: "  if (notRecorded.length) unavailable.push(`Free dimensions were not recorded in ${[...new Set(notRecorded)].join(' and ')}`);\n", to: "", what: "the not-recorded line is not said" },
  ],
};

const evidence = makeEvidence({ schema: "xray.inspector-curves.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });

// ---- the page ----------------------------------------------------------------------------------------------------------------------------------
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
/** The right-hand inspector of the drawing studio (the sheets tab has an inspector of its own, with another kicker). */
const inspector = (page) => page.locator("aside.arch-inspector", { has: page.locator(".kicker", { hasText: "PARAMETRIC INSPECTOR" }) });
const editors = (page) => page.getByTestId("drafting-inspector");
const headingOf = async (page) => flat(await inspector(page).locator("header h2").innerText());
const smallOf = async (page) => { const s = inspector(page).locator("header small"); return (await s.count()) ? flat(await s.innerText()) : ""; };
const inspectorAlerts = async (page) => flat((await inspector(page).locator("[role=alert]").allInnerTexts()).join(" | "));
/** Is the element on the screen, and not clipped by a scroller or covered, at a point of it? (The point under it is the element or a part of it.) */
const shown = (locator) => locator.evaluate((el) => {
  const r = el.getBoundingClientRect();
  if (r.width < 1 || r.height < 1) return false;
  const x = r.x + Math.min(r.width / 2, 40), y = r.y + Math.min(r.height / 2, 10);
  if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return false;
  const at = document.elementFromPoint(x, y);
  return Boolean(at && (at === el || el.contains(at)));
});
const sheetPanel = (page) => page.locator("fieldset.arch-sheet-layout");
const tab = async (page, name) => { await page.getByRole("button", { name, exact: true }).first().click(); await page.waitForTimeout(1200); };
const near = (a, b, tolerance) => Math.abs(a - b) <= tolerance;
const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const sameXY = (a, b) => a[0] === b[0] && a[1] === b[1];
const POLY = [[500.5, -1100.25], [3500, -1100.25], [3500, -400.5], [500.5, -400.5]];
const CLICKED = [[500, -700], [1500, -1300], [2800, -300], [4200, -1250], [5600, -350], [7000, -1100]];
const CPS = [[12000, 2500], [13000, 1700], [14300, 2900], [15700, 1800], [17100, 2800], [18500, 2000]];
const WALL_2 = [9060, 4500];
const FD1 = [[500, -1300], [3500, -1300]], FD3 = [[5000, -1300], [7000, -1300]], FD2 = [[7600, -1300], [8800, -1300]];

/** Everything a scenario needs from the plan, the editor, the issue set and the delta panel. */
function tools(page) {
  const t = {
    async start() { await openDesignWorkspace(page); },
    editor: () => editors(page),
    /** Type exact numbers into one point of the editor: the point is taken when the field is left. */
    async setPoint(label, x, y) {
      for (const [axis, value] of [["X", x], ["Y", y]]) { const f = t.editor().getByLabel(`${label} ${axis} mm`, { exact: true }); await typeInto(page, f, String(value)); await page.keyboard.press("Tab"); await page.waitForTimeout(450); }
    },
    async draw(tool, points, finishWith) {
      await chooseTool(page, tool);
      for (const pt of points) await clickPlan(page, pt);
      if (finishWith === "Enter") { await page.keyboard.press("Enter"); await page.waitForTimeout(600); } else if (finishWith) await press(page, page.getByRole("button", { name: finishWith }));
      else await page.waitForTimeout(400);
    },
    async undo() { const b = page.getByRole("button", { name: /^Undo:/ }); const label = flat(await b.innerText()); await press(page, b); return label; },
    only: async () => { const p = await storedProject(page); return { poly: (p.polylines ?? [])[0], spline: (p.splines ?? [])[0], p }; },
    text: async () => flat(await t.editor().innerText()),
    /** The inspector scrolls inside itself and the workspace scrolls under the sticky bars: bring the inspector's heading to the top of both, so a capture shows the heading, the first rows of the editor and the plan beside them. */
    async scrollToEditor() { await inspector(page).locator("header").evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300); },
    async scrollToPlan() { await plan(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); },
    /** The drawing set issued from the Drawing sheets tab: review, confirm, a real download, then the page says it is issued. */
    async issue(purpose) {
      const panel = sheetPanel(page), details = panel.locator("details.arch-issue-set");
      if (!(await details.evaluate((d) => d.open))) await details.locator("summary").click();
      const box = details.locator("ol.arch-issue-list li input[type=checkbox]").first();
      if (!(await box.isChecked())) await box.check();
      await details.getByLabel("Issue purpose", { exact: true }).fill(purpose);
      await details.getByRole("button", { name: "Review issue", exact: true }).click();
      const review = details.locator("[aria-label='Review drawing issue']"); await review.waitFor();
      await Promise.all([page.waitForEvent("download"), review.getByRole("button", { name: /^Confirm|^Issue|Export/ }).first().click()]);
      await panel.locator("[role=status]", { hasText: /Issued \d+ sheets? with an issue register\./ }).waitFor();
      await page.waitForTimeout(500);
    },
    async setRevision(label) { const f = page.getByLabel("Drawing revision", { exact: true }); await typeInto(page, f, label); await page.keyboard.press("Tab"); await page.waitForTimeout(600); },
    /** The Revision Delta panel, opened: the drafting annotations section as text and the lines under its heading. */
    async delta() {
      const panel = page.locator("details.arch-revision-delta-details");
      await panel.scrollIntoViewIfNeeded();
      if (!(await panel.evaluate((el) => el.open))) { await panel.locator("summary").first().click(); await page.waitForTimeout(500); }
      const section = panel.locator(".arch-delta-annotations");
      await section.waitFor(); await page.waitForTimeout(500);
      const lines = await section.evaluate((el) => [...el.children].map((c) => ({ tag: c.tagName, role: c.getAttribute("role"), text: c.innerText.replace(/\s+/g, " ").trim() })));
      return { panel, section, text: flat(await section.innerText()), lines, heading: lines[0]?.text ?? "", unavailable: lines.filter((l) => l.role === "status").map((l) => l.text) };
    },
    /** Choose the baseline or the target revision of the delta by the revision label, or the target "active" (the current design). The panel remembers its choice over a reload, so each scenario says what it compares. */
    async pick(which, label) {
      await t.delta(); // opens the panel
      const sel = page.locator(`select.arch-delta-${which}-select`);
      const value = label === "active" ? "active" : await sel.locator("option", { hasText: new RegExp(`^Rev ${label} `) }).first().getAttribute("value");
      await sel.selectOption(value); await page.waitForTimeout(900);
    },
    /** Scroll the panel so the revision selectors are at the top of the view and the drafting annotations below them, as far as the screen allows. */
    async showDelta() { await page.locator(".arch-delta-selectors").evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300); },
    /** Take the free-dimension list out of the named issues' snapshots in the saved design, as an issue made before the rule has it, and load the page again from what is saved. */
    async forget(revisions) {
      const removed = await page.evaluate((revs) => {
        const key = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x)), project = JSON.parse(localStorage.getItem(key));
        let n = 0;
        for (const issue of project.issues) if (revs.includes(issue.designRevision) && issue.snapshot && "freeDimensions" in issue.snapshot) { delete issue.snapshot.freeDimensions; n++; }
        localStorage.setItem(key, JSON.stringify(project));
        return n;
      }, revisions);
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
      await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
      await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
      return removed;
    },
  };
  return t;
}

// ---- the scenarios ----------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async polyline({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    check("before anything is drawn the inspector reads Design settings and the page holds no polyline or spline editor", (await headingOf(page)) === "Design settings" && (await editors(page).count()) === 0, { heading: await headingOf(page), editors: await editors(page).count() });
    await t.draw("Polyline", [[500, -1100], [3500, -1100], [3500, -400], [500, -400]], /^Close polyline/);
    let { poly, p } = await t.only();
    check("four clicks and Close polyline make one closed polyline of four points, selected", p.polylines.length === 1 && poly.points.length === 4 && poly.closed === true && (await selectionText(page)) === "Selected: 1 polyline", { points: poly?.points.length, selection: await selectionText(page) });
    check("the inspector beside the plan is headed Polyline, not Design settings", (await headingOf(page)) === "Polyline", await headingOf(page));
    check("under the heading it gives the revision and the first eight characters of the polyline's stable ID", (await smallOf(page)) === `Revision ${poly.revision} \u00b7 stable ID ${poly.id.slice(0, 8)}`, await smallOf(page));
    check("the page holds exactly one editor and it is inside the inspector: the drawing column has none", (await editors(page).count()) === 1 && (await inspector(page).getByTestId("drafting-inspector").count()) === 1, { onPage: await editors(page).count(), inInspector: await inspector(page).getByTestId("drafting-inspector").count() });
    check("the editor, which has no heading of its own, opens with the count, the length and that it is closed", /^4 points . [\d,.]+ mm long . closed/.test(await t.text()), (await t.text()).slice(0, 90));
    const where = { plan: await plan(page).boundingBox(), inspector: await inspector(page).boundingBox(), editor: await t.editor().boundingBox() };
    check("the inspector is a column of its own, not a section of the drawing column under the Layers and Coordinates panels: the editor lies within the inspector's box", where.editor.x >= where.inspector.x - 1 && where.editor.x + where.editor.width <= where.inspector.x + where.inspector.width + 1, where);
    for (const [i, [x, y]] of POLY.entries()) await t.setPoint(`Point ${i + 1}`, x, y);
    ({ poly } = await t.only());
    check("typed into the editor, every point is stored to the digit", JSON.stringify(poly.points) === JSON.stringify(POLY), poly.points);
    check("the heading still reads Polyline after the edits and the length reads 7,398.5 mm", (await headingOf(page)) === "Polyline" && /7,398\.5 mm long . closed/.test(await t.text()), (await t.text()).slice(0, 90));
    await t.scrollToEditor();
    await shot(page, vp.name, "01-polyline-in-the-inspector.png", "a closed polyline selected: the right-hand inspector is headed Polyline and holds the editor (count, length, Closed, each point)");
    await press(page, page.getByRole("button", { name: "Add a point after Point 2", exact: true }));
    check("Add after Point 2 puts a fifth point halfway along that edge", (await t.only()).poly.points.length === 5 && sameXY((await t.only()).poly.points[2], [3500, -750.375]), (await t.only()).poly.points[2]);
    await press(page, page.getByRole("button", { name: "Remove Point 3", exact: true }));
    check("Remove Point 3 takes it out again: the four points are as they were", JSON.stringify((await t.only()).poly.points) === JSON.stringify(POLY), (await t.only()).poly.points.length);
    await t.editor().getByRole("checkbox").uncheck(); await page.waitForTimeout(600);
    check("Closed unticked makes it open: stored open, and the editor says open", (await t.only()).poly.closed === false && /mm long . open/.test(await t.text()), await t.text());
    await t.editor().getByRole("checkbox").check(); await page.waitForTimeout(600);
    check("ticked again it is closed", (await t.only()).poly.closed === true && /mm long . closed/.test(await t.text()));
    await inspector(page).getByRole("button", { name: "Clear selection", exact: true }).click(); await page.waitForTimeout(600);
    check("Clear selection puts Design settings back and takes the editor away; the polyline is still in the design", (await headingOf(page)) === "Design settings" && (await editors(page).count()) === 0 && (await t.only()).p.polylines.length === 1 && (await selectionText(page)) === "", { heading: await headingOf(page), editors: await editors(page).count() });
    await chooseTool(page, "Select"); await dragPlan(page, [-300, -1500], [4000, -300]);
    check("a window drag round it selects it again and the inspector is headed Polyline", (await selectionText(page)) === "Selected: 1 polyline" && (await headingOf(page)) === "Polyline" && (await editors(page).count()) === 1, { selection: await selectionText(page), heading: await headingOf(page) });
    await press(page, inspector(page).getByRole("button", { name: /^Delete selected/ }));
    check("the inspector's delete button deletes the polyline and only it; the inspector reads Design settings and holds no editor", (await t.only()).p.polylines.length === 0 && (await headingOf(page)) === "Design settings" && (await editors(page).count()) === 0, { polylines: (await t.only()).p.polylines.length, heading: await headingOf(page) });
    const undone = await t.undo();
    check("an Undo brings the polyline back with its four exact points and says what it undid", (await t.only()).p.polylines.length === 1 && JSON.stringify((await t.only()).poly.points) === JSON.stringify(POLY) && /Undo: /.test(undone), undone);
  },

  async spline({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    await t.draw("Polyline", [[500, -1100], [3500, -1100], [3500, -400]], "Enter");
    check("an open polyline of three points is drawn first", (await t.only()).p.polylines.length === 1 && !(await t.only()).poly.closed && (await t.only()).poly.points.length === 3, (await t.only()).poly?.points.length);
    await t.draw("Spline", CLICKED, "Enter");
    let { spline, p } = await t.only();
    check("six clicks and Enter make one spline of six control points, selected", p.splines.length === 1 && spline.controlPoints.length === 6 && (await selectionText(page)) === "Selected: 1 spline", { n: spline?.controlPoints.length, selection: await selectionText(page) });
    check("the inspector beside the plan is headed Spline, not Design settings", (await headingOf(page)) === "Spline", await headingOf(page));
    check("under the heading it gives the revision and the first eight characters of the spline's stable ID", (await smallOf(page)) === `Revision ${spline.revision} \u00b7 stable ID ${spline.id.slice(0, 8)}`, await smallOf(page));
    check("the page holds exactly one editor, inside the inspector, and it is the spline's", (await editors(page).count()) === 1 && (await inspector(page).getByTestId("drafting-inspector").getAttribute("data-kind")) === "spline", { onPage: await editors(page).count(), kind: await inspector(page).getByTestId("drafting-inspector").getAttribute("data-kind") });
    check("the editor, which has no heading of its own, opens with the count and the length and says cubic, within 1 mm", /^6 control points . [\d,.]+ mm long . cubic, within 1 mm/.test(await t.text()), (await t.text()).slice(0, 90));
    const field = (label) => t.editor().getByLabel(label, { exact: true }).boundingBox();
    const [x1, y1, x2] = [await field("Control point 1 X mm"), await field("Control point 1 Y mm"), await field("Control point 2 X mm")];
    const add1 = await t.editor().getByRole("button", { name: "Add a control point after Control point 1", exact: true }).boundingBox(), remove1 = await t.editor().getByRole("button", { name: "Remove Control point 1", exact: true }).boundingBox();
    check("a control point is a short block in the narrow column: X and Y side by side, Add after and Remove side by side under them, and the next point starts less than 150 px lower", Math.abs(x1.y - y1.y) < 3 && x1.x < y1.x && Math.abs(add1.y - remove1.y) < 3 && add1.y > x1.y && x2.y - x1.y < 150, { x1, y1, add1, remove1, blockHeight: x2.y - x1.y });
    for (const [i, [x, y]] of CPS.entries()) await t.setPoint(`Control point ${i + 1}`, x, y);
    ({ spline } = await t.only());
    check("typed into the editor, every control point is stored to the digit", JSON.stringify(spline.controlPoints) === JSON.stringify(CPS), spline.controlPoints);
    await typeInto(page, t.editor().getByLabel(/^Tolerance mm/), "0.05"); await press(page, t.editor().getByRole("button", { name: "Set tolerance", exact: true }));
    check("the tolerance 0.05 is saved as typed and the heading still reads Spline", (await t.only()).spline.tolerance === 0.05 && (await headingOf(page)) === "Spline", (await t.only()).spline.tolerance);
    await typeInto(page, t.editor().getByLabel(/^Tolerance mm/), "0.001"); await press(page, t.editor().getByRole("button", { name: "Set tolerance", exact: true }));
    check("a tolerance below 0.01 mm is refused in the inspector with the limits, and the saved tolerance stays 0.05", /The spline tolerance must be between 0\.01 and 100 mm\./.test(await inspectorAlerts(page)) && (await t.only()).spline.tolerance === 0.05, await inspectorAlerts(page));
    await t.scrollToEditor();
    check("the refusal is in view, above the control points and under the count: it is not under the list, out of sight", await shown(inspector(page).locator("[role=alert]").first()), await inspectorAlerts(page));
    await shot(page, vp.name, "02-spline-in-the-inspector.png", "the spline selected: the inspector is headed Spline and holds the editor, with the refusal of a tolerance below 0.01 mm shown above the control points");
    // A refusal at the far end of the list is seen too: the message stays at the top of the inspector's own scroll.
    await inspector(page).evaluate((el) => { el.scrollTop = el.scrollHeight; }); await page.waitForTimeout(300);
    await typeInto(page, t.editor().getByLabel("Control point 6 X mm", { exact: true }), "abc"); await page.keyboard.press("Tab"); await page.waitForTimeout(600);
    const far = inspector(page).locator("[role=alert]");
    check("a refusal made at the last control point, with the inspector scrolled to the end of the list, is in view too, and the control point is not changed", (await far.count()) === 1 && (await shown(far.first())) && JSON.stringify((await t.only()).spline.controlPoints) === JSON.stringify(CPS), { alerts: await inspectorAlerts(page), scrollTop: await inspector(page).evaluate((el) => el.scrollTop) });
    for (const n of [6, 5]) await press(page, page.getByRole("button", { name: `Remove Control point ${n}`, exact: true }));
    await press(page, page.getByRole("button", { name: "Remove Control point 4", exact: true }));
    check("a spline cannot go below four control points: the inspector says so and the spline keeps its four", /A spline needs at least 4 control points\. Delete the spline instead\./.test(await inspectorAlerts(page)) && (await t.only()).spline.controlPoints.length === 4, { alert: await inspectorAlerts(page), n: (await t.only()).spline.controlPoints.length });
    // Another selection: the polyline, then a wall, then nothing.
    await chooseTool(page, "Select"); await dragPlan(page, [-300, -1500], [4000, -300]);
    check("a window drag round the polyline selects it: the inspector is headed Polyline and the editor is the polyline's", (await selectionText(page)) === "Selected: 1 polyline" && (await headingOf(page)) === "Polyline" && (await editors(page).count()) === 1 && (await editors(page).getAttribute("data-kind")) === "polyline", { selection: await selectionText(page), heading: await headingOf(page) });
    check("the polyline's own message is not carried over: the spline's refusal is gone from the inspector", (await inspectorAlerts(page)) === "", await inspectorAlerts(page));
    await clickPlan(page, WALL_2);
    check("a click on Wall 2 selects it: the inspector is headed with the wall's own name and holds no polyline or spline editor", (await headingOf(page)) === "Wall 2" && (await editors(page).count()) === 0, { heading: await headingOf(page), editors: await editors(page).count() });
    await inspector(page).getByRole("button", { name: "Clear selection", exact: true }).click(); await page.waitForTimeout(500);
    check("Clear selection: Design settings and no editor", (await headingOf(page)) === "Design settings" && (await editors(page).count()) === 0, await headingOf(page));
  },

  async freedim({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    await t.draw("Free dimension", FD1);
    await t.draw("Free dimension", FD3);
    let live = (await storedProject(page)), [one, three] = live.freeDimensions ?? [];
    check("set up: two free dimensions are drawn on the plan, each of its own length", (live.freeDimensions ?? []).length === 2 && distance(one.a, one.b) > 2500 && distance(three.a, three.b) > 1500 && one.offset === 650 && three.offset === 650, (live.freeDimensions ?? []).map((f) => [Math.round(distance(f.a, f.b)), f.offset]));
    await tab(page, "Drawing sheets");
    await t.issue("For tender");
    let stored = await storedProject(page);
    const revA = stored.issues?.at(-1);
    check("Rev A is issued and its snapshot holds the two free dimensions exactly as drawn", stored.issues?.length === 1 && revA.designRevision === "A" && JSON.stringify(revA.snapshot.freeDimensions) === JSON.stringify(live.freeDimensions), { issues: stored.issues?.length, listed: revA?.snapshot?.freeDimensions?.length });
    // The live design moves on: the first free dimension's offset changes, the second is deleted, a third is drawn.
    await tab(page, "Drawing studio");
    await chooseTool(page, "Select"); await dragPlan(page, [-300, -1500], [4000, -300]);
    const first = await selectionText(page);
    const offsetField = inspector(page).getByLabel("Free dimension offset mm", { exact: true });
    check("a window drag round the first free dimension takes it alone and the inspector offers its offset", first === "Selected: 1 free dimension" && (await offsetField.count()) === 1, { selection: first, offsetFields: await offsetField.count() });
    await typeInto(page, offsetField, "900"); await page.keyboard.press("Tab"); await page.waitForTimeout(600);
    await dragPlan(page, [4500, -1500], [7500, -300]);
    const second = await selectionText(page);
    check("a window drag round the second takes it alone", second === "Selected: 1 free dimension", second);
    await page.keyboard.press("Delete"); await page.waitForTimeout(600);
    await t.draw("Free dimension", FD2);
    live = await storedProject(page);
    const two = (live.freeDimensions ?? []).find((f) => f.id !== one.id && f.id !== three.id);
    check("the live design has moved on: the first free dimension's offset is 900, the second is gone and a new one is drawn", (live.freeDimensions ?? []).length === 2 && live.freeDimensions.find((f) => f.id === one.id)?.offset === 900 && !live.freeDimensions.some((f) => f.id === three.id) && Boolean(two), (live.freeDimensions ?? []).map((f) => [f.id.slice(0, 6), Math.round(distance(f.a, f.b)), f.offset]));
    check("and Rev A is exactly what it was", JSON.stringify(live.issues) === JSON.stringify(stored.issues));
    const told = (f) => `${Math.round(distance(f.a, f.b))} mm between its two points, offset ${f.offset} mm`;
    await tab(page, "Drawing sheets");
    let d = await t.delta();
    check("Rev A against the current design counts one added, one removed and one changed", /^Drafting annotations \(\+1 \/ -1 \/ 1 changes\)/.test(d.heading), d.heading);
    check("it lists the new free dimension as added, in one line with its length and offset", d.text.includes(`Free dimension \u00b7 added ${told(two)}`), d.text.slice(0, 400));
    check("the deleted one as removed, in one line", d.text.includes(`Free dimension \u00b7 removed ${told(three)}`), d.text.slice(0, 400));
    check("and the first as changed: its offset 650 to 900 and nothing else", d.text.includes("Free dimension \u00b7 changed offset: 650 \u2192 900") && !/Free dimension . changed offset: 650 . 900 [a-z]/.test(d.text), d.text.slice(0, 400));
    check("both sides recorded the free-dimension list, so no line says it was not recorded", !/not recorded/.test(d.text) && d.unavailable.every((u) => !/Free dimension/.test(u)), d.unavailable);
    await t.showDelta();
    await shot(page, vp.name, "03-delta-free-dimensions.png", "the Revision Delta panel, Rev A against the current design: one free dimension added, one removed and one changed (its offset), listed under the drafting annotations");
    // A second issue: Rev A against Rev B says the same.
    await t.setRevision("B");
    await t.issue("For construction");
    stored = await storedProject(page);
    const revB = stored.issues?.at(-1);
    check("Rev B is issued and its snapshot holds the design's two free dimensions as they are now", stored.issues?.length === 2 && revB.designRevision === "B" && JSON.stringify(revB.snapshot.freeDimensions) === JSON.stringify(live.freeDimensions), { issues: stored.issues?.length, listed: revB?.snapshot?.freeDimensions?.length });
    await t.pick("target", "B");
    d = await t.delta();
    check("Rev A against Rev B counts one added, one removed and one changed too, and lists the same three lines", /^Drafting annotations \(\+1 \/ -1 \/ 1 changes\)/.test(d.heading) && d.text.includes(`Free dimension \u00b7 added ${told(two)}`) && d.text.includes(`Free dimension \u00b7 removed ${told(three)}`) && d.text.includes("Free dimension \u00b7 changed offset: 650 \u2192 900"), d.text.slice(0, 400));
    check("both issues recorded the list, so no line says it was not recorded", !/not recorded/.test(d.text), d.unavailable);
    await t.showDelta();
    await shot(page, vp.name, "04-delta-two-issues.png", "the Revision Delta panel, Rev A against Rev B: the same three free-dimension lines, nothing about a list not being recorded");
    const after = await storedProject(page);
    check("comparing changed nothing in the design: both issues are exactly what they were", JSON.stringify(after.issues) === JSON.stringify(stored.issues) && after.revision === stored.revision);
  },

  async unrecorded({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    check("set up: the demonstration design has no free dimensions", ((await storedProject(page)).freeDimensions ?? []).length === 0);
    await tab(page, "Drawing sheets");
    await t.issue("For tender");
    let stored = await storedProject(page);
    check("an issue made on a design with no free dimensions stores the list, empty", stored.issues?.length === 1 && Array.isArray(stored.issues[0].snapshot.freeDimensions) && stored.issues[0].snapshot.freeDimensions.length === 0, { issues: stored.issues?.length, list: stored.issues?.[0]?.snapshot?.freeDimensions });
    await t.setRevision("B");
    await t.issue("For construction");
    stored = await storedProject(page);
    check("so does the second issue", stored.issues?.length === 2 && Array.isArray(stored.issues[1].snapshot.freeDimensions) && stored.issues[1].snapshot.freeDimensions.length === 0, { issues: stored.issues?.length, list: stored.issues?.[1]?.snapshot?.freeDimensions });
    await t.pick("target", "B");
    let d = await t.delta();
    check("Rev A against Rev B says nothing about free dimensions: both recorded an empty list", !/not recorded/.test(d.text) && !/Free dimension/.test(d.text), d.text.slice(0, 300));
    // Rev A is now as an issue made before the rule has it: the saved snapshot has no free-dimension list.
    const removedA = await t.forget(["A"]);
    const savedA = await storedProject(page);
    check("set up: Rev A's saved snapshot has no free-dimension list now, Rev B's still has one, and the page is loaded again from what is saved", removedA === 1 && !("freeDimensions" in savedA.issues[0].snapshot) && Array.isArray(savedA.issues[1].snapshot.freeDimensions), { removed: removedA, a: Object.keys(savedA.issues[0].snapshot).includes("freeDimensions"), b: Array.isArray(savedA.issues[1].snapshot.freeDimensions) });
    await tab(page, "Drawing sheets");
    await t.pick("target", "active");
    d = await t.delta();
    check("Rev A against the current design says, in one line under the drafting annotations, that free dimensions were not recorded in Rev A", d.unavailable.includes("Free dimensions were not recorded in Rev A") && d.lines[1]?.role === "status" && d.lines[1]?.text === "Free dimensions were not recorded in Rev A", { lines: d.lines.slice(0, 3) });
    check("the line is the only mention of free dimensions: no item is listed for them", !/Free dimension \u00b7/.test(d.text), d.text.slice(0, 300));
    await t.showDelta();
    await shot(page, vp.name, "05-delta-not-recorded.png", "the Revision Delta panel, Rev A (made before the rule) against the current design: the one line 'Free dimensions were not recorded in Rev A' under the drafting annotations, no free-dimension item");
    await t.pick("target", "B");
    d = await t.delta();
    check("Rev A against Rev B names only Rev A: Rev B did record the list", d.unavailable.includes("Free dimensions were not recorded in Rev A") && !d.unavailable.some((u) => /Rev B/.test(u)), d.unavailable);
    // A free dimension drawn now is not called added: what Rev A held is not known.
    await tab(page, "Drawing studio");
    await t.draw("Free dimension", FD1);
    check("a free dimension is drawn on the live design", ((await storedProject(page)).freeDimensions ?? []).length === 1);
    await tab(page, "Drawing sheets");
    await t.pick("target", "active");
    d = await t.delta();
    check("Rev A (not recorded) against the current design, which now has a free dimension, does not call it added: the earlier list is not assumed empty", d.unavailable.includes("Free dimensions were not recorded in Rev A") && !/Free dimension \u00b7/.test(d.text), d.text.slice(0, 300));
    // Both issues lack the list.
    const removedB = await t.forget(["B"]);
    check("set up: Rev B's list is taken out as well", removedB === 1 && !("freeDimensions" in (await storedProject(page)).issues[1].snapshot), removedB);
    await tab(page, "Drawing sheets");
    await t.pick("target", "B");
    d = await t.delta();
    check("Rev A against Rev B names both in the one line: Free dimensions were not recorded in Rev A and Rev B", d.unavailable.includes("Free dimensions were not recorded in Rev A and Rev B") && d.unavailable.filter((u) => /Free dimensions were not recorded/.test(u)).length === 1, d.unavailable);
    const after = await storedProject(page);
    check("comparing changed nothing in the design", JSON.stringify(after.issues) === JSON.stringify(savedA.issues.map((i) => (i.designRevision === "B" ? { ...i, snapshot: Object.fromEntries(Object.entries(i.snapshot).filter(([k]) => k !== "freeDimensions")) } : i))));
  },
};

// ---- the run -----------------------------------------------------------------------------------------------------------------------------------
/** The refusal's line in the editor and the end of its section: the break that puts the refusal under the list takes the line from the top and puts it at the end (two places, so an edit and not one text). */
const MESSAGE_LINE = "      {message && message.revision === project.revision && <p role=\"alert\" className=\"arch-drafting-message\">{message.text}</p>}\n", SECTION_END = "    </section>\n  );\n}";
function messageAfterTheList(text) {
  if (text.split(MESSAGE_LINE).length !== 2 || text.split(SECTION_END).length !== 2) throw new Error("the message line and the end of the section must each match exactly once");
  return text.replace(MESSAGE_LINE, "").replace(SECTION_END, MESSAGE_LINE + SECTION_END);
}
async function withBreak(b, body) {
  if (!b) return body();
  const file = join(repoRoot, b.file), bytes = readFileSync(file), text = bytes.toString("utf8");
  let broken;
  if (b.edit) { broken = b.edit(text); if (broken === text) throw new Error(`${b.what}: the edit changed nothing`); }
  else {
    const count = text.split(b.from).length - 1;
    if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${b.file}, found ${count}`);
    broken = text.replace(b.from, () => b.to);
  }
  try {
    writeFileSync(file, broken);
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
          await SCENARIOS[name]({ page, vp, check });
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
