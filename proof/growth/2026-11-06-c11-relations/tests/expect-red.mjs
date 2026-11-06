// H0, "break the fix on purpose and watch the new test go red" for wall relations: puts ONE deliberate break at a time into the source (two where the same rule is refused in two places with the same sentence), runs the wall
// relations suite (wallRelations.test.ts), records which tests failed, and puts the files back byte for byte (the SHA-256 of each restored file is compared with the one taken before). A break that no test notices is reported and
// fails the run. Breaks that change no behaviour are named in the README, not run.
//
//   node expect-red.mjs            writes red-mutations.json and red-mutations.txt next to this file
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const A = "src/studio/architect/";
const SCHEMA = A + "parameterSchema.ts", OPS = A + "parameters.ts";
const SUITES = [A + "wallRelations.test.ts"];
const BREAKS = [
  // Where a related wall has to be.
  { file: SCHEMA, from: "const at = c.baseEnd === \"a\" ? base.a : base.b;", to: "const at = c.baseEnd === \"a\" ? base.b : base.a;", what: "joined: the base wall's start and end are swapped" },
  { file: SCHEMA, from: "const a: Point = c.end === \"a\" ? [at[0], at[1]] : [w.a[0], w.a[1]]", to: "const a: Point = c.end === \"b\" ? [at[0], at[1]] : [w.a[0], w.a[1]]", what: "joined: the wall's start does not go to the base wall's end" },
  { file: SCHEMA, from: "b: Point = c.end === \"a\" ? [w.b[0], w.b[1]] : [at[0], at[1]];", to: "b: Point = c.end === \"a\" ? [at[0], at[1]] : [at[0], at[1]];", what: "joined: the wall's other end is not kept" },
  { file: SCHEMA, from: "if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 1) throw Error(`${w.name} would be shorter than 1 mm once its", to: "if (false) throw Error(`${w.name} would be shorter than 1 mm once its", what: "joined: a wall that would be shorter than 1 mm is not refused in a sentence" },
  { file: SCHEMA, from: "if (wl < 1) throw Error(`${w.name} cannot be kept ${relationPhrase(c, base.name)}: ${w.name} is shorter", to: "if (false) throw Error(`${w.name} cannot be kept ${relationPhrase(c, base.name)}: ${w.name} is shorter", what: "same length: a wall too short to have a direction is not refused in a sentence" },
  { file: SCHEMA, from: "b: [w.a[0] + (wx / wl) * bl, w.a[1] + (wy / wl) * bl], by: c };", to: "b: [w.a[0] + (bx / bl) * bl, w.a[1] + (by / bl) * bl], by: c };", what: "same length: the wall takes the base wall's direction too" },
  { file: SCHEMA, from: "b: [w.a[0] + (wx / wl) * bl, w.a[1] + (wy / wl) * bl], by: c };", to: "b: [w.a[0] + (wx / wl) * wl, w.a[1] + (wy / wl) * wl], by: c };", what: "same length: the wall keeps its own length" },
  { file: SCHEMA, from: "if (bl < 1) throw Error(`${w.name} cannot be kept ${relationPhrase(c, base.name)}: ${base.name} is shorter", to: "if (false) throw Error(`${w.name} cannot be kept ${relationPhrase(c, base.name)}: ${base.name} is shorter", what: "parallel and perpendicular: a base wall too short to have a direction is not refused in a sentence" },
  { file: SCHEMA, from: "const s = c.sense ?? 1, ux", to: "const s = 1, ux", what: "parallel and perpendicular: the stored sense is ignored" },
  { file: SCHEMA, from: "ux = c.relation === \"parallel\" ? (s * bx) / bl : (s * by) / bl", to: "ux = (s * bx) / bl", what: "perpendicular: the wall runs along the base wall" },
  { file: SCHEMA, from: ": (s * -bx) / bl;", to: ": (s * bx) / bl;", what: "perpendicular: the wall runs to the wrong side" },
  { file: SCHEMA, from: "const dot = relation === \"parallel\" ? wx * bx + wy * by : wx * by + wy * -bx;", to: "const dot = wx * bx + wy * by;", what: "the sense of a perpendicular wall is worked out as for a parallel one" },
  { file: SCHEMA, from: "return dot >= 0 ? 1 : -1;", to: "return 1;", what: "the sense is always the same way round" },
  // The order the walls are worked out in, and what is refused.
  { file: SCHEMA, from: "const waitsFor = (c: Constraint, baseId: string) => !out.has(baseId) &&", to: "const waitsFor = (c: Constraint, baseId: string) => false &&", what: "a wall does not wait for a base wall that another constraint still has to place" },
  { file: SCHEMA, from: "out.set(c.wallId, relatedWall(c, w, { a: from.a, b: from.b, name: baseWall.name }));", to: "out.set(c.wallId, relatedWall(c, w, { a: baseWall.a, b: baseWall.b, name: baseWall.name }));", what: "a related wall is worked out from where its base wall is stored, not from where its own constraint puts it" },
  { file: SCHEMA, from: "if (was && (!near(was.a, w.a) || !near(was.b, w.b))) throw Error(drivenSentence(w.name, d.by, draft));", to: "if (false) throw Error(drivenSentence(w.name, d.by, draft));", what: "an edit of what a constraint fixes is not refused" },
  { file: SCHEMA, from: "Turn ${base}, or remove the relation to edit ${wallName} freely.", to: "Move ${base}, or remove the relation to edit ${wallName} freely.", what: "the refusal of a turned parallel or perpendicular wall tells the person to move the base wall" },
  { file: SCHEMA, from: "that end cannot be moved directly. Move the ${endWord(by.baseEnd)} of ${base}", to: "that end cannot be moved directly. Move ${base}", what: "the refusal of a joined end does not say which end of the base wall to move" },
  { file: SCHEMA, from: "its length cannot be changed directly. Change ${base}, or remove the relation", to: "its direction cannot be changed directly. Change ${base}, or remove the relation", what: "the refusal of a same-length wall says direction" },
  { file: SCHEMA, from: "`the same length as ${baseName}`", to: "`as long as ${baseName}`", what: "a same-length relation is described in other words" },
  // What a stored design may hold.
  { file: SCHEMA, from: "if (c.baseWallId === c.wallId) throw Error(\"A wall cannot be related to itself.\");", to: "if (false) throw Error(\"A wall cannot be related to itself.\");", what: "a stored relation of a wall to itself is accepted" },
  { file: SCHEMA, from: "if (!baseWall) throw Error(\"A constraint refers to a wall that is not in the design.\");", to: "if (!baseWall) throw Error(\"A relation has no base wall.\");", what: "a stored relation to a wall that is not there says something else" },
  { file: SCHEMA, from: "if (baseWall.levelId !== c.levelId) throw Error(", to: "if (false) throw Error(", what: "a stored relation between walls of two levels is accepted" },
  { file: SCHEMA, from: "|| (!joined && (c.end !== undefined || c.baseEnd !== undefined))) throw Error(", to: "|| false) throw Error(", what: "a stored relation that is not joined but names an end is accepted" },
  { file: SCHEMA, from: "if (sensed !== (c.sense !== undefined) ||", to: "if (", what: "a stored parallel or perpendicular relation without its sense is accepted" },
  { file: SCHEMA, from: "c.kind === \"offsetWall\" || c.kind === \"wallRelation\" ? gone.has(c.wallId) || gone.has(c.baseWallId)", to: "c.kind === \"offsetWall\" || c.kind === \"wallRelation\" ? gone.has(c.wallId)", what: "deleting the base wall leaves the relation behind" },
  { file: SCHEMA, from: "c.kind === \"offsetWall\" || c.kind === \"wallRelation\" ? gone.has(c.wallId) || gone.has(c.baseWallId)", to: "c.kind === \"offsetWall\" || c.kind === \"wallRelation\" ? gone.has(c.baseWallId)", what: "deleting the related wall leaves the relation behind" },
  // Making a relation.
  { file: OPS, from: "if (dependsOn(p, base.id, w.id)) throw Error(", to: "if (false) throw Error(", what: "a relation that would make two walls depend on each other is not noticed" },
  { file: OPS, from: "if ((c.kind !== \"offsetWall\" && c.kind !== \"wallRelation\") || c.wallId !== wallId) continue;", to: "if (c.kind !== \"offsetWall\" || c.wallId !== wallId) continue;", what: "a circle through relations is not noticed (only through offsets)" },
  { file: OPS, from: "if (c.baseWallId === targetId || dependsOn(p, c.baseWallId, targetId, seen)) return true;", to: "if (c.baseWallId === targetId) return true;", what: "a circle through a chain of three walls is not noticed" },
  { file: OPS, from: "if (w.levelId !== base.levelId) throw Error(", to: "if (false) throw Error(", what: "a wall can be related to a wall on another level" },
  { file: OPS, from: "if (driver) throw Error(`${w.name} is already driven by ${describeConstraint(driver, p)}: remove that constraint first.`);", to: "if (false) throw Error(`${w.name} is already driven by ${describeConstraint(driver, p)}: remove that constraint first.`);", what: "a wall that is already driven is given a second constraint" },
  { file: OPS, from: "if (w.id === base.id) throw Error(\"A wall cannot be related to itself.\");", to: "", what: "a wall can be related to itself (the same sentence is refused in two places, so both are taken out)", also: { file: SCHEMA, from: "if (c.baseWallId === c.wallId) throw Error(\"A wall cannot be related to itself.\");", to: "" } },
  { file: OPS, from: "if (input.relation === \"joined\" && (!input.end || !input.baseEnd)) throw Error(", to: "if (false) throw Error(", what: "a joined relation can be made without saying which ends" },
  { file: OPS, from: "...(sensed ? { sense: relationSense(input.relation as \"parallel\" | \"perpendicular\", w, base) } : {}),", to: "...(sensed ? { sense: 1 as const } : {}),", what: "a relation always records that the wall runs the same way, or to the left" },
  { file: OPS, from: "  refuseDisplacedOpenings(q, `Keeping ${w.name} ${relationPhrase(q.constraints[q.constraints.length - 1] as Extract<Constraint, { kind: \"wallRelation\" }>, base.name)}`);\n", to: "", what: "a relation that would put a door outside its wall is made" },
  { file: OPS, from: "`a wall relation: ${wallName(p, c.wallId)} ${relationPhrase(c, wallName(p, c.baseWallId))}`", to: "`a relation: ${wallName(p, c.wallId)} ${relationPhrase(c, wallName(p, c.baseWallId))}`", what: "a relation is described without the words a wall relation" },
];

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const results = [];
let uncaught = 0;
for (const b of BREAKS) {
  // A break is one edit, or two (`also`) where the same rule is refused in two places with the same sentence.
  const edits = [b, ...(b.also ? [b.also] : [])];
  const files = [...new Set(edits.map((e) => e.file))].map((file) => { const path = join(repoRoot, file), bytes = readFileSync(path); return { file, path, bytes, before: sha(bytes), text: bytes.toString("utf8") }; });
  for (const e of edits) {
    const f = files.find((x) => x.file === e.file), count = f.text.split(e.from).length - 1;
    if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${e.file}, found ${count}`);
    f.text = f.text.replace(e.from, () => e.to);
  }
  try {
    for (const f of files) writeFileSync(f.path, f.text);
    const run = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--test", ...SUITES], { cwd: repoRoot, encoding: "utf8", timeout: 240000 });
    const output = (run.stdout ?? "") + (run.stderr ?? "");
    const failed = [...output.matchAll(/^\u2716 (.+?) \(\d[\d.]*ms\)$/gm)].map((m) => m[1]).filter((name, i, all) => all.indexOf(name) === i);
    const tests = Number(/^\u2139 tests (\d+)/m.exec(output)?.[1] ?? NaN), failures = Number(/^\u2139 fail (\d+)/m.exec(output)?.[1] ?? NaN);
    results.push({ what: b.what, files: files.map((f) => f.file), exit: run.status, tests, failures, failed });
    if (run.status === 0 || !failed.length) uncaught++;
    console.log(`${run.status !== 0 && failed.length ? "RED  " : "GREEN (not caught!) "}${b.what}: ${failures}/${tests} tests failed`);
    for (const name of failed) console.log(`       - ${name.slice(0, 150)}`);
  } finally {
    for (const f of files) {
      writeFileSync(f.path, f.bytes);
      if (sha(readFileSync(f.path)) !== f.before) throw new Error(`${f.file} was not restored byte for byte`);
    }
  }
}
writeFileSync(join(import.meta.dirname, "red-mutations.json"), JSON.stringify({ suites: SUITES, mutations: results, uncaught }, null, 2) + "\n");
writeFileSync(join(import.meta.dirname, "red-mutations.txt"), results.map((r) => `${r.failures > 0 ? "RED   " : "GREEN "}${r.what}: ${r.failures}/${r.tests} failed\n${r.failed.map((n) => "       - " + n.slice(0, 150)).join("\n")}`).join("\n") + "\n" + (uncaught ? `${uncaught} break(s) NOT caught` : `all ${BREAKS.length} breaks were caught; every file restored byte for byte`) + "\n");
console.log(uncaught ? `${uncaught} break(s) NOT caught` : `all ${BREAKS.length} breaks were caught; every file restored byte for byte`);
process.exitCode = uncaught ? 1 : 0;
