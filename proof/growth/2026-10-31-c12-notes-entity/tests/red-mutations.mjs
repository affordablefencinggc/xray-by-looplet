// C-12 (a) placed notes: deliberate breaks of the note schema, its geometry and typed entry, how the plan draws it, how the selection, transforms, layers and delete know it, run against the two note suites; each must go red.
// Usage: node proof/growth/2026-10-31-c12-notes-entity/tests/red-mutations.mjs [out.json]   (--check only verifies that every mutation applies exactly once)
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const NL = String.fromCharCode(10);
const A = "src/studio/architect/";
const SCHEMA = A + "noteSchema.ts", NOTES = A + "notes.ts", DRAW = A + "drawing.ts", SEL = A + "selection.ts", TR = A + "transforms.ts", LAY = A + "drawingLayers.ts", BATCH = A + "batchEdit.ts", MODEL = A + "model.ts", FEED = A + "editingFeedback.ts", HEAD = A + "inspectorHeading.ts";
const suites = ["notes", "notesIntegration"].map((n) => A + n + ".test.ts");
function applyBreak(m, text) {
  const count = text.split(m.from).length - 1;
  if (count !== 1) throw new Error(`${m.name}: expected exactly 1 match in ${m.file}, found ${count}`);
  return text.replace(m.from, () => m.to);
}
const mutations = [
  // the schema
  { name: "a note with blank text is accepted", file: SCHEMA, from: '.refine((t) => t.trim().length > 0, "A note needs some text.")', to: '.refine(() => true, "A note needs some text.")' },
  { name: "control characters are accepted in a note", file: SCHEMA, from: "!/[\\u0000-\\u0009\\u000b-\\u001f\\u007f]/.test(t)", to: "true" },
  { name: "a note can have any number of lines", file: SCHEMA, from: "t.split(\"\\n\").length <= NOTE_MAX_LINES", to: "t.split(\"\\n\").length <= 1000" },
  { name: "a note can hold any number of characters", file: SCHEMA, from: ".max(NOTE_MAX_CHARACTERS, ", to: ".max(100000, " },
  { name: "a letter height below the minimum is accepted", file: SCHEMA, from: ".min(NOTE_MIN_HEIGHT_MM)", to: ".min(0.001)" },
  { name: "a letter height above the maximum is accepted", file: SCHEMA, from: ".max(NOTE_MAX_HEIGHT_MM)", to: ".max(1000)" },
  { name: "a leader of any length is accepted", file: SCHEMA, from: ">= NOTE_MIN_LEADER_MM", to: ">= 0" },
  { name: "a note accepts fields it does not know", file: SCHEMA, from: ".strict()", to: ".passthrough()" },
  // the geometry and typed entry
  { name: "the letter size ignores the height given", file: NOTES, from: "noteHeightMm(note) * NOTE_REFERENCE_SCALE", to: "NOTE_DEFAULT_HEIGHT_MM * NOTE_REFERENCE_SCALE" },
  { name: "the lines of a note stack upward", file: NOTES, from: "note.point[1] + i * size * NOTE_LINE_SPACING", to: "note.point[1] - i * size * NOTE_LINE_SPACING" },
  { name: "both arrowhead wings lie on the same side", file: NOTES, from: "wings: [wing(turn), wing(-turn)]", to: "wings: [wing(turn), wing(turn)]" },
  { name: "the arrowhead is a tenth of the length", file: NOTES, from: "NOTE_ARROW_LENGTH = 0.9", to: "NOTE_ARROW_LENGTH = 0.1" },
  { name: "a typed point may have any number of parts", file: NOTES, from: "parts.length !== 2 || ", to: "" },
  { name: "a typed point beyond a million millimetres is accepted", file: NOTES, from: "if (point.some((v) => Math.abs(v) > 1e6)) throw", to: "if (false) throw" },
  { name: "a typed height outside the range is accepted", file: NOTES, from: " || value < NOTE_MIN_HEIGHT_MM || value > NOTE_MAX_HEIGHT_MM", to: "" },
  { name: "the text of an added note keeps the blank space at its ends", file: NOTES, from: "text: input.text.trim(), ...(input.heightMm", to: "text: input.text, ...(input.heightMm" },
  { name: "an added note forgets its height", file: NOTES, from: "...(input.heightMm !== undefined ? { heightMm: input.heightMm } : {})", to: "...({})" },
  { name: "changing a note with null keeps its leader", file: NOTES, from: "if (change.leaderTo === null) delete out.leaderTo; else", to: "if (false) delete out.leaderTo; else" },
  { name: "changing a note that is not in the design is not refused", file: NOTES, from: 'throw Error("That note is not in the design.");', to: "return project;" },
  { name: "a note's title is not cut", file: NOTES, from: "first.length > limit ?", to: "false ?" },
  // the drawing
  { name: "the arrowhead is not drawn", file: DRAW, from: 'for (const wing of leader.wings) line("dimension", leader.to, wing, note.id, 7);', to: "" },
  { name: "a note is drawn on every level", file: DRAW, from: "for (const note of (p.placedNotes ?? []).filter((e) => e.levelId === levelId)) {", to: "for (const note of (p.placedNotes ?? [])) {" },
  { name: "the paper height is not carried on the mark", file: DRAW, from: "paperMm: noteHeightMm(note), id: note.id", to: "id: note.id" },
  { name: "a note's text is drawn in the role of a drawn line", file: DRAW, from: 'paperMm: noteHeightMm(note), id: note.id, fill: "#26343d", role: "text" }', to: 'paperMm: noteHeightMm(note), id: note.id, fill: "#26343d", role: "drawn" }' },
  { name: "the view ignores notes", file: DRAW, from: "    ...(p.placedNotes ?? []).flatMap((e) => (e.leaderTo ? [e.point, e.leaderTo] : [e.point]))," + NL, to: "" },
  // the selection
  { name: "a note is named only Note", file: SEL, from: 'return "Note " + noteTitle(placed);', to: 'return "Note";' },
  { name: "the selection does not know the notes list", file: SEL, from: '  { key: "placedNotes", kind: "note" },' + NL, to: "" },
  { name: "a note is called an annotation", file: SEL, from: 'note: ["note", "notes"],', to: 'note: ["annotation", "annotations"],' },
  // the transforms
  { name: "a move leaves a leader's end behind", file: TR, from: "e.point = at(e.point); if (e.leaderTo) e.leaderTo = at(e.leaderTo); }", to: "e.point = at(e.point); }" },
  { name: "a move does not take the notes", file: TR, from: "for (const e of q.placedNotes ?? []) if (take(e.id)) {", to: "for (const e of q.placedNotes ?? []) if (false) {" },
  { name: "a copy does not copy the notes", file: TR, from: "(q.placedNotes ??= []).push(copy);", to: "void copy;" },
  { name: "a copy leaves the leader's end where it was", file: TR, from: "if (e.leaderTo) copy.leaderTo = at(e.leaderTo);", to: "" },
  { name: "a note's level is not counted when copying to a level", file: TR, from: "p.freeDimensions ?? [], p.placedNotes ?? []] as { id: string; levelId: string }[][])", to: "p.freeDimensions ?? []] as { id: string; levelId: string }[][])" },
  { name: "the centre of a selection ignores notes", file: TR, from: "  for (const e of p.placedNotes ?? []) if (chosen.has(e.id)) points.push(e.point, ...(e.leaderTo ? [e.leaderTo] : []));" + NL, to: "" },
  // the layers, delete and the words
  { name: "a note cannot be put on a layer", file: LAY, from: '"roomTags", "freeDimensions", "placedNotes"] as const;', to: '"roomTags", "freeDimensions"] as const;' },
  { name: "a note on a hidden layer is still picked", file: LAY, from: "...(p.placedNotes ? { placedNotes: keep(p.placedNotes) } : {}),", to: "" },
  { name: "a locked-layer refusal calls a note an annotation", file: LAY, from: 'placedNotes: "Note" }', to: 'placedNotes: "Annotation" }' },
  { name: "deleting a selection leaves its notes", file: BATCH, from: "if (q.placedNotes) q.placedNotes = q.placedNotes.filter((e) => !gone.has(e.id));", to: "" },
  { name: "two objects may share a note's id", file: MODEL, from: "    p.placedNotes ?? []," + NL + "    p.polylines ?? []," , to: "    p.polylines ?? []," },
  { name: "removing an entity leaves a note of that id", file: MODEL, from: "if (q.placedNotes) q.placedNotes = q.placedNotes.filter((e) => e.id !== id);", to: "" },
  { name: "a changed note keeps its revision number", file: MODEL, from: '"constraints", "placedNotes"] as const)', to: '"constraints"] as const)' },
  { name: "the change wording does not count notes", file: FEED, from: '  { key: "placedNotes", singular: "note", plural: "notes" },' + NL, to: "" },
  { name: "the inspector heading of a note is not Note", file: HEAD, from: '  if ((p.placedNotes ?? []).some((e) => e.id === id)) return "Note";' + NL, to: "" },
];

if (process.argv.includes("--check")) {
  for (const m of mutations) { try { applyBreak(m, fs.readFileSync(path.join(root, m.file), "utf8")); console.log(`ok    ${m.name}`); } catch (error) { console.log(`FAIL  ${error.message}`); process.exitCode = 1; } }
  process.exit();
}
function runSuites() {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-reporter=tap", ...suites], { cwd: root, encoding: "utf8", maxBuffer: 256 * 1024 * 1024 });
  const out = `${r.stdout}\n${r.stderr}`;
  const failed = [...new Set([...out.matchAll(/^\s*not ok \d+ - (.+)$/gm)].map((m) => m[1]))];
  return { pass: Number((out.match(/^# pass (\d+)/m) ?? [])[1] ?? NaN), fail: Number((out.match(/^# fail (\d+)/m) ?? [])[1] ?? NaN), failed };
}
const baseline = runSuites();
console.log(`baseline: pass ${baseline.pass}, fail ${baseline.fail}`);
if (baseline.fail !== 0) throw new Error("the suites must be green before the red runs");
const results = [];
let allRed = true;
for (const m of mutations) {
  const file = path.join(root, m.file), bytes = fs.readFileSync(file), text = bytes.toString("utf8");
  try {
    fs.writeFileSync(file, applyBreak(m, text));
    const run = runSuites();
    results.push({ mutation: m.name, file: m.file, ...run });
    console.log(`${run.failed.length > 0 ? "RED  " : "GREEN (not caught!) "}${m.name}: ${run.failed.length} tests failing`);
    for (const f of run.failed) console.log(`      - ${f.slice(0, 150)}`);
    if (!run.failed.length) allRed = false;
  } finally { fs.writeFileSync(file, bytes); }
}
const after = runSuites();
console.log(`restored: pass ${after.pass}, fail ${after.fail}`);
if (after.fail !== 0) throw new Error("the suites are not green after the files were put back");
if (process.argv[2]) fs.writeFileSync(path.join(root, process.argv[2]), JSON.stringify({ baseline, mutations: results, restored: after, allRed }, null, 2) + "\n");
console.log(allRed ? `all ${mutations.length} mutations were caught` : "SOME MUTATIONS WERE NOT CAUGHT");
process.exitCode = allRed ? 0 : 1;
