// H0, "break the fix on purpose and watch the new test go red" for the C-08 naming of a free dimension in two sentences of transforms.ts (the refusal "<name> follows <wall>, which is not selected ..." and the copy
// note "<name> was copied as fixed points ..."): puts ONE deliberate break at a time into transforms.ts, runs the three suites that assert those sentences or the words around them (transforms.test.ts,
// transformsToLevel.test.ts, transformsRich.test.ts), records which tests failed, and puts the file back byte for byte (the SHA-256 of the file is compared with the one taken before). A break that no test
// notices is reported and fails the run.
//
//   node expect-red.mjs            writes red-mutations.json and red-mutations.txt next to this file
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const A = "src/studio/architect/";
const TRANSFORMS = A + "transforms.ts";
const SUITES = [A + "transforms.test.ts", A + "transformsToLevel.test.ts", A + "transformsRich.test.ts"];
const SORT = "notes.push(`${placedLabel(p, d.id)} follows ${entityLabel(p, stuck.id)}, which is not selected, so it stays where it is. Select that too, or stop the dimension following it.`);";
const COPY = "notes.add(`${placedLabel(p, d.id)} was copied as fixed points, because the element it follows was not copied.`);";
const BREAKS = [
  // The two calls go back to naming the dimension by its kind, one at a time.
  { from: SORT, to: SORT.replace("placedLabel(p, d.id)", "entityLabel(p, d.id)"), what: "the refusal (sort) names a free dimension by its kind only again" },
  { from: COPY, to: COPY.replace("placedLabel(p, d.id)", "entityLabel(p, d.id)"), what: "the copy note names a free dimension by its kind only again" },
  // The call names the wrong object.
  { from: SORT, to: SORT.replace("placedLabel(p, d.id)", "placedLabel(p, stuck.id)"), what: "the refusal names the wall it follows instead of the dimension" },
  { from: COPY, to: COPY.replace("placedLabel(p, d.id)", "placedLabel(p, ref.id)"), what: "the copy note names the element it followed instead of the dimension" },
  { from: SORT, to: SORT.replace("placedLabel(p, d.id)", "placedLabel(p, p.freeDimensions![0]!.id)"), what: "the refusal names the first free dimension of the design whichever one it is about" },
  { from: COPY, to: COPY.replace("placedLabel(p, d.id)", "placedLabel(p, p.freeDimensions![0]!.id)"), what: "the copy note names the first free dimension of the design whichever one it is about" },
  // The words around the name.
  { from: SORT, to: SORT.replace(" Select that too, or stop the dimension following it.", ""), what: "the refusal loses its advice (select the wall too, or stop the following)" },
  { from: COPY, to: COPY.replace(", because the element it follows was not copied", ""), what: "the copy note loses its reason" },
];

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const cross = String.fromCharCode(0x2716), info = String.fromCharCode(0x2139);
const failedRe = new RegExp("^" + cross + " (.+?) \\(\\d[\\d.]*ms\\)$", "gm");
const path = join(repoRoot, TRANSFORMS), bytes = readFileSync(path), before = sha(bytes), original = bytes.toString("utf8");
const results = [];
let uncaught = 0;
for (const b of BREAKS) {
  let text = original;
  const count = text.split(b.from).length - 1;
  if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in ${TRANSFORMS}, found ${count}`);
  text = text.replace(b.from, () => b.to);
  try {
    writeFileSync(path, text);
    const run = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--test", ...SUITES], { cwd: repoRoot, encoding: "utf8", timeout: 240000 });
    const output = (run.stdout ?? "") + (run.stderr ?? "");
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
writeFileSync(join(import.meta.dirname, "red-mutations.json"), JSON.stringify({ suites: SUITES, mutations: results, uncaught }, null, 2) + "\n");
writeFileSync(join(import.meta.dirname, "red-mutations.txt"), results.map((r) => `${r.failures > 0 ? "RED   " : "GREEN "}${r.what}: ${r.failures}/${r.tests} failed\n${r.failed.map((n) => "       - " + n.slice(0, 150)).join("\n")}`).join("\n") + "\n" + (uncaught ? `${uncaught} break(s) NOT caught` : `all ${BREAKS.length} breaks were caught; transforms.ts restored byte for byte`) + "\n");
console.log(uncaught ? `${uncaught} break(s) NOT caught` : `all ${BREAKS.length} breaks were caught; ${TRANSFORMS} restored byte for byte`);
process.exitCode = uncaught ? 1 : 0;
