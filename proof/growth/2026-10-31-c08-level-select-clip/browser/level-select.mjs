// C-08 follow-up, browser journey: the "Put the copy on level" select of the Transform panel. At tablet width the inspector column is about 156 px wide and the option text "Ground (where the selection is)"
// was cut off ("Ground (where the selec"). Now the option is the level's name and where the selection is reads as a wrapping line under the select; the select stays inside the column.
// One scenario in its own browser context from the loaded demonstration design, real pointer events: a window over the plan selects Ground's objects, the + Level button adds Level 1, the panel's copy mode is
// "One copy on another level". The text of every option and of the chosen one is measured with the select's own font against the room inside the select.
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node level-select.mjs [http://127.0.0.1:8127/]               green run: every check must hold
//   node level-select.mjs [http://127.0.0.1:8127/] --expect-red  against each deliberate break (restored afterwards): each must fail a check
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, press, storedProject } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "level-select.red.json" : "level-select.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "TransformPanel.tsx", A + "transformPanel.css"];
const BREAKS = [
  { file: A + "TransformPanel.tsx", from: '{project.levels.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}', to: '{project.levels.map((l) => <option key={l.id} value={l.id}>{l.name}{onLevels.includes(l.id) ? " (where the selection is)" : ""}</option>)}', what: "the marker is back inside the option text" },
  { file: A + "TransformPanel.tsx", from: "{onLevels.length ? <span", to: "{false ? <span", what: "the note about where the selection is is not shown" },
];

const evidence = makeEvidence({ schema: "xray.c08-level-select.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const WHOLE = { a: [-400, -400], b: [9400, 6400] }; // a window over the whole of the demonstration plan

async function levelSelect({ page, vp, check }) {
  const plan = page.locator("svg.architect-plan");
  await openDesignWorkspace(page);
  await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800);
  await plan.waitFor();
  await press(page, page.getByRole("button", { name: "Level", exact: true })); await page.waitForTimeout(700);
  const design = await storedProject(page), [ground, upper] = design.levels;
  await page.getByLabel("Design level").selectOption({ index: 0 }); await page.waitForTimeout(600);
  await plan.evaluate((svg) => svg.scrollIntoView({ block: "center" })); await page.waitForTimeout(400);
  const at = (mm) => plan.evaluate((svg, [x, y]) => { const p = new DOMPoint(x, y).matrixTransform(svg.getScreenCTM()); return { x: p.x, y: p.y }; }, mm);
  const pa = await at(WHOLE.a), pb = await at(WHOLE.b);
  await page.mouse.move(pa.x, pa.y); await page.mouse.down(); await page.mouse.move(pb.x, pb.y, { steps: 12 }); await page.mouse.up(); await page.waitForTimeout(500);
  const summary = page.locator("details.arch-transform > summary");
  await summary.scrollIntoViewIfNeeded(); if ((await page.locator("details.arch-transform").getAttribute("open")) === null) { await summary.click(); await page.waitForTimeout(300); }
  const mode = page.getByLabel("Copy as", { exact: true });
  await mode.scrollIntoViewIfNeeded(); await mode.selectOption("level"); await page.waitForTimeout(300);
  const select = page.getByLabel("Put the copy on level", { exact: true });
  await select.scrollIntoViewIfNeeded(); await page.waitForTimeout(200);

  const options = await select.locator("option").allInnerTexts();
  check("the select lists the design's levels by their names, nothing added to them", JSON.stringify(options.map(flat)) === JSON.stringify([ground.name, upper.name]), options);
  const note = page.getByTestId("selection-level-note");
  check("under the select a line says where the selection is", (await note.count()) === 1 && flat(await note.innerText()) === `The selection is on ${ground.name}.`, (await note.count()) ? flat(await note.innerText()) : "no note");
  // The text of every option, measured with the select's own font, against the room inside the select (its width less its padding, border and the arrow).
  const fit = await select.evaluate((el) => {
    const style = getComputedStyle(el), canvas = document.createElement("canvas").getContext("2d");
    canvas.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const room = el.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth) - 20; // 20 px for the arrow
    const widest = Math.max(...[...el.options].map((o) => canvas.measureText(o.textContent).width));
    return { room: Math.round(room), widest: Math.round(widest), selectWidth: Math.round(el.getBoundingClientRect().width) };
  });
  check("every option's text fits inside the select (nothing is cut off)", fit.widest <= fit.room, fit);
  const column = await select.evaluate((el) => { const own = el.getBoundingClientRect(), col = el.closest("details.arch-transform").getBoundingClientRect(); return { selectRight: Math.round(own.right), columnRight: Math.round(col.right), selectLeft: Math.round(own.left), columnLeft: Math.round(col.left) }; });
  check("the select stays inside the panel's column", column.selectRight <= column.columnRight && column.selectLeft >= column.columnLeft, column);
  check("the note stays inside the column too, wrapping if it must", await note.evaluate((el) => { const own = el.getBoundingClientRect(), col = el.closest("details.arch-transform").getBoundingClientRect(); return own.right <= col.right + 1 && el.scrollWidth <= el.clientWidth + 1; }).catch(() => false));
  await select.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
  await shot(page, vp.name, "01-level-select.png", "the panel with 'One copy on another level' chosen on a design with Ground and Level 1: the select reads Level 1, and the line under it says the selection is on Ground");
  await select.selectOption(ground.id); await page.waitForTimeout(250);
  check("choosing Ground, where the selection is, shows its name whole", (await select.evaluate((el) => el.selectedOptions[0].textContent)) === ground.name);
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
        const run = { name: `${vp.name}/levelSelect${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: "levelSelect", ...(b ? { break: b.what } : {}) };
        evidence.runs.push(run);
        const errors = [];
        const { context, page } = await boot(browser, vp, baseUrl, errors);
        const { check: record, finish: done } = checker(evidence, run);
        const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
        try { await levelSelect({ page, vp, check }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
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
