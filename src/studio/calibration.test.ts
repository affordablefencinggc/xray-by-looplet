import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calibrationCandidateSchema,
  calibrationSchema,
  canvasPointToDocument,
  convertDistanceToMetres,
  createScaleCalibrationCandidate,
  createTwoPointCalibrationCandidate,
  createUnverifiedCalibration,
  documentPointToCanvas,
  getCalibrationForSheet,
  lockCalibration,
  measureCanvasDistanceM,
  reconcileCalibrationCandidates,
  rotatePageRotationDeg,
  sourceBoundCalibrationIssue,
  unlockCalibration,
  areaM2,
  axisScalesOf,
  documentLengthM,
  lockCalibrationAxes,
  type CalibrationCandidate,
  type DocumentToCanvasTransform,
} from "./calibration.ts";
import { axisLockOffer, solveAxisScales } from "./calibrationAxes.ts";
import { createDefaultJob, fencingJobSchema, parseFencingJob } from "./domain.ts";

const provenance = { method: "dimension-label", evidence: "Dimension line reads 10 m", documentId: "doc-1" };
const transform: DocumentToCanvasTransform = { a: 0, b: 2, c: -2, d: 0, e: 100, f: 50 };

function declaredCandidate(id: string, metresPerUnit: number, confidence = 0.8): CalibrationCandidate {
  return calibrationCandidateSchema.parse({
    id,
    source: "declared",
    metresPerUnit,
    confidence,
    inputDistance: null,
    knownDistanceM: null,
    points: null,
    provenance,
  });
}

describe("calibration units and geometry", () => {
  it("converts every supported input unit to metres", () => {
    assert.equal(convertDistanceToMetres(2, "m"), 2);
    assert.equal(convertDistanceToMetres(250, "cm"), 2.5);
    assert.equal(convertDistanceToMetres(2500, "mm"), 2.5);
    assert.equal(convertDistanceToMetres(10, "ft"), 3.048);
    assert.ok(Math.abs(convertDistanceToMetres(12, "in") - 0.3048) < 1e-12);
    assert.throws(() => convertDistanceToMetres(0, "m"), /positive finite/);
    assert.throws(() => convertDistanceToMetres(Number.POSITIVE_INFINITY, "m"), /positive finite/);
  });

  it("round-trips points through an explicit rotated, scaled and translated transform", () => {
    const documentPoint = { x: 3, y: -4 };
    const canvasPoint = documentPointToCanvas(documentPoint, transform);
    assert.deepEqual(canvasPoint, { x: 108, y: 56 });
    assert.deepEqual(canvasPointToDocument(canvasPoint, transform), documentPoint);
    assert.throws(
      () => canvasPointToDocument({ x: 1, y: 1 }, { a: 1, b: 2, c: 2, d: 4, e: 0, f: 0 }),
      /invertible/,
    );
  });

  it("derives a two-point scale from canvas points and explicit input units", () => {
    const candidate = createTwoPointCalibrationCandidate({
      id: "manual-1",
      source: "manual",
      points: [{ x: 100, y: 50 }, { x: 100, y: 70 }],
      distance: { value: 2500, unit: "mm" },
      transform,
      confidence: 1,
      provenance: { method: "two-point", evidence: "Estimator selected endpoints", documentId: "doc-1" },
    });
    assert.equal(candidate.knownDistanceM, 2.5);
    assert.equal(candidate.metresPerUnit, 0.25);

    const calibration = lockCalibration({
      ...createUnverifiedCalibration(4, transform),
      candidates: [candidate],
    });
    assert.equal(measureCanvasDistanceM({ x: 100, y: 50 }, { x: 100, y: 70 }, calibration, 4), 2.5);
    assert.throws(
      () => measureCanvasDistanceM({ x: 100, y: 50 }, { x: 100, y: 70 }, calibration, 3),
      /cannot measure sheet 3/,
    );
  });

  it("rejects zero-length points, singular transforms and inconsistent converted distances", () => {
    assert.throws(() => createTwoPointCalibrationCandidate({
      id: "bad",
      source: "manual",
      points: [{ x: 1, y: 1 }, { x: 1, y: 1 }],
      distance: { value: 1, unit: "m" },
      transform: { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 },
      confidence: 1,
      provenance,
    }), /distinct/);
    assert.equal(calibrationSchema.safeParse({
      ...createUnverifiedCalibration(0),
      transform: { a: 1, b: 2, c: 2, d: 4, e: 0, f: 0 },
    }).success, false);
    assert.equal(calibrationCandidateSchema.safeParse({
      ...declaredCandidate("bad-distance", 1),
      inputDistance: { value: 100, unit: "cm" },
      knownDistanceM: 2,
    }).success, false);
  });
});

describe("calibration candidate trust and locking", () => {
  it("keeps page orientation on candidates and rejects a lock reused in another rotation", () => {
    const candidate = createScaleCalibrationCandidate({
      id: "rotated-scale",
      pageRotationDeg: 90,
      source: "declared",
      metresPerUnit: 0.01,
      confidence: 0.95,
      provenance: { ...provenance, sourceSha256: "a".repeat(64) },
    });
    const locked = lockCalibration({
      ...createUnverifiedCalibration(2),
      pageRotationDeg: 90,
      coordinateSpace: "source-page-v1",
      candidates: [candidate],
    }, candidate.id);

    assert.equal(candidate.pageRotationDeg, 90);
    assert.equal(sourceBoundCalibrationIssue(locked, {
      sheet: 2,
      documentId: "doc-1",
      sourceSha256: "a".repeat(64),
    }), null);
    assert.match(sourceBoundCalibrationIssue({ ...locked, pageRotationDeg: 180 }, {
      sheet: 2,
      documentId: "doc-1",
      sourceSha256: "a".repeat(64),
    }) ?? "", /different page orientation/);
    assert.equal(calibrationSchema.safeParse({ ...locked, pageRotationDeg: 180 }).success, false);
  });

  it("rotates only in quarter turns and defaults migrated records to their original orientation", () => {
    assert.equal(rotatePageRotationDeg(0, "clockwise"), 90);
    assert.equal(rotatePageRotationDeg(90, "clockwise"), 180);
    assert.equal(rotatePageRotationDeg(180, "clockwise"), 270);
    assert.equal(rotatePageRotationDeg(270, "clockwise"), 0);
    assert.equal(rotatePageRotationDeg(0, "counterclockwise"), 270);
  });

  it("creates declared and inferred scale candidates with auditable provenance", () => {
    const declared = createScaleCalibrationCandidate({
      id: "title-block",
      source: "declared",
      metresPerUnit: 0.01,
      confidence: 0.95,
      provenance,
    });
    const inferred = createScaleCalibrationCandidate({
      id: "engine",
      source: "inferred",
      metresPerUnit: 0.01,
      confidence: 0.65,
      provenance: { method: "engine", evidence: "Dimension geometry consensus", documentId: "doc-1" },
    });
    assert.equal(declared.provenance.method, "dimension-label");
    assert.equal(inferred.source, "inferred");
    assert.equal(calibrationCandidateSchema.safeParse({ ...inferred, provenance: { ...inferred.provenance, evidence: "" } }).success, false);
  });

  it("selects deterministically when candidates agree within tolerance", () => {
    const candidates = [
      { ...declaredCandidate("z-declared", 1.002, 0.99), source: "inferred" as const },
      declaredCandidate("b-declared", 1.001, 0.8),
      { ...declaredCandidate("a-manual", 1, 0.7), source: "manual" as const,
        inputDistance: { value: 1, unit: "m" as const }, knownDistanceM: 1,
        points: [{ x: 0, y: 0 }, { x: 1, y: 0 }] as [{ x: number; y: number }, { x: number; y: number }] },
    ];
    const result = reconcileCalibrationCandidates(candidates);
    assert.deepEqual(result, { selectedCandidateId: "a-manual", conflict: null });
    assert.deepEqual(reconcileCalibrationCandidates([...candidates].reverse()), result);
  });

  it("detects conflicts independent of input order and requires explicit resolution", () => {
    const first = declaredCandidate("declared", 1);
    const second = declaredCandidate("inferred", 1.02);
    const expected = reconcileCalibrationCandidates([first, second], null, 0.005);
    assert.equal(expected.selectedCandidateId, null);
    assert.deepEqual(expected.conflict?.candidateIds, ["declared", "inferred"]);
    assert.deepEqual(reconcileCalibrationCandidates([second, first], null, 0.005), expected);

    const unresolved = { ...createUnverifiedCalibration(0), candidates: [first, second] };
    assert.throws(() => lockCalibration(unresolved), /conflict/);
    const locked = lockCalibration(unresolved, "inferred");
    assert.equal(locked.locked, true);
    assert.equal(locked.selectedCandidateId, "inferred");
    assert.equal(locked.metresPerUnit, 1.02);
    assert.equal(locked.conflict, null);
    assert.equal(unlockCalibration(locked).locked, false);
    assert.throws(() => lockCalibration(unresolved, "missing"), /Unknown/);
  });

  it("treats the exact relative tolerance boundary as agreement", () => {
    const upper = 1 / (1 - 0.005);
    assert.equal(reconcileCalibrationCandidates([
      declaredCandidate("one", 1),
      declaredCandidate("upper", upper),
    ], null, 0.005).conflict, null);
  });

  it("enforces candidate, selection, conflict and lock invariants", () => {
    const base = createUnverifiedCalibration(0);
    assert.equal(calibrationSchema.safeParse({ ...base, locked: true }).success, false);
    assert.equal(calibrationSchema.safeParse({ ...base, candidates: [declaredCandidate("same", 1), declaredCandidate("same", 1)] }).success, false);
    assert.equal(calibrationSchema.safeParse({ ...base, selectedCandidateId: "absent" }).success, false);
    assert.equal(calibrationCandidateSchema.safeParse({
      ...declaredCandidate("manual-incomplete", 1),
      source: "manual",
    }).success, false);
  });
});

describe("page-specific job calibration contract", () => {
  it("retrieves calibration only for its page and rejects duplicate page records", () => {
    const pageZero = createUnverifiedCalibration(0);
    const pageTwo = createUnverifiedCalibration(2);
    assert.equal(getCalibrationForSheet([pageZero, pageTwo], 2), pageTwo);
    assert.equal(getCalibrationForSheet([pageZero, pageTwo], 1), null);
    assert.throws(() => getCalibrationForSheet([pageTwo, { ...pageTwo }], 2), /Duplicate/);

    const job = createDefaultJob();
    job.calibrations.push(createUnverifiedCalibration(0));
    const parsed = fencingJobSchema.safeParse(job);
    assert.equal(parsed.success, false);
    if (!parsed.success) assert.match(parsed.error.issues[0].message, /Only one calibration/);
  });

  it("migrates unlocked and valid locked version-1 calibration records", () => {
    const unlocked = createDefaultJob();
    const legacyUnlocked = JSON.parse(JSON.stringify(unlocked));
    legacyUnlocked.schemaVersion = 1;
    delete legacyUnlocked.calibrations[0].transform;
    delete legacyUnlocked.calibrations[0].inputDistance;
    delete legacyUnlocked.calibrations[0].candidates;
    delete legacyUnlocked.calibrations[0].selectedCandidateId;
    delete legacyUnlocked.calibrations[0].conflict;
    assert.deepEqual(parseFencingJob(legacyUnlocked).calibrations[0].transform, { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });

    const legacyLocked = JSON.parse(JSON.stringify(legacyUnlocked));
    Object.assign(legacyLocked.calibrations[0], {
      source: "manual",
      confidence: 1,
      metresPerUnit: 0.25,
      locked: true,
      knownDistanceM: 2.5,
      points: [{ x: 0, y: 0 }, { x: 10, y: 0 }],
    });
    const migrated = parseFencingJob(legacyLocked).calibrations[0];
    assert.equal(migrated.pageRotationDeg, 0);
    assert.equal(migrated.locked, true);
    assert.equal(migrated.selectedCandidateId, "legacy-sheet-0");
    assert.equal(migrated.candidates[0].inputDistance?.unit, "m");
    assert.equal(migrated.candidates[0].provenance.method, "legacy-v1-migration");
  });
});

// ---------------------------------------------------------------------------------------------------------------------
// T-02: a scanned sheet stretched across or down. Two references, one roughly across and one roughly down, give one scale
// for each page axis. They are only used when the person chooses them after the two references conflict.
describe("T-02 separate scales across and down a stretched scan", () => {
  const identity = { a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 };
  const bound = { ...provenance, sourceSha256: "a".repeat(64) };
  const reference = (id: string, points: [{ x: number; y: number }, { x: number; y: number }], metres: number, at = identity) =>
    createTwoPointCalibrationCandidate({ id, source: "manual", points, distance: { value: metres, unit: "m" }, transform: at, confidence: 1, provenance: { ...bound, method: `two-point ${id}` } });
  // A synthetic scan stretched 3% down the page: 1 unit across is 0.01 m, 1 unit down is 0.0103 m.
  const across = reference("across", [{ x: 100, y: 100 }, { x: 600, y: 100 }], 5);
  const down = reference("down", [{ x: 100, y: 100 }, { x: 100, y: 400 }], 3.09);
  const stretched = () => ({ ...createUnverifiedCalibration(0), coordinateSpace: "source-page-v1" as const, candidates: [across, down] });
  const close = (actual: number, expected: number, what: string) => assert.ok(Math.abs(actual - expected) <= 1e-12 * Math.max(1, Math.abs(expected)), `${what}: ${actual} vs ${expected}`);

  it("solves one scale across and one down from a reference along each", () => {
    const solved = solveAxisScales(across, down, identity);
    close(solved.x, 0.01, "across"); close(solved.y, 0.0103, "down"); close(solved.stretch, 0.03, "stretch");
  });

  it("also solves references that are not square to the page, and through a rotated view", () => {
    const sx = 0.0125, sy = 0.0121, real = (dx: number, dy: number) => Math.hypot(dx * sx, dy * sy);
    const a = reference("a", [{ x: 10, y: 20 }, { x: 410, y: 166 }], real(400, 146));
    const b = reference("b", [{ x: 50, y: 30 }, { x: 140, y: 380 }], real(90, 350));
    const solved = solveAxisScales(a, b, identity);
    close(solved.x, sx, "across"); close(solved.y, sy, "down");
    // The same two references picked on a view turned a quarter turn: the scales stay those of the page itself.
    const quarter = { a: 0, b: 1, c: -1, d: 0, e: 800, f: 0 };
    const onView = (points: [{ x: number; y: number }, { x: number; y: number }]) => points.map((p) => documentPointToCanvas(p, quarter)) as [{ x: number; y: number }, { x: number; y: number }];
    const turned = solveAxisScales(reference("a", onView([{ x: 10, y: 20 }, { x: 410, y: 166 }]), real(400, 146), quarter),
      reference("b", onView([{ x: 50, y: 30 }, { x: 140, y: 380 }]), real(90, 350), quarter), quarter);
    close(turned.x, sx, "across, turned view"); close(turned.y, sy, "down, turned view");
  });

  it("refuses references that run the same way, distances no stretch can explain, and a stretch over 10%", () => {
    const along = reference("along", [{ x: 0, y: 500 }, { x: 300, y: 500 }], 3.06);
    assert.throws(() => solveAxisScales(across, along, identity), /mostly across the page and the other mostly down it/);
    const diagonal = reference("diag", [{ x: 0, y: 0 }, { x: 300, y: 300 }], 4.3);
    const otherDiagonal = reference("diag2", [{ x: 0, y: 300 }, { x: 300, y: 0 }], 4.3);
    assert.throws(() => solveAxisScales(diagonal, otherDiagonal, identity), /mostly across the page and the other mostly down it/);
    const steep = reference("steep", [{ x: 0, y: 0 }, { x: 100, y: 173.2 }], 0.5);
    assert.throws(() => solveAxisScales(across, steep, identity), /cannot both be right/);
    const far = reference("far", [{ x: 0, y: 0 }, { x: 0, y: 300 }], 3.6);
    assert.throws(() => solveAxisScales(across, far, identity), /20% apart, more than a scanned sheet is stretched/);
    assert.throws(() => solveAxisScales(across, { ...across, id: "declared", source: "declared", points: null, knownDistanceM: null, inputDistance: null }, identity), /measured between two points/);
  });

  it("offers the choice only while two two-point references conflict", () => {
    const offer = axisLockOffer(reconciled(stretched()));
    assert.ok(offer && "x" in offer, JSON.stringify(offer));
    assert.deepEqual(offer.candidateIds, ["across", "down"]);
    close(offer.y, 0.0103, "down");
    assert.equal(axisLockOffer(reconciled({ ...stretched(), candidates: [across] })), null, "one reference: nothing to offer");
    const agree = reference("agree", [{ x: 100, y: 100 }, { x: 100, y: 400 }], 3);
    assert.equal(axisLockOffer(reconciled({ ...stretched(), candidates: [across, agree] })), null, "references that agree do not conflict");
    const unusable = axisLockOffer(reconciled({ ...stretched(), candidates: [across, reference("along", [{ x: 0, y: 500 }, { x: 300, y: 500 }], 3.09)] }));
    assert.ok(unusable && "reason" in unusable && /mostly down/.test(unusable.reason), JSON.stringify(unusable));
  });

  it("locks both scales; lengths and areas then use each axis, and the lock checks itself against both references", () => {
    const calibration = reconciled(stretched());
    assert.throws(() => lockCalibration(calibration), /conflict/);
    const locked = lockCalibrationAxes(calibration, ["across", "down"]);
    assert.equal(locked.locked, true);
    assert.equal(locked.selectedCandidateId, "across");
    assert.equal(locked.conflict, null);
    assert.equal(locked.metresPerUnit, across.metresPerUnit);
    close(locked.axisScales!.x, 0.01, "across"); close(locked.axisScales!.y, 0.0103, "down");
    assert.deepEqual(locked.axisScales!.candidateIds, ["across", "down"]);
    close(measureCanvasDistanceM({ x: 0, y: 0 }, { x: 100, y: 0 }, locked), 1, "100 units across");
    close(measureCanvasDistanceM({ x: 0, y: 0 }, { x: 0, y: 100 }, locked), 1.03, "100 units down");
    close(measureCanvasDistanceM({ x: 0, y: 0 }, { x: 300, y: 400 }, locked), Math.hypot(3, 4.12), "a diagonal");
    close(documentLengthM({ x: 0, y: 0 }, { x: 0, y: 500 }, locked), 5.15, "document length down");
    close(areaM2(250000, locked), 25.75, "500 x 500 units");
    close(areaM2(250000, lockCalibration({ ...createUnverifiedCalibration(0), candidates: [across] })), 25, "one scale squares it");
    assert.deepEqual(axisScalesOf(locked), { x: locked.axisScales!.x, y: locked.axisScales!.y });
    const expected = { sheet: 0, documentId: "doc-1", sourceSha256: "a".repeat(64) };
    assert.equal(sourceBoundCalibrationIssue(locked, expected), null);
    assert.match(sourceBoundCalibrationIssue({ ...locked, axisScales: { ...locked.axisScales!, y: 0.0104 } }, expected) ?? "", /separate scales no longer match their two references/);
    const otherSource = { ...down, provenance: { ...down.provenance, sourceSha256: "b".repeat(64) } };
    assert.match(sourceBoundCalibrationIssue({ ...locked, candidates: [across, otherSource] }, expected) ?? "", /both references/);
  });

  it("while two references conflict, the paused-measurement sentence names separate scales only when they could be used", () => {
    const expected = { sheet: 0, documentId: "doc-1", sourceSha256: "a".repeat(64) };
    assert.equal(sourceBoundCalibrationIssue(reconciled(stretched()), expected), "Calibration candidates conflict; select one explicitly, or lock separate scales across and down for a stretched scan, before measuring.");
    const sameWay = reference("along", [{ x: 0, y: 500 }, { x: 300, y: 500 }], 3.09);
    assert.equal(sourceBoundCalibrationIssue(reconciled({ ...stretched(), candidates: [across, sameWay] }), expected), "Calibration candidates conflict; select one explicitly before measuring.");
  });

  it("keeps the record honest: an ordinary lock, an unlock and a choice of one reference clear the two scales", () => {
    const locked = lockCalibrationAxes(reconciled(stretched()), ["across", "down"]);
    assert.equal("axisScales" in unlockCalibration(locked), false);
    assert.equal("axisScales" in lockCalibration(locked, "down"), false);
    const parsed = calibrationSchema.parse(JSON.parse(JSON.stringify(locked)));
    close(parsed.axisScales!.y, 0.0103, "survives a save and load");
    assert.equal(calibrationSchema.safeParse({ ...locked, axisScales: { ...locked.axisScales!, candidateIds: ["across", "missing"] } }).success, false);
    assert.equal(calibrationSchema.safeParse({ ...locked, selectedCandidateId: "down" }).success, false, "the first reference is the selected one");
    assert.equal(calibrationSchema.safeParse({ ...locked, axisScales: { ...locked.axisScales!, x: -1 } }).success, false);
    assert.equal("axisScales" in lockCalibration({ ...createUnverifiedCalibration(0), candidates: [across] }), false, "an ordinary lock adds no field");
  });
});

function reconciled<T extends ReturnType<typeof createUnverifiedCalibration>>(calibration: T): T {
  const result = reconcileCalibrationCandidates(calibration.candidates);
  return { ...calibration, selectedCandidateId: result.selectedCandidateId, conflict: result.conflict };
}
