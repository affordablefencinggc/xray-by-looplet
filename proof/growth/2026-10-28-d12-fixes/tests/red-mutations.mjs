// D-12 review fixes, red runs: break one thing at a time, run the two suites that carry the D-12 tests, record which tests go red, restore the file.
// Usage: node proof/growth/2026-10-28-d12-fixes/tests/red-mutations.mjs [out.json]
// Every mutation must match its target text exactly once and turn at least one test red. The files are restored byte for byte afterwards (also when a run throws).
// The first block repeats 16 of the 17 original D-12 breaks (proof/growth/2026-10-27-d12-callouts-links/tests/red-mutations.mjs) against the code as it now stands, with the
// target text brought up to date; the second block is new with the review fixes (it also holds the 17th original, the Undo label, whose target text changed).
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const arch = "src/studio/architect";
const suites = [`${arch}/sheetExport.test.ts`, `${arch}/issueSet.test.ts`];
const placements = `${arch}/sheetCalloutPlacements.ts`, callouts = `${arch}/sheetCallouts.ts`, sheets = `${arch}/sheets.ts`, model = `${arch}/model.ts`, feedback = `${arch}/editingFeedback.ts`, geometry = `${arch}/sheetCalloutGeometry.ts`;

const mutations = [
  // ---- the original D-12 breaks, still caught ----
  { name: "a placement is accepted anywhere, even in the title block", file: placements,
    from: "  if (!Number.isFinite(at.x) || !Number.isFinite(at.y) || at.x < limits.minX || at.x > limits.maxX || at.y < limits.minY || at.y > limits.maxY)\n    throw Error(\"Place the callout inside the sheet's frame, above the title block.\");\n", to: "" },
  { name: "placing a reference again adds a second callout instead of moving the first", file: placements,
    from: "  if (kept.some((p) => p.referenceId === referenceId)) return kept.map((p) => (p.referenceId === referenceId ? placement : p));\n", to: "" },
  { name: "the places of references that were removed are never dropped", file: placements,
    from: "  const kept = existingReferenceIds ? list.filter((p) => p.referenceId === referenceId || existingReferenceIds.has(p.referenceId)) : [...list];", to: "  const kept = [...list];" },
  { name: "the design accepts two places for one reference", file: model,
    from: "  if (new Set((p.calloutPlacements ?? []).map((c) => c.referenceId)).size !== (p.calloutPlacements ?? []).length)\n    throw Error(\"A cross-sheet reference can be placed on its sheet only once.\");\n", to: "" },
  { name: "the design accepts a position far off any sheet", file: model,
    from: "x: z.number().finite().min(0).max(2000), y: z.number().finite().min(0).max(2000)", to: "x: z.number(), y: z.number()" },
  { name: "callouts made on other sheets are drawn on this one", file: callouts,
    from: "    if (!ref || ref.fromSheetId !== sheetId) continue;", to: "    if (!ref) continue;" },
  { name: "the pinned revision is not printed", file: callouts,
    from: "    if (revision !== null) caption.push(printable(`Rev ${revision}`));\n", to: "" },
  { name: "a superseded revision is never flagged", file: callouts,
    from: "    const superseded = status.state === \"superseded\" || (status.state === \"ok\" && reissued);", to: "    const superseded = false;" },
  { name: "the issue being made is not taken into account", file: callouts,
    from: "        reissued = Boolean(issuing && (issuing.sheetIds.has(frozen.sheetId) || issuing.sheetNumbers.has(frozen.number)));", to: "        reissued = false;" },
  { name: "an archived or missing target is drawn as if it worked", file: callouts,
    from: "    const state: CalloutState = superseded ? \"superseded\" : status.state === \"ok\" ? \"ok\" : \"unavailable\";", to: "    const state: CalloutState = superseded ? \"superseded\" : \"ok\";" },
  { name: "a long label is not shortened and runs over the drawing", file: callouts,
    from: "export const fitCalloutText = (text: string, max: number) => (text.length <= max ? text : `${text.slice(0, max - 2)}..`);", to: "export const fitCalloutText = (text: string, _max: number) => text;" },
  { name: "the sheet PDF ignores the callouts it is given", file: sheets,
    from: "  for (const callout of options.callouts ?? []) drawCallout(page, font, calloutGlyph(callout), h, mm);\n", to: "" },
  { name: "a link goes to the page it is on instead of the target's page", file: sheets,
    from: "    addPageLink(out, out.getPage(from), out.getPage(to), calloutLinkBox", to: "    addPageLink(out, out.getPage(from), out.getPage(from), calloutLinkBox" },
  { name: "callouts pinned to an older revision, or with a missing target, are linked too", file: sheets,
    from: "      if (callout.toIssueId === null && callout.state !== \"unavailable\") linkJobs.push(", to: "      linkJobs.push(" },
  { name: "the issue set ignores the references it is given", file: sheets,
    from: "calloutsForSheet(project, entry.sheetId, options.references ?? [], options.placements ?? [], issuing, paperSize(single))", to: "calloutsForSheet(project, entry.sheetId, [], [], issuing, paperSize(single))" },
  { name: "the link covers the wrong box", file: sheets,
    from: "  [(callout.x - CALLOUT_RADIUS_MM) * mm,", to: "  [(callout.x) * mm," },

  // ---- new with the review fixes ----
  { name: "a callout to a superseded revision is drawn solid (dashed only for archived or missing)", file: callouts,
    from: "dashed: callout.state !== \"ok\"", to: "dashed: callout.state === \"unavailable\"" },
  { name: "the PDF strokes no bubble with a dash pattern", file: sheets,
    from: "borderDashArray: circle.dashed ? [2, 2] : undefined", to: "borderDashArray: undefined" },
  { name: "the glyph's fill is not the paper colour", file: callouts,
    from: "const PAPER_FILL = \"#fffefa\";", to: "const PAPER_FILL = \"#ffffff\";" },
  { name: "the PDF bubble is transparent, so a line under it runs through its text", file: sheets,
    from: "color: colour(circle.fill), ", to: "" },
  { name: "a label the PDF font cannot draw is passed to it as typed", file: callouts,
    from: "tag: fitCalloutText(printable(ref.label.trim()), TAG_CHARS)", to: "tag: fitCalloutText(ref.label.trim(), TAG_CHARS)" },
  { name: "a target sheet name the PDF font cannot draw is passed to it as typed", file: callouts,
    from: "sheetNumber: fitCalloutText(printable(sheetNumber), NUMBER_CHARS)", to: "sheetNumber: fitCalloutText(sheetNumber, NUMBER_CHARS)" },
  { name: "a pinned revision the PDF font cannot draw is passed to it as typed", file: callouts,
    from: "    if (revision !== null) caption.push(printable(`Rev ${revision}`));\n", to: "    if (revision !== null) caption.push(`Rev ${revision}`);\n" },
  { name: "the printable rule drops the Windows extras (euro sign, curly quotes, dashes)", file: callouts,
    from: " || WIN_ANSI_EXTRA.has(code) ? character : \"?\"", to: " ? character : \"?\"" },
  { name: "the printable rule keeps every character from U+00A0 up", file: callouts,
    from: "(code >= 0xa0 && code <= 0xff)", to: "(code >= 0xa0)" },
  { name: "the printable rule keeps control characters", file: callouts,
    from: "(code >= 0x20 && code <= 0x7e)", to: "(code >= 0x00 && code <= 0x7e)" },
  { name: "the lowest place ignores the caption lines (bubble only, as before)", file: geometry,
    from: "  const captionDepth = CALLOUT_RADIUS_MM + CAPTION_FIRST_MM + (CAPTION_LINES_MAX - 1) * CAPTION_STEP_MM + CAPTION_CLEARANCE_MM;", to: "  const captionDepth = CALLOUT_RADIUS_MM + 2;" },
  { name: "the lowest place allows for one caption line, not two", file: geometry,
    from: "CAPTION_LINES_MAX = 2;", to: "CAPTION_LINES_MAX = 1;" },
  { name: "a smaller paper moves no callout", file: placements,
    from: "    if (x === placement.x && y === placement.y) return placement;\n    moved++;\n    return { ...placement, x, y };\n", to: "    return placement;\n" },
  { name: "a smaller paper moves the callouts of every sheet, not only this one's", file: placements,
    from: "    if (!referenceIds.has(placement.referenceId)) return placement;\n", to: "" },
  { name: "a smaller paper brings in the across but leaves the down", file: placements,
    from: "y = inside(placement.y, limits.minY, limits.maxY);", to: "y = placement.y;" },
  { name: "a callout is printed where it was saved even when that is beyond the paper", file: callouts,
    from: "  for (const placement of paper ? clampCalloutPlacements(placements, onThisSheet, paper).list : placements) {", to: "  for (const placement of placements) {" },
  { name: "the issue set does not bring a saved place back onto each sheet's own paper", file: sheets,
    from: "options.placements ?? [], issuing, paperSize(single))", to: "options.placements ?? [], issuing)" },
  { name: "an armed reference is never refused", file: placements,
    from: "  if (!reference) return \"That reference no longer exists, so it cannot be placed.\";\n  if (reference.fromSheetId !== sheetId) return \"That reference was made on another sheet. Open that sheet to place it.\";\n", to: "" },
  { name: "an armed reference made on another sheet is not refused", file: placements,
    from: "  if (reference.fromSheetId !== sheetId) return \"That reference was made on another sheet. Open that sheet to place it.\";\n", to: "" },
  { name: "an armed reference that was removed is not refused", file: placements,
    from: "  if (!reference) return \"That reference no longer exists, so it cannot be placed.\";\n", to: "  if (!reference) return null;\n" },
  { name: "a pinned callout is superseded only by an issue that keeps the sheet's printed number", file: callouts,
    from: "(issuing.sheetIds.has(frozen.sheetId) || issuing.sheetNumbers.has(frozen.number))", to: "issuing.sheetNumbers.has(frozen.number)" },
  { name: "a pinned callout is superseded only by an issue that keeps the sheet's identity", file: callouts,
    from: "(issuing.sheetIds.has(frozen.sheetId) || issuing.sheetNumbers.has(frozen.number))", to: "issuing.sheetIds.has(frozen.sheetId)" },
  { name: "Undo and Redo name a change to the callouts a general design change", file: feedback,
    from: "    if (JSON.stringify(before.calloutPlacements ?? null) !== JSON.stringify(after.calloutPlacements ?? null)) {\n", to: "    if (false) {\n" },
  { name: "Undo and Redo name a paper change that moved callouts as only a callouts change", file: feedback,
    from: "      return layoutChanged ? \"change sheet layout and callouts\" : \"change callouts\";", to: "      return \"change callouts\";" },
];

function runSuites() {
  // The TAP reporter is plain ASCII: "not ok N - name" for a failing test or a file that cannot be loaded, "# pass N" and "# fail N" for the totals.
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suites], { cwd: root, encoding: "utf8" });
  const out = `${r.stdout}\n${r.stderr}`;
  const notOk = [...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]);
  const failed = [...new Set(notOk.filter((name) => !/\.test\.ts$/.test(name)))];
  const fileFailed = notOk.some((name) => /\.test\.ts$/.test(name));
  const pass = Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN);
  const fail = Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN);
  return { pass, fail, failed, fileFailed };
}

const baseline = runSuites();
console.log(`baseline: pass ${baseline.pass}, fail ${baseline.fail}`);
if (baseline.fail !== 0 || !(baseline.pass > 0)) throw new Error("the suites must be green before the red runs");
const results = [];
let allRed = true;
for (const m of mutations) {
  const file = path.join(root, m.file);
  const original = fs.readFileSync(file);
  const text = original.toString("utf8");
  if (!Buffer.from(text, "utf8").equals(original)) throw new Error(`${m.file} does not round-trip as UTF-8`);
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  try {
    fs.writeFileSync(file, text.replace(m.from, () => m.to));
    const run = runSuites();
    const caught = run.failed.length > 0 || run.fileFailed;
    results.push({ mutation: m.name, file: m.file, caught, ...run });
    console.log(`${caught ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.failed.length} tests failing`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (!caught) allRed = false;
  } finally {
    fs.writeFileSync(file, original);
  }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
const summary = { suites, baseline, mutations: results, restored: after, everyMutationCaught: allRed && after.fail === 0 };
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(summary, null, 2) + "\n");
if (!summary.everyMutationCaught) process.exit(1);
