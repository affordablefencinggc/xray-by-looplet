// D-12 default viewports, browser journey. One scenario in its own browser context from the loaded demonstration design, real clicks and typing:
//   defaultPlan  the demonstration's first sheet, A-101, has no viewport of its own (it draws a default plan). A second sheet is added; its Cross-sheet references form offers A-101's plan as a detail, named as the paper names it;
//                a reference to it is made and Opened: A-101 is shown with the blue detail outline on its plan; then a viewport is added to A-101 (the page saves the default plan as an explicit viewport under the same id, so the reference stays valid) and, when that viewport is removed, the reference says its detail
//                is gone and cannot be opened
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node default-viewports.mjs [http://127.0.0.1:8127/]               green run: every check must hold
//   node default-viewports.mjs [http://127.0.0.1:8127/] --expect-red  against each deliberate break (restored afterwards): each must fail a check
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, press, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "default-viewports.red.json" : "default-viewports.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "sheetDetailTargets.ts", A + "SheetReferences.tsx", A + "sheetReferenceRules.ts", A + "ArchitectSheets.tsx", A + "sheets.ts"];
const BREAKS = [
  { file: A + "sheetDetailTargets.ts", from: "drawnViewports(live.layout, project.levels).map(", to: "live.layout.viewports.map(", what: "a live sheet with no viewport offers no detail (the old rule)" },
  { file: A + "sheetDetailTargets.ts", from: 'export const DEFAULT_VIEWPORT_ID = "default-plan";', to: 'export const DEFAULT_VIEWPORT_ID = "default";', what: "the default plan has another id than the paper's" },
];

const evidence = makeEvidence({ schema: "xray.d12-default-viewports.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const references = (page) => page.locator("section.arch-sheet-references");
const reload = async (page) => { await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200); };

async function defaultPlan({ page, vp, check }) {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(3500);
  await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Add drawing sheet", exact: true }).click(); await page.waitForTimeout(900);
  const design = await storedProject(page), [first, second] = design.sheetSet.sheets;
  check("set up: A-101 has no viewport of its own and the added sheet S-002 has one", first.layout.viewports.length === 0 && second.layout.viewports.length >= 1, { first: first.layout.viewports.length, second: second.layout.viewports.length });
  // The form on S-002 (the active sheet): the target is A-101, the first of the list.
  const target = page.getByLabel("Reference target sheet"), detail = page.getByLabel("Reference target detail");
  await target.selectOption(first.id); await page.waitForTimeout(500);
  const options = (await detail.locator("option").allTextContents()).map(flat);
  check("the Detail select for A-101 offers the whole sheet and its plan, named as the paper names it: PLAN / Ground / 1:50", options.length === 2 && options[0] === "Whole sheet" && options[1] === "PLAN / Ground / 1:50", options);
  await typeInto(page, page.getByLabel("Reference label"), "Detail 3");
  await detail.selectOption({ label: "PLAN / Ground / 1:50" }); await page.waitForTimeout(300);
  await press(page, page.getByRole("button", { name: "Add reference", exact: true })); await page.waitForTimeout(800);
  const made = await storedProject(page);
  check("the reference is saved in the design, pointing at A-101's plan: the viewport id is the one the paper draws it under", made.sheetReferences?.length === 1 && made.sheetReferences[0].toSheetId === first.id && made.sheetReferences[0].toViewportId === "default-plan", made.sheetReferences);
  check("the list says Detail 3 points at A-101, PLAN / Ground / 1:50, and that it can be opened", /Detail 3 to A-101, PLAN \/ Ground \/ 1:50/.test(flat(await references(page).innerText())) && !(await page.getByRole("button", { name: "Open Detail 3", exact: true }).isDisabled()), flat(await references(page).innerText()).slice(0, 240));
  await references(page).evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
  await shot(page, vp.name, "01-reference-to-default-plan.png", "the Cross-sheet references section of S-002 after a reference to A-101's plan is made: Detail 3 to A-101, PLAN / Ground / 1:50, with Open and Remove");
  // Open: A-101 is shown with the detail outlined.
  await press(page, page.getByRole("button", { name: "Open Detail 3", exact: true })); await page.waitForTimeout(1500);
  const shown = await storedProject(page);
  check("Open shows A-101: it is the active sheet", shown.sheetSet.activeId === first.id, shown.sheetSet.activeId);
  const outline = page.locator('rect[data-reference-target="default-plan"]');
  check("the paper draws the blue detail outline on A-101's plan, around the viewport it draws", (await outline.count()) === 1 && (await page.locator('[data-viewport="default-plan"] rect[data-reference-target]').count()) === 1, await outline.count());
  await page.locator('[data-viewport="default-plan"]').first().evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
  await shot(page, vp.name, "02-outline-on-a101.png", "A-101 opened from the reference: the paper outlines the plan it draws by default, the detail the reference points at");
  // The edge, part 1: a viewport is added to A-101. The page saves the default plan as an explicit viewport under the same id, so the reference stays valid.
  await press(page, page.getByRole("button", { name: "Add viewport", exact: true })); await page.waitForTimeout(900);
  const added = await storedProject(page), layout = added.sheetSet.sheets.find((s) => s.id === first.id).layout;
  check("a viewport is added to A-101 with the form's Add viewport button: the sheet now holds the default plan, saved as an explicit viewport under the same id, and the new one", layout.viewports.length === 2 && layout.viewports[0].id === "default-plan" && layout.viewports[1].id !== "default-plan", layout.viewports.map((v) => v.id));
  await page.getByLabel("Active drawing sheet").selectOption(second.id); await page.waitForTimeout(900);
  const stays = flat(await references(page).innerText());
  check("on S-002 the reference still points at A-101's plan and can be opened: Add viewport did not make its detail go", /Detail 3 to A-101, PLAN \/ Ground \/ 1:50/.test(stays) && !/no longer on that sheet/.test(stays) && !(await page.getByRole("button", { name: "Open Detail 3", exact: true }).isDisabled()), stays.slice(0, 300));
  // The edge, part 2: the default plan's viewport is removed from A-101 (Remove viewport): only then is the detail gone.
  await page.getByLabel("Active drawing sheet").selectOption(first.id); await page.waitForTimeout(900);
  await page.locator('[data-viewport="default-plan"]').first().evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
  const box = await page.locator('[data-viewport="default-plan"] rect').first().boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(500);
  await press(page, page.getByRole("button", { name: "Remove viewport", exact: true })); await page.waitForTimeout(900);
  const removed = await storedProject(page), after = removed.sheetSet.sheets.find((s) => s.id === first.id).layout;
  check("the default plan's viewport is selected on the paper and removed with Remove viewport: A-101 holds only the new one", after.viewports.length === 1 && after.viewports[0].id !== "default-plan", after.viewports.map((v) => v.id));
  await page.getByLabel("Active drawing sheet").selectOption(second.id); await page.waitForTimeout(900);
  const text = flat(await references(page).innerText());
  check("now the reference says the detail it points to is no longer on that sheet, and it cannot be opened", /The detail this points to is no longer on that sheet\./.test(text) && (await page.getByRole("button", { name: "Open Detail 3", exact: true }).isDisabled()), text.slice(0, 300));
  await references(page).evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
  await shot(page, vp.name, "03-detail-gone-after-removal.png", "after the default plan's viewport was removed from A-101 the reference says its detail is no longer on that sheet; Open is disabled");
  await reload(page);
  const kept = await storedProject(page);
  check("the reference is still in the design after a reload (nothing was removed: it says its detail is gone)", kept.sheetReferences?.length === 1 && kept.sheetReferences[0].toViewportId === "default-plan");
}

async function withBreak(b, body) {
  if (!b) return body();
  const file = join(repoRoot, b.file), bytes = readFileSync(file), text = bytes.toString("utf8");
  const count = text.split(b.from).length - 1;
  if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${b.file}, found ${count}`);
  try { writeFileSync(file, text.replace(b.from, () => b.to)); await new Promise((r) => setTimeout(r, 2500)); return await body(); }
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
        const run = { name: `${vp.name}/defaultPlan${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: "defaultPlan", ...(b ? { break: b.what } : {}) };
        evidence.runs.push(run);
        const errors = [];
        const { context, page } = await boot(browser, vp, baseUrl, errors);
        const { check: record, finish: done } = checker(evidence, run);
        const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
        try { await defaultPlan({ page, vp, check }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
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
