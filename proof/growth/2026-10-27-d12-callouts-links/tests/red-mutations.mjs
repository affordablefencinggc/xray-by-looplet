// HISTORICAL since 2026-10-28: four of the 17 target texts below (the placement check, the pinned revision caption, the issue-set call, the Undo label) changed with the review
// fixes, so this runner now stops at "expected exactly 1 match". The same 17 breaks, with current text, are the first block of
// proof/growth/2026-10-28-d12-fixes/tests/red-mutations.mjs. tests/red-mutations.json is the result of this runner at commits 431537c8 to 73529502.
// D-12 red runs: break one thing at a time, run the two suites that carry the D-12 tests, record which D-12 tests go red, restore the file.
// Usage: node proof/growth/2026-10-27-d12-callouts-links/tests/red-mutations.mjs [out.json]
// Every mutation must match its target text exactly once and turn at least one D-12 test red. The files are restored afterwards.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const arch = "src/studio/architect";
const suites = [`${arch}/sheetExport.test.ts`, `${arch}/issueSet.test.ts`];
const placements = `${arch}/sheetCalloutPlacements.ts`, callouts = `${arch}/sheetCallouts.ts`, sheets = `${arch}/sheets.ts`, model = `${arch}/model.ts`, feedback = `${arch}/editingFeedback.ts`;

const mutations = [
  { name: "a placement is accepted anywhere, even in the title block", file: placements,
    from: "  if (!Number.isFinite(at.x) || !Number.isFinite(at.y) || at.x < margin || at.x > w - margin || at.y < margin || at.y > lowest)\n    throw Error(\"Place the callout inside the sheet's frame, above the title block.\");\n", to: "" },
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
    from: "    if (revision !== null) caption.push(`Rev ${revision}`);\n", to: "" },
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
    from: "calloutsForSheet(project, entry.sheetId, options.references ?? [], options.placements ?? [], issuing)", to: "calloutsForSheet(project, entry.sheetId, [], [], issuing)" },
  { name: "Undo and Redo call a change to the callouts a general design change", file: feedback,
    from: "    if (JSON.stringify(before.calloutPlacements ?? null) !== JSON.stringify(after.calloutPlacements ?? null)) return \"change callouts\";\n", to: "" },
  { name: "the link covers the wrong box", file: sheets,
    from: "  [(callout.x - CALLOUT_RADIUS_MM) * mm,", to: "  [(callout.x) * mm," },
];

function runSuites() {
  // The TAP reporter is plain ASCII: "not ok N - name" for a failing test, "# pass N" and "# fail N" for the totals.
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suites], { cwd: root, encoding: "utf8" });
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = [...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]).filter((name) => /^D-12/.test(name));
  const pass = Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN);
  const fail = Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN);
  return { pass, fail, failed: [...new Set(failed)] };
}

const baseline = runSuites();
console.log(`baseline: pass ${baseline.pass}, fail ${baseline.fail}`);
if (baseline.fail !== 0) throw new Error("the suites must be green before the red runs");
const results = [];
let allRed = true;
for (const m of mutations) {
  const file = path.join(root, m.file);
  const original = fs.readFileSync(file, "utf8");
  const count = original.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  try {
    fs.writeFileSync(file, original.replace(m.from, () => m.to));
    const run = runSuites();
    results.push({ mutation: m.name, file: m.file, ...run });
    console.log(`${run.failed.length > 0 ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.failed.length} D-12 tests failing`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (run.failed.length === 0) allRed = false;
  } finally {
    fs.writeFileSync(file, original);
  }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
const summary = { suites, baseline, mutations: results, restored: after, everyMutationCaught: allRed && after.fail === 0 };
if (process.argv[2]) fs.writeFileSync(process.argv[2], JSON.stringify(summary, null, 2) + "\n");
if (!summary.everyMutationCaught) process.exit(1);
