import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateElectricalForm, createEmptyElectricalForm, createEmptyElectricalIdentityCircuit, createEmptyElectricalIdentityDocument, createEmptyElectricalIdentityReference,
  type ElectricalForm,
} from "./electricalForm.ts";
import { MAX_MENTION_IMPORT_CHARS, parseMentionCsv } from "./mentionImport.ts";

const HEAD = "document,circuit,board";
const GOOD = [HEAD, "D1,C1,DB-1", "D1,C2,DB-2", "S1,C1,DB-1", "S1,C3,DB-1"].join("\n");
const opts = (over = {}) => ({ fileName: "synthetic-mentions.csv", existingSources: [] as string[], ...over });
const problemsOf = (text: string, over = {}) => { const r = parseMentionCsv(text, opts(over)); assert.equal(r.ok, false); return r.ok ? [] : r.problems; };

test("N-01: a well-formed file becomes one mention per row, each sourced to its file and line", () => {
  const r = parseMentionCsv(GOOD, opts());
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.mentions[0], { documentId: "D1", circuitId: "C1", boardId: "DB-1", sourceReference: "Imported from synthetic-mentions.csv, line 2" });
  assert.equal(r.mentions.length, 4);
  assert.match(r.sentence, /Imported 4 mentions from synthetic-mentions\.csv/);
});

test("N-01: a blank document, circuit or board, a wrong field count and header problems are named by line", () => {
  const p = problemsOf([HEAD, ",C1,DB-1", "D1,,DB-1", "D1,C2,", "D1,C3"].join("\n"));
  assert.match(p[0], /^Line 2: the document is blank\. It is not guessed, so the row was not imported/);
  assert.match(p[1], /^Line 3: the circuit is blank/);
  assert.match(p[2], /^Line 4: the board is blank/);
  assert.match(p[3], /^Line 5: the row has 2 fields but the header has 3/);
  assert.match(p.at(-1)!, /Nothing was imported/);
  assert.match(problemsOf("doc,circuit,board\nD1,C1,DB-1").join(" "), /the header has no "document" column/);
  assert.match(problemsOf("doc,circuit,board\nD1,C1,DB-1").join(" "), /column 1 is "doc", which this import does not read/);
  assert.match(problemsOf(HEAD + "\n")[0], /no mention rows follow it/);
});

test("N-01: the same file again is refused, and the list and size limits hold", () => {
  const first = parseMentionCsv(GOOD, opts());
  const sources = first.ok ? first.mentions.map((m) => m.sourceReference) : [];
  assert.match(problemsOf(GOOD, { existingSources: sources })[0], /^Line 2: a mention from "Imported from synthetic-mentions\.csv, line 2" is already in the list/);
  assert.match(problemsOf(GOOD, { existingSources: Array.from({ length: 9999 }, (_, i) => "x" + i) })[0], /would make 10003 mentions/);
  assert.match(problemsOf(HEAD + "\n" + "D".repeat(MAX_MENTION_IMPORT_CHARS))[0], /larger than/);
});

test("N-01: imported mentions receive the same identity findings and retain their source on stale ids", () => {
  const imported = parseMentionCsv(GOOD, opts());
  assert.equal(imported.ok, true);
  if (!imported.ok) return;
  const base = (): ElectricalForm => ({
    ...createEmptyElectricalForm(), voltageRuns: [],
    identityCircuits: [
      { ...createEmptyElectricalIdentityCircuit(), circuitId: "C1", boardId: "DB-1", description: "Lighting", sourceReference: "Synthetic circuit list" },
      { ...createEmptyElectricalIdentityCircuit(), circuitId: "C2", boardId: "DB-1", description: "Power", sourceReference: "Synthetic circuit list" },
    ],
    identityDocuments: [
      { ...createEmptyElectricalIdentityDocument(), kind: "drawing", documentId: "D1", revision: "A" },
      { ...createEmptyElectricalIdentityDocument(), kind: "schedule", documentId: "S1", revision: "B" },
    ],
  });
  const withImport = base();
  withImport.identityReferences = imported.mentions.map((row) => ({ ...createEmptyElectricalIdentityReference(), ...row }));
  const typed = base();
  typed.identityReferences = imported.mentions.map(({ sourceReference: _ignored, ...row }) => ({ ...createEmptyElectricalIdentityReference(), ...row }));
  const a = calculateElectricalForm(withImport).circuitIdentity!, b = calculateElectricalForm(typed).circuitIdentity!;
  const identityFindings = (issues: typeof a.issues) => issues.map(issue => {
    if (issue.kind === "unknown-circuit") {
      const { sourceReference: _source, ...finding } = issue;
      return finding;
    }
    return issue;
  });
  assert.deepEqual(identityFindings(a.issues), identityFindings(b.issues), "the identity check reports the same findings");
  assert.ok(a.issues.some((issue) => issue.kind === "board-mismatch"), "C2 on DB-2 against DB-1 is reported, imported or typed");
  const unknown = a.issues.find(issue => issue.kind === "unknown-circuit");
  assert.ok(unknown?.kind === "unknown-circuit");
  assert.equal(unknown.sourceReference, "Imported from synthetic-mentions.csv, line 5");
  assert.ok(b.issues.some((issue) => issue.kind === "unknown-circuit"), "C3 is not a listed circuit when typed");
});
