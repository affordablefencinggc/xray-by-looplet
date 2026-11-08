// I-14, the IFC report's collective line: deliberate breaks of src/studio/architect/conversionReport.ts. Each break is an edit made on purpose (it must match exactly once), the two suites that hold the line
// (src/studio/architect/ifcReportCollective.test.ts and conversionReport.test.ts) are run, the tests that go red are recorded, and the file is put back byte for byte (its SHA-256 is checked before and after every break).
// A break that leaves both suites green is a failure of this proof, and the script exits 1.
//
//   from the repository root:  node proof/growth/2026-11-08-i14-ifc-collective/tests/run-breaks.mjs      writes breaks.out.txt next to this file
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", "..", "..");
const FILE = join(root, "src", "studio", "architect", "conversionReport.ts");
const SUITES = ["src/studio/architect/ifcReportCollective.test.ts", "src/studio/architect/conversionReport.test.ts"];
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const original = readFileSync(FILE), originalText = original.toString("utf8"), originalSha = sha(original);
const LINE_START = '      entry("editable-design", null, "the editable X-Ray design", "an IFC holds the model, not the design around it: ';
const lineOf = () => originalText.split("\n").find((l) => l.startsWith(LINE_START));

const BREAKS = [
  { what: "the collective line is taken out of the IFC report", from: lineOf() + "\n", to: "" },
  { what: "the collective line comes after the counted ones instead of first", from: lineOf() + "\n      entry(\"rooms\", ", to: "      entry(\"rooms\", " , after: "      entry(\"drawings\", liveSheets(p), plural(liveSheets(p), \"drawing sheet\"), \"IFC carries the model, not the sheets, views, title block or plot styles\"),\n", add: lineOf() + "\n" },
  { what: "the line no longer names the drawing layers", from: "drawing layers and their hidden and locked states, ", to: "" },
  { what: "the line no longer names parameters and constraints", from: "parameters and constraints, ", to: "" },
  { what: "the line no longer names the project and local origins", from: "the project and local origins, ", to: "" },
  { what: "the line no longer names the issued drawing set", from: "the issued drawing set and its history, ", to: "" },
  { what: "the line no longer names the saved alteration drafts", from: "saved alteration drafts, ", to: "" },
  { what: "the line no longer names the free-text design notes", from: "free-text design notes, and the project address and design revision", to: "and the project address and design revision" },
  { what: "the line no longer names the project address and design revision", from: ", and the project address and design revision stay in X-Ray", to: " stay in X-Ray" },
  { what: "the line no longer says an IFC cannot be reopened as a design", from: "; an IFC cannot be opened as a design, so keep a backup to reopen it", to: "" },
  { what: "the line is called something else in the notice", from: '"the editable X-Ray design", "an IFC holds', to: '"design data", "an IFC holds' },
];

const out = [];
const say = (t = "") => { out.push(t); console.log(t); };
const runSuites = () => {
  const r = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--test", "--test-reporter=tap", ...SUITES], { cwd: root, encoding: "utf8", maxBuffer: 1 << 26 });
  const text = r.stdout ?? "";
  const red = [...text.matchAll(/^not ok \d+ - (.*)$/gm)].map((m) => m[1].replace(/\s+/g, " ").slice(0, 118));
  const pass = Number(/^# pass (\d+)/m.exec(text)?.[1] ?? NaN), fail = Number(/^# fail (\d+)/m.exec(text)?.[1] ?? NaN);
  return { red, pass, fail, status: r.status };
};

say("I-14 IFC collective line: deliberate breaks of conversionReport.ts against ifcReportCollective.test.ts and conversionReport.test.ts");
say(`conversionReport.ts SHA-256 before the breaks: ${originalSha}`);
const control = runSuites();
say(`Control, nothing broken: ${control.pass} pass, ${control.fail} fail (exit ${control.status}).`);
say();
let ok = control.fail === 0 && control.pass > 0;
try {
  for (const b of BREAKS) {
    let edited = originalText;
    if (b.after) {
      // move the line: take it out, put it after the last counted entry
      if (originalText.split(b.from).length - 1 !== 1 || originalText.split(b.after).length - 1 !== 1) throw new Error(`${b.what}: the pieces of the move must each match exactly once`);
      edited = originalText.replace(b.from, () => b.to).replace(b.after, () => b.after + b.add);
    } else {
      const count = originalText.split(b.from).length - 1;
      if (count !== 1) throw new Error(`${b.what}: the break must match exactly once in conversionReport.ts, found ${count}`);
      edited = originalText.replace(b.from, () => b.to);
    }
    writeFileSync(FILE, edited);
    let result;
    try { result = runSuites(); } finally { writeFileSync(FILE, original); }
    const restored = sha(readFileSync(FILE)) === originalSha;
    say(`BREAK: ${b.what}`);
    say(`   suites: ${result.pass} pass, ${result.fail} fail (exit ${result.status}); file restored byte for byte: ${restored ? "yes" : "NO"}`);
    for (const name of result.red) say(`   RED: ${name}`);
    if (!result.red.length || !restored) { ok = false; say("   *** this break was NOT caught ***"); }
    say();
  }
} finally { writeFileSync(FILE, original); }
const after = runSuites();
say(`After every break, nothing broken: ${after.pass} pass, ${after.fail} fail (exit ${after.status}); conversionReport.ts SHA-256 ${sha(readFileSync(FILE)) === originalSha ? "equals" : "DIFFERS FROM"} the one before.`);
if (after.fail !== 0 || sha(readFileSync(FILE)) !== originalSha) ok = false;
say(ok ? "RESULT: every break was caught and the source is exactly as it was." : "RESULT: FAILED");
writeFileSync(join(here, "breaks.out.txt"), out.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
process.exitCode = ok ? 0 : 1;
