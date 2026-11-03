import assert from "node:assert/strict";
import test from "node:test";
import { checkEarthingDraft } from "./earthingCheck.ts";

const op = (value: number) => ({ value, sourceReference: "Synthetic design basis, revision A" });
const criteriaDocument = (over: Record<string, unknown> = {}) => ({
  documentId: "SYNTH-DESIGN-1",
  title: "Synthetic earthing criteria",
  revision: "A",
  sourceReference: "SYNTHETIC TEST DOCUMENT, page 2 - not a standard",
  reviewStatus: "reviewed",
  reviewerReference: "SYNTHETIC-REVIEWER-1",
  reviewedOn: "2026-10-30",
  ...over,
});
const circuit = (circuitId: string, mm2: number | undefined, required = 2.5) => ({ circuitId, conductorId: "CPC-1", criteriaDocumentId: "SYNTH-DESIGN-1", requiredMinimumMm2: op(required), ...(mm2 === undefined ? {} : { protectiveConductorMm2: op(mm2) }) });
const electrode = (electrodeId: string, resistance: number, limit = 10) => ({ electrodeId, criteriaDocumentId: "SYNTH-DESIGN-1", resistanceOhm: op(resistance), limitOhm: op(limit) });
const testPoint = (over: Record<string, unknown> = {}) => ({
  testPointId: "TP-1", location: "Synthetic earth bar EB-1", conductorId: "CPC-1", criteriaDocumentId: "SYNTH-DESIGN-1", expectedValue: op(0.4), unit: "ohm", ...over,
});
const input = (over: Record<string, unknown> = {}) => ({ criteriaDocuments: [criteriaDocument()], circuits: [circuit("C1", 2.5)], electrodes: [electrode("E1", 8)], requiredBonds: ["water", "gas"], recordedBonds: ["water", "gas"], ...over });

test("figures inside the supplied limits and matching bond lists raise nothing and stay draft", () => {
  const result = checkEarthingDraft(input());
  assert.deepEqual(result.issues, []);
  assert.equal(result.consistent, true);
  assert.equal(result.status, "draft-unverified");
  assert.equal(result.verifiedQuoteEligible, false);
  assert.ok(result.exclusions.includes("fault current and touch voltage"));
});

test("a protective conductor below the minimum is reported; equal is adequate", () => {
  assert.deepEqual(checkEarthingDraft(input({ circuits: [circuit("C1", 1.5)] })).issues, [{ kind: "protective-conductor-below-minimum", circuitId: "C1", mm2: 1.5, requiredMinimumMm2: 2.5 }]);
  assert.deepEqual(checkEarthingDraft(input({ circuits: [circuit("C1", 2.5)] })).issues, []);
});

test("no protective conductor recorded is reported, never taken as adequate or as zero", () => {
  assert.deepEqual(checkEarthingDraft(input({ circuits: [circuit("C1", undefined)] })).issues, [{ kind: "no-protective-conductor-recorded", circuitId: "C1" }]);
});

test("electrode resistance above the limit is reported; equal is within it", () => {
  assert.deepEqual(checkEarthingDraft(input({ electrodes: [electrode("E1", 12)] })).issues, [{ kind: "electrode-resistance-above-limit", electrodeId: "E1", resistanceOhm: 12, limitOhm: 10 }]);
  assert.deepEqual(checkEarthingDraft(input({ electrodes: [electrode("E1", 10)] })).issues, []);
});

test("a required bond not recorded, and a recorded bond nobody required, are reported; names match as exact text", () => {
  const result = checkEarthingDraft(input({ requiredBonds: ["water", "gas", "steel frame"], recordedBonds: ["water", "Gas"] }));
  assert.deepEqual(result.issues, [
    { kind: "required-bond-not-recorded", item: "gas" },
    { kind: "required-bond-not-recorded", item: "steel frame" },
    { kind: "recorded-bond-not-required", item: "Gas" },
  ]);
});

test("duplicate circuit, electrode and bond entries are reported and counted once", () => {
  const result = checkEarthingDraft(input({
    circuits: [circuit("C1", 2.5), circuit("C1", 1)],
    electrodes: [electrode("E1", 8), electrode("E1", 99)],
    requiredBonds: ["water", "water"],
    recordedBonds: ["water", "water"],
  }));
  assert.deepEqual(result.issues.map((issue) => issue.kind), ["duplicate-circuit-id", "duplicate-electrode-id", "duplicate-required-bond", "duplicate-recorded-bond"]);
});

test("conductors, electrode limits and test points expose links to user-reported reviewed criteria documents", () => {
  const result = checkEarthingDraft(input({
    circuits: [circuit("C1", 2.5)],
    electrodes: [electrode("E1", 8)],
    testPoints: [testPoint()],
  }));
  assert.equal(result.consistent, true);
  assert.deepEqual(result.criteriaDocuments, [criteriaDocument()]);
  assert.deepEqual(result.criteriaLinks, [
    { targetKind: "conductor", targetId: "C1", relatedId: "CPC-1", documentId: "SYNTH-DESIGN-1", title: "Synthetic earthing criteria", revision: "A", sourceReference: "SYNTHETIC TEST DOCUMENT, page 2 - not a standard", reviewStatus: "reviewed" },
    { targetKind: "electrode", targetId: "E1", relatedId: null, documentId: "SYNTH-DESIGN-1", title: "Synthetic earthing criteria", revision: "A", sourceReference: "SYNTHETIC TEST DOCUMENT, page 2 - not a standard", reviewStatus: "reviewed" },
    { targetKind: "test point", targetId: "TP-1", relatedId: "CPC-1", documentId: "SYNTH-DESIGN-1", title: "Synthetic earthing criteria", revision: "A", sourceReference: "SYNTHETIC TEST DOCUMENT, page 2 - not a standard", reviewStatus: "reviewed" },
  ]);
});

test("missing, dangling and unreviewed criteria document links are reported against their target", () => {
  const result = checkEarthingDraft(input({
    criteriaDocuments: [criteriaDocument({ documentId: "SYNTH-DRAFT-1", reviewStatus: "not-reviewed" })],
    circuits: [{ ...circuit("C1", 2.5), criteriaDocumentId: undefined }],
    electrodes: [{ ...electrode("E1", 8), criteriaDocumentId: "SYNTH-MISSING-1" }],
    testPoints: [testPoint({ criteriaDocumentId: "SYNTH-DRAFT-1" })],
  }));
  assert.deepEqual(result.issues.map((issue) => issue.kind), [
    "criteria-document-not-linked",
    "criteria-document-not-found",
    "criteria-document-not-user-reported-reviewed",
  ]);
  assert.deepEqual(result.issues[0], { kind: "criteria-document-not-linked", targetKind: "conductor", targetId: "C1" });
  assert.deepEqual(result.issues[1], { kind: "criteria-document-not-found", targetKind: "electrode", targetId: "E1", documentId: "SYNTH-MISSING-1" });
  assert.deepEqual(result.issues[2], { kind: "criteria-document-not-user-reported-reviewed", targetKind: "test point", targetId: "TP-1", documentId: "SYNTH-DRAFT-1" });
  assert.equal(result.consistent, false);
});

test("a user-reported reviewed document needs a reviewer reference and review date", () => {
  const result = checkEarthingDraft(input({
    criteriaDocuments: [criteriaDocument({ reviewerReference: undefined, reviewedOn: undefined })],
    circuits: [circuit("C1", 2.5)],
    electrodes: [],
  }));
  assert.deepEqual(result.issues, [{
    kind: "criteria-document-review-details-incomplete",
    targetKind: "conductor",
    targetId: "C1",
    documentId: "SYNTH-DESIGN-1",
  }]);
  assert.equal(result.consistent, false);
});

test("duplicate criteria document ids use the first record and are reported", () => {
  const result = checkEarthingDraft(input({
    criteriaDocuments: [criteriaDocument(), criteriaDocument({ title: "Second record", revision: "B" })],
    circuits: [circuit("C1", 2.5)],
    electrodes: [],
  }));
  assert.deepEqual(result.issues, [{ kind: "duplicate-criteria-document-id", documentId: "SYNTH-DESIGN-1" }]);
  assert.equal(result.criteriaLinks[0].title, "Synthetic earthing criteria");
});

test("test points keep their id, location, linked conductor and sourced expected value", () => {
  const point = testPoint();
  const result = checkEarthingDraft(input({
    circuits: [{ ...circuit("C1", 2.5), conductorId: "CPC-1" }],
    testPoints: [point],
  }));
  assert.deepEqual(result.testPoints, [point]);
  assert.equal(result.testPointCount, 1);
  assert.deepEqual(result.issues, []);
  assert.ok(result.exclusions.includes("test-point measurements"));
});

test("duplicate conductor and test-point ids and a test point for an unknown conductor are reported", () => {
  const result = checkEarthingDraft(input({
    circuits: [
      { ...circuit("C1", 2.5), conductorId: "CPC-1" },
      { ...circuit("C2", 2.5), conductorId: "CPC-1" },
    ],
    testPoints: [testPoint(), testPoint(), testPoint({ testPointId: "TP-2", conductorId: "CPC-X" })],
  }));
  assert.deepEqual(result.issues, [
    { kind: "duplicate-conductor-id", conductorId: "CPC-1" },
    { kind: "duplicate-test-point-id", testPointId: "TP-1" },
    { kind: "test-point-conductor-not-found", testPointId: "TP-2", conductorId: "CPC-X" },
  ]);
});

test("test-point criteria require a sourced nonnegative value, unit and complete identifiers", () => {
  assert.throws(() => checkEarthingDraft(input({ testPoints: [testPoint({ expectedValue: { value: 0.4 } })] })));
  assert.throws(() => checkEarthingDraft(input({ testPoints: [testPoint({ expectedValue: op(-0.1) })] })));
  assert.throws(() => checkEarthingDraft(input({ testPoints: [testPoint({ unit: " " })] })));
  assert.throws(() => checkEarthingDraft(input({ testPoints: [testPoint({ location: " " })] })));
  const zero = checkEarthingDraft(input({
    circuits: [{ ...circuit("C1", 2.5), conductorId: "CPC-1" }],
    testPoints: [testPoint({ expectedValue: op(0) })],
  }));
  assert.equal(zero.testPoints[0].expectedValue.value, 0);
});

test("empty lists are valid, so a design with nothing yet entered is not reported as wrong", () => {
  const result = checkEarthingDraft({ circuits: [], electrodes: [], requiredBonds: [], recordedBonds: [] });
  assert.deepEqual(result.issues, []);
});

test("zero or negative figures, a missing source, an empty bond name and extra keys are rejected, input unchanged", () => {
  assert.throws(() => checkEarthingDraft(input({ circuits: [circuit("C1", 0)] })));
  assert.throws(() => checkEarthingDraft(input({ electrodes: [electrode("E1", -1)] })));
  assert.throws(() => checkEarthingDraft(input({ electrodes: [{ electrodeId: "E1", resistanceOhm: { value: 5 }, limitOhm: op(10) }] })));
  assert.throws(() => checkEarthingDraft(input({ requiredBonds: [" "] })));
  assert.throws(() => checkEarthingDraft({ ...input(), extra: 1 }));
  const given = input();
  const snapshot = JSON.stringify(given);
  checkEarthingDraft(given);
  assert.equal(JSON.stringify(given), snapshot);
});
