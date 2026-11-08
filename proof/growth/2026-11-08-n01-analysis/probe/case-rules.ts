// N-01 analysis (2026-11-08), probe 3: does the application treat "C1" and "c1" as one circuit or two?
// circuitRegistry.ts says in its own comment that ids are matched exactly (after trimming) and that "C1" and "c1" are different circuits. electricalCircuitRename.ts compares ids
// with trim().toUpperCase() and its refusal text says "circuit ids are compared without case". This probe puts both rules side by side on the application's own functions
// (evaluateElectricalForm for the check, electricalCircuitRenameError and renameElectricalCircuit for the rename) and prints what each one says about the same records.
//
//   run from the repository root:  node --experimental-strip-types --no-warnings proof/growth/2026-11-08-n01-analysis/probe/case-rules.ts      writes case-rules.out.txt next to this file
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createEmptyElectricalForm, electricalFormSchema, evaluateElectricalForm, type ElectricalForm } from "../../../../src/studio/industries/electrical/electricalForm.ts";
import { electricalIssueSentence } from "../../../../src/studio/industries/electrical/electricalIssueText.ts";
import { electricalCircuitRenameError, renameElectricalCircuit } from "../../../../src/studio/industries/electrical/electricalCircuitRename.ts";

const here = dirname(fileURLToPath(import.meta.url));
const lines: string[] = [];
const say = (t = "") => { lines.push(t); console.log(t); };
const op = (value: string) => ({ value, sourceReference: "SYNTHETIC probe figure" });
const blank = () => ({ value: "", sourceReference: "" });
const BACKSLASH = String.fromCharCode(92);
const toAscii = (s: string) => Array.from(s).map((ch) => (ch.charCodeAt(0) > 126 || ch.charCodeAt(0) < 32 ? `${BACKSLASH}u${ch.charCodeAt(0).toString(16).padStart(4, "0")}` : ch)).join("");
const chars = (...codes: number[]) => String.fromCharCode(...codes);

function formWith(registry: string[], mentions: Array<{ doc: string; id: string; board: string }>, extra?: (f: ElectricalForm) => void): ElectricalForm {
  const f = createEmptyElectricalForm();
  f.boards = [{ boardId: "DB-1", totalWays: "12", sourceReference: "SYNTHETIC", phaseBalanceThreshold: blank(), feedType: "not stated", feedFromBoardId: "", feedDiversityFactor: blank(), incomingSubmainDropV: blank() }];
  f.loads = [{ circuitId: registry[0] ?? "C1", boardId: "DB-1", phase: "L1", connectedKw: op("2"), diversityFactor: blank() }];
  f.identityCircuits = registry.map((circuitId) => ({ circuitId, boardId: "DB-1", description: "Synthetic lights", sourceReference: "SYNTHETIC register row" }));
  f.identityDocuments = [{ kind: "drawing", documentId: "E-101", revision: "A" }, { kind: "schedule", documentId: "S-01", revision: "A" }];
  f.identityReferences = mentions.map((m) => ({ documentId: m.doc, circuitId: m.id, boardId: m.board }));
  extra?.(f);
  return electricalFormSchema.parse(f);
}
function issues(f: ElectricalForm): string {
  const r = evaluateElectricalForm(f);
  if (!r.result) return `(no result: ${r.error})`;
  const list = r.result.circuitIdentity?.issues ?? [];
  return list.length === 0 ? "no identity findings" : list.map((i) => toAscii(JSON.stringify(i).replace(/"/g, ""))).join(" | ");
}

say("N-01 probe 3: circuit ids and letter case, check against rename, on the application's own functions");
say("Fixture: board DB-1, synthetic drawing E-101 and schedule S-01. Findings are the check's own issue list (the CIRCUIT IDENTITY section of the worksheet result).");

say();
say("A. The check. Registry C1; the drawing writes c1, the schedule writes C1.");
const a = formWith(["C1"], [{ doc: "E-101", id: "c1", board: "DB-1" }, { doc: "S-01", id: "C1", board: "DB-1" }]);
say("   check says: " + issues(a));

say();
say("B. The rename of the same registry row, C1 -> C2.");
const bRefusal = electricalCircuitRenameError(a, 0, "C1", "C2");
say("   refusal: " + (bRefusal ?? "none (accepted)"));
const b = renameElectricalCircuit(a, 0, "C1", "C2");
say("   mentions after the rename: " + b.identityReferences.map((m) => `${m.documentId}:${m.circuitId}`).join(", "));
say("   check says: " + issues(b));
const lowerFollowed = b.identityReferences.find((m) => m.documentId === "E-101")?.circuitId === "C2";
say(`   The drawing's typed mention c1 was ${lowerFollowed ? "REWRITTEN to C2 by the rename, although the check had reported it as an unknown circuit before" : "left as it was"}.`);

say();
say("C. Two registry rows that differ only in case: C1 and c1.");
const c = formWith(["C1", "c1"], [{ doc: "E-101", id: "C1", board: "DB-1" }, { doc: "S-01", id: "C1", board: "DB-1" }]);
say("   check says: " + issues(c));
say("   rename row 1 (C1) to C3: " + (electricalCircuitRenameError(c, 0, "C1", "C3") ?? "accepted"));
say("   rename row 2 (c1) to C4: " + (electricalCircuitRenameError(c, 1, "c1", "C4") ?? "accepted"));

say();
say("D. Board ids. Registry C1 on DB-1; the drawing says the circuit is on db-1.");
const d = formWith(["C1"], [{ doc: "E-101", id: "C1", board: "db-1" }, { doc: "S-01", id: "C1", board: "DB-1" }]);
say("   check says: " + issues(d));

say();
say("E. A new id that differs from an existing one only in case: registry C1, rename to c1 (same row), and rename C1 to a name another row holds in other case.");
const e = formWith(["C1", "C5"], [{ doc: "E-101", id: "C1", board: "DB-1" }, { doc: "S-01", id: "C1", board: "DB-1" }]);
say("   C1 -> c1 (case only): " + (electricalCircuitRenameError(e, 0, "C1", "c1") ?? "accepted"));
say("   C1 -> c5 (another row holds C5): " + (electricalCircuitRenameError(e, 0, "C1", "c5") ?? "accepted"));
say();
say("F. Look-alike ids. Registry C1; the drawing writes a mention that looks the same or nearly the same. What does the check say, and does it say what the difference is?");
const lookalikes: Array<[string, string]> = [
  ["a trailing no-break space (U+00A0)", "C1" + chars(0x00a0)],
  ["a zero-width space after the 1 (U+200B)", "C1" + chars(0x200b)],
  ["a soft hyphen after the C (U+00AD)", "C" + chars(0x00ad) + "1"],
  ["a Cyrillic capital Es for the C (U+0421)", chars(0x0421) + "1"],
  ["a full-width C and 1 (U+FF23 U+FF11)", chars(0xff23, 0xff11)],
  ["a space inside: C 1", "C 1"],
  ["a lowercase L for the 1: Cl against C1", "Cl"],
];
for (const [what, mention] of lookalikes) {
  const f = formWith(["C1"], [{ doc: "E-101", id: mention, board: "DB-1" }, { doc: "S-01", id: "C1", board: "DB-1" }]);
  const mentionKept = f.identityReferences[0]?.circuitId ?? "";
  say(`   ${what.padEnd(46)} mention stored as "${toAscii(mentionKept)}"  check says: ${issues(f)}`);
}
const zw = formWith(["C1"], [{ doc: "E-101", id: "C1" + chars(0x200b), board: "DB-1" }, { doc: "S-01", id: "C1", board: "DB-1" }]);
const zwIssues = evaluateElectricalForm(zw).result?.circuitIdentity?.issues ?? [];
say("   The words the person reads for the zero-width case (the application's own sentences; the invisible character is shown as an escape here, on screen it is not visible):");
for (const issue of zwIssues) say("     - " + toAscii(electricalIssueSentence(issue as never)));
say("     Both sentences read as if C1 were missing from a list that visibly shows C1.");
say("   (a trailing NO-BREAK SPACE is removed by trim, so it counts as C1; every other look-alike is reported as an unknown circuit, with no hint that it resembles a listed one.)");
say();
say("Reading: the check separates ids that differ only in case (A, C, D), while the rename joins them (B, C, E). A person who types c1 on one document is told the circuit is unknown, and the");
say("next registry rename quietly rewrites that mention. Two registry rows that differ only in case are not reported as duplicates (the check lists c1 as on no drawing and no schedule), but neither row");
say("can be renamed until one is removed. Look-alike ids are matched exactly and reported without a hint.");
writeFileSync(join(here, "case-rules.out.txt"), lines.join("\n").replace(/[^\x00-\x7e\n]/g, "?") + "\n", "ascii");
