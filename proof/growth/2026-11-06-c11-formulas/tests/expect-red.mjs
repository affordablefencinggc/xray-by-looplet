// H0, "break the fix on purpose and watch the new test go red": puts ONE deliberate break at a time into the source, runs the two formula suites (formulaLanguage.test.ts and parametersFormulas.test.ts), records which tests failed, and
// puts the file back byte for byte (the SHA-256 of the restored file is compared with the one taken before). A break that no test notices is reported and fails the run. Breaks that change no behaviour are named in the README, not run.
//
//   node expect-red.mjs            writes red-mutations.json and red-mutations.txt next to this file
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const repoRoot = resolve(import.meta.dirname, "..", "..", "..", "..");
const A = "src/studio/architect/";
const LANG = A + "parameterFormulas.ts", SCHEMA = A + "parameterSchema.ts", OPS = A + "parameters.ts";
const SUITES = [A + "formulaLanguage.test.ts", A + "parametersFormulas.test.ts"];
const BREAKS = [
  // The language.
  { file: LANG, from: "if (isOp(\"-\")) { at++; return { t: \"neg\", a: unary() }; }", to: "if (isOp(\"-\")) { at++; return unary(); }", what: "a minus sign in front of a number is ignored" },
  { file: LANG, from: "while (isOp(\"*\") || isOp(\"/\")) {", to: "while (isOp(\"*\")) {", what: "division is not read" },
  { file: LANG, from: "if (n.op === \"*\") return a * b;", to: "if (n.op === \"*\") return a + b;", what: "a product is worked out as a sum" },
  { file: LANG, from: "if (n.op === \"-\") return a - b;", to: "if (n.op === \"-\") return b - a;", what: "a difference is worked out the wrong way round" },
  { file: LANG, from: "      if (Math.abs(b) < 1e-12) return fail(\"divides by zero.\");\n", to: "", what: "a division by zero is not refused as one" },
  { file: LANG, from: "if (n.fn === \"min\") return Math.min(...args);", to: "if (n.fn === \"min\") return Math.max(...args);", what: "min gives the largest" },
  { file: LANG, from: "Math.ceil(args[0]! / step - 1e-9) * step", to: "Math.ceil(args[0]! / step) * step", what: "ceil lets floating point noise push a multiple up a step" },
  { file: LANG, from: "Math.floor(args[0]! / step + 1e-9) * step", to: "Math.floor(args[0]! / step) * step", what: "floor lets floating point noise drop a multiple down a step" },
  { file: LANG, from: "    return Math.round(args[0]! / step) * step;", to: "    return Math.ceil(args[0]! / step) * step;", what: "round always rounds up" },
  { file: LANG, from: "if (args.length < arity[0] || args.length > arity[1]) fail(", to: "if (false) fail(", what: "a function is given any number of numbers" },
  { file: LANG, from: "(name) => valueOf(name.toLowerCase())", to: "(name) => valueOf(name)", what: "a parameter name is looked up in the case it was typed in" },
  { file: LANG, from: "if (visiting.includes(key)) {", to: "if (false) {", what: "a circle of formulas is not noticed" },
  { file: LANG, from: "if (v < limits.min || v > limits.max) throw new FormulaError(", to: "if (false) throw new FormulaError(", what: "a value outside the parameter range is accepted" },
  { file: LANG, from: "if (!Number.isFinite(value)) return fail(\"does not give a number.\");", to: "", what: "a formula that overflows is not refused" },
  { file: LANG, from: "if (!into.some((x) => x.toLowerCase() === n.name.toLowerCase())) into.push(n.name);", to: "into.push(n.name);", what: "a parameter name used twice is listed twice" },
  { file: LANG, from: "if (text.length > FORMULA_MAX_LENGTH) throw", to: "if (false) throw", what: "a formula of any length is accepted" },
  { file: LANG, from: "if (out.length > MAX_TOKENS) throw", to: "if (false) throw", what: "a formula of any number of parts is accepted" },
  { file: LANG, from: "if (++depth > MAX_DEPTH) fail(", to: "if (false) fail(", what: "brackets can be nested to any depth" },
  // The design.
  { file: SCHEMA, from: "x.value = worked.get(x.name.toLowerCase())!;", to: "void worked;", what: "the value a formula gives is not stored" },
  { file: SCHEMA, from: "if (want !== undefined && Math.abs(want - x.value) > 1e-6) throw Error(", to: "if (false) throw Error(", what: "a stored value that is not what its formula gives is accepted" },
  { file: SCHEMA, from: "  settleFormulas(draft);\n", to: "", what: "a draft edited by hand does not get its formulas worked out" },
  { file: OPS, from: "  settleFormulas(q);\n  for (const [wallId, d] of drivenWalls(q)) {", to: "  for (const [wallId, d] of drivenWalls(q)) {", what: "the walls are regenerated before the formulas they depend on are worked out" },
  { file: OPS, from: "  if (param.formula !== undefined) throw Error(`${param.name} is worked out from", to: "  if (false) throw Error(`${param.name} is worked out from", what: "a value can be typed into a parameter that has a formula" },
  { file: OPS, from: "  if (users.length) throw Error(`${param.name} is used by the formula of", to: "  if (false) throw Error(`${param.name} is used by the formula of", what: "a parameter a formula uses can be deleted" },
  { file: OPS, from: "if (target.formula === undefined) throw Error(`${param.name} has no formula to take off.`);", to: "if (false) throw Error(`${param.name} has no formula to take off.`);", what: "taking off a formula that is not there is not refused" },
  { file: OPS, from: "  refuseDisplacedOpenings(q, `Giving ${param.name} the formula ${formula}`);\n", to: "", what: "a formula that would put a door outside its wall is accepted" },
  { file: OPS, from: "formulaNames(x.formula).some((n) => n.toLowerCase() === name.toLowerCase())", to: "formulaNames(x.formula).some((n) => n === name)", what: "the formulas that use a parameter are found in the case it was typed in" },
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
    const run = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--test", ...SUITES], { cwd: repoRoot, encoding: "utf8", timeout: 240000 });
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
writeFileSync(join(import.meta.dirname, "red-mutations.json"), JSON.stringify({ suites: SUITES, mutations: results, uncaught }, null, 2) + "\n");
console.log(uncaught ? `${uncaught} break(s) NOT caught` : `all ${BREAKS.length} breaks were caught; every file restored byte for byte`);
process.exitCode = uncaught ? 1 : 0;
