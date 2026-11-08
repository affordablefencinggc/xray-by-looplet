// C-11, the coordinate limit: browser journey. One scenario in its own browser context from the loaded demonstration design, real clicks and typing:
//   limit  a rectangle room with its corner at (40000, 0), 4000 by 3000 (the C-11 solver fuzz's own room); Width typed as 999999 in its value box (the far wall would end at x = 1,039,999, past the 1,000,000 mm a design can
//          reach from its origin) is refused in a SENTENCE in Width's own row, naming Width, the wall, how far it would reach and the limit, with the typed text kept in the box and nothing changed (no raw error list);
//          Width 960000 puts the far wall exactly on the limit and is taken in one step; 960001 is refused again, by name; Undo gives the room back; a second room typed in the new-room form with a width of 999999 is
//          refused at the top of the panel in a sentence and makes no parameter and no constraint.
// The expected numbers are written out in this file from the typed sizes, and read back from the saved design (the parameters' values, the walls' corners and the revision number).
// Headless Chromium at desktop 1280x800 and tablet 834x1112, and a phone look at 390x844 (the same scenario, to see the sentence wrap).
//
//   node limit-sentence.mjs [http://127.0.0.1:8127/]               green run: every check must hold
//   node limit-sentence.mjs [http://127.0.0.1:8127/] --expect-red  against each deliberate break of parameters.ts (restored afterwards): each must fail a check
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, press, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid
const phone = { name: "phone-390x844", width: 390, height: 844 };
const runViewports = [...viewports, phone].filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "limit-sentence.red.json" : "limit-sentence.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "parameters.ts", A + "ParametersSection.tsx", A + "parametersLimit.test.ts"];
const BREAKS = [
  { file: A + "parameters.ts", from: "  refuseBeyondLimit(q, because, `Choose a smaller ${param.name}.`);\n", to: "", what: "setParameter does not check the limit (the person reads the schema's error list)" },
  { file: A + "parameters.ts", from: "  refuseBeyondLimit(q, `Making the room ${widthParam} by ${depthParam}`, \"Choose a smaller width or depth, or a corner nearer the origin.\");\n", to: "", what: "a new room is not checked against the limit" },
  { file: A + "parameters.ts", from: "if (Math.abs(value) > COORDINATE_LIMIT)", to: "if (Math.abs(value) >= COORDINATE_LIMIT)", what: "a wall exactly on the limit is refused" },
];

const evidence = makeEvidence({ schema: "xray.c11-limit-sentence.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const inspector = (page) => page.locator("aside.arch-inspector", { has: page.locator(".kicker", { hasText: "PARAMETRIC INSPECTOR" }) });
const panel = (page) => inspector(page).getByTestId("parameters-panel");
const LIMIT = "past the 1,000,000 mm a design can reach from its origin.";

async function limit({ page, vp, check, shot }) {
  await openDesignWorkspace(page);
  const stored = () => storedProject(page);
  const alerts = async () => flat((await page.locator("[role=alert]").allInnerTexts()).join(" | "));
  const openPanel = async () => { const d = panel(page); await d.scrollIntoViewIfNeeded(); if (!(await d.evaluate((el) => el.open))) { await d.locator("summary").click(); await page.waitForTimeout(400); } return d; };
  const field = async (label, text, { enter = false, within = inspector(page) } = {}) => { const f = within.getByLabel(label, { exact: true }); await typeInto(page, f, text); await page.keyboard.press(enter ? "Enter" : "Tab"); await page.waitForTimeout(500); };
  const undo = async () => { const b = page.getByRole("button", { name: /^Undo:/ }); const label = flat(await b.innerText()); await press(page, b); await page.waitForTimeout(500); return label; };
  const param = (p, name) => p.parameters?.find((x) => x.name === name);
  const roomOf = (p) => p.constraints?.find((c) => c.kind === "rectangle");
  const roomWalls = (p) => roomOf(p).wallIds.map((id) => p.walls.find((w) => w.id === id));
  const farthestX = (p) => Math.max(...p.walls.flatMap((w) => [w.a[0], w.b[0]]));
  const rowOf = (pnl, name) => pnl.getByTestId("parameter-row").filter({ has: page.getByLabel(`Parameter ${name} mm`, { exact: true }) });

  // 0. The room at (40000, 0), 4000 by 3000.
  const open = await openPanel();
  await field("Room corner X mm", "40000"); await field("Room corner Y mm", "0");
  await press(page, open.locator("form.arch-parameters-room").getByRole("button", { name: "Make rectangle room", exact: true }));
  let p = await stored();
  const pnl = await openPanel();
  check("a rectangle room with its corner at (40000, 0), Width 4000 by Depth 3000, as plain numbers", !!roomOf(p) && roomOf(p).origin[0] === 40000 && roomOf(p).origin[1] === 0 && param(p, "Width")?.value === 4000 && param(p, "Depth")?.value === 3000 && farthestX(p) === 44000, { room: roomOf(p), parameters: p.parameters });
  const firstWall = roomWalls(p)[0].name;

  // 1. Width 999999: refused in a sentence, in Width's own row, the typed text kept, nothing changed.
  const revision0 = p.revision;
  await field("Parameter Width mm", "999999", { enter: true, within: pnl });
  let said = await alerts();
  p = await stored();
  const width = pnl.getByLabel("Parameter Width mm", { exact: true });
  check(`Width 999999 is refused in a sentence: Making Width 999999 mm would put the end of ${firstWall} at x = 1,039,999 mm, ${LIMIT} Choose a smaller Width.`, said === `Making Width 999999 mm would put the end of ${firstWall} at x = 1,039,999 mm, ${LIMIT} Choose a smaller Width. What you typed is still in the box.`, { said: said.slice(0, 400) });
  check("the refusal is a sentence a person can read: no error list, no code, no path (nothing like too_big, code, path, walls.7.b.0 or a bracket)", !/too_big|"code"|"path"|walls\.\d|^\s*[[{]/.test(said) && /^[A-Z].*\.$/.test(said), { said: said.slice(0, 200) });
  check("it is shown in Width's own row, under its boxes, not at the top of the panel", (await rowOf(pnl, "Width").getByRole("alert").count()) === 1, { inWidthRow: await rowOf(pnl, "Width").getByRole("alert").count() });
  check("the typed 999999 is still in the box, marked invalid, and nothing changed: Width is 4000, the room is where it was, and no step was saved", (await width.inputValue()) === "999999" && (await width.getAttribute("aria-invalid")) === "true" && param(p, "Width").value === 4000 && farthestX(p) === 44000 && p.revision === revision0, { box: await width.inputValue(), width: param(p, "Width").value, revision: [revision0, p.revision] });
  await rowOf(pnl, "Width").scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
  await shot(page, vp.name, "01-width-refused.png", "Width typed as 999999 with the room's corner at x = 40000: refused in a sentence naming Width, the wall, how far it would reach (x = 1,039,999 mm) and the 1,000,000 mm limit, the typed number kept in the box", null);

  // 2. Exactly on the limit: taken. One mm more: refused again, by name.
  await field("Parameter Width mm", "960000", { enter: true, within: pnl });
  p = await stored();
  check("Width 960000 puts the far wall exactly on the limit (x = 1,000,000) and is taken in ONE saved step, with no refusal left on the page", param(p, "Width").value === 960000 && farthestX(p) === 1000000 && p.revision === revision0 + 1 && (await alerts()) === "", { width: param(p, "Width").value, farthest: farthestX(p), revision: [revision0, p.revision], alerts: await alerts() });
  const revision1 = p.revision;
  await field("Parameter Width mm", "960001", { enter: true, within: pnl });
  said = await alerts();
  p = await stored();
  check(`Width 960001 is refused by name: Making Width 960001 mm would put the end of ${firstWall} at x = 1,000,001 mm, ${LIMIT} Choose a smaller Width.`, said === `Making Width 960001 mm would put the end of ${firstWall} at x = 1,000,001 mm, ${LIMIT} Choose a smaller Width. What you typed is still in the box.`, { said: said.slice(0, 400) });
  check("and nothing changed: Width stays 960000, the room stays on the limit, no step was saved", param(p, "Width").value === 960000 && farthestX(p) === 1000000 && p.revision === revision1, { width: param(p, "Width").value, revision: [revision1, p.revision] });
  await rowOf(pnl, "Width").scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
  await shot(page, vp.name, "02-one-mm-over.png", "Width 960000 is in (the far wall ends exactly on the limit); 960001 typed over it is refused by name, x = 1,000,001 mm", null);

  // 3. Undo gives the 4000 back.
  const label = await undo();
  p = await stored();
  check("Undo names the step (change parameters) and puts Width 4000 and the room back", /^Undo: change parameters/.test(label) && param(p, "Width").value === 4000 && farthestX(p) === 44000, { label, width: param(p, "Width").value });

  // 4. A new room typed in the new-room form: refused at the top of the panel, in a sentence, and nothing is made.
  const pnl4 = await openPanel();
  const before4 = await stored();
  await field("Room width parameter", "Wide", { within: pnl4 }); await field("Room width mm", "999999", { within: pnl4 });
  await field("Room depth parameter", "Deep", { within: pnl4 }); await field("Room depth mm", "3000", { within: pnl4 });
  await press(page, pnl4.locator("form.arch-parameters-room").getByRole("button", { name: "Make rectangle room", exact: true }));
  said = await alerts();
  p = await stored();
  check("a second room with a corner at x = 40000 and a width of 999999 is refused in a sentence naming the step, a wall, how far it would reach and the limit, with the advice to choose a smaller width or depth or a corner nearer the origin", new RegExp(`^Making the room Wide by Deep would put the end of Wall \\d+ at x = 1,039,999 mm, ${LIMIT.replaceAll(".", "\\.")} Choose a smaller width or depth, or a corner nearer the origin\\.$`).test(said) && !/too_big|"code"|walls\.\d|^\s*[[{]/.test(said), { said: said.slice(0, 400) });
  check("and nothing is made: no parameter Wide or Deep, still one room, the same revision", !param(p, "Wide") && !param(p, "Deep") && p.constraints.filter((c) => c.kind === "rectangle").length === 1 && p.revision === before4.revision, { parameters: p.parameters.map((x) => x.name), revision: [before4.revision, p.revision] });
  await page.locator("[role=alert]").first().scrollIntoViewIfNeeded(); await page.waitForTimeout(250);
  await shot(page, vp.name, "03-new-room-refused.png", "a new room typed with a width of 999999 at the corner x = 40000: refused at the top of the Parameters panel in a sentence, nothing made", null);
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
  for (const [index, { b }] of cases.entries()) {
    // Each break keeps its own captures (runs-red-break-1, -2, -3): the first one shows what the person read before the fix, the schema's error list.
    const shot = shotWriter({ packageDir, evidence, red, redDir: `runs-red-break-${index + 1}` });
    await withBreak(b, async () => {
      for (const vp of runViewports) {
        const run = { name: `${vp.name}/limit${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: "limit", ...(b ? { break: b.what } : {}) };
        evidence.runs.push(run);
        const errors = [];
        const { context, page } = await boot(browser, vp, baseUrl, errors);
        const { check: record, finish: done } = checker(evidence, run);
        const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
        try { await limit({ page, vp, check, shot }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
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
