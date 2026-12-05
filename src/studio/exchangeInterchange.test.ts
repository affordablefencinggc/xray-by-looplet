import test from "node:test";
import assert from "node:assert/strict";
import {
  API_VERSION,
  computeBackoffMs,
  computeIdempotencyKey,
  createEmptyWebhookLog,
  dispatchWebhookEvent,
  exportStepAp214Solid,
  loadWebhookLog,
  parseAndVerifyStepAp214,
  reconcileConsultantReturn,
  WEBHOOK_LOG_STORAGE_KEY,
  type IssuedExchangePackage,
  type SolidBoxSpec,
} from "./exchangeInterchange.ts";

test("V-13: consultant return reconciliation validates package ID, baseRevision, duplicate IDs, diffs, and staleBaseConflict", () => {
  const issued: IssuedExchangePackage = {
    packageId: "pkg-str-01",
    issuedRevision: 2,
    discipline: "Structural",
    elements: [
      { id: "E-1", label: "Beam 1", spec: "250UB31.4", quantity: 4 },
      { id: "E-2", label: "Column 1", spec: "150SHS5.0", quantity: 2 },
    ],
  };

  const wrongPkg = reconcileConsultantReturn(issued, {
    packageId: "pkg-other",
    baseRevision: 2,
    consultantName: "Consult",
    elements: [],
  });
  assert.equal(wrongPkg.ok, false);

  const zeroRev = reconcileConsultantReturn(issued, {
    packageId: "pkg-str-01",
    baseRevision: 0,
    consultantName: "Consult",
    elements: [],
  });
  assert.equal(zeroRev.ok, false);

  const futureRev = reconcileConsultantReturn(issued, {
    packageId: "pkg-str-01",
    baseRevision: 3,
    consultantName: "Consult",
    elements: [],
  });
  assert.equal(futureRev.ok, false);

  const dupReturn = reconcileConsultantReturn(issued, {
    packageId: "pkg-str-01",
    baseRevision: 2,
    consultantName: "Consult",
    elements: [
      { id: "E-1", label: "Beam 1", spec: "250UB31.4", quantity: 4 },
      { id: "E-1", label: "Beam 1 dup", spec: "250UB31.4", quantity: 4 },
    ],
  });
  assert.equal(dupReturn.ok, false);

  const dupIssued = reconcileConsultantReturn(
    {
      ...issued,
      elements: [
        { id: "E-1", label: "Beam 1", spec: "250UB31.4", quantity: 4 },
        { id: "E-1", label: "Beam 1b", spec: "250UB31.4", quantity: 4 },
      ],
    },
    {
      packageId: "pkg-str-01",
      baseRevision: 2,
      consultantName: "Consult",
      elements: [],
    },
  );
  assert.equal(dupIssued.ok, false);

  const reconciled = reconcileConsultantReturn(issued, {
    packageId: "pkg-str-01",
    baseRevision: 1,
    consultantName: "Apex Structural",
    elements: [
      { id: "E-1", label: "Perimeter Beam 1", spec: "310UB40.4", quantity: 6 },
      { id: "E-3", label: "Anchor Plate", spec: "M20", quantity: 8 },
    ],
  });
  assert.equal(reconciled.ok, true);
  if (reconciled.ok) {
    assert.equal(reconciled.staleBaseConflict, true);
    assert.equal(reconciled.added.length, 1);
    assert.equal(reconciled.added[0].id, "E-3");
    assert.equal(reconciled.removed.length, 1);
    assert.equal(reconciled.removed[0].id, "E-2");
    assert.equal(reconciled.modified.length, 1);
    assert.deepEqual(reconciled.modified[0].changedFields, ["label", "spec", "quantity"]);
    assert.equal(reconciled.requiresReview, true);
  }
  // Issued package remains unmutated
  assert.equal(issued.elements.length, 2);
});

test("I-06: STEP AP214 ASCII solid export and independent B-rep parser verify geometry and reject tampering", () => {
  const spec: SolidBoxSpec = {
    id: "POST-65-2400",
    name: "Fence Bay Solid",
    widthMm: 2400,
    depthMm: 65,
    heightMm: 1800,
    toleranceMm: 0.05,
  };

  const stepText = exportStepAp214Solid(spec);
  assert.ok(stepText.startsWith("ISO-10303-21;"));
  assert.ok(stepText.endsWith("END-ISO-10303-21;"));
  assert.ok(stepText.includes("SI_UNIT(.MILLI.,.METRE.)"));
  assert.ok(stepText.includes("MANIFOLD_SOLID_BREP"));
  assert.ok(stepText.includes("CLOSED_SHELL"));

  const verified = parseAndVerifyStepAp214(stepText, spec);
  assert.equal(verified.ok, true);
  if (verified.ok) {
    assert.equal(verified.productId, "POST-65-2400");
    assert.equal(verified.productName, "Fence Bay Solid");
    assert.equal(verified.faceCount, 6);
    assert.equal(verified.vertexCount, 8);
    assert.equal(verified.recoveredWidthMm, 2400);
    assert.equal(verified.recoveredDepthMm, 65);
    assert.equal(verified.recoveredHeightMm, 1800);
    assert.equal(verified.recoveredToleranceMm, 0.05);
    assert.match(verified.note, /ISO 10303-21:2016/);
  }

  // Missing SI_UNIT(.MILLI.,.METRE.) rejected
  const wrongUnit = stepText.replace("SI_UNIT(.MILLI.,.METRE.)", "SI_UNIT($,.METRE.)");
  assert.equal(parseAndVerifyStepAp214(wrongUnit, spec).ok, false);

  // Tampered coordinate outside tolerance rejected
  const wrongDim = stepText.replace("CARTESIAN_POINT('',(2400.,65.,1800.))", "CARTESIAN_POINT('',(2405.,65.,1800.))");
  assert.equal(parseAndVerifyStepAp214(wrongDim, spec).ok, false);

  // Disconnected/missing face rejected
  const missingFace = stepText.replace(/CLOSED_SHELL\('BoxShell',\(([^)]+)\)\)/, (_m, inner) => {
    const firstFive = String(inner).split(",").slice(0, 5).join(",");
    return `CLOSED_SHELL('BoxShell',(${firstFive}))`;
  });
  assert.equal(parseAndVerifyStepAp214(missingFace, spec).ok, false);
});

test("I-12: versioned API webhook dispatch uses SHA-256 idempotency, exponential backoff, and durable localStorage ack deduplication", () => {
  assert.equal(API_VERSION, "2026-12-01");

  const k1 = computeIdempotencyKey(API_VERSION, "takeoff.revision.issued", "PROJ-101", 1);
  const k2 = computeIdempotencyKey(API_VERSION, "takeoff.revision.issued", "PROJ-101", 1);
  const k3 = computeIdempotencyKey(API_VERSION, "takeoff.revision.issued", "PROJ-101", 2);
  assert.equal(k1, k2);
  assert.match(k1, /^[a-f0-9]{64}$/);
  assert.notEqual(k1, k3);

  assert.equal(computeBackoffMs(1), 500);
  assert.equal(computeBackoffMs(2), 1000);
  assert.equal(computeBackoffMs(3), 2000);
  assert.equal(computeBackoffMs(4), 4000);
  assert.equal(computeBackoffMs(5), 8000);
  assert.equal(computeBackoffMs(6), 16000);
  assert.equal(computeBackoffMs(7), 16000);

  const mem = new Map<string, string>();
  const storage = {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => {
      mem.set(k, v);
    },
  };

  let state = createEmptyWebhookLog();
  const input = { eventType: "takeoff.revision.issued", entityId: "PROJ-101", revision: 1 };

  state = dispatchWebhookEvent(state, input, "transient-503", "2026-12-06T00:00:01Z", storage);
  assert.equal(state.deliveries[0].status, "retry-scheduled");
  assert.equal(state.deliveries[0].attempt, 1);
  assert.equal(state.deliveries[0].backoffMs, 500);

  state = dispatchWebhookEvent(state, input, "transient-503", "2026-12-06T00:00:02Z", storage);
  assert.equal(state.deliveries[1].status, "retry-scheduled");
  assert.equal(state.deliveries[1].attempt, 2);
  assert.equal(state.deliveries[1].backoffMs, 1000);

  state = dispatchWebhookEvent(state, input, "200-ok", "2026-12-06T00:00:03Z", storage);
  assert.equal(state.deliveries[2].status, "acknowledged");
  assert.equal(state.deliveries[2].attempt, 3);
  assert.equal(state.deliveries[2].ackId, `ack_${k1.slice(0, 12)}`);
  assert.ok(mem.has(WEBHOOK_LOG_STORAGE_KEY));

  // Simulate reload from localStorage and verify durable ack deduplicates subsequent dispatch
  const reloaded = loadWebhookLog(storage);
  const afterDup = dispatchWebhookEvent(reloaded, input, "200-ok", "2026-12-06T00:00:04Z", storage);
  assert.equal(afterDup.deliveries.length, 4);
  assert.equal(afterDup.deliveries[3].status, "deduplicated");
  assert.equal(afterDup.deliveries[3].attempt, 0);
  assert.equal(afterDup.deliveries[3].backoffMs, 0);
  assert.equal(afterDup.deliveries[3].ackId, `ack_${k1.slice(0, 12)}`);
});

test("I-06 regression: parseAndVerifyStepAp214 rejects inward tampered vertex and duplicate CLOSED_SHELL face references", () => {
  const spec: SolidBoxSpec = {
    id: "POST-65-2400",
    name: "Fence Bay Solid",
    widthMm: 2400,
    depthMm: 65,
    heightMm: 1800,
    toleranceMm: 0.05,
  };
  const stepText = exportStepAp214Solid(spec);

  // Inward vertex tamper by 10mm (exceeds 0.05mm tolerance) while other corners still span 0..2400
  const inwardTamper = stepText.replace("CARTESIAN_POINT('',(2400.,65.,1800.))", "CARTESIAN_POINT('',(2390.,65.,1800.))");
  assert.equal(parseAndVerifyStepAp214(inwardTamper, spec).ok, false);

  // Duplicate face references in CLOSED_SHELL (bottom + top repeated 3x each = 6 refs covering all 8 vertices, missing 4 side faces)
  const shellMatch = /CLOSED_SHELL\('BoxShell',\(([^)]+)\)\)/.exec(stepText);
  assert.ok(shellMatch);
  const faceRefs = shellMatch[1].split(",");
  const dupFaces = stepText.replace(
    shellMatch[0],
    `CLOSED_SHELL('BoxShell',(${faceRefs[0]},${faceRefs[1]},${faceRefs[0]},${faceRefs[1]},${faceRefs[0]},${faceRefs[1]}))`,
  );
  assert.equal(parseAndVerifyStepAp214(dupFaces, spec).ok, false);
});
