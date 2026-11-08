// C-12 (c) the Note tool, browser journey. One scenario in its own browser context from the loaded demonstration design, real pointer clicks on the plan, typing and keys:
//   note  choosing the Note tool opens the Notes panel and says what to do; a click with no words typed is refused in words and places nothing; with two lines and a 3.5 mm height typed, a click puts the
//         text there (nothing is saved yet, the hint asks where the leader ends), and a second click on the same spot places the note with no leader, selected, the tool back to Select; a second note is placed
//         with a leader by clicking the text place and then the place the leader ends (three line marks beside its text, the panel boxes were blank when the tool was chosen); a third is placed with Enter and no
//         leader; Escape after a first click places nothing; a height outside the range is refused in words; one Undo takes the last note away.
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node note-tool.mjs [http://127.0.0.1:8127/]               green run: every check must hold
//   node note-tool.mjs [http://127.0.0.1:8127/] --expect-red  against each deliberate break (restored afterwards): each must fail a check
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { alerts, checker, chooseTool, clickPlan, marksOf, movePlan, storedProject, toolbar } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "note-tool.red.json" : "note-tool.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "noteTool.ts", A + "ArchitectWorkspace.tsx", A + "NotesSection.tsx", A + "ArchitectInspector.tsx", A + "notes.ts"];
const BREAKS = [
  { file: A + "noteTool.ts", from: "distance(first, second) > NOTE_SAME_SPOT_MM ? second", to: "distance(first, second) >= 0 ? second", what: "a second click on the same spot still makes a leader" },
  { file: A + "ArchitectWorkspace.tsx", from: 'else if (e.key === "Enter" && tool === "note" && anchor) finishNote(null);', to: "", what: "Enter does not place the note" },
  { file: A + "ArchitectWorkspace.tsx", from: "try { checkNoteDraft(noteDraft); } catch (failure) { setError(describeDesignError(failure, p)); return; }\n        setError(null);\n        setAnchor(pt);", to: "setAnchor(pt);", what: "the first click is not refused when no words are typed" },
  { file: A + "ArchitectWorkspace.tsx", from: 'if (t === "note") setSelection([]);', to: "", what: "choosing the tool keeps the selected note and its words in the panel" },
  { file: A + "ArchitectWorkspace.tsx", from: "      setSelected(made.id);\n      resetDrawing();\n      setTool(\"select\");\n    }\n  }\n  function place(", to: "      resetDrawing();\n    }\n  }\n  function place(", what: "a placed note is not selected and the tool stays Note" },
  { file: A + "NotesSection.tsx", from: "useEffect(() => { reportDraft?.({ text, height }); }, [text, height, reportDraft]);", to: "", what: "the panel does not report the words typed in it" },
  { file: A + "NotesSection.tsx", from: "useEffect(() => { if (armed) setOpen(true); }, [armed]);", to: "", what: "the panel does not open when the tool is chosen" },
];

const evidence = makeEvidence({ schema: "xray.c12c-note-tool.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const nearPt = (p, x, y, tolerance = 80) => Array.isArray(p) && Math.abs(p[0] - x) <= tolerance && Math.abs(p[1] - y) <= tolerance;
const P1 = [1500, 1200], P2 = [1500, 4800], P3 = [3000, 4800], P4 = [7500, 1500], P5 = [7500, 4500];

async function noteTool({ page, vp, check }) {
  const plan = page.locator("svg.architect-plan"), panel = page.getByTestId("notes-panel");
  await openDesignWorkspace(page);
  await page.getByRole("button", { name: "Drawing studio", exact: true }).first().click(); await page.waitForTimeout(800);
  await plan.waitFor();
  const stored = async () => (await storedProject(page)).placedNotes ?? [];
  const hint = async () => flat(await toolbar(page).locator("..").locator("span").last().innerText().catch(() => ""));
  const pressed = async () => toolbar(page).locator("button[aria-pressed=true]").first().innerText();
  const text = page.getByLabel("Note text", { exact: true }), height = page.getByLabel("Note letter height", { exact: true });
  const typeLines = async (lines) => { await text.scrollIntoViewIfNeeded(); await text.click(); await page.keyboard.press("Control+A"); await page.keyboard.press("Delete"); for (const [i, line] of lines.entries()) { if (i) await page.keyboard.press("Enter"); await page.keyboard.type(line); } await page.waitForTimeout(150); };
  const typeHeight = async (value) => { await height.scrollIntoViewIfNeeded(); await height.click(); await page.keyboard.press("Control+A"); await page.keyboard.press("Delete"); if (value) await page.keyboard.type(value); await page.waitForTimeout(150); };

  // 1. Choosing the tool.
  await chooseTool(page, "Note");
  check("the toolbar has a Note tool; choosing it opens the Notes panel and the line beside the toolbar says to type the note first", (await pressed()) === "Note" && (await panel.evaluate((el) => el.open)) && /Type the note in the Notes panel, then click where it goes/.test(await hint()), { pressed: await pressed(), hint: await hint() });
  check("the panel explains the tool in its own words", /Note tool: type the words here, then click on the drawing/.test(flat(await panel.innerText())));

  // 2. A click with no words typed.
  await clickPlan(page, P1);
  check("a click with no words typed is refused in words and nothing is placed or started", /A note needs some text/.test(await alerts(page)) && (await stored()).length === 0 && /Type the note in the Notes panel|Click where the note goes/.test(await hint()), { alerts: await alerts(page), hint: await hint() });

  // 3. A note with no leader: first click, then the same spot.
  await typeLines(["Fire-rated wall", "60 min"]); await typeHeight("3.5");
  await clickPlan(page, P1);
  check("with the words typed, the first click saves nothing yet and the line beside the toolbar asks where the leader ends", (await stored()).length === 0 && /Click where the leader ends, or click the same spot or press Enter/.test(await hint()), { stored: (await stored()).length, hint: await hint() });
  await movePlan(page, P2);
  await shot(page, vp.name, "01-first-click-leader-hint.png", "the first click is made and the cursor is away from it: the rubber band from the text's place, and the hint asking where the leader ends", null);
  await clickPlan(page, P1);
  const one = await stored(), n1 = one[0];
  check("a second click on the same spot places the note: its two lines at the click, 3.5 mm, no leader, revision 1, selected, and the tool is back to Select", one.length === 1 && n1.text === "Fire-rated wall\n60 min" && n1.heightMm === 3.5 && nearPt(n1.point, ...P1) && !("leaderTo" in n1) && n1.revision === 1 && (await pressed()) === "Select" && /Selected: 1 note/.test(await page.getByTestId("selection-status").innerText()), { one, pressed: await pressed() });
  check("the placed note is drawn: one text mark per line and no leader marks", (await marksOf(page, n1.id)) === 2, await marksOf(page, n1.id));

  // 4. A note with a leader.
  await chooseTool(page, "Note");
  check("choosing the tool again leaves the panel boxes empty (the placed note is no longer selected)", (await text.inputValue()) === "" && (await height.inputValue()) === "", { text: await text.inputValue() });
  await typeLines(["Bin store"]);
  await clickPlan(page, P2);
  await clickPlan(page, P3);
  const two = await stored(), n2 = two.find((n) => n.text === "Bin store");
  check("a second click away from the first places the note with its leader ending there, the default height and its own words", two.length === 2 && n2 && nearPt(n2.point, ...P2) && nearPt(n2.leaderTo, ...P3) && !("heightMm" in n2), two.map((n) => ({ t: n.text, p: n.point, l: n.leaderTo })));
  check("the note with a leader is drawn with one text mark and three line marks (leader and arrowhead)", n2 && (await marksOf(page, n2.id)) === 4, n2 && await marksOf(page, n2.id));
  await plan.evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300);
  await shot(page, vp.name, "02-two-notes-placed.png", "the two notes placed by clicking: Fire-rated wall (3.5 mm, no leader) and Bin store with a leader and arrowhead", null);

  // 5. Enter places without a leader.
  await chooseTool(page, "Note");
  await typeLines(["Check on site"]);
  await clickPlan(page, P4);
  await page.keyboard.press("Enter"); await page.waitForTimeout(500);
  const three = await stored(), n3 = three.find((n) => n.text === "Check on site");
  check("Enter after the first click places the note with no leader and returns to Select", three.length === 3 && n3 && nearPt(n3.point, ...P4) && !("leaderTo" in n3) && (await pressed()) === "Select", { three: three.length, pressed: await pressed() });

  // 6. Escape.
  await chooseTool(page, "Note");
  await typeLines(["Cancel me"]);
  await clickPlan(page, P5);
  await page.keyboard.press("Escape"); await page.waitForTimeout(400);
  check("Escape after the first click places nothing and leaves no half-made note", (await stored()).length === 3 && !(await stored()).some((n) => n.text === "Cancel me") && !/Click where the leader ends/.test(await hint()), { hint: await hint() });

  // 7. A height outside the range.
  await chooseTool(page, "Note");
  await typeLines(["Too small"]); await typeHeight("0.5");
  await clickPlan(page, P5);
  check("a height outside the range is refused in words and nothing is placed", /letter height on paper as a number from 1.5 to 25 mm/.test(await alerts(page)) && (await stored()).length === 3, await alerts(page));
  await typeHeight("");

  // 8. One Undo.
  await chooseTool(page, "Select");
  const before = (await stored()).length;
  await page.getByRole("button", { name: /^Undo:/ }).click(); await page.waitForTimeout(800);
  const after = await stored();
  check("one Undo takes the last placed note away and leaves the other two", before === 3 && after.length === 2 && !after.some((n) => n.text === "Check on site"), after.map((n) => n.text));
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
  for (const { b } of cases) {
    await withBreak(b, async () => {
      for (const vp of runViewports) {
        const run = { name: `${vp.name}/note-tool${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: "note-tool", ...(b ? { break: b.what } : {}) };
        evidence.runs.push(run);
        const errors = [];
        const { context, page } = await boot(browser, vp, baseUrl, errors);
        const { check: record, finish: done } = checker(evidence, run);
        const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
        try { await noteTool({ page, vp, check }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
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
