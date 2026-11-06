// H0, "break the fix on purpose and watch the new test go red": puts ONE deliberate break at a time into the source, runs src/studio/architect/parametersOutlines.test.ts, records which tests failed, and puts the file back
// byte for byte (the SHA-256 of the restored file is compared with the one taken before). A break that no test notices is reported and fails the run; an equivalent break (one that changes no behaviour) would be named and dropped.
//
//   node expect-red.mjs            writes red-mutations.json and red-mutations.txt next to this file
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const A = "src/studio/architect/";
const SCHEMA = A + "parameterSchema.ts", OPS = A + "parameters.ts";
const SUITE = A + "parametersOutlines.test.ts";
const BREAKS = [
  // The corners a room's slab and roof lie on.
  { file: SCHEMA, from: "const corners = rectangleCorners(c, width.value, depth.value);", to: "const corners = rectangleCorners(c, width.value, depth.value + 1000);", what: "a room's slab and roof are worked out 1000 mm deeper than the room" },
  { file: SCHEMA, from: "    if (c.roofId) out.set(c.roofId, { points: corners.map((pt) => [pt[0], pt[1]] as Point), by: c, what: \"roof\" });\n", to: "", what: "a room's roof does not follow it" },
  { file: SCHEMA, from: "return [[x, y], [x + width, y], [x + width, y + depth], [x, y + depth]];", to: "return [[x, y], [x, y + depth], [x + width, y + depth], [x + width, y]];", what: "the room's corners are taken in the other direction round" },
  // The rules between records.
  { file: SCHEMA, from: "      if (o.levelId !== c.levelId) throw Error(`${o.name} is not on the level of the room that drives it.`);\n", to: "", what: "a slab on another level than its room is accepted" },
  { file: SCHEMA, from: "      if (bound.has(outlineId)) throw Error(`${o.name} is driven by two rooms.`);\n", to: "", what: "one slab can belong to two rooms" },
  { file: SCHEMA, from: "      if (!o) throw Error(`A rectangle room refers to a ${what} that is not in the design.`);", to: "      if (!o) continue;", what: "a room naming a slab that is not in the design is not noticed by the rules" },
  { file: SCHEMA, from: "    if (!sameOutline(o.points, d.points)) throw Error(drivenOutlineSentence(o.name, d.what, d.by));\n  }\n}", to: "  }\n}", what: "a stored slab that is not on its room's corners is accepted" },
  // Settling a draft.
  { file: SCHEMA, from: "    if (c.slabId && !outlineOf(draft, c.slabId, \"slab\")) delete c.slabId;\n", to: "", what: "a room keeps naming a slab that was deleted" },
  { file: SCHEMA, from: "    if (was && !sameOutline(was.points, o.points)) throw Error(drivenOutlineSentence(o.name, d.what, d.by));\n", to: "", what: "an edited slab or roof outline is not refused" },
  { file: SCHEMA, from: "    o.points = d.points;\n", to: "", what: "a slab and a roof are not put on the corners when a parameter changes" },
  { file: SCHEMA, from: "    if (c.slabId && gone.has(c.slabId)) delete c.slabId;\n", to: "", what: "deleting a slab leaves its room naming it in the draft a delete makes" },
  // The operations.
  { file: OPS, from: "  if (kind === \"slab\" ? room.slabId : room.roofId) throw Error(`This room already has its ${outlineWord(kind)}: release it first to give the room another.`);\n", to: "", what: "a room can be given a second floor slab" },
  { file: OPS, from: "q.slabs.push({ ...base, thickness: 150, offset: 0, material: \"Concrete\" });", to: "q.slabs.push({ ...base, thickness: 300, offset: 0, material: \"Concrete\" });", what: "a room's slab is not the drawing tools' slab" },
  { file: OPS, from: "offset: level.height, eaves: 450,", to: "offset: 0, eaves: 450,", what: "a room's roof is not at the level's height" },
  { file: OPS, from: "edges: points.map(() => ({ pitch: 22.5, gable: false })) });\n    qroom.roofId = id;", to: "edges: points.map(() => ({ pitch: 30, gable: false })) });\n    qroom.roofId = id;", what: "a room's roof is not at the drawing tools' pitch" },
  { file: OPS, from: "const base = { id, revision: 1, levelId: qroom.levelId, name: unusedBoundaryName(q, kind), points };", to: "const base = { id, revision: 1, levelId: qroom.levelId, name: kind === \"slab\" ? \"Slab 1\" : \"Roof 1\", points };", what: "a room's slab and roof are not named as the drawing tools name them" },
  { file: OPS, from: "  if (kind === \"slab\") delete qroom.slabId;\n  else delete qroom.roofId;", to: "  if (kind === \"slab\") delete qroom.roofId;\n  else delete qroom.slabId;", what: "releasing the slab lets go of the roof" },
  { file: OPS, from: "  if (!(kind === \"slab\" ? room.slabId : room.roofId)) throw Error(`This room has no ${outlineWord(kind)} to release.`);\n", to: "", what: "releasing what the room does not carry is not refused" },
  { file: OPS, from: "(c.slabId === outlineId || c.roofId === outlineId)", to: "(c.slabId === outlineId)", what: "a roof is not found as belonging to its room" },
  { file: OPS, from: "${carried(c) ? `, with its ${carried(c)}` : \"\"}", to: "", what: "the constraint list does not say a room carries a slab or a roof" },
];

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const results = [];
let uncaught = 0;
for (const b of BREAKS) {
  const path = join(repoRoot, b.file), bytes = readFileSync(path), before = sha(bytes), text = bytes.toString("utf8");
  const count = text.split(b.from).length - 1;
  if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${b.file}, found ${count}`);
  try {
    writeFileSync(path, text.replace(b.from, () => b.to));
    const run = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--test", SUITE], { cwd: repoRoot, encoding: "utf8", timeout: 240000 });
    const output = (run.stdout ?? "") + (run.stderr ?? "");
    const failed = [...output.matchAll(/^\u2716 (.+?) \(\d[\d.]*ms\)$/gm)].map((m) => m[1]).filter((name, i, all) => all.indexOf(name) === i);
    const tests = Number(/^\u2139 tests (\d+)/m.exec(output)?.[1] ?? NaN), failures = Number(/^\u2139 fail (\d+)/m.exec(output)?.[1] ?? NaN);
    results.push({ what: b.what, file: b.file, exit: run.status, tests, failures, failed });
    if (run.status === 0 || !failed.length) uncaught++;
    console.log(`${run.status !== 0 && failed.length ? "RED  " : "GREEN (not caught!) "}${b.what}: ${failures}/${tests} tests failed`);
    for (const name of failed) console.log(`       - ${name.slice(0, 150)}`);
  } finally {
    writeFileSync(path, bytes);
    if (sha(readFileSync(path)) !== before) throw new Error(`${b.file} was not restored byte for byte`);
  }
}
writeFileSync(join(import.meta.dirname, "red-mutations.json"), JSON.stringify({ suite: SUITE, mutations: results, uncaught }, null, 2) + "\n");
console.log(uncaught ? `${uncaught} break(s) NOT caught` : `all ${BREAKS.length} breaks were caught; every file restored byte for byte`);
process.exitCode = uncaught ? 1 : 0;
