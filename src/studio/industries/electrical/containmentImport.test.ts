import assert from "node:assert/strict";
import test from "node:test";
import { calculateElectricalForm, createEmptyElectricalContainmentRoute, createEmptyElectricalContainmentSegment, createEmptyElectricalForm, type ElectricalForm } from "./electricalForm.ts";
import { MAX_CONTAINMENT_IMPORT_CHARS, parseContainmentCsv } from "./containmentImport.ts";

const HEAD = "route,segment,length m,circuits,allowance m";
const GOOD = [HEAD, "R1,S1,12.4,\"C1, C2\",2", "R1,S2,3.1,\"C1, C2\",2", "R2,S1,5,C1,"].join("\n");
const opts = (over = {}) => ({ fileName: "synthetic-routes.csv", existingRouteIds: [] as string[], existingSegmentSources: [] as string[], ...over });
const problemsOf = (text: string, over = {}) => { const r = parseContainmentCsv(text, opts(over)); assert.equal(r.ok, false); return r.ok ? [] : r.problems; };

test("N-08: a well-formed file becomes routes and segments, each length sourced to its file and line", () => {
  const r = parseContainmentCsv(GOOD, opts());
  assert.equal(r.ok, true);
  if (!r.ok) return;
  assert.deepEqual(r.routes, [
    { routeId: "R1", circuitIds: "C1, C2", allowanceM: { value: "2", sourceReference: "Imported from synthetic-routes.csv, line 2" } },
    { routeId: "R2", circuitIds: "C1", allowanceM: { value: "", sourceReference: "" } },
  ]);
  assert.deepEqual(r.segments[1], { routeId: "R1", segmentId: "S2", lengthM: { value: "3.1", sourceReference: "Imported from synthetic-routes.csv, line 3" } });
  assert.equal(r.segments.length, 3);
  assert.match(r.sentence, /Imported 2 routes and 3 segments from synthetic-routes\.csv/);
});

test("N-08: a blank, Unknown or zero length, blank names and bad circuits or allowance are refused by line", () => {
  const p = problemsOf([HEAD, "R1,S1,,C1,", "R1,S2,Unknown,C1,", "R1,S3,0,C1,", ",S4,2,C1,", "R1,,2,C1,", "R1,S6,2,,", "R1,S7,2,\"C1, C1\",", "R1,S8,2,C1,n/a", "R1,S9,2"].join("\n"));
  assert.match(p[0], /^Line 2: the length is blank\. A blank is not taken as zero/);
  assert.match(p[1], /^Line 3: the length "Unknown" is not a plain number greater than zero.*Unknown is never turned into zero/);
  assert.match(p[2], /^Line 4: the length "0" is not a plain number greater than zero/);
  assert.match(p[3], /^Line 5: the route is blank\. It is not guessed/);
  assert.match(p[4], /^Line 6: the segment is blank\. It is not guessed/);
  assert.match(p[5], /^Line 7: the circuits are blank or have an empty entry/);
  assert.match(p[6], /^Line 8: the circuits "C1, C1" list a circuit more than once/);
  assert.match(p[7], /^Line 9: the allowance "n\/a" is neither blank nor a plain number greater than zero/);
  assert.match(p[8], /^Line 10: the row has 3 fields but the header has 5/);
  assert.match(p.at(-1)!, /Nothing was imported/);
});

test("N-08: a route whose rows disagree on circuits or allowance is refused, never resolved by guessing", () => {
  const p = problemsOf([HEAD, "R1,S1,2,C1,1", "R1,S2,2,C2,1", "R1,S3,2,C1,", "R1,S4,2,C1,1"].join("\n"));
  assert.match(p[0], /^Line 3: route "R1" carries "C2" here but "C1" on line 2\. A route's rows must agree/);
  assert.match(p[1], /^Line 4: route "R1" has allowance blank here but "1" on line 2\. A route's rows must agree/);
  assert.equal(p.length, 3, "the third problem line is the Nothing was imported sentence");
});

test("N-08: header problems are named, there is no alias, the same file or a listed route is refused, and limits hold", () => {
  assert.match(problemsOf("route,segment,length,circuits\nR1,S1,2,C1").join(" "), /the header has no "length m" column/);
  assert.match(problemsOf("route,segment,length m,circuits\n")[0], /no segment rows follow it/);
  const first = parseContainmentCsv(GOOD, opts());
  const sources = first.ok ? first.segments.map((s) => s.lengthM.sourceReference) : [];
  assert.match(problemsOf(GOOD, { existingSegmentSources: sources }).join(" "), /a segment from "Imported from synthetic-routes\.csv, line 2" is already in the list/);
  assert.match(problemsOf(GOOD, { existingRouteIds: ["R1"] })[0], /^Line 2: route "R1" is already in the list, so it is not added again/);
  assert.match(problemsOf(GOOD, { existingSegmentSources: Array.from({ length: 4999 }, (_, i) => "x" + i) })[0], /would make 5002 segments/);
  assert.match(problemsOf(HEAD + "\n" + "R".repeat(MAX_CONTAINMENT_IMPORT_CHARS))[0], /larger than/);
});

test("N-08: imported routes are judged by the same containment check as typed routes, with identical results and issue lists", () => {
  const imported = parseContainmentCsv([HEAD, "R1,S1,12.4,\"C1, C2\",2", "R1,S2,3.1,\"C1, C2\",2", "R2,S1,5,C1,"].join("\n"), opts());
  assert.equal(imported.ok, true);
  if (!imported.ok) return;
  const withImport: ElectricalForm = { ...createEmptyElectricalForm(), voltageRuns: [],
    containmentRoutes: imported.routes.map((row) => ({ ...createEmptyElectricalContainmentRoute(), ...row })),
    containmentSegments: imported.segments.map((row) => ({ ...createEmptyElectricalContainmentSegment(), ...row })) };
  const typed: ElectricalForm = { ...createEmptyElectricalForm(), voltageRuns: [],
    containmentRoutes: imported.routes.map((row) => ({ ...createEmptyElectricalContainmentRoute(), routeId: row.routeId, circuitIds: row.circuitIds, allowanceM: row.allowanceM.value === "" ? { value: "", sourceReference: "" } : { value: row.allowanceM.value, sourceReference: "Typed by hand" } })),
    containmentSegments: imported.segments.map((row) => ({ ...createEmptyElectricalContainmentSegment(), routeId: row.routeId, segmentId: row.segmentId, lengthM: { value: row.lengthM.value, sourceReference: "Typed by hand" } })) };
  const strip = (value: unknown) => JSON.parse(JSON.stringify(value, (key, v) => key === "sourceReference" ? undefined : v));
  const a = calculateElectricalForm(withImport).containment!, b = calculateElectricalForm(typed).containment!;
  assert.deepEqual(strip(a), strip(b), "the whole containment result is identical apart from the source text");
  assert.deepEqual(a.circuits, b.circuits, "per-circuit lengths identical");
  assert.ok(JSON.stringify(a).includes("17.5"), "R1 carries 12.4 + 3.1 + 2 m allowance = 17.5 m, imported or typed");
});
