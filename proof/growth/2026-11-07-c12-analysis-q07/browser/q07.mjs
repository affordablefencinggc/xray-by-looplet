// Q-07 and the inspector heading (the chief's decisions of 2026-10-30), browser journey. Two scenarios, each in its own browser context from the loaded demonstration design, real clicks and typing:
//   heading      a selected free dimension, a wall dimension and an arc (made by the fillet) head the inspector Free dimension, Dimension and Arc, where each said Design settings; a wall keeps its own name;
//                with nothing selected it still reads Design settings
//   consistency  Checks > Evidence and exports, drawings section: an issue that recorded its (empty) free-dimension list is measured, a free dimension drawn since is added; with the list taken out of the saved
//                issue (an issue made before the rule) and the page loaded again, the check says free dimensions were not measured and claims no difference
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node q07.mjs [http://127.0.0.1:8127/]               green run
//   node q07.mjs [http://127.0.0.1:8127/] --expect-red  each scenario against each of its deliberate breaks (restored afterwards): each must fail a check
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, chooseTool, clickPlan, dragPlan, plan, press, selectionText, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["heading", "consistency"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "q07.red.json" : "q07.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "inspectorHeading.ts", A + "ArchitectInspector.tsx", "src/studio/consistency.ts", "src/studio/ConsistencyPanel.tsx"];
/** The rules each scenario proves, each broken on purpose for the red run: the scenario must then fail a check. Each text must match exactly once; the file is put back afterwards. */
const BREAKS = {
  heading: [
    { file: A + "ArchitectInspector.tsx", from: "annotationHeading(p, selected) ?? ", to: "", what: "the inspector does not name a free dimension, a dimension or an arc" },
    { file: A + "inspectorHeading.ts", from: "  if (p.arcs.some((a) => a.id === id)) return \"Arc\";\n", to: "", what: "an arc is not named" },
  ],
  consistency: [
    { file: "src/studio/consistency.ts", from: "if (key === \"freeDimensions\" && !Array.isArray(then.freeDimensions)) { unmeasured = true; continue; }", to: "", what: "an issue without the list is read as empty" },
    { file: "src/studio/consistency.ts", from: "...notMeasured], numbers);", to: "], numbers);", what: "the not-measured note is not said when the check differs" },
    { file: "src/studio/consistency.ts", from: "[...notMeasured, { code: \"issue-revision-only\",", to: "[{ code: \"issue-revision-only\",", what: "the not-measured note is not said when the check agrees" },
  ],
};

const evidence = makeEvidence({ schema: "xray.q07-heading.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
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
const treeButton = async (page, id) => {
  const tree = page.locator("details.arch-design-tree");
  if (!(await tree.evaluate((el) => el.open))) { await tree.locator("summary").click(); await page.waitForTimeout(300); }
  const b = tree.locator(`button[data-id="${id}"]`); await b.scrollIntoViewIfNeeded(); await b.click(); await page.waitForTimeout(500);
};
const evidencePanel = (page) => page.locator('section[aria-label="Drawing, model and quantity check"]');
const openEvidence = async (page) => {
  await page.getByRole("button", { name: "Checks", exact: true }).first().click(); await page.waitForTimeout(700);
  await page.getByRole("button", { name: "Evidence & exports", exact: true }).first().click();
  await evidencePanel(page).locator("[data-consistency-headline]").waitFor({ timeout: 20000 }); await page.waitForTimeout(800);
};
const drawingsSection = (page) => evidencePanel(page).locator('[data-consistency-section="drawings"]');
const backToDesign = async (page) => {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1500);
};

const SCENARIOS = {
  async heading({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    await t.draw("Free dimension", FD1);
    let p = await storedProject(page);
    const fd = p.freeDimensions[0];
    check("a free dimension is drawn and selected", p.freeDimensions.length === 1 && (await selectionText(page)) === "Selected: 1 free dimension", await selectionText(page));
    check("the inspector is headed Free dimension, not Design settings", (await headingOf(page)) === "Free dimension", await headingOf(page));
    check("under the heading it gives the revision and the first eight characters of its stable ID", (await smallOf(page)) === `Revision ${fd.revision} \u00b7 stable ID ${fd.id.slice(0, 8)}`, await smallOf(page));
    await t.scrollToEditor();
    await shot(page, vp.name, "01-free-dimension-heading.png", "a selected free dimension: the inspector is headed Free dimension with its offset field under it");
    // A wall dimension of the demonstration design, picked from the Design objects list.
    const dimension = p.dimensions[0];
    await treeButton(page, dimension.id);
    check("a wall dimension picked from the Design objects list heads the inspector Dimension", (await headingOf(page)) === "Dimension" && (await selectionText(page)).startsWith("Selected: 1 dimension"), { heading: await headingOf(page), selection: await selectionText(page) });
    // An arc: two reference lines meeting at a corner, rounded by the fillet.
    await inspector(page).getByRole("button", { name: "Clear selection", exact: true }).click(); await page.waitForTimeout(400);
    await chooseTool(page, "Line"); await clickPlan(page, [500, -1500]); await clickPlan(page, [3000, -1500]);
    await chooseTool(page, "Line"); await clickPlan(page, [3000, -1500]); await clickPlan(page, [3000, -400]);
    p = await storedProject(page);
    const [first, second] = p.lines;
    check("two reference lines are drawn and meet at a corner", p.lines.length === 2 && distance(first.b, second.a) < 1, p.lines.map((l) => [l.a, l.b]));
    await chooseTool(page, "Select");
    await treeButton(page, first.id);
    const modify = page.locator("details", { has: page.locator("summary", { hasText: "Precision modify" }) }).first();
    if (!(await modify.evaluate((el) => el.open))) { await modify.locator("summary").click(); await page.waitForTimeout(300); }
    await modify.getByLabel("Boundary / mirror axis", { exact: true }).selectOption(second.id);
    await typeInto(page, modify.getByLabel("Offset / fillet radius mm"), "400"); await page.keyboard.press("Tab"); await page.waitForTimeout(400);
    await press(page, modify.getByRole("button", { name: "fillet", exact: true }));
    p = await storedProject(page);
    check("the fillet makes one arc", (p.arcs ?? []).length === 1, (p.arcs ?? []).length);
    await treeButton(page, p.arcs[0].id);
    check("the arc picked from the Design objects list heads the inspector Arc", (await headingOf(page)) === "Arc" && (await selectionText(page)) === "Selected: 1 curve", { heading: await headingOf(page), selection: await selectionText(page) });
    await t.scrollToEditor();
    await shot(page, vp.name, "02-arc-heading.png", "a selected arc: the inspector is headed Arc with its radius and angles under it");
    // What was named before is still named, and nothing selected is still Design settings.
    await treeButton(page, p.walls[1].id);
    check("a wall is still headed with its own name", (await headingOf(page)) === p.walls[1].name, await headingOf(page));
    await inspector(page).getByRole("button", { name: "Clear selection", exact: true }).click(); await page.waitForTimeout(400);
    check("with nothing selected the heading is Design settings", (await headingOf(page)) === "Design settings", await headingOf(page));
  },

  async consistency({ page, vp, check }) {
    const t = tools(page);
    await t.start();
    await tab(page, "Drawing sheets");
    await t.issue("For tender");
    const stored = await storedProject(page);
    check("Rev A is issued and its frozen design holds the free-dimension list, empty", stored.issues.length === 1 && Array.isArray(stored.issues[0].snapshot.freeDimensions) && stored.issues[0].snapshot.freeDimensions.length === 0);
    await tab(page, "Drawing studio");
    await t.draw("Free dimension", FD1);
    await openEvidence(page);
    let text = flat(await drawingsSection(page).innerText());
    const behind = evidencePanel(page).locator('[data-consistency-finding="issue-behind-model"]'), measured = evidencePanel(page).locator('[data-consistency-finding="issue-free-dimensions-not-measured"]');
    check("an issue that recorded its (empty) list is measured: a free dimension drawn since is added, and nothing is called not measured", (await behind.count()) === 1 && /0 elements changed, 1 added, 0 removed\./.test(text) && (await measured.count()) === 0, text.slice(0, 400));
    // Rev A as an issue made before the rule has it: no list in its frozen design.
    await backToDesign(page);
    const removed = await t.forget(["A"]);
    check("set up: the list is taken out of Rev A in the saved design and the page is loaded again", removed === 1 && !("freeDimensions" in (await storedProject(page)).issues[0].snapshot), removed);
    await openEvidence(page);
    text = flat(await drawingsSection(page).innerText());
    check("for an issue that did not record the list the check says free dimensions were not measured, in a note", (await measured.count()) === 1 && /Free dimensions were not measured: this issue did not record its free-dimension list\./.test(text), text.slice(0, 400));
    check("and the free dimension drawn since is not called added: no difference is claimed", (await behind.count()) === 0 && !/added/.test(text), { text: text.slice(0, 400), behind: await behind.count() });
    await drawingsSection(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "03-checks-not-measured.png", "Checks, Evidence and exports, drawings section: for an issue without the free-dimension list the note says free dimensions were not measured and no difference is claimed");
    // Something else a sheet prints changes too: the check differs on that alone and still says free dimensions were not measured.
    await backToDesign(page);
    await chooseTool(page, "Line"); await clickPlan(page, [500, -300]); await clickPlan(page, [2500, -300]);
    await openEvidence(page);
    text = flat(await drawingsSection(page).innerText());
    check("with a reference line drawn since, the check differs on the line alone (the free dimension is not counted) and still says free dimensions were not measured", (await behind.count()) === 1 && /0 elements changed, 1 added, 0 removed\./.test(text) && (await measured.count()) === 1, text.slice(0, 500));
    const after = await storedProject(page);
    check("looking changed nothing in the design", JSON.stringify(after.issues) === JSON.stringify(stored.issues.map((i) => ({ ...i, snapshot: Object.fromEntries(Object.entries(i.snapshot).filter(([k]) => k !== "freeDimensions")) }))));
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
