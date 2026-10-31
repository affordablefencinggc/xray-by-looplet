// D-12 (3) click-to-reference, browser journey. One scenario in its own browser context from the loaded demonstration design, real clicks, typing and keys:
//   clickReference  a second sheet is added and the first (A-101) shown; the Reference a view panel offers the live sheets (A-101 marked this sheet), the other sheet by default, and the label Detail 1; Pick a view on the
//                   paper arms it (the view on the paper becomes a button; Cancel picking disarms it); a click on the view makes a live reference from the other sheet to that view, saved in the design, with a message
//                   and a button that opens that sheet; one Undo takes it back; making it again, opening the other sheet, listing it, placing it on the paper and clicking its bubble opens A-101 with the view outlined;
//                   Enter on the focused view makes one too (typed label kept); a label already used on that sheet is refused in words and picking stays armed; the next label offered is Detail 2; choosing another sheet,
//                   or arming a callout placement, cancels picking, and arming picking cancels a placement
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node click-reference.mjs [http://127.0.0.1:8127/]               green run: every check must hold
//   node click-reference.mjs [http://127.0.0.1:8127/] --expect-red  against each deliberate break (restored afterwards): each must fail a check
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, press, storedProject } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "click-reference.red.json" : "click-reference.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "sheetViewReference.ts", A + "SheetViewPicker.tsx", A + "ArchitectSheets.tsx", A + "sheetViewPicker.css"];
const BREAKS = [
  { file: A + "SheetViewPicker.tsx", from: "onPicking(picking ? null : { fromSheetId: fromId, label: label.trim() || suggested })", to: "onPicking(picking ? null : { fromSheetId: shownSheetId, label: label.trim() || suggested })", what: "the reference is made from the sheet shown, not the one chosen" },
  { file: A + "sheetViewReference.ts", from: "toIssueId: null, toViewportId: viewportId }", to: "toIssueId: null }", what: "the reference points at the whole sheet, not the view" },
  { file: A + "ArchitectSheets.tsx", from: "onClick: () => pickView(v.id),", to: "onClick: () => undefined,", what: "a click on the view makes no reference" },
  { file: A + "ArchitectSheets.tsx", from: "e.preventDefault(); pickView(v.id); }", to: "e.preventDefault(); }", what: "Enter on the view makes no reference" },
  { file: A + "ArchitectSheets.tsx", from: "setPlacing(null); setPicking(null); setViewMadeId(null); }, [set.activeId, inspectingIssueId]);", to: "setPlacing(null); setViewMadeId(null); }, [set.activeId, inspectingIssueId]);", what: "choosing another sheet leaves picking armed" },
  { file: A + "ArchitectSheets.tsx", from: "onPlacing={(id) => { setPlacing(id); if (id) setPicking(null); }}", to: "onPlacing={setPlacing}", what: "arming a callout placement leaves picking armed" },
  { file: A + "ArchitectSheets.tsx", from: "setPicking(pick); if (pick) setPlacing(null);", to: "setPicking(pick);", what: "arming picking leaves a callout placement armed" },
  { file: A + "SheetViewPicker.tsx", from: "<button type=\"button\" onClick={() => onOpenSheet(madeFrom.id)}>", to: "<button type=\"button\" onClick={() => undefined}>", what: "the button that opens the sheet the reference is made from does nothing" },
  { file: A + "sheetViewPicker.css", from: "stroke: #1f5fbf;\n  stroke-width: 0.6;", to: "stroke: none;\n  stroke-width: 0.6;", what: "the view is not outlined when the pointer is over it while picking" },
  { file: A + "sheetViewReference.ts", from: "while (used.has(`detail ${n}`)) n++;", to: "", what: "the label offered is always Detail 1" },
];

const evidence = makeEvidence({ schema: "xray.d12-click-reference.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const without = (project) => JSON.stringify(project, (key, value) => (key === "revision" ? undefined : value));

async function clickReference({ page, vp, check }) {
  const stored = async () => storedProject(page);
  const paper = page.locator("svg.arch-paper"), view = () => page.locator('g[data-viewport="default-plan"]').first();
  const panel = page.getByTestId("sheet-view-picker");
  const alerts = async () => flat((await page.locator("[role=alert]").allInnerTexts()).join(" | "));
  const pickButton = () => panel.getByRole("button", { name: /^(Pick a view on the paper|Cancel picking)$/ });
  const refs = async () => ((await stored()).sheetReferences ?? []);
  const showView = async () => { await view().evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); };
  const clickView = async () => { await showView(); const b = await view().boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(800); };
  const chooseSheet = async (sheetId) => { const s = page.getByLabel("Active drawing sheet", { exact: true }); await s.scrollIntoViewIfNeeded(); await s.selectOption(sheetId); await page.waitForTimeout(900); };
  // Undo is on the Drawing studio page: go there, press it, come back to the sheets.
  const undoOnce = async () => {
    await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800);
    const b = page.getByRole("button", { name: /^Undo:/ }), label = flat(await b.innerText());
    await press(page, b); await page.waitForTimeout(900);
    await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1200);
    return label;
  };
  const pickable = async () => (await view().getAttribute("data-view-pickable")) === "yes";

  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(3500);
  await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Add drawing sheet", exact: true }).click(); await page.waitForTimeout(900);
  const two = await stored(), [first, second] = two.sheetSet.sheets;
  await chooseSheet(first.id);
  check("two sheets exist and the first, A-101, is the one shown", two.sheetSet.sheets.length === 2 && (await stored()).sheetSet.activeId === first.id, [first.name, second.name]);

  // 1. The panel.
  await panel.scrollIntoViewIfNeeded();
  check("the Reference a view panel is on the sheets page and starts unarmed", (await panel.count()) === 1 && /Pick a view on the paper/.test(await pickButton().innerText()) && !(await pickable()));
  const options = await panel.getByLabel("Reference made from sheet", { exact: true }).locator("option").allInnerTexts();
  check("it offers both live sheets as the sheet the reference is made from, the shown one marked", options.length === 2 && options.some((o) => o === first.name + " (this sheet)") && options.some((o) => o === second.name), options);
  check("the sheet offered by default is the other one, and the label offered is Detail 1", (await panel.getByLabel("Reference made from sheet", { exact: true }).inputValue()) === second.id && (await panel.getByLabel("View reference label", { exact: true }).getAttribute("placeholder")) === "Detail 1");

  // 2. Arm, look, cancel, arm again.
  await pickButton().click(); await page.waitForTimeout(400);
  check("Pick a view on the paper arms it: the button reads Cancel picking, a line says what to click, and the view on the paper is a button", /Cancel picking/.test(await pickButton().innerText()) && new RegExp(`Click a view on the paper to make Detail 1 from ${second.name} to it`).test(flat(await panel.innerText())) && (await pickable()) && (await view().getAttribute("role")) === "button", flat(await panel.innerText()).slice(0, 200));
  await panel.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
  await shot(page, vp.name, "01-armed-panel.png", "the Reference a view panel armed: the button reads Cancel picking and a line says to click a view on the paper to make Detail 1 from the second sheet");
  await showView();
  const vb = await view().boundingBox();
  await page.mouse.move(vb.x + vb.width / 2, vb.y + vb.height / 2); await page.waitForTimeout(400);
  const outlined = await view().evaluate((g) => [...g.querySelectorAll(":scope > rect")].some((r) => getComputedStyle(r).stroke === "rgb(31, 95, 191)"));
  check("while armed, the view is outlined in blue when the pointer is over it", outlined);
  await shot(page, vp.name, "02-armed-view-outlined.png", "A-101's paper with picking armed and the pointer over the plan view: the view is outlined in blue, dashed, as the target a click will make a reference to");
  await pickButton().click(); await page.waitForTimeout(300);
  check("Cancel picking disarms it: the view is no longer a button", !(await pickable()) && /Pick a view on the paper/.test(await pickButton().innerText()));
  const noneYet = await stored();
  await pickButton().click(); await page.waitForTimeout(300);

  // 3. Click the view.
  await clickView();
  const one = await refs();
  check("a click on the view makes a live reference from the second sheet to that view of A-101, labelled Detail 1, with no section marker", one.length === 1 && one[0].label === "Detail 1" && one[0].fromSheetId === second.id && one[0].toSheetId === first.id && one[0].toIssueId === null && one[0].toViewportId === "default-plan" && !("section" in one[0]), one);
  check("picking is over: the view is no longer a button, and the panel says what was made and that it is not placed", !(await pickable()) && new RegExp(`Detail 1 now points from ${second.name} to PLAN / Ground / 1:50 on ${first.name}\\. It is not placed on any paper yet`).test(flat(await panel.innerText())), flat(await panel.innerText()).slice(0, 260));
  check("the panel offers a button that opens the sheet it is made from", (await panel.getByRole("button", { name: `Open ${second.name} to place it`, exact: true }).count()) === 1);
  await panel.scrollIntoViewIfNeeded();
  await shot(page, vp.name, "03-reference-made.png", "the panel after the click: Detail 1 now points from the second sheet to PLAN / Ground / 1:50 on A-101, not placed yet, with the button that opens the second sheet");
  const undone = await undoOnce();
  check("Undo names the change (a change of cross-sheet references) and one Undo takes the reference back, and the message goes with it", /^Undo: change cross-sheet references/.test(undone) && (await refs()).length === 0 && !(await panel.innerText()).includes("now points from"), { undone, refs: (await refs()).length });

  // 4. Make it again, open the other sheet, list it, place it, open it from its bubble.
  await pickButton().click(); await page.waitForTimeout(300); await clickView();
  check("making it again works", (await refs()).length === 1 && (await refs())[0].label === "Detail 1");
  await press(page, panel.getByRole("button", { name: `Open ${second.name} to place it`, exact: true })); await page.waitForTimeout(1200);
  check("the button opens the second sheet", (await stored()).sheetSet.activeId === second.id);
  const listed = flat(await page.locator("section.arch-sheet-references").innerText());
  check("its Cross-sheet references list holds Detail 1 pointing at A-101's plan", listed.includes(`Detail 1 to ${first.name}, PLAN / Ground / 1:50`), listed.slice(0, 240));
  await press(page, page.getByRole("button", { name: "Place Detail 1 on the sheet", exact: true })); await page.waitForTimeout(300);
  const pb = await paper.boundingBox();
  await paper.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
  const pb2 = await paper.boundingBox();
  await page.mouse.click(pb2.x + pb2.width * 0.5, pb2.y + pb2.height * 0.12); await page.waitForTimeout(900);
  check("a click on the paper places the callout (the existing step), and a bubble is drawn", ((await stored()).calloutPlacements ?? []).length === 1 && (await page.locator("g[data-callout]").count()) === 1, (await stored()).calloutPlacements);
  await page.locator("g[data-callout]").first().click(); await page.waitForTimeout(1200);
  check("clicking the bubble opens A-101 with the view outlined", (await stored()).sheetSet.activeId === first.id && (await page.locator("rect[data-reference-target]").count()) === 1);
  await showView();
  await shot(page, vp.name, "04-opened-from-bubble.png", "A-101 opened from the bubble of the reference that was made by clicking its view: the plan view outlined in blue");

  // 5. Keyboard, a typed label.
  await panel.scrollIntoViewIfNeeded();
  const labelBox = panel.getByLabel("View reference label", { exact: true });
  check("the label offered is now Detail 2, because Detail 1 is used on that sheet", (await labelBox.getAttribute("placeholder")) === "Detail 2", await labelBox.getAttribute("placeholder"));
  await labelBox.click(); await page.keyboard.type("Section view"); await pickButton().click(); await page.waitForTimeout(300);
  await view().focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(800);
  const three = await refs();
  check("Enter on the focused view makes the reference too, with the label typed", three.length === 2 && three.some((r) => r.label === "Section view" && r.toViewportId === "default-plan" && r.fromSheetId === second.id), three.map((r) => r.label));

  // 6. A label already used on that sheet.
  await panel.scrollIntoViewIfNeeded();
  await labelBox.click(); await page.keyboard.press("Control+A"); await page.keyboard.type("Detail 1"); await pickButton().click(); await page.waitForTimeout(300);
  const before = await stored();
  await clickView();
  check("a label already used on that sheet is refused in words, nothing is saved and picking stays armed", /already has a reference labelled Detail 1/.test(await alerts()) && without(await stored()) === without(before) && (await pickable()), await alerts());

  // 7. Choosing another sheet cancels picking.
  await chooseSheet(second.id);
  check("choosing another sheet cancels picking", !/Cancel picking/.test(await pickButton().innerText().catch(() => "")) && (await panel.locator(".arch-view-picking").count()) === 0);
  await chooseSheet(first.id);
  check("and coming back finds it unarmed", !(await pickable()));

  // 8. Placement and picking cancel each other.
  await chooseSheet(second.id);
  await press(page, page.getByRole("button", { name: "Move Detail 1", exact: true })); await page.waitForTimeout(300);
  check("a callout placement is armed (Move Detail 1)", (await paper.getAttribute("data-placing")) !== null);
  await press(page, pickButton()); await page.waitForTimeout(300);
  check("arming picking cancels the placement", (await paper.getAttribute("data-placing")) === null && (await panel.locator(".arch-view-picking").count()) === 1);
  await press(page, page.getByRole("button", { name: "Move Detail 1", exact: true })); await page.waitForTimeout(300);
  check("arming a placement cancels picking", (await panel.locator(".arch-view-picking").count()) === 0 && (await paper.getAttribute("data-placing")) !== null);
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
        const run = { name: `${vp.name}/clickReference${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: "clickReference", ...(b ? { break: b.what } : {}) };
        evidence.runs.push(run);
        const errors = [];
        const { context, page } = await boot(browser, vp, baseUrl, errors);
        const { check: record, finish: done } = checker(evidence, run);
        const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
        try { await clickReference({ page, vp, check }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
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
