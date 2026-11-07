// Issue snapshots and the revision delta, browser journey. Two scenarios, each in its own browser context from the loaded demonstration design, driven with real clicks and typing. Both start the same way:
// a layer Existing is made and made current, a spline is drawn on it (the Spline tool, six clicks and Enter), Wall 2 is picked and moved onto it, the layer General is drawn on again and a closed polyline is
// drawn (four clicks and Close polyline), and Existing is hidden. Then the drawing set is issued from the Drawing sheets tab (review, confirm), and the live design moves on: Existing is shown again and the
// polyline is deleted.
//   recreate  the earlier issue is opened from the revision history (Inspect layout): the sheet it draws has the polyline and not the spline or Wall 2 that were on the hidden layer, with no error, while the
//             live design's sheet has Wall 2 and the spline and no polyline; the saved issue is exactly what it was
//   delta     the Revision Delta panel, issue against the current design, lists the polyline as removed and the layer Existing as shown, and calls nothing unavailable
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node snapshots.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node snapshots.mjs [http://127.0.0.1:8127/] --expect-red  each scenario against each of its deliberate breaks (restored afterwards): each must fail a check
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, chooseTool, clickPlan, dragPlan, openPanel, plan, press, selectionText, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid; the committed evidence is always a full run
const wantedScenario = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid, as above
const ALL = ["recreate", "delta"];
const scenarios = ALL.filter((s) => !wantedScenario || s === wantedScenario);
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "snapshots.red.json" : "snapshots.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "issueHistory.ts", A + "revisionDelta.ts", A + "annotationDelta.ts", A + "issuedDrawing.ts", A + "ArchitectSheets.tsx", A + "ArchitectWorkspace.tsx", "src/studio/consistency.ts"];

/** The rules each scenario proves, each broken on purpose for the red run (one break per run): the scenario must then fail a check. Each text must match exactly once; the file is put back afterwards. */
const BREAKS = {
  recreate: [
    { file: A + "issueHistory.ts", from: "    ...(project.polylines?.length ? { polylines: structuredClone(project.polylines) } : {}),\n", to: "", what: "the issue does not keep the polylines" },
    { file: A + "issueHistory.ts", from: "    ...(project.drawingLayers ? { drawingLayers: structuredClone(project.drawingLayers) } : {}),\n", to: "", what: "the issue does not keep the layer table" },
    { file: A + "revisionDelta.ts", from: "{ drawingLayers: structuredClone(issue.snapshot.drawingLayers) }", to: "{ drawingLayers: issue.snapshot.drawingLayers.map((layer) => ({ ...layer, visible: true })) }", what: "a re-created issue shows every layer" },
  ],
  delta: [
    { file: A + "annotationDelta.ts", from: "  polylines: 'Polyline', splines: 'Spline',\n", to: "  splines: 'Spline',\n", what: "the delta does not compare polylines" },
    { file: A + "annotationDelta.ts", from: "        if (a.visible !== b.visible) changes.push(", to: "        if (false) changes.push(", what: "the delta does not report a layer shown or hidden" },
  ],
};

const evidence = makeEvidence({ schema: "xray.issue-snapshots.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });

// ---- the page ----------------------------------------------------------------------------------------------------------------------------------
const WALL_2 = [9060, 4500];
const SPLINE_CLICKS = [[1500, 3200], [2500, 2600], [3600, 3700], [4800, 2700], [6000, 3600], [7200, 3000]];
const POLYLINE_CLICKS = [[1000, 1000], [3000, 1000], [3000, 2000], [1000, 2000]];
const sheetPanel = (page) => page.locator("fieldset.arch-sheet-layout");
/** The ids of the objects the sheet preview draws (the marks carry the id of the object they come from). */
const sheetIds = (page) => page.locator("svg.arch-paper [data-entity-id]").evaluateAll((els) => [...new Set(els.map((e) => e.getAttribute("data-entity-id")))]);
const tab = async (page, name) => { await page.getByRole("button", { name, exact: true }).first().click(); await page.waitForTimeout(1200); };
const sameText = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Everything a scenario needs from the layer panel and the sheets panel. */
function tools(page) {
  const t = {
    layers: null,
    async open() { t.layers = await openPanel(page, "layer-panel"); return t.layers; },
    async add(name) { await typeInto(page, t.layers.getByLabel("New layer name"), name); await press(page, t.layers.getByRole("button", { name: "Add layer", exact: true })); },
    async toggle(verb, name) { await press(page, t.layers.getByRole("button", { name: `${verb} layer ${name}`, exact: true })); },
    async drawOn(name) { await t.layers.locator(`li[data-layer-name="${name}"]`).getByLabel(`Draw on layer ${name}`).check(); await page.waitForTimeout(300); },
    async scrollToPlan() { await plan(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); },
    /** The issue set, reviewed and confirmed: a real download, then the page says it is issued. */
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
    },
    async inspect(rev) {
      const card = sheetPanel(page).locator("section.arch-issue-history-control .arch-issue-history-card").filter({ has: page.locator("strong", { hasText: new RegExp(`^Rev ${rev} \\u00b7 `) }) });
      await card.getByRole("button", { name: "Inspect layout", exact: true }).click(); await page.waitForTimeout(900);
    },
    async backToLive() { await page.getByRole("button", { name: "Return to live design", exact: true }).click(); await page.waitForTimeout(700); },
  };
  return t;
}

/** The design both scenarios start from, and the issue made from it. Returns what the checks compare with. */
async function issuedDesign(page, t, check) {
  await openDesignWorkspace(page); await t.open();
  await t.add("Existing");
  await page.locator(".arch-precision label", { hasText: /^\s*Tracking/ }).locator("select").selectOption("free"); // Ortho tracking would put the clicks in a row and the spline would be a straight line
  await chooseTool(page, "Spline");
  for (const pt of SPLINE_CLICKS) await clickPlan(page, pt);
  await page.keyboard.press("Enter"); await page.waitForTimeout(600);
  await chooseTool(page, "Select");
  await clickPlan(page, WALL_2);
  await press(page, t.layers.getByRole("button", { name: "Move selection", exact: true }));
  await press(page, page.getByTestId("affected-items-preview").getByRole("button", { name: "Move", exact: true }));
  await t.drawOn("General");
  await chooseTool(page, "Polyline");
  for (const pt of POLYLINE_CLICKS) await clickPlan(page, pt);
  await press(page, page.getByRole("button", { name: /^Close polyline/ }));
  await chooseTool(page, "Select");
  await t.open(); await t.toggle("Hide", "Existing");
  const p = await storedProject(page), existing = p.drawingLayers.find((l) => l.name === "Existing");
  const polyline = p.polylines[0], spline = p.splines[0], wall2 = p.walls.find((w) => w.name === "Wall 2");
  const wall2Ids = new Set([wall2.id, ...p.dimensions.filter((d) => d.wallId === wall2.id).map((d) => d.id)]);
  check("set up: one closed polyline of four points on General, one spline of six control points and Wall 2 on the layer Existing, and Existing hidden",
    p.polylines.length === 1 && polyline.points.length === 4 && polyline.closed && !polyline.layerId && p.splines.length === 1 && spline.controlPoints.length === 6 && spline.layerId === existing.id && wall2.layerId === existing.id && existing.visible === false,
    { polylines: p.polylines.length, splines: p.splines.length, layers: p.drawingLayers.map((l) => `${l.name} ${l.visible ? "shown" : "hidden"}`) });
  await tab(page, "Drawing sheets");
  await t.issue("For tender");
  const issued = await storedProject(page), issue = issued.issues?.at(-1);
  check("the design is issued: the issue froze the polyline, the spline and the layer table, Existing hidden as it was",
    issued.issues?.length === 1 && sameText(issue.snapshot.polylines, p.polylines) && sameText(issue.snapshot.splines, p.splines) && issue.snapshot.drawingLayers?.find((l) => l.name === "Existing")?.visible === false,
    { polylines: issue?.snapshot?.polylines?.length, splines: issue?.snapshot?.splines?.length, layers: issue?.snapshot?.drawingLayers?.map((l) => `${l.name} ${l.visible ? "shown" : "hidden"}`) });
  // The live design moves on: Existing is shown again and the polyline is deleted.
  await tab(page, "Drawing studio"); await t.open();
  await t.toggle("Hide", "Existing");
  await dragPlan(page, [500, 500], [3500, 2500]);
  check("a window drag round the polyline takes it alone", (await selectionText(page)) === "Selected: 1 polyline", await selectionText(page));
  await page.keyboard.press("Delete"); await page.waitForTimeout(700);
  const live = await storedProject(page);
  check("the live design has moved on: no polyline, Existing shown", (live.polylines ?? []).length === 0 && live.drawingLayers.find((l) => l.name === "Existing").visible === true, { polylines: (live.polylines ?? []).length });
  check("and the issue is exactly what it was: nothing in the saved record changed", sameText(live.issues, issued.issues));
  return { p, issued, live, polyline, spline, wall2, wall2Ids, issueText: JSON.stringify(live.issues) };
}

// ---- the scenarios --------------------------------------------------------------------------------------------------------------------------------
const SCENARIOS = {
  async recreate({ page, vp, check }) {
    const t = tools(page);
    const d = await issuedDesign(page, t, check);
    await tab(page, "Drawing sheets");
    await t.inspect("A");
    const unavailable = await page.locator("p.arch-history-unavailable").allInnerTexts();
    check("the earlier issue opens from the revision history with no error", unavailable.length === 0 && (await page.locator("svg.arch-paper").count()) > 0, unavailable);
    const issuedIds = await sheetIds(page);
    check("the sheet it draws has the polyline, as issued, although the live design has none", issuedIds.includes(d.polyline.id), { drawn: issuedIds.length });
    check("and not the spline or Wall 2 and its dimensions, which were on the layer that was hidden when it was issued", !issuedIds.includes(d.spline.id) && [...d.wall2Ids].every((id) => !issuedIds.includes(id)), [d.spline.id, ...d.wall2Ids].filter((id) => issuedIds.includes(id)));
    check("it is not an empty sheet: the walls that were on General are drawn", d.p.walls.filter((w) => w.id !== d.wall2.id).every((w) => issuedIds.includes(w.id)), issuedIds.length);
    await sheetPanel(page).locator("svg.arch-paper").evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "01-issued-sheet-recreated.png", "the earlier issue opened from the revision history: the polyline is drawn, the spline and Wall 2 (on the layer that was hidden) are not");
    await t.backToLive();
    const liveIds = await sheetIds(page);
    check("the live design's sheet is as the live design is: Wall 2 and the spline are drawn (their layer is shown now) and the polyline (deleted) is not", liveIds.includes(d.wall2.id) && liveIds.includes(d.spline.id) && !liveIds.includes(d.polyline.id), { drawn: liveIds.length });
    await sheetPanel(page).locator("svg.arch-paper").evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "02-live-sheet.png", "the live design's sheet after returning to it: Wall 2 and the spline are drawn, the deleted polyline is not");
    const after = await storedProject(page);
    check("opening an issue and returning changed nothing in the design: the issue is still exactly what it was", JSON.stringify(after.issues) === d.issueText && after.revision === d.live.revision);
  },

  async delta({ page, vp, check }) {
    const t = tools(page);
    const d = await issuedDesign(page, t, check);
    await tab(page, "Drawing sheets");
    const panel = page.locator("details.arch-revision-delta-details");
    if (!(await panel.evaluate((el) => el.open))) await panel.locator("summary").first().click();
    await page.waitForTimeout(700);
    const summary = (await panel.locator("summary").first().innerText()).replace(/\s+/g, " ").trim();
    const section = panel.locator(".arch-delta-annotations");
    await section.waitFor();
    const text = (await section.innerText()).replace(/\s+/g, " ").trim();
    check("the delta of the issue against the current design counts what changed in the drafting data: 1 removed, 1 changed", /Drafting annotations \(\+0 \/ -1 \/ 1 changes\)/.test(text), text.slice(0, 160));
    check("it lists the polyline as removed, in one line", /Polyline . removed 4 points, closed/.test(text), text.slice(0, 260));
    check("and the layer Existing as changed: hidden, now shown", /Layer . changed Existing: hidden . shown/.test(text), text.slice(0, 260));
    check("nothing is called unavailable, the spline is not listed (it did not change) and the panel's own summary counts the two", !/unavailable/.test(text) && !/Spline/.test(text) && /2 annotation changes/.test(summary), { summary, unavailable: /unavailable/.test(text) });
    check("no error is shown for the comparison", (await panel.locator("[role=alert]").count()) === 0, await panel.locator("[role=alert]").allInnerTexts());
    await section.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
    await shot(page, vp.name, "03-delta-annotations.png", "the Revision Delta panel, issue against the current design: the polyline removed and the layer Existing shown, listed under the drafting annotations");
    const after = await storedProject(page);
    check("comparing changed nothing in the design: the issue is still exactly what it was", JSON.stringify(after.issues) === d.issueText && after.revision === d.live.revision);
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
        const { check, finish: done } = checker(evidence, run);
        try {
          await SCENARIOS[name]({ page, vp, check });
        } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack);
          check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
        const { total, failed } = done();
        run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${clean(e)}`));
        console.log(`${red ? (failed.length ? "RED  " : "GREEN (not caught!) ") : failed.length ? "FAIL " : "ok   "}${run.name}: ${total - failed.length}/${total} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
        for (const f of failed) console.log(`       - ${clean(f.name)}${process.env.JOURNEY_DEBUG ? " :: " + JSON.stringify(f.detail).slice(0, 300) : ""}`);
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
