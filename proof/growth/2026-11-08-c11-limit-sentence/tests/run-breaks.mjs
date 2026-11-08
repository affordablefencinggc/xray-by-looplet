// C-11 limit sentence: deliberate breaks of src/studio/architect/parameters.ts. Each break is an edit made on purpose (it must match exactly once), the new suite src/studio/architect/parametersLimit.test.ts is run, the
// tests that go red are recorded, and the file is put back byte for byte (its SHA-256 is checked before and after every break). A break that leaves the suite green is a failure of this proof, and the script exits 1.
//
//   from the repository root:  node proof/growth/2026-11-08-c11-limit-sentence/tests/run-breaks.mjs      writes breaks.out.txt next to this file
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", "..", "..");
const FILE = join(root, "src", "studio", "architect", "parameters.ts");
const SUITE = "src/studio/architect/parametersLimit.test.ts";
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const original = readFileSync(FILE), originalText = original.toString("utf8"), originalSha = sha(original);

const BREAKS = [
  { what: "setParameter no longer checks the limit", from: '  refuseBeyondLimit(q, because, `Choose a smaller ${param.name}.`);\n', to: "" },
  { what: "setParameterFormula no longer checks the limit", from: '  refuseBeyondLimit(q, because, "Change the formula or the parameters it uses.");\n', to: "" },
  { what: "addRectangleRoom no longer checks the limit", from: '  refuseBeyondLimit(q, `Making the room ${widthParam} by ${depthParam}`, "Choose a smaller width or depth, or a corner nearer the origin.");\n', to: "" },
  { what: "addOffsetWall no longer checks the limit", from: '  refuseBeyondLimit(q, `Making ${distanceParam} ${mm(parameterNamed(q, distanceParam)!.value)}`, "Choose a smaller distance.");\n', to: "" },
  { what: "addWallLength no longer checks the limit", from: '  refuseBeyondLimit(q, because, `Choose a smaller ${lengthParam}.`);\n', to: "" },
  { what: "addWallRelation no longer checks the limit", from: '  refuseBeyondLimit(q, because, "Choose another wall or another relation.");\n', to: "" },
  { what: "a wall exactly on the limit is refused (the comparison is >= instead of >)", from: "if (Math.abs(value) > COORDINATE_LIMIT)", to: "if (Math.abs(value) >= COORDINATE_LIMIT)" },
  { what: "the limit is one millimetre too generous (1,000,001)", from: "const COORDINATE_LIMIT = 1_000_000;", to: "const COORDINATE_LIMIT = 1_000_001;" },
  { what: "the sentence no longer names the wall", from: "would put the ${end} of ${w.name} at", to: "would put the ${end} of the wall at" },
  { what: "only the x coordinate is looked at, not y", from: '[["x", point[0]], ["y", point[1]]]', to: '[["x", point[0]]]' },
];

const out = [];
const say = (t = "") => { out.push(t); console.log(t); };
const runSuite = () => {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--test", "--test-reporter=tap", SUITE], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
  const text = r.stdout ?? "";
  const red = [...text.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1].replace(/\s+/g, " ").slice(0, 120));
  const pass = Number(/^# pass (\d+)/m.exec(text)?.[1] ?? NaN), fail = Number(/^# fail (\d+)/m.exec(text)?.[1] ?? NaN);
  return { red, pass, fail, status: r.status };
};

say("C-11 limit sentence: deliberate breaks of parameters.ts against src/studio/architect/parametersLimit.test.ts");
say(`parameters.ts SHA-256 before the breaks: ${originalSha}`);
const control = runSuite();
say(`Control, nothing broken: ${control.pass} pass, ${control.fail} fail (exit ${control.status}).`);
say();
let ok = control.fail === 0 && control.pass > 0;
try {
  for (const b of BREAKS) {
    const count = originalText.split(b.from).length - 1;
    if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in parameters.ts, found ${count}`);
    writeFileSync(FILE, originalText.replace(b.from, () => b.to));
    let result;
    try { result = runSuite(); } finally { writeFileSync(FILE, original); }
    const restored = sha(readFileSync(FILE)) === originalSha;
    say(`BREAK: ${b.what}`);
    say(`   suite: ${result.pass} pass, ${result.fail} fail (exit ${result.status}); file restored byte for byte: ${restored ? "yes" : "NO"}`);
    for (const name of result.red) say(`   RED: ${name}`);
    if (!result.red.length || !restored) { ok = false; say("   *** this break was NOT caught ***"); }
    say();
  }
} finally { writeFileSync(FILE, original); }
const after = runSuite();
say(`After every break, nothing broken: ${after.pass} pass, ${after.fail} fail (exit ${after.status}); parameters.ts SHA-256 ${sha(readFileSync(FILE)) === originalSha ? "equals" : "DIFFERS FROM"} the one before.`);
if (after.fail !== 0 || sha(readFileSync(FILE)) !== originalSha) ok = false;
say(ok ? "RESULT: every break was caught and the source is exactly as it was." : "RESULT: FAILED");
writeFileSync(join(here, "breaks.out.txt"), out.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
process.exitCode = ok ? 0 : 1;
