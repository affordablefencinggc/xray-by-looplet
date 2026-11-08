// N-01 fix (2026-11-08): deliberate breaks of the two fixes. Each break changes ONE spot of a fixed source file, runs the suite that guards it, expects at least one failing test, and puts the file back from
// its original bytes (the SHA-256 is compared after every restore). A break the suite does not catch is reported by name and is either an equivalent mutant (the spot cannot change what the suite can see) or a missing test.
//
//   run from the repository root, with no other job reading these files:
//     node proof/growth/2026-11-08-n01-fix-rename/h0/breaks.mjs rename      the rename fix (electricalCircuitRename.ts, electricalCircuitRename.test.ts)
//     node proof/growth/2026-11-08-n01-fix-rename/h0/breaks.mjs labels      the label and export fix (singleLineDiagram.ts, singleLineDiagram.test.ts)
//   writes breaks-<which>.json and breaks-<which>.log next to this file.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const here = import.meta.dirname;
const repoRoot = resolve(here, "..", "..", "..", "..");
const which = process.argv[2];
const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const E = "src/studio/industries/electrical/";

const SETS = {
  rename: {
    source: E + "electricalCircuitRename.ts",
    suites: [E + "electricalCircuitRename.test.ts"],
    breaks: [
      { id: "R1-no-cable-table-rename", from: "    containmentCableTable: { ...form.containmentCableTable, cables: replaceId(form.containmentCableTable.cables) },\n", to: "" },
      { id: "R2-cable-rows-renamed-with-exact-case-only", from: "cables: replaceId(form.containmentCableTable.cables) }", to: "cables: form.containmentCableTable.cables.map(row => row.circuitId === oldId ? { ...row, circuitId: next } : row) }" },
      { id: "R3-every-cable-row-renamed-whatever-its-circuit", from: "cables: replaceId(form.containmentCableTable.cables) }", to: "cables: form.containmentCableTable.cables.map(row => ({ ...row, circuitId: next })) }" },
      { id: "R4-cable-row-not-a-local-reference-for-the-refusal", from: "    ...form.containmentCableTable.cables.map(row => row.circuitId),\n", to: "" },
      { id: "R5-cable-row-not-an-unscoped-reference-for-adoption", from: "  for (const cable of form.containmentCableTable.cables) inspectUnscoped(cable.circuitId);\n", to: "" },
    ],
  },
  labels: {
    source: E + "singleLineDiagram.ts",
    suites: [E + "singleLineDiagram.test.ts"],
    breaks: [
      { id: "L1-labels-sized-with-the-regular-table", from: "const visibleLabel = shortNodeText(label, labelSizingWidth, 12, labelPriority, true);", to: "const visibleLabel = shortNodeText(label, labelSizingWidth, 12, labelPriority, false);" },
      { id: "L2-bold-advance-ignored-in-the-glyph-function", from: "  if (!bold) return SVG_GLYPH_ADVANCE_1000[character] ?? 1000;\n", to: "  return SVG_GLYPH_ADVANCE_1000[character] ?? 1000;\n" },
      { id: "L3-bold-digits-ten-percent-too-narrow", from: "556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975", to: "500, 500, 500, 500, 500, 500, 500, 500, 500, 500, 333, 333, 584, 584, 584, 611, 975" },
      { id: "L4-bold-capital-letters-ten-percent-too-narrow", from: "722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611", to: "650, 650, 650, 650, 600, 550, 700, 650, 250, 500, 650, 550, 750, 650, 700, 600, 700, 650, 600, 550, 650, 600, 850, 600, 600, 550" },
      { id: "L5-characters-outside-the-table-sized-at-half-an-em", from: "SVG_BOLD_ADVANCE_ASCII_1000[code - 32]! : 1000;", to: "SVG_BOLD_ADVANCE_ASCII_1000[code - 32]! : 500;" },
      { id: "L6-clamp-sized-with-the-regular-table-only", from: "const labelFit = svgTextFitAttributes(visibleLabel, labelMaximumWidth, 12, true);", to: "const labelFit = svgTextFitAttributes(visibleLabel, labelMaximumWidth, 12, false);" },
      { id: "X1-illegal-characters-kept", from: "    safe += legal ? character : String.fromCharCode(0xfffd);", to: "    safe += character;" },
      { id: "X2-lone-surrogates-counted-as-legal", from: "(code >= 0x20 && code <= 0xd7ff)", to: "(code >= 0x20 && code <= 0xdfff)" },
      { id: "X3-control-characters-counted-as-legal", from: "const legal = code === 0x09 || code === 0x0a || code === 0x0d || (code >= 0x20", to: "const legal = code < 0x20 || (code >= 0x20" },
      { id: "X4-xml-safe-not-applied-to-markup-escape", from: "return xmlSafe(value).replace(", to: "return value.replace(" },
    ],
  },
};
const set = SETS[which];
if (!set) { console.error("usage: node breaks.mjs rename|labels"); process.exit(2); }

const sourcePath = join(repoRoot, set.source);
const original = readFileSync(sourcePath);
const originalText = original.toString("utf8");
const originalSha = sha(original);
const log = [];
const say = (t = "") => { log.push(t); console.log(t); };
const runSuites = () => {
  const run = spawnSync(process.execPath, ["--experimental-strip-types", "--no-warnings", "--test", ...set.suites], { cwd: repoRoot, encoding: "utf8", timeout: 300000, maxBuffer: 64 * 1024 * 1024 });
  const out = (run.stdout ?? "") + (run.stderr ?? "");
  const failed = [...new Set([...out.matchAll(/^✖ (.+?) \([\d.]+ms\)$/gm)].map((m) => m[1]))];
  return { status: run.status, failed, passLine: (out.match(/^ℹ pass (\d+)/m) ?? [])[1], failLine: (out.match(/^ℹ fail (\d+)/m) ?? [])[1] };
};

say(`N-01 fix breaks (${which}) on ${set.source}, original SHA-256 ${originalSha.slice(0, 16)}`);
const baseline = runSuites();
say(`baseline (unbroken): exit ${baseline.status}, pass ${baseline.passLine}, fail ${baseline.failLine}`);
if (baseline.status !== 0) { say("baseline is not green: stop"); process.exit(1); }
const results = [];
for (const brk of set.breaks) {
  const occurrences = originalText.split(brk.from).length - 1;
  if (occurrences !== 1) { say(`${brk.id}: the 'from' text occurs ${occurrences} times (must be exactly once): SKIPPED`); results.push({ id: brk.id, skipped: true, occurrences }); continue; }
  try {
    writeFileSync(sourcePath, originalText.replace(brk.from, () => brk.to), "utf8");
    const r = runSuites();
    const caught = r.status !== 0 && r.failed.length > 0;
    say(`${brk.id}: ${caught ? "CAUGHT" : "NOT CAUGHT"} (exit ${r.status}, ${r.failLine} failing of ${Number(r.passLine) + Number(r.failLine)})${caught ? " by " + r.failed.slice(0, 3).map((t) => `"${t.replace(/^N-01 /, "").slice(0, 90)}"`).join("; ") + (r.failed.length > 3 ? ` and ${r.failed.length - 3} more` : "") : ""}`);
    results.push({ id: brk.id, caught, failing: r.failed.length, failedTests: r.failed });
  } finally {
    writeFileSync(sourcePath, original);
    const back = sha(readFileSync(sourcePath));
    if (back !== originalSha) { say(`!!! ${brk.id}: the file was NOT restored byte for byte`); process.exit(3); }
  }
}
const after = runSuites();
say(`after the breaks (file restored, SHA-256 ${sha(readFileSync(sourcePath)).slice(0, 16)}): exit ${after.status}, pass ${after.passLine}, fail ${after.failLine}`);
const missed = results.filter((r) => r.caught === false);
say(`${results.filter((r) => r.caught).length} of ${results.length} breaks caught${missed.length ? "; not caught: " + missed.map((r) => r.id).join(", ") : ""}`);
writeFileSync(join(here, `breaks-${which}.json`), JSON.stringify({ which, source: set.source, originalSha256: originalSha, baseline, results, after }, null, 2));
writeFileSync(join(here, `breaks-${which}.log`), log.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
