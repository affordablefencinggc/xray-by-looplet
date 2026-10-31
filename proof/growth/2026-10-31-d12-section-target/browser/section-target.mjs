// D-12 section target, browser journey. One scenario in its own browser context from the loaded demonstration design, real clicks, typing, file downloads and a file choice:
//   sectionTarget  a second sheet is added; on it a reference is made with the checkbox "Target of the section line A-A" (the label is prefilled Section A-A): it is saved with the marker, listed as the section line's target,
//                  and the checkbox is then disabled (the design has one section line); an ordinary reference can still be made beside it and carries no marker; Undo takes the ordinary one and then the section target back
//                  (the checkbox is offered again) and Redo brings both back; Open shows A-101 with its plan outlined; the design's backup holds the marker on exactly one reference and restoring it keeps it
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node section-target.mjs [http://127.0.0.1:8127/]               green run: every check must hold
//   node section-target.mjs [http://127.0.0.1:8127/] --expect-red  against each deliberate break (restored afterwards): each must fail a check
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, downloadOf, press, storedProject, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "section-target.red.json" : "section-target.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "sheetReferenceSchema.ts", A + "sheetReferenceRules.ts", A + "SheetReferences.tsx", A + "sheetDetailTargets.ts", A + "ArchitectSheets.tsx"];
const BREAKS = [
  { file: A + "SheetReferences.tsx", from: "section: asSection ? true : undefined", to: "section: undefined", what: "the form does not pass the section marker" },
  { file: A + "SheetReferences.tsx", from: "disabled={hasSection}", to: "disabled={false}", what: "the checkbox stays offered when a section target exists" },
  { file: A + "SheetReferences.tsx", from: '{ref.section ? " (target of the section line A-A)" : ""}', to: "", what: "the list does not say which reference is the section line's target" },
  { file: A + "sheetReferenceSchema.ts", from: "    section: z.literal(true).optional(),\n", to: "", what: "a design does not accept the marker" },
];

const evidence = makeEvidence({ schema: "xray.d12-section-target.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const references = (page) => page.locator("section.arch-sheet-references");
const box = (page) => page.getByLabel("Reference is the section line's target");
const SECTION_TAG = "(target of the section line A-A)";

async function undoRedo(page, kind) {
  await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800);
  const b = page.getByRole("button", { name: new RegExp(`^${kind}:`) }), label = flat(await b.innerText());
  await press(page, b); await page.waitForTimeout(900);
  await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1200);
  return label;
}

async function sectionTarget({ page, vp, check, keepFile }) {
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
  await page.getByRole("button", { name: "Load demonstration" }).click(); await page.waitForTimeout(3500);
  await page.getByRole("button", { name: "Drawing sheets", exact: true }).first().click(); await page.waitForTimeout(1500);
  await page.getByRole("button", { name: "Add drawing sheet", exact: true }).click(); await page.waitForTimeout(900);
  const design = await storedProject(page), [first] = design.sheetSet.sheets;
  // The form on S-002: the section checkbox is offered, unchecked and enabled.
  check("the references form offers the checkbox 'Target of the section line A-A', unchecked and enabled", (await box(page).count()) === 1 && !(await box(page).isChecked()) && !(await box(page).isDisabled()));
  await page.getByLabel("Reference target sheet").selectOption(first.id); await page.waitForTimeout(500);
  await box(page).check(); await page.waitForTimeout(300);
  check("ticking it prefills the label Section A-A", (await page.getByLabel("Reference label").inputValue()) === "Section A-A", await page.getByLabel("Reference label").inputValue());
  await page.getByLabel("Reference target detail").selectOption({ label: "PLAN / Ground / 1:50" }); await page.waitForTimeout(300);
  await press(page, page.getByRole("button", { name: "Add reference", exact: true })); await page.waitForTimeout(800);
  const made = await storedProject(page), ref = made.sheetReferences?.[0];
  check("the reference is saved in the design with the marker, pointing at A-101's plan", made.sheetReferences?.length === 1 && ref.label === "Section A-A" && ref.section === true && ref.toSheetId === first.id && ref.toViewportId === "default-plan", made.sheetReferences);
  const text = flat(await references(page).innerText());
  check("the list says Section A-A is the target of the section line A-A and where it points", text.includes(`Section A-A ${SECTION_TAG} to A-101, PLAN / Ground / 1:50`), text.slice(0, 260));
  check("the checkbox is now disabled and says why: the design has one section line", (await box(page).isDisabled()) && /already set/.test((await box(page).getAttribute("title")) ?? ""), await box(page).getAttribute("title"));
  await references(page).evaluate((el) => el.scrollIntoView({ block: "start" })); await page.waitForTimeout(300);
  await shot(page, vp.name, "01-section-target-made.png", "the Cross-sheet references section of S-002 after the section line's target is made: Section A-A (target of the section line A-A) to A-101, PLAN / Ground / 1:50; the checkbox is disabled");
  // An ordinary reference beside it carries no marker.
  await typeInto(page, page.getByLabel("Reference label"), "Detail 3");
  await press(page, page.getByRole("button", { name: "Add reference", exact: true })); await page.waitForTimeout(800);
  const two = await storedProject(page);
  check("an ordinary reference can still be made beside it: it is saved without the marker, and the section target keeps its", two.sheetReferences?.length === 2 && two.sheetReferences[1].label === "Detail 3" && !("section" in two.sheetReferences[1]) && two.sheetReferences[0].section === true, two.sheetReferences?.map((r) => [r.label, r.section]));
  // Undo and Redo.
  const u1 = await undoRedo(page, "Undo");
  const afterOne = await storedProject(page);
  check("Undo takes the ordinary reference back (named a change of cross-sheet references) and the section target stays", /^Undo: change cross-sheet references/.test(u1) && afterOne.sheetReferences?.length === 1 && afterOne.sheetReferences[0].section === true, { label: u1, refs: afterOne.sheetReferences?.map((r) => r.label) });
  const u2 = await undoRedo(page, "Undo");
  const afterTwo = await storedProject(page);
  check("the next Undo takes the section target back, and the checkbox is offered again", /^Undo: change cross-sheet references/.test(u2) && (afterTwo.sheetReferences ?? []).length === 0 && !(await box(page).isDisabled()), { label: u2, refs: afterTwo.sheetReferences?.length ?? 0 });
  const r1 = await undoRedo(page, "Redo"), r2 = await undoRedo(page, "Redo");
  const back = await storedProject(page);
  check("Redo twice brings both back, the marker with the first, and the checkbox is disabled again", /^Redo: change cross-sheet references/.test(r1) && /^Redo: change cross-sheet references/.test(r2) && back.sheetReferences?.length === 2 && back.sheetReferences[0].section === true && (await box(page).isDisabled()), { r1, r2, refs: back.sheetReferences?.map((r) => [r.label, r.section]) });
  // Open: A-101 with its plan outlined.
  await press(page, page.getByRole("button", { name: "Open Section A-A", exact: true })); await page.waitForTimeout(1500);
  check("Open shows A-101 with the blue outline round the plan the section target points at", (await storedProject(page)).sheetSet.activeId === first.id && (await page.locator('[data-viewport="default-plan"] rect[data-reference-target]').count()) === 1);
  await page.locator('[data-viewport="default-plan"]').first().evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
  await shot(page, vp.name, "02-section-target-opened.png", "A-101 opened from the section target: its plan outlined in blue");
  // Backup: the marker is in the file, on exactly one reference, and a restore keeps it.
  const file = await downloadOf(page, page.getByRole("button", { name: "Backup", exact: true }));
  keepFile("architect-design-backup.json", readFileSync(file.path), "the design backup with the section target");
  const backup = JSON.parse(file.text), marked = (backup.sheetReferences ?? []).filter((r) => r.section);
  check("the design's backup holds the marker on exactly one reference, Section A-A", (backup.sheetReferences ?? []).length === 2 && marked.length === 1 && marked[0].label === "Section A-A" && marked[0].section === true, (backup.sheetReferences ?? []).map((r) => [r.label, r.section]));
  const chooser = page.waitForEvent("filechooser");
  await press(page, page.getByRole("button", { name: "Restore", exact: true }));
  await (await chooser).setFiles(file.path);
  const dialog = page.getByRole("dialog", { name: "Review design change" });
  await dialog.waitFor({ state: "visible" });
  await press(page, dialog.getByRole("button", { name: "Confirm design change", exact: true })); await page.waitForTimeout(1500);
  const restored = await storedProject(page);
  check("restoring the backup keeps the marker: still two references, the first the section target", restored.sheetReferences?.length === 2 && restored.sheetReferences.filter((r) => r.section).length === 1 && restored.sheetReferences[0].section === true, restored.sheetReferences?.map((r) => [r.label, r.section]));
}

async function withBreak(b, body) {
  if (!b) return body();
  const file = join(repoRoot, b.file), bytes = readFileSync(file), text = bytes.toString("utf8");
  const count = text.split(b.from).length - 1;
  if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${b.file}, found ${count}`);
  try { writeFileSync(file, text.replace(b.from, () => b.to)); await new Promise((r) => setTimeout(r, 2500)); return await body(); }
  finally { writeFileSync(file, bytes); await new Promise((r) => setTimeout(r, 2500)); }
}
const keep = (vp, name, bytes, what) => {
  const relative = (red ? "runs-red/" : "runs/") + vp.name + "/" + name, path = join(packageDir, relative);
  mkdirSync(join(path, ".."), { recursive: true }); writeFileSync(path, bytes);
  evidence.exports.push({ file: relative, bytes: bytes.length, what });
};
const ascii = (value) => (typeof value === "string" ? clean(value) : value === undefined ? undefined : JSON.parse(clean(JSON.stringify(value))));
const cases = red ? BREAKS.map((b) => ({ b })) : [{ b: null }];
const browser = await chromium.launch({ headless: true });
let failure = null;
try {
  for (const { b } of cases) {
    await withBreak(b, async () => {
      for (const vp of runViewports) {
        const run = { name: `${vp.name}/sectionTarget${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: "sectionTarget", ...(b ? { break: b.what } : {}) };
        evidence.runs.push(run);
        const errors = [];
        const { context, page } = await boot(browser, vp, baseUrl, errors);
        const { check: record, finish: done } = checker(evidence, run);
        const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
        try { await sectionTarget({ page, vp, check, keepFile: (file, bytes, what) => keep(vp, file, bytes, what) }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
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
