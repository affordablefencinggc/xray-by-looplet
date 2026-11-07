// U-10 naming, in the browser. A preview that lists "Dimension offset -650 -> -700" four times, "Dimension removed" six times or "Reference circle added" four times does not report the affected items clearly: only the first eight
// hex digits of the id told the rows apart. The previews of the batch edit, the batch delete, Move and Copy now name every object by where it is (affectedNames.ts). This journey runs those previews as a person does, with real clicks, selects and typing,
// on synthetic designs written to the browser's storage through the page's own modules, and reads every row of the card: its object's id, the words that name it, and what happens to it. The expected words are worked out here from the stored records.
//   dimensions  the batch design: six dimensions (four at -650, one on each of four walls, two on the fifth) and two free dimensions selected; the dimension offset set to -700 (the four identical lines of the chief's example), then the
//               selection deleted: eight rows, each its own words; Cancel changes nothing; Apply and one Undo still work (the naming must not change what is committed).
//   shapes      the crowded design: a reference line, two circles, two curves, a polyline, a spline, two instances of one block, two notes with the same words, six dimensions and two free dimensions: a batch delete of all of them lists 19
//               rows in which no two read the same; a circle radius set for the circles and curves lists the two circles by where they are.
//   copy        two circles copied twice (four added circles: "Reference circle added" four times before) and moved: each row says where the object is; Apply makes the four, one Undo takes them away.
// Three scenarios, each in a browser context of its own, at desktop 1280x800 and tablet 834x1112.
//
//   node naming.mjs [http://127.0.0.1:8127/]               green run: every check of every scenario must hold
//   node naming.mjs [http://127.0.0.1:8127/] --expect-red  against one deliberate break at a time, each restored afterwards: each must fail a check
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { boot, clean, finish, makeEvidence, repoRootOf, shotWriter, viewports } from "../../2026-10-25-r01-orbit-pan-zoom-fit/browser/walk-lib.mjs";
import { checker, openPanel, press, typeInto } from "../../2026-10-30-c06-drawing-layers/browser/editor-lib.mjs";
import { differsOnlyBy, firstDifference, flat, others, previewOf, selectKinds, setBatchField, storedProject, storedText, undoButton, undoLabel, withoutRevision } from "./u10-lib.mjs";
import { ARROW, ELLIPSIS, at, distinct, oracle, previewItems, shown, start } from "./naming-lib.mjs";

const red = process.argv.includes("--expect-red");
const only = (process.argv.find((a) => a.startsWith("--only=")) ?? "").slice(7); // development aid: a viewport name part
const wanted = (process.argv.find((a) => a.startsWith("--scenario=")) ?? "").slice(11); // development aid
const runViewports = viewports.filter((v) => !only || v.name.includes(only));
const baseUrl = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const repoRoot = repoRootOf(import.meta.url);
const packageDir = resolve(import.meta.dirname, "..");
const resultPath = join(import.meta.dirname, red ? "naming.red.json" : "naming.json");
const A = "src/studio/architect/";
const NAMES = A + "affectedNames.ts", MULTI = A + "MultiSelectionPanel.tsx", TRANSFORM = A + "TransformPanel.tsx";
const SOURCE_PATHS = [NAMES, MULTI, TRANSFORM, A + "bulkActionPreviews.ts"];
const BREAKS = [
  { scenarios: ["dimensions", "shapes"], file: MULTI, from: "namePreview(project, pending.type === \"delete\"", to: "(project, pending.type === \"delete\"", what: "batch edit and batch delete list the objects under their kind again (the panel does not name them)" },
  { scenarios: ["copy"], file: TRANSFORM, from: "namePreview(project, previewDraft(project, result.draft, result.notes))", to: "previewDraft(project, result.draft, result.notes)", what: "Move and Copy list the objects under their kind again (the panel does not name them)" },
  { scenarios: ["dimensions"], file: NAMES, from: "of ${p.walls.find((w) => w.id === dimension.wallId)?.name ?? \"a wall\"}, offset", to: "of a wall, offset", what: "a dimension is not named by its wall" },
  { scenarios: ["copy"], file: NAMES, from: "item.effect === \"added\" ? preview.draft : p, item.id", to: "p, item.id", what: "an object a copy adds is named in the design that does not have it yet" },
  { scenarios: ["dimensions", "shapes"], file: NAMES, from: "item.effect === \"added\" ? preview.draft : p, item.id", to: "preview.draft, item.id", what: "an object a delete removes is named in the draft that no longer has it" },
  { scenarios: ["shapes"], file: NAMES, from: "if (instance) return", to: "if (instance && false) return", what: "two instances of one block read the same" },
  { scenarios: ["shapes"], file: NAMES, from: "if (note) return", to: "if (note && false) return", what: "two notes with the same words read the same" },
];

const evidence = makeEvidence({ schema: "xray.u10-naming.v1", baseUrl, mode: red ? "expect-red" : "green", repoRoot, sourcePaths: SOURCE_PATHS });
const shot = shotWriter({ packageDir, evidence, red });
const showPreview = async (page) => { await previewOf(page).evaluate((el) => el.scrollIntoView({ block: "center" })); await page.waitForTimeout(300); };
const sameSet = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
const buttonIn = (page, name) => previewOf(page).getByRole("button", { name, exact: true });
const deleteButton = (page) => page.getByRole("button", { name: /^Delete \d+ selected/ });
const kindsOf = {
  dimensions: [/^Select all dimensions/, /^Select all free dimensions/],
  everything: [/^Select all reference lines/, /^Select all reference circles/, /^Select all curves/, /^Select all polylines/, /^Select all splines/, /^Select all blocks/, /^Select all notes/, /^Select all dimensions/, /^Select all free dimensions/],
  curves: [/^Select all reference circles/, /^Select all curves/],
  circles: [/^Select all reference circles/],
};

/** Every row of the card has the words the stored records give its object, and no two rows read the same. */
function namedByPlace(rows, words) {
  const wrong = rows.filter((r) => r.label !== words.get(r.id));
  return { ok: wrong.length === 0 && distinct(rows.map((r) => r.label)), wrong: wrong.slice(0, 3), labels: rows.map((r) => r.label) };
}

const scenarios = {
  async dimensions(ctx) {
    await start(ctx.page, "batch");
    const { page, vp, check } = ctx, before = await storedProject(page), base = await storedText(page), baseLabel = await undoLabel(page), words = oracle(before);
    const dims = before.dimensions, free = before.freeDimensions ?? [], at650 = dims.filter((d) => d.offset === -650);
    check("the design has six dimensions (four at -650, one on each of four different walls, and two on the fifth wall) and two free dimensions", dims.length === 6 && at650.length === 4 && new Set(at650.map((d) => d.wallId)).size === 4 && free.length === 2, { dims: dims.map((d) => [d.wallId.slice(0, 4), d.offset]), free: free.length });
    await selectKinds(page, kindsOf.dimensions);
    // ---- the batch edit: the four identical lines of "Dimension offset -650 -> -700" ----
    await setBatchField(page, "Dimension offset mm (dimensions)", -700);
    const preview = previewOf(page);
    let rows = await previewItems(page), verdict = namedByPlace(rows, words);
    check("batch edit: the dimension offset set to -700 shows the preview titled for six dimensions, counts 6 and says nothing has changed yet, and the saved design is byte for byte as it was", (await preview.count()) === 1 && flat(await preview.locator("h3").innerText()) === "Set Dimension offset mm to -700 on 6 dimensions" && (await preview.getAttribute("data-count")) === "6" && /Nothing has changed yet\./.test(await preview.innerText()) && (await storedText(page)) === base);
    check("it lists the six dimensions, once each", sameSet(rows.map((r) => r.id), dims.map((d) => d.id)), rows.map((r) => r.id.slice(0, 8)));
    check("each row says which wall its dimension is on and what offset it has: no two rows read the same", verdict.ok, verdict);
    check("the four dimensions at -650 read as four different dimensions of four different walls (they read 'Dimension' four times before)", at650.every((d) => /^Dimension of Wall \d+, offset -650$/.test(words.get(d.id)) && rows.find((r) => r.id === d.id)?.label === words.get(d.id)) && new Set(at650.map((d) => rows.find((r) => r.id === d.id)?.label)).size === 4, at650.map((d) => rows.find((r) => r.id === d.id)?.label));
    check(`each row still says what happens to its dimension: its offset before ${ARROW} -700`, rows.every((r) => r.detail === `offset ${shown(dims.find((d) => d.id === r.id).offset)} ${ARROW} -700`), rows.map((r) => r.detail));
    await showPreview(page); await shot(page, vp.name, "n1-dimensions-edit.png", "six dimensions and two free dimensions selected and the dimension offset set to -700: the preview lists six rows, each naming its wall and its offset", null);
    await buttonIn(page, "Cancel").click(); await page.waitForTimeout(400);
    check("Cancel removes the preview and leaves the saved design and the Undo step as they were", (await preview.count()) === 0 && (await storedText(page)) === base && (await undoLabel(page)) === baseLabel);
    await setBatchField(page, "Dimension offset mm (dimensions)", -700);
    await buttonIn(page, "Apply").click(); await page.waitForTimeout(800);
    let after = await storedProject(page);
    check("Apply sets the offset of the six dimensions to -700 and changes nothing else, as one saved change that Undo names", after.dimensions.every((d) => d.offset === -700) && differsOnlyBy(before.dimensions, after.dimensions, "offset") && others(after, ["dimensions", "revision"]) === others(before, ["dimensions", "revision"]) && after.revision === before.revision + 1 && /^Undo: edit 6 dimensions$/.test(await undoLabel(page)), { revision: [before.revision, after.revision], label: await undoLabel(page) });
    await undoButton(page).click(); await page.waitForTimeout(800);
    check("one Undo gives the design back as it was (apart from the revision counters Undo advances)", withoutRevision(await storedText(page)) === withoutRevision(base), firstDifference(withoutRevision(base), withoutRevision(await storedText(page))));
    // ---- the batch delete: "Dimension removed" six times ----
    await selectKinds(page, kindsOf.dimensions);
    await press(page, deleteButton(page));
    rows = await previewItems(page); verdict = namedByPlace(rows, words);
    check("batch delete: the preview is titled for the six dimensions and the two free dimensions, counts 8 and says nothing has changed yet, and the saved design is as it was", (await preview.count()) === 1 && flat(await preview.locator("h3").innerText()) === "Delete 6 dimensions, 2 free dimensions" && (await preview.getAttribute("data-count")) === "8" && /Nothing has changed yet\./.test(await preview.innerText()) && withoutRevision(await storedText(page)) === withoutRevision(base));
    check("it lists the eight objects, once each, every row removed", sameSet(rows.map((r) => r.id), [...dims, ...free].map((d) => d.id)) && rows.every((r) => r.detail === "removed"), rows.map((r) => [r.id.slice(0, 8), r.detail]));
    check("each row says which dimension it is, by wall and offset, or which free dimension, by its two ends: no two rows read the same", verdict.ok, verdict);
    await showPreview(page); await shot(page, vp.name, "n2-dimensions-delete.png", "the same eight objects selected and Delete pressed: the preview lists the six dimensions by wall and offset and the two free dimensions by their ends", null);
    await buttonIn(page, "Cancel").click(); await page.waitForTimeout(400);
    check("Cancel leaves the saved design as it was", (await preview.count()) === 0 && withoutRevision(await storedText(page)) === withoutRevision(base));
    await press(page, deleteButton(page));
    await buttonIn(page, "Delete").click(); await page.waitForTimeout(800);
    after = await storedProject(page);
    check("Apply deletes the six dimensions and the two free dimensions and nothing else", after.dimensions.length === 0 && (after.freeDimensions ?? []).length === 0 && others(after, ["dimensions", "freeDimensions", "revision"]) === others(before, ["dimensions", "freeDimensions", "revision"]), { dimensions: after.dimensions.length, free: (after.freeDimensions ?? []).length });
    await undoButton(page).click(); await page.waitForTimeout(800);
    check("one Undo brings them back", withoutRevision(await storedText(page)) === withoutRevision(base), firstDifference(withoutRevision(base), withoutRevision(await storedText(page))));
  },

  async shapes(ctx) {
    await start(ctx.page, "crowded");
    const { page, vp, check } = ctx, before = await storedProject(page), base = await storedText(page), words = oracle(before);
    const counts = { lines: before.lines.length, circles: before.circles.length, arcs: before.arcs.length, polylines: (before.polylines ?? []).length, splines: (before.splines ?? []).length, instances: (before.blockInstances ?? []).length, notes: (before.placedNotes ?? []).length, dimensions: before.dimensions.length, free: (before.freeDimensions ?? []).length };
    check("the crowded design holds one reference line, two circles, two curves, a polyline, a spline, two instances of one block, two notes with the same words, six dimensions and two free dimensions", JSON.stringify(counts) === JSON.stringify({ lines: 1, circles: 2, arcs: 2, polylines: 1, splines: 1, instances: 2, notes: 2, dimensions: 6, free: 2 }) && (before.placedNotes ?? []).every((n) => n.text === "Check the sill"), counts);
    await selectKinds(page, kindsOf.everything);
    await press(page, deleteButton(page));
    const preview = previewOf(page), rows = await previewItems(page), verdict = namedByPlace(rows, words);
    check("batch delete of all nineteen: the preview counts 19, says nothing has changed yet, and the saved design is as it was", (await preview.count()) === 1 && (await preview.getAttribute("data-count")) === "19" && /Nothing has changed yet\./.test(await preview.innerText()) && withoutRevision(await storedText(page)) === withoutRevision(base), { count: await preview.getAttribute("data-count") });
    check("it lists the nineteen objects, once each", sameSet(rows.map((r) => r.id), [...words.keys()]) && rows.length === 19, { rows: rows.length });
    check("each row says where its object is, as the stored records give it, and no two rows read the same", verdict.ok, verdict);
    const twoBlocks = rows.filter((r) => /^Block Marker at /.test(r.label)).map((r) => r.label), twoNotes = rows.filter((r) => /^Note Check the sill at /.test(r.label)).map((r) => r.label);
    check("the two instances of the block Marker read differently (by where each is inserted), and so do the two notes with the same words (by where each is placed)", twoBlocks.length === 2 && distinct(twoBlocks) && twoNotes.length === 2 && distinct(twoNotes), { twoBlocks, twoNotes });
    await showPreview(page); await shot(page, vp.name, "n3-shapes-delete.png", "every shape, block, note and dimension of the crowded design selected and Delete pressed: nineteen rows, each naming where its object is", null);
    await previewOf(page).locator(".affected-preview-list").evaluate((el) => { el.scrollTop = el.scrollHeight; });
    await shot(page, vp.name, "n3b-shapes-delete-end.png", "the same preview scrolled to its last rows: the two blocks, the six dimensions, the two free dimensions and the two notes, each by where it is", null);
    await buttonIn(page, "Cancel").click(); await page.waitForTimeout(400);
    check("Cancel leaves the saved design as it was", (await preview.count()) === 0 && withoutRevision(await storedText(page)) === withoutRevision(base));
    // ---- the batch edit of a field the shapes have: the circle radius, with circles and curves selected ----
    await selectKinds(page, kindsOf.curves);
    await setBatchField(page, "Circle radius mm (reference circles)", 600);
    const editRows = await previewItems(page), circles = before.circles;
    check("batch edit: a circle radius of 600 for two circles and two curves lists the two circles, each by where it is", sameSet(editRows.map((r) => r.id), circles.map((c) => c.id)) && editRows.every((r) => r.label === words.get(r.id)) && distinct(editRows.map((r) => r.label)), editRows.map((r) => r.label));
    check(`each row says what happens to its circle: its radius before ${ARROW} 600`, editRows.every((r) => r.detail === `radius ${shown(circles.find((c) => c.id === r.id).radius)} ${ARROW} 600`), editRows.map((r) => r.detail));
    await buttonIn(page, "Cancel").click(); await page.waitForTimeout(400);
  },

  async copy(ctx) {
    await start(ctx.page, "batch");
    const { page, vp, check } = ctx, before = await storedProject(page), base = await storedText(page), baseLabel = await undoLabel(page), words = oracle(before), circles = before.circles;
    const pickCircles = async () => { await selectKinds(page, kindsOf.circles); return openPanel(page, "transform-panel"); };
    let panel = await pickCircles();
    await panel.getByLabel("Copy as", { exact: true }).selectOption("row");
    await typeInto(page, panel.getByLabel("Number of copies", { exact: true }), "2");
    await typeInto(page, panel.getByLabel("Step between copies", { exact: true }), "0,3000");
    await press(page, panel.getByRole("button", { name: "Copy" + ELLIPSIS, exact: true }));
    const preview = previewOf(page);
    let rows = await previewItems(page);
    const expected = circles.flatMap((c) => [1, 2].map((k) => `Reference circle at ${shown(c.center[0])}, ${shown(c.center[1] + 3000 * k)}, radius ${shown(c.radius)}`));
    check("copy: two circles copied twice shows the preview, counts 4 and says nothing has changed yet, and the saved design is byte for byte as it was", (await preview.count()) === 1 && (await preview.getAttribute("data-count")) === "4" && /Nothing has changed yet\./.test(await preview.innerText()) && (await storedText(page)) === base, { count: await preview.getAttribute("data-count") });
    check("it lists four added circles, each saying where its copy will be (they read 'Reference circle' four times before), and no two rows read the same", rows.length === 4 && rows.every((r) => r.detail === "added") && sameSet(rows.map((r) => r.label), expected) && distinct(rows.map((r) => r.label)), { labels: rows.map((r) => r.label), expected });
    await showPreview(page); await shot(page, vp.name, "n4-copy-preview.png", "two circles copied twice: the preview lists the four copies by where each will be", null);
    await buttonIn(page, "Cancel").click(); await page.waitForTimeout(400);
    check("Cancel leaves the saved design and the Undo step as they were", (await preview.count()) === 0 && (await storedText(page)) === base && (await undoLabel(page)) === baseLabel);
    await press(page, panel.getByRole("button", { name: "Copy" + ELLIPSIS, exact: true }));
    rows = await previewItems(page);
    await buttonIn(page, "Copy").click(); await page.waitForTimeout(800);
    let after = await storedProject(page);
    const added = after.circles.filter((c) => !circles.some((o) => o.id === c.id));
    check("Apply makes the four circles the preview listed (same ids, same places) and changes nothing else, as one saved change", added.length === 4 && sameSet(added.map((c) => c.id), rows.map((r) => r.id)) && sameSet(added.map((c) => `Reference circle at ${at(c.center)}, radius ${shown(c.radius)}`), expected) && after.revision === before.revision + 1 && others(after, ["circles", "revision"]) === others(before, ["circles", "revision"]), { added: added.length, revision: [before.revision, after.revision] });
    await undoButton(page).click(); await page.waitForTimeout(800);
    check("one Undo takes the four copies away", withoutRevision(await storedText(page)) === withoutRevision(base), firstDifference(withoutRevision(base), withoutRevision(await storedText(page))));
    // ---- Move: the rows were told apart by their detail; the label now says where each circle is ----
    panel = await pickCircles();
    await typeInto(page, panel.getByLabel("Move by", { exact: true }), "1000,0");
    await press(page, panel.getByRole("button", { name: "Move" + ELLIPSIS, exact: true }));
    rows = await previewItems(page);
    check("move: two circles moved by 1000,0 lists the two circles, each by where it is now, with its centre before and after", rows.length === 2 && rows.every((r) => r.label === words.get(r.id) && r.detail === `center ${at(circles.find((c) => c.id === r.id).center)} ${ARROW} ${at([circles.find((c) => c.id === r.id).center[0] + 1000, circles.find((c) => c.id === r.id).center[1]])}`) && distinct(rows.map((r) => r.label)), rows.map((r) => [r.label, r.detail]));
    await showPreview(page); await shot(page, vp.name, "n5-move-preview.png", "two circles moved by 1000,0: the preview lists each by where it is now and its centre before and after", null);
    await buttonIn(page, "Cancel").click(); await page.waitForTimeout(400);
    check("Cancel leaves the saved design as it was", (await preview.count()) === 0 && withoutRevision(await storedText(page)) === withoutRevision(base));
  },
};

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
        for (const [scenario, body] of Object.entries(scenarios)) {
          if ((b && !b.scenarios.includes(scenario)) || (wanted && scenario !== wanted)) continue;
          const run = { name: `${vp.name}/${scenario}${b ? ` (${b.what})` : ""}`, viewport: vp, scenario, ...(b ? { break: b.what } : {}) };
          evidence.runs.push(run);
          const errors = [];
          const { context, page } = await boot(browser, vp, baseUrl, errors);
          const { check: record, finish: done } = checker(evidence, run);
          const check = (label, condition, detail) => record(clean(label), condition, ascii(detail));
          try { await body({ page, vp, check }); } catch (e) { if (process.env.JOURNEY_DEBUG) console.log(e.stack); check(`the scenario ran to its end (${clean(e.message).split("\n")[0].slice(0, 160)})`, false); }
          const { total, failed } = done();
          run.browserErrors = errors.map(clean); evidence.browserErrors.push(...errors.map((e) => `${run.name}: ${clean(e)}`));
          console.log(`${red ? (failed.length ? "RED  " : "held ") : failed.length ? "FAIL " : "ok   "}${run.name}: ${total - failed.length}/${total} checks held${errors.length ? `, ${errors.length} browser errors` : ""}`);
          for (const f of failed) console.log(`       - ${clean(f.name)}${process.env.JOURNEY_DEBUG ? " :: " + String(JSON.stringify(f.detail) ?? "").slice(0, 400) : ""}`);
          await context.close();
        }
      }
    });
    if (b) {
      const wentRed = new Set(evidence.checks.filter((c) => c.run.includes(`(${b.what})`) && !c.ok).map((c) => c.run)), all = evidence.runs.filter((r) => r.break === b.what).length;
      console.log(`${wentRed.size ? "CAUGHT" : "NOT CAUGHT"}: ${b.what} (${wentRed.size} of ${all} runs went red)`);
    }
  }
  const failedAll = evidence.checks.filter((c) => !c.ok);
  if (red) { if (!cases.every(({ b }) => evidence.checks.some((c) => c.run.includes(`(${b.what})`) && !c.ok))) throw new Error("a break was not caught"); }
  else if (failedAll.length || evidence.browserErrors.length) throw new Error(`${failedAll.length} checks failed, ${evidence.browserErrors.length} browser errors`);
} catch (e) { failure = e; }
await browser.close();
finish(evidence, resultPath, failure);
console.log(failure ? "FAIL: " + clean(failure.message) : red ? "every break was caught" : "PASS: all checks held");
process.exitCode = failure ? 1 : 0;
