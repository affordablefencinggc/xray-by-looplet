// X-14 (third pass) deliberate breaks. Each break is applied to the working tree, the guard runs (a unit test file, or the browser
// journey with --expect-red), and the file is put back with git checkout; the tree is checked clean before and after. Writes tests/breaks.json.
//   node breaks.mjs [--unit-only]
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join, resolve } from "node:path";
const here = import.meta.dirname, root = resolve(here, "..", "..", "..", ".."), journey = "proof/growth/2026-10-29-assistant-x14/browser/x14-replay-other-tools.mjs";
const git = (...a) => spawnSync("git", a, { cwd: root, encoding: "utf8" });
const clean = () => { const s = git("status", "--porcelain", "--", "src").stdout.trim(); if (s) throw Error("tree not clean: " + s); };
const edit = (file, old, neu) => { const t = readFileSync(join(root, file), "utf8"); if (t.split(old).length !== 2) throw Error("pattern not found once in " + file + ": " + old.slice(0, 70)); writeFileSync(join(root, file), t.replace(old, neu)); };
const C = "src/studio/assistant/conversation.ts", H = "src/studio/assistant/chatHistory.ts", U = "src/studio/assistant/useAssistantChat.ts";
const GUARD = "src/studio/assistant/replayGuard.test.ts", TAKEOFF = "src/studio/assistant/takeoffTools.test.ts", CONV = "src/studio/assistant/conversation.test.ts";
const breaks = [
  { kind: "browser", tag: "draw-only", what: "the content guard covers drawing only (the code before this row)", file: C,
    old: "  trace_takeoff_run: { state: 'project',", neu: "  never_trace: { state: 'project',", also: [[C, "  import_price_book: { state: 'library',", "  never_import: { state: 'library',"], [C, "  capture_project_backup: { state: 'project',", "  never_backup: { state: 'project',"]] },
  { kind: "browser", tag: "ledger-drawings-only", what: "the chat's ledger keeps drawings only, so a later message forgets the import", file: C,
    old: "  return { callIds, changes: changes.slice(-LEDGER_LIMITS.changes) };", neu: "  return { callIds, changes: changes.filter(change => change.tool === DRAW_TOOL).slice(-LEDGER_LIMITS.changes) };" },
  { kind: "unit", what: "a price import is not guarded", file: C, old: "  import_price_book: { state: 'library',", neu: "  never_import: { state: 'library',", test: GUARD },
  { kind: "unit", what: "a backup is not guarded", file: C, old: "  capture_project_backup: { state: 'project',", neu: "  never_backup: { state: 'project',", test: GUARD },
  { kind: "unit", what: "a trace is not guarded (the real trace tool)", file: C, old: "  trace_takeoff_run: { state: 'project',", neu: "  never_trace: { state: 'project',", test: TAKEOFF },
  { kind: "unit", what: "an import's library revision is part of its fingerprint", file: C, old: "ignore: ['expectedJobId', 'expectedLibraryRevision']", neu: "ignore: ['expectedJobId']", test: GUARD },
  { kind: "unit", what: "a trace is compared with the design revision instead of the project's", file: C, old: "  trace_takeoff_run: { state: 'project',", neu: "  trace_takeoff_run: { state: 'design',", test: TAKEOFF },
  { kind: "unit", what: "the ledger keeps drawings only", file: C, old: "  return { callIds, changes: changes.slice(-LEDGER_LIMITS.changes) };", neu: "  return { callIds, changes: changes.filter(change => change.tool === DRAW_TOOL).slice(-LEDGER_LIMITS.changes) };", test: GUARD },
  { kind: "unit", what: "a ledger saved by the 2026-10-27 code is not read", file: C, old: "[...(ledger?.draws ?? []).map(fromLegacy), ", neu: "[", test: GUARD },
  { kind: "unit", what: "the saved chat refuses the new ledger form", file: H, old: "  changes: z.array(", neu: "  never: z.array(", test: GUARD },
  { kind: "unit", what: "the drawing guard still works (its own 2026-10-27 tests): drawing not guarded", file: C, old: "  draw_architect_elements: { state: 'design',", neu: "  never_draw: { state: 'design',", test: CONV },
];
const unitOnly = process.argv.includes("--unit-only");
const results = [];
clean();
for (const b of breaks) {
  if (unitOnly && b.kind === "browser") continue;
  clean();
  const files = [b.file, ...(b.also ?? []).map(([f]) => f)];
  try {
    edit(b.file, b.old, b.neu);
    for (const [f, o, n] of b.also ?? []) edit(f, o, n);
    const r = b.kind === "unit"
      ? spawnSync(process.execPath, ["--experimental-strip-types", "--test", b.test], { cwd: root, encoding: "utf8" })
      : spawnSync(process.execPath, [journey, "--expect-red", "--tag=" + b.tag], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26, timeout: 1800000 });
    const out = (r.stdout ?? "") + (r.stderr ?? "");
    const red = b.kind === "unit" ? r.status !== 0 : r.status === 0;
    const said = b.kind === "unit" ? (out.match(/^\u2716 (?!failing tests)(.+?) \(\d/m)?.[1] ?? out.split("\n").find((l) => /Error/.test(l)) ?? "") : out.trim().split("\n").at(-1).slice(0, 500);
    results.push({ kind: b.kind, tag: b.tag ?? null, file: b.file, what: b.what, test: b.test ?? null, red, said });
    console.log((red ? "RED " : "NOT RED ") + b.kind + " " + (b.tag ?? "") + " " + b.what + " -> " + said.slice(0, 300));
  } finally { for (const f of new Set(files)) git("checkout", "--", f); }
  clean();
}
writeFileSync(join(here, unitOnly ? "breaks-unit.json" : "breaks.json"), JSON.stringify({ tip: git("rev-parse", "HEAD").stdout.trim(), results, summary: { breaks: results.length, red: results.filter((r) => r.red).length } }, null, 2) + "\n");
console.log(JSON.stringify({ breaks: results.length, red: results.filter((r) => r.red).length, notRed: results.filter((r) => !r.red).map((r) => r.what) }));
