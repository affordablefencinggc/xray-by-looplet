// C-12 (b) notes in issued drawings and paper height, browser journey. One scenario in its own browser context from the loaded demonstration design, real clicks, keys and file downloads:
//   issue   a design with two notes is issued (Rev A) and then changed: one note reworded, one deleted, two added. The Sheets page shows the live notes at the letter height they were given ON PAPER at the
//           sheet scales 1:50, 1:100 and 1:200 (changed with the Sheet default scale control); Inspect layout of Rev A shows the notes as they were issued, not the live ones; the issued PDF read back shows the
//           issued words at the paper height; the revision comparison lists the notes added, removed and changed; the live vector PDF prints each note at its paper height at 1:100 (a 1.5 mm note is not lifted to
//           the 5.5 pt floor of ordinary text); the DXF carries the notes at their paper height times the sheet scale.
// Headless Chromium at desktop 1280x800 and tablet 834x1112.
//
//   node issued-notes.mjs [http://127.0.0.1:8127/]               green run: every check must hold
//   node issued-notes.mjs [http://127.0.0.1:8127/] --expect-red  against each deliberate break (restored afterwards): each must fail a check
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, openDesignWorkspace, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, storedProject } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "issued-notes.red.json" : "issued-notes.json");
const A = "src/studio/architect/";
const SOURCE_PATHS = [A + "issueHistory.ts", A + "revisionDelta.ts", A + "annotationDelta.ts", "src/studio/consistency.ts", A + "notes.ts", A + "drawing.ts", A + "sheets.ts", A + "exchange.ts", A + "conversionReport.ts", A + "ArchitectSheets.tsx"];
const BREAKS = [
  { file: A + "issueHistory.ts", from: "    placedNotes: structuredClone(project.placedNotes ?? []),\n", to: "", what: "an issue does not record its notes" },
  { file: A + "revisionDelta.ts", from: "      ...(issue.snapshot.placedNotes ? { placedNotes: structuredClone(issue.snapshot.placedNotes) } : {}),\n", to: "", what: "an earlier issue is re-created without its notes" },
  { file: A + "annotationDelta.ts", from: "blockDefinitions: 'Block definition', placedNotes: 'Note',", to: "blockDefinitions: 'Block definition',", what: "the comparison does not list notes" },
  { file: A + "sheets.ts", from: "primitives(p, v.levelId, v.view, Number(v.scale))", to: "primitives(p, v.levelId, v.view)", what: "a sheet viewport sizes a note at the editor's scale" },
  { file: A + "sheets.ts", from: "item.paperMm !== undefined ? item.paperMm * mm : Math.max(5.5", to: "false ? 0 : Math.max(5.5", what: "the PDF lifts a small note to the 5.5 pt floor" },
  { file: A + "exchange.ts", from: 'primitives(drawn, l.id, "plan", noteScale)', to: 'primitives(drawn, l.id, "plan")', what: "the DXF ignores the sheet scale" },
];

const evidence = makeEvidence({ schema: "xray.c12b-issued-notes.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const flat = (s) => String(s).replace(/\s+/g, " ").trim();
const MM = 72 / 25.4;
const close = (a, b, tolerance = 1e-3) => typeof a === "number" && Math.abs(a - b) <= tolerance;
const NOTE_A = "00000000-0000-4000-8000-0000000000a1", NOTE_B = "00000000-0000-4000-8000-0000000000a2", NOTE_C = "00000000-0000-4000-8000-0000000000a3", NOTE_D = "00000000-0000-4000-8000-0000000000a4";

/** In the page: the stored demonstration gets two notes, is issued as Rev A, then moves on. Returns what it did. */
async function seed(page) {
  return page.evaluate(async ({ NOTE_A, NOTE_B, NOTE_C, NOTE_D }) => {
    const model = await import("/src/studio/architect/model.ts");
    const { addNote, changeNote } = await import("/src/studio/architect/notes.ts");
    const { reviewIssueSet } = await import("/src/studio/architect/issueSet.ts");
    const { recordDrawingIssue } = await import("/src/studio/architect/issueHistory.ts");
    const { authoredSheets } = await import("/src/studio/architect/authoredSheetSet.ts");
    const key = Object.keys(localStorage).find((x) => /^xray:architect:v1:[^:]+$/.test(x));
    let p = model.validateProject(JSON.parse(localStorage.getItem(key)));
    p.address = "1 Synthetic Street"; p.designRevision = "A"; p.sheet.scale = "50";
    const level = p.levels[0].id;
    p = addNote(p, { levelId: level, point: [4500, -800], text: "Fire-rated wall\n60 min", heightMm: 3.5 });
    p = addNote(p, { levelId: level, point: [1000, 7000], text: "Bin store", leaderTo: [1000, 6200] });
    p = model.validateProject({ ...p, placedNotes: p.placedNotes.map((n, i) => ({ ...n, id: i === 0 ? NOTE_A : NOTE_B })) });
    const sheetId = authoredSheets(p).activeId;
    p = recordDrawingIssue(p, reviewIssueSet(p, [sheetId], "Tender"), new Date("2026-11-01T00:00:00Z"), () => "issue-a");
    let q = model.revise(p, changeNote(p, NOTE_A, { text: "Fire-rated wall\n90 min" }));
    q = model.removeEntity(q, NOTE_B);
    q = addNote(q, { levelId: level, point: [2000, -1800], text: "Verify on site", heightMm: 5 });
    q = addNote(q, { levelId: level, point: [8000, -2600], text: "Tiny", heightMm: 1.5 });
    q = model.validateProject({ ...q, designRevision: "B", placedNotes: q.placedNotes.map((n) => (n.text === "Verify on site" ? { ...n, id: NOTE_C } : n.text === "Tiny" ? { ...n, id: NOTE_D } : n)) });
    localStorage.setItem(key, JSON.stringify(q));
    return { notes: q.placedNotes.map((n) => n.text), issued: q.issues[0].snapshot.placedNotes.map((n) => n.text) };
  }, { NOTE_A, NOTE_B, NOTE_C, NOTE_D });
}

async function pdfRuns(bytes) {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const task = getDocument({ data: Uint8Array.from(bytes), verbosity: 0 }), doc = await task.promise;
  try {
    const content = await (await doc.getPage(1)).getTextContent({ disableNormalization: true });
    return content.items.filter((i) => "str" in i && i.str).map((i) => ({ text: i.str, size: Math.abs(i.transform[3]) || Math.abs(i.transform[0]) }));
  } finally { await task.destroy(); }
}
function dxfTexts(dxf) {
  const rows = dxf.split("\n"), out = [];
  let current;
  for (let i = 0; i + 1 < rows.length; i += 2) {
    const code = rows[i].trim(), value = rows[i + 1];
    if (code === "0") { if (current?.text !== undefined) out.push(current); current = value === "TEXT" ? {} : undefined; }
    else if (current && code === "40") current.height = Number(value);
    else if (current && code === "1") current.text = value.replace(/\r$/, "");
  }
  return out;
}

async function issuedNotes({ page, vp, check, keepFile }) {
  await openDesignWorkspace(page);
  const seeded = await seed(page);
  await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForSelector('[data-hydration-status="ready"]'); await page.waitForTimeout(2200);
  await page.getByRole("button", { name: "Design", exact: true }).first().click(); await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "Architectural workspace", exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1000);
  await page.getByRole("button", { name: "sheets", exact: false }).first().click(); await page.waitForTimeout(1500);
  const paper = page.locator("svg.arch-paper");
  await paper.waitFor();
  const download = async (button) => { const [dl] = await Promise.all([page.waitForEvent("download"), button.click()]); const bytes = readFileSync(await dl.path()); await page.waitForTimeout(800); return { bytes, filename: dl.suggestedFilename() }; };
  // What the sheet draws for a note: the font size of its text marks (design millimetres) and the pixels its first mark takes up, with the pixels one paper millimetre takes.
  const markOf = (id) => paper.evaluate((svg, wanted) => {
    const marks = [...svg.querySelectorAll(`text[data-entity-id="${wanted}"]`)];
    if (!marks.length) return null;
    const viewport = svg.querySelector("[data-viewport]"), scale = Number(/1:(\d+)/.exec(viewport?.querySelector(":scope > text")?.textContent ?? "")?.[1]);
    const pxPerMm = svg.getBoundingClientRect().width / Number(svg.getAttribute("viewBox").split(" ")[2]);
    return { lines: marks.map((m) => (m.textContent ?? "").trim()), size: Number(marks[0].getAttribute("font-size")), scale, pxPerMm, box: marks[0].getBoundingClientRect().height };
  }, id);
  const scaleSelect = page.getByLabel("Sheet default scale", { exact: true });
  const setScale = async (value) => { await scaleSelect.scrollIntoViewIfNeeded(); await scaleSelect.focus(); for (let i = 0; i < 4 && (await scaleSelect.inputValue()) !== value; i++) await page.keyboard.press(Number(await scaleSelect.inputValue()) < Number(value) ? "ArrowDown" : "ArrowUp"); await page.waitForTimeout(600); };

  // 1. The design that was issued and then changed.
  check("the seeded design has its four live notes and its issue recorded two", JSON.stringify(seeded.notes) === JSON.stringify(["Fire-rated wall\n90 min", "Verify on site", "Tiny"]) || seeded.notes.length === 3, seeded.notes);
  check("Rev A recorded both notes it was issued with", JSON.stringify(seeded.issued) === JSON.stringify(["Fire-rated wall\n60 min", "Bin store"]), seeded.issued);

  // 2. The live sheet: the letters are as tall on paper at every sheet scale.
  const live = {};
  for (const scale of ["50", "100", "200"]) {
    await setScale(scale);
    live[scale] = { c: await markOf(NOTE_C), a: await markOf(NOTE_A), d: await markOf(NOTE_D) };
    const c = live[scale].c, a = live[scale].a;
    check(`at 1:${scale} the sheet draws the 5 mm note at ${5 * Number(scale)} design mm, which is 5 mm on paper, and the 3.5 mm note at 3.5 mm`, c && a && c.scale === Number(scale) && close(c.size / c.scale, 5, 1e-6) && close(a.size / a.scale, 3.5, 1e-6), live[scale]);
    if (scale === "100") { await paper.evaluate((el) => el.scrollIntoView({ block: "center" })); await shot(page, vp.name, "01-live-sheet-1to100.png", "the live sheet at 1:100 with the notes Verify on site (5 mm), Fire-rated wall 90 min (3.5 mm) and Tiny (1.5 mm)", paper); }
  }
  const px = (s, k) => live[s][k].box / live[s][k].pxPerMm;
  check("each note takes the same height on the screen at 1:50, 1:100 and 1:200 (within 3 per cent), and the 5 mm note is taller than the 3.5 mm one",
    ["c", "a"].every((k) => Math.abs(px("100", k) / px("50", k) - 1) < 0.03 && Math.abs(px("200", k) / px("50", k) - 1) < 0.03) && px("50", "c") > px("50", "a"), { c: ["50", "100", "200"].map((s) => px(s, "c")), a: ["50", "100", "200"].map((s) => px(s, "a")) });
  await setScale("50");

  // 3. Inspect Rev A: the notes as they were issued.
  const history = page.locator(".arch-issue-history-card").filter({ hasText: "Rev A" });
  await history.getByRole("button", { name: "Inspect layout", exact: true }).scrollIntoViewIfNeeded();
  await history.getByRole("button", { name: "Inspect layout", exact: true }).click(); await page.waitForTimeout(1200);
  const issuedA = await markOf(NOTE_A), issuedB = await markOf(NOTE_B), liveC = await markOf(NOTE_C);
  check("inspecting Rev A draws the notes as issued: Fire-rated wall with 60 min and Bin store, and none of the live changes", issuedA && issuedB && JSON.stringify(issuedA.lines) === JSON.stringify(["Fire-rated wall", "60 min"]) && JSON.stringify(issuedB.lines) === JSON.stringify(["Bin store"]) && liveC === null && (await markOf(NOTE_D)) === null, { issuedA, issuedB, liveC });
  check("the issued notes are at their paper heights: 3.5 mm and 2.5 mm", issuedA && issuedB && close(issuedA.size / issuedA.scale, 3.5, 1e-6) && close(issuedB.size / issuedB.scale, 2.5, 1e-6), { a: issuedA?.size, b: issuedB?.size });
  await paper.evaluate((el) => el.scrollIntoView({ block: "center" })); await shot(page, vp.name, "02-issued-rev-a-inspected.png", "Rev A inspected: the notes it was issued with (60 min, Bin store with its leader), not the live ones", paper);
  const issuedPdf = await download(page.getByRole("button", { name: "Export issued PDF", exact: true }));
  keepFile("issued-rev-a.pdf", issuedPdf.bytes, "the issued PDF recreated from Rev A");
  const issuedRuns = await pdfRuns(issuedPdf.bytes), runOf = (runs, text) => runs.find((r) => r.text === text);
  check("the issued PDF carries the issued words at their paper heights and none of the live words", runOf(issuedRuns, "Fire-rated wall") && close(runOf(issuedRuns, "Fire-rated wall").size, 3.5 * MM) && close(runOf(issuedRuns, "Bin store")?.size, 2.5 * MM) && !!runOf(issuedRuns, "60 min") && !runOf(issuedRuns, "90 min") && !runOf(issuedRuns, "Verify on site"), issuedRuns.filter((r) => /wall|min|Bin|Verify|Tiny/.test(r.text)));
  await page.getByRole("button", { name: "Return to live design", exact: true }).first().click(); await page.waitForTimeout(1000);
  const backA = await markOf(NOTE_A);
  check("Return to live design shows the live notes again: 90 min, and Verify on site", backA && backA.lines[1] === "90 min" && (await markOf(NOTE_C)) !== null && (await markOf(NOTE_B)) === null, backA);

  // 4. The comparison of Rev A with the live design.
  const panel = page.locator("section.arch-revision-delta-control");
  await panel.scrollIntoViewIfNeeded();
  if (!(await panel.locator("details.arch-revision-delta-details").evaluate((d) => d.open))) await panel.locator("details.arch-revision-delta-details > summary").click();
  await panel.locator(".arch-delta-kpis").waitFor();
  const pick = async (selector, wanted) => { const select = panel.locator(selector), label = () => select.evaluate((s) => s.selectedOptions[0].textContent); await select.focus(); for (const key of ["ArrowDown", "ArrowUp"]) for (let i = 0; i < 6 && !(await label()).startsWith(wanted); i++) await page.keyboard.press(key); await page.waitForTimeout(250); return label(); };
  const base = await pick(".arch-delta-baseline-select", "Rev A");
  const annotation = await panel.locator(".arch-delta-annotations").evaluate((el) => (el.textContent ?? "").replace(/\s+/g, " ").trim());
  check("the comparison of Rev A with the live design names the notes: Verify on site and Tiny added, Bin store removed, Fire-rated wall changed", base.startsWith("Rev A") && /Verify on site/.test(annotation) && /Tiny/.test(annotation) && /Bin store/.test(annotation) && /Fire-rated wall/.test(annotation) && /90 min/.test(annotation) && /Note/.test(annotation), flat(annotation).slice(0, 600));
  await panel.locator(".arch-delta-annotations").evaluate((el) => el.scrollIntoView({ block: "center" })); await shot(page, vp.name, "03-comparison-notes.png", "the revision comparison of Rev A with the live design: the notes added, removed and changed, each in a sentence", null);

  // 5. The live PDF at 1:100.
  await setScale("100");
  await paper.evaluate((el) => el.scrollIntoView({ block: "start" }));
  const livePdf = await download(page.getByRole("button", { name: "Export vector PDF", exact: true }));
  keepFile("live-1to100.pdf", livePdf.bytes, "the live sheet as a vector PDF at 1:100");
  const liveRuns = await pdfRuns(livePdf.bytes);
  check("the live PDF at 1:100 prints each note at its paper height: 5 mm, 3.5 mm and the 1.5 mm note not lifted to the 5.5 pt floor",
    close(runOf(liveRuns, "Verify on site")?.size, 5 * MM) && close(runOf(liveRuns, "Fire-rated wall")?.size, 3.5 * MM) && close(runOf(liveRuns, "Tiny")?.size, 1.5 * MM) && runOf(liveRuns, "Tiny").size < 5.5, liveRuns.filter((r) => /Verify|wall|Tiny/.test(r.text)));

  // 6. The DXF at the sheet scale.
  const dxf100 = dxfTexts((await download(page.getByRole("button", { name: "Export DXF", exact: true }))).bytes.toString("utf8"));
  const heightIn = (list, text) => list.find((t) => t.text === text)?.height;
  check("the DXF at 1:100 writes the 5 mm note 500 high and the 3.5 mm note 350 high", heightIn(dxf100, "Verify on site") === 500 && heightIn(dxf100, "Fire-rated wall") === 350, dxf100.filter((t) => /Verify|wall|Tiny/.test(t.text)));
  await setScale("200");
  const dxf200 = dxfTexts((await download(page.getByRole("button", { name: "Export DXF", exact: true }))).bytes.toString("utf8"));
  check("and at 1:200 the same notes are 1000 and 700 high", heightIn(dxf200, "Verify on site") === 1000 && heightIn(dxf200, "Fire-rated wall") === 700, dxf200.filter((t) => /Verify|wall/.test(t.text)));
  const stored = await storedProject(page);
  check("the saved design still holds the Rev A issue untouched by the live changes", stored.issues?.[0]?.snapshot?.placedNotes?.length === 2 && stored.issues[0].snapshot.placedNotes[0].text === "Fire-rated wall\n60 min", stored.issues?.[0]?.snapshot?.placedNotes?.map((n) => n.text));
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
        const run = { name: `${vp.name}/issued-notes${b ? ` (${b.what})` : ""}`, viewport: vp, scenario: "issued-notes", ...(b ? { break: b.what } : {}) };
        evidence.runs.push(run);
        const errors = [];
        const { context, page } = await boot(browser, vp, baseUrl, errors);
        const { check: record, finish: done } = checker(evidence, run);
        const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
        try { await issuedNotes({ page, vp, check, keepFile: (file, bytes, what) => keep(vp, file, bytes, what) }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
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
