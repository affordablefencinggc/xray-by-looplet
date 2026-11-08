// I-14, the IFC report's collective line: the updated CAD-footer journey (browser/i14-conversion-reports.mjs) must fail when the line is broken. Each break is an edit of src/studio/architect/conversionReport.ts made on
// purpose (it must match exactly once); the dev server on the given base url picks it up, the journey is run with --expect-red at desktop and tablet, and the file is put back byte for byte (SHA-256 checked) whatever happens.
//
//   from the repository root (dev server already running):  node proof/growth/2026-11-08-i14-ifc-collective/tests/run-journey-red.mjs [http://127.0.0.1:8127/]      writes red.out.txt next to this file
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "..", "..", "..");
const browserDir = join(here, "..", "browser");
const base = process.argv.find((a) => /^https?:/.test(a)) ?? "http://127.0.0.1:8127/";
const FILE = join(root, "src", "studio", "architect", "conversionReport.ts");
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const original = readFileSync(FILE), originalText = original.toString("utf8"), originalSha = sha(original);
const LINE_START = '      entry("editable-design", null, "the editable X-Ray design", "an IFC holds the model, not the design around it: ';
const line = originalText.split("\n").find((l) => l.startsWith(LINE_START));
if (!line) throw new Error("the editable-design line is not in conversionReport.ts");
const BREAKS = [
  { tag: "line-removed", what: "the collective line is taken out of the IFC report", from: line + "\n", to: "" },
  { tag: "alteration-drafts-unnamed", what: "the line no longer names the saved alteration drafts", from: "saved alteration drafts, ", to: "" },
  { tag: "short-renamed", what: "the line is called something else (the notice and the page change)", from: '"the editable X-Ray design", "an IFC holds', to: '"design data", "an IFC holds' },
];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const out = [];
const say = (t = "") => { out.push(t); console.log(t); };
say("I-14 IFC collective line: the updated CAD-footer journey against deliberate breaks of conversionReport.ts");
say(`conversionReport.ts SHA-256 before the breaks: ${originalSha}`);
let ok = true;
try {
  for (const b of BREAKS) {
    if (originalText.split(b.from).length - 1 !== 1) throw new Error(`${b.what}: the break must match exactly once`);
    writeFileSync(FILE, originalText.replace(b.from, () => b.to));
    await wait(3000);
    let r;
    try { r = spawnSync(process.execPath, ["i14-conversion-reports.mjs", `--base=${base}`, "--expect-red", `--tag=${b.tag}`], { cwd: browserDir, encoding: "utf8", maxBuffer: 1 << 26, timeout: 600000 }); }
    finally { writeFileSync(FILE, original); await wait(3000); }
    const restored = sha(readFileSync(FILE)) === originalSha;
    const text = ((r.stdout ?? "") + (r.stderr ?? "")).replace(/\u001b\[[0-9;]*m/g, "").split(/\r?\n/).filter(Boolean).map((l) => l.replace(/[^\x20-\x7e]/g, "?").slice(0, 330));
    say(`BREAK: ${b.what}`);
    say(`   journey exit ${r.status} (0 = failed as expected, a valid red); file restored byte for byte: ${restored ? "yes" : "NO"}`);
    for (const l of text) say("   " + l);
    say();
    if (r.status !== 0 || !restored) { ok = false; say("   *** this break was NOT caught as a valid red ***"); }
  }
} finally { writeFileSync(FILE, original); }
const intact = sha(readFileSync(FILE)) === originalSha;
say(`conversionReport.ts SHA-256 ${intact ? "equals" : "DIFFERS FROM"} the one before the breaks.`);
if (!intact) ok = false;
say(ok ? "RESULT: every break made the journey fail, and the source is exactly as it was." : "RESULT: FAILED");
writeFileSync(join(here, "red.out.txt"), out.join("\n") + "\n", "ascii");
process.exitCode = ok ? 0 : 1;
