// H0, "break the fix on purpose and watch the new test go red" for the follow-ups of the C-08 naming (2026-11-08): every name a Transform card gives an object goes through placedLabel. Puts ONE deliberate break at a time
// into transforms.ts (some are two edits of the same file), runs the four suites that assert these sentences (transforms.test.ts, transformsToLevel.test.ts, transformsRich.test.ts, transformCarriedRoofs.test.ts), records which
// tests failed, and puts the file back byte for byte (the SHA-256 is compared with the one taken before). A break that no test notices is reported and fails the run.
//
//   node expect-red.mjs            writes red-mutations.json and red-mutations.txt next to this file
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const A = "src/studio/architect/";
const TRANSFORMS = A + "transforms.ts";
const SUITES = [A + "transforms.test.ts", A + "transformsToLevel.test.ts", A + "transformsRich.test.ts", A + "transformCarriedRoofs.test.ts"];
// "Named by its kind only again": the label with everything from its first " at ", " from " or " of " cut off ("Reference circle at 2000, 4000, radius 500" -> "Reference circle").
const KIND = '.replace(/ (at|from|of) .*$/, "")';
const HOSTED = 'notes.push(`${placedLabel(p, id)} ${forCopy ? "is copied" : "moves"} with its wall, ${wallName(d.wallId)}';
const REFUSAL_D = 'notes.push(`${placedLabel(p, d.id)} follows';
const REFUSAL_E = 'follows ${placedLabel(p, stuck.id)}, which';
const LOOSE_D = 'notes.push(`${placedLabel(p, d.id)} is not attached to';
const LOOSE_E = 'is not attached to ${placedLabel(p, hit.id)} and stays';
const COPY_D = 'notes.add(`${placedLabel(p, d.id)} was copied as fixed points';
const GRID_COPY = 'notes.add(`${placedLabel(p, g.id)} stays square to the sheet, so it was not copied by a turn.';
const kind = (s, call) => s.replace(call, call + KIND);
const BREAKS = [
  // Each name goes back to the kind only, one at a time.
  { what: "the hosted dimension in 'moves with its wall' is named by its kind only again", edits: [{ from: HOSTED, to: kind(HOSTED, "placedLabel(p, id)") }] },
  { what: "the loose-dimension note names the dimension by its kind only again", edits: [{ from: LOOSE_D, to: kind(LOOSE_D, "placedLabel(p, d.id)") }] },
  { what: "the loose-dimension note names the element it was picked on by its kind only again", edits: [{ from: LOOSE_E, to: kind(LOOSE_E, "placedLabel(p, hit.id)") }] },
  { what: "the refusal names the element the dimension follows by its kind only again", edits: [{ from: REFUSAL_E, to: kind(REFUSAL_E, "placedLabel(p, stuck.id)") }] },
  { what: "the refusal names the dimension by its kind only again", edits: [{ from: REFUSAL_D, to: kind(REFUSAL_D, "placedLabel(p, d.id)") }] },
  { what: "the copy note names the dimension by its kind only again", edits: [{ from: COPY_D, to: kind(COPY_D, "placedLabel(p, d.id)") }] },
  // A name is about the wrong object.
  { what: "the loose-dimension note names the element where the dimension should be", edits: [{ from: LOOSE_D, to: LOOSE_D.replace("placedLabel(p, d.id)", "placedLabel(p, hit.id)") }] },
  { what: "the loose-dimension note names the first free dimension of the design whichever one it is about", edits: [{ from: LOOSE_D, to: LOOSE_D.replace("placedLabel(p, d.id)", "placedLabel(p, p.freeDimensions![0]!.id)") }] },
  { what: "the refusal names the dimension where the element it follows should be", edits: [{ from: REFUSAL_E, to: REFUSAL_E.replace("placedLabel(p, stuck.id)", "placedLabel(p, d.id)") }] },
  { what: "the hosted-dimension note names the first hosted dimension of the design whichever one it is about", edits: [{ from: HOSTED, to: HOSTED.replace("placedLabel(p, id)", "placedLabel(p, p.dimensions[0]!.id)") }] },
  // The words around the names.
  { what: "the loose-dimension note loses its last words", edits: [{ from: "is not attached to ${placedLabel(p, hit.id)} and stays where it is.`", to: "is not attached to ${placedLabel(p, hit.id)}.`" }] },
  // The convention: a plain entityLabel call (and its import) comes back into the file in a sentence whose object has a name of its own, so every behaviour test still passes.
  { what: "a card sentence names a grid line with the kind-only function again (output unchanged: only the convention guard can notice)", edits: [
    { from: 'import { SECTION_ID, kindIndex } from "./selection.ts";', to: 'import { SECTION_ID, entityLabel, kindIndex } from "./selection.ts";' },
    { from: GRID_COPY, to: GRID_COPY.replace("placedLabel(p, g.id)", "entityLabel(p, g.id)") },
  ] },
];

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const cross = "not ok", info = "info";
const failedRe = new RegExp("^" + cross + " (.+?) \\(\\d[\\d.]*ms\\)$", "gm");
const path = join(repoRoot, TRANSFORMS), bytes = readFileSync(path), before = sha(bytes), original = bytes.toString("utf8");
const results = [];
let uncaught = 0;
for (const b of BREAKS) {
  let text = original;
  for (const e of b.edits) {
    const count = text.split(e.from).length - 1;
    if (count !== 1) throw new Error(`${b.what}: an edit must match exactly once in ${TRANSFORMS}, found ${count}: ${e.from.slice(0, 80)}`);
    text = text.replace(e.from, () => e.to);
  }
  try {
    writeFileSync(path, text);
    const run = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--test", ...SUITES], { cwd: repoRoot, encoding: "utf8", timeout: 240000 });
    // node prints the check mark and the cross as non-ASCII symbols: they are turned into words here so that the output of this runner stays ASCII.
    const output = ((run.stdout ?? "") + (run.stderr ?? "")).split(String.fromCharCode(0x2716)).join("not ok").split(String.fromCharCode(0x2714)).join("ok").split(String.fromCharCode(0x2139)).join("info");
    const failed = [...output.matchAll(failedRe)].map((m) => m[1]).filter((name, i, all) => all.indexOf(name) === i);
    const tests = Number(new RegExp("^" + info + " tests (\\d+)", "m").exec(output)?.[1] ?? NaN), failures = Number(new RegExp("^" + info + " fail (\\d+)", "m").exec(output)?.[1] ?? NaN);
    results.push({ what: b.what, exit: run.status, tests, failures, failed });
    if (run.status === 0 || !failed.length) uncaught++;
    console.log(`${run.status !== 0 && failed.length ? "RED  " : "GREEN (not caught!) "}${b.what}: ${failures}/${tests} tests failed`);
    for (const name of failed) console.log(`       - ${name.slice(0, 150)}`);
  } finally {
    writeFileSync(path, bytes);
    if (sha(readFileSync(path)) !== before) throw new Error(`${TRANSFORMS} was not restored byte for byte`);
  }
}
const summary = results.map((r) => `${r.failures > 0 ? "RED   " : "GREEN "}${r.what}: ${r.failures}/${r.tests} failed\n${r.failed.map((n) => "       - " + n.slice(0, 150)).join("\n")}`).join("\n") + "\n" + (uncaught ? `${uncaught} break(s) NOT caught` : `all ${BREAKS.length} breaks were caught; ${TRANSFORMS} restored byte for byte`) + "\n";
writeFileSync(join(import.meta.dirname, "red-mutations.json"), JSON.stringify({ suites: SUITES, mutations: results, uncaught }, null, 2) + "\n");
writeFileSync(join(import.meta.dirname, "red-mutations.txt"), summary);
console.log(uncaught ? `${uncaught} break(s) NOT caught` : `all ${BREAKS.length} breaks were caught; ${TRANSFORMS} restored byte for byte`);
process.exitCode = uncaught ? 1 : 0;
