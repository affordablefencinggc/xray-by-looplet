import assert from "node:assert/strict";
import test from "node:test";
import { electricalIssueSentence } from "./electricalIssueText.ts";

test("each known electrical issue reads as one plain sentence naming what to look at", () => {
  assert.equal(electricalIssueSentence({ kind: "duplicate-circuit", circuitId: "C1" }), "Circuit C1 is listed more than once. Only the first entry is counted.");
  assert.equal(electricalIssueSentence({ kind: "declared-total-mismatch", boardId: "DB-1", declaredKw: 3.5, computedKw: 4 }), "Board DB-1: the declared total is 3.5 kW but the circuits add up to 4 kW.");
  assert.equal(electricalIssueSentence({ kind: "declared-total-unknown-board", boardId: "DB-9" }), "A declared total names board DB-9, which has no circuits.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-declared-total", boardId: "DB-1" }), "Board DB-1 has more than one declared total.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-board", boardId: "DB-1" }), "Board DB-1 is listed more than once. Only the first entry is used.");
  assert.equal(electricalIssueSentence({ kind: "unknown-board", boardId: "DB-9", circuitId: "C1" }), "Circuit C1 is placed on board DB-9, which is not in the list of boards.");
  assert.equal(electricalIssueSentence({ kind: "way-out-of-range", boardId: "DB-1", circuitId: "C1", wayNumber: 9, totalWays: 6 }), "Circuit C1 is on way 9, but board DB-1 only has 6 ways.");
  assert.equal(electricalIssueSentence({ kind: "way-used-twice", boardId: "DB-1", wayNumber: 1, circuitIds: ["C1", "C2"] }), "Board DB-1 way 1 is used by C1 and C2.");
  assert.match(electricalIssueSentence({ kind: "circuit-on-several-ways", circuitId: "C1" }), /^Circuit C1 is placed on more than one way\./);
});

test("phase imbalance issue names the board, phases, user threshold, source and exact way", () => {
  assert.equal(electricalIssueSentence({
    kind: "phase-imbalance-exceeds-threshold",
    boardId: "DB-1",
    heaviestPhase: "L1",
    lightestPhase: "L2",
    imbalancePercent: 66.666,
    thresholdPercent: 20,
    thresholdSourceReference: "Synthetic balance schedule, revision A",
    wayReferences: [{ circuitId: "C1", wayNumber: 1 }],
  }), "Board DB-1: the connected-load imbalance is 66.7%, with L1 heaviest and L2 lightest, above your 20% threshold from Synthetic balance schedule, revision A; check DB-1 way 1 (circuit C1).");
});

test("controls I/O findings name the supplied identifiers and sources", () => {
  assert.equal(electricalIssueSentence({ kind: "incomplete-control-tag-mapping", tag: "AI-101", missingFields: ["terminal", "channel"], sourceReference: "Schedule A, row 2" }), "Tag AI-101 needs terminal, channel before its mapping is complete. Source: Schedule A, row 2.");
  assert.equal(electricalIssueSentence({ kind: "unmapped-control-channel", device: "PLC-1", terminal: "TB-1", channel: "AI-1", sourceReference: "Schedule A, row 3" }), "Device PLC-1 terminal TB-1 channel AI-1 has no tag mapping. Source: Schedule A, row 3.");
  assert.equal(electricalIssueSentence({ kind: "incomplete-control-channel", device: "", terminal: "TB-1", channel: "AI-1", missingFields: ["device"], sourceReference: "Schedule A, row 4" }), "An untagged controls row is missing device. Source: Schedule A, row 4.");
  assert.equal(electricalIssueSentence({ kind: "missing-control-source", tag: "AI-101", device: "PLC-1", channel: "AI-1" }), "The controls row for tag AI-101, device PLC-1 and channel AI-1 has no source reference.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-control-tag", tag: "AI-101", sourceReferences: ["Schedule A, row 2", "Schedule B, row 8"] }), "Tag AI-101 appears more than once in Schedule A, row 2; Schedule B, row 8. Check which supplied mapping applies.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-control-channel", device: "PLC-1", channel: "AI-1", tags: ["AI-101", "AI-102"], sourceReferences: ["Schedule A, row 2", "Schedule A, row 9"] }), "Device PLC-1 channel AI-1 is assigned more than once to tags AI-101, AI-102 in Schedule A, row 2; Schedule A, row 9. Check the supplied mapping.");
});

test("telecom findings name the unresolved identifiers and supplied sources", () => {
  assert.equal(electricalIssueSentence({ kind: "incomplete-telecom-port", portId: "P-1", missingFields: ["deviceId"], sourceReference: "ports.csv, line 3" }), "Port P-1 needs deviceId before it can be traced. Source: ports.csv, line 3.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-telecom-port", portId: "P-1", sourceReferences: ["ports.csv, line 3", "ports.csv, line 8"] }), "Port P-1 appears more than once in ports.csv, line 3; ports.csv, line 8. Resolve the supplied records before calculating a fibre budget.");
  assert.equal(electricalIssueSentence({ kind: "incomplete-telecom-fibre", fibreId: "F-1", missingFields: ["toPortId"], sourceReference: "fibres.csv, line 4" }), "Fibre F-1 needs toPortId before it can be traced. Source: fibres.csv, line 4.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-telecom-fibre", fibreId: "F-1", sourceReferences: ["A, line 1", "B, line 2"] }), "Fibre F-1 appears more than once in A, line 1; B, line 2. Resolve the supplied records before calculating a budget.");
  assert.equal(electricalIssueSentence({ kind: "unresolved-telecom-fibre-port", fibreId: "F-1", portId: "P-9", reason: "not-listed", sourceReference: "fibres.csv, line 4" }), "Fibre F-1 names port P-9, which is not listed. Fibre source: fibres.csv, line 4.");
  assert.equal(electricalIssueSentence({ kind: "invalid-telecom-number", fibreId: "F-1", field: "length in km", value: "1e3", reason: "invalid", sourceReference: "route.csv, line 2" }), "Fibre F-1 has an unsupported length in km value of 1e3; enter a positive decimal. Source: route.csv, line 2.");
  assert.equal(electricalIssueSentence({ kind: "incomplete-telecom-splice", spliceId: "S-1", fibreId: "F-1", missingFields: ["sourceReference"], sourceReference: "" }), "Splice S-1 needs sourceReference before it can be traced.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-telecom-splice", spliceId: "S-1", sourceReferences: ["splice.csv, line 2", "splice.csv, line 3"] }), "Splice S-1 appears more than once in splice.csv, line 2; splice.csv, line 3. Resolve the supplied records before calculating a budget.");
  assert.equal(electricalIssueSentence({ kind: "splice-for-unknown-telecom-fibre", spliceId: "S-9", fibreId: "F-9", sourceReference: "splice.csv, line 9" }), "Splice S-9 names fibre F-9, which is not in the fibre list. Source: splice.csv, line 9.");
  assert.equal(electricalIssueSentence({ kind: "missing-telecom-loss-source", field: "loss per km" }), "Enter the source reference for loss per km before calculating a loss budget.");
  assert.equal(electricalIssueSentence({ kind: "invalid-telecom-loss-input", field: "loss per km", value: "-1", reason: "invalid", sourceReference: "loss.csv, row 1" }), "loss per km has an unsupported value of -1; enter a non-negative decimal. Source: loss.csv, row 1.");
  assert.equal(electricalIssueSentence({ kind: "telecom-loss-overflow", fibreId: "F-1", sourceReferences: ["fibre row", "loss row"] }), "The loss calculation for fibre F-1 is outside the supported numeric range using fibre row; loss row.");
});
test("security schedule findings name supplied device identifiers and sources", () => {
  assert.equal(electricalIssueSentence({ kind: "incomplete-security-coverage", deviceId: "CAM-01", missingFields: ["area", "sourceReference"], sourceReference: "Plan A, line 4" }), "Device CAM-01 needs area, sourceReference before its supplied record is complete. Source: Plan A, line 4.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-security-device-id", deviceId: "CAM-01", sourceReferences: ["Plan A, line 4", "Plan B, line 8"] }), "Device CAM-01 appears more than once in Plan A, line 4; Plan B, line 8. Check which supplied record applies.");
});
test("the lighting issues read as plain sentences too", () => {
  assert.equal(electricalIssueSentence({ kind: "duplicate-fixture-type-id", fixtureTypeId: "LED-A" }), "Fixture type LED-A is listed more than once. Only the first entry is used.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-room-id", roomId: "R1" }), "Room R1 is listed more than once. Only the first entry is counted.");
  assert.equal(electricalIssueSentence({ kind: "room-uses-unknown-fixture-type", roomId: "R1", fixtureTypeId: "LED-Z" }), "Room R1 uses fixture type LED-Z, which is not in the list of fixture types.");
  assert.equal(electricalIssueSentence({ kind: "average-lux-below-target", roomId: "R1", averageLux: 234.56789, targetLux: 300 }), "Room R1: the average is 234.6 lux, below your target of 300 lux.");
  assert.equal(electricalIssueSentence({ kind: "factors-missing-result-unknown", roomId: "R1" }), "Room R1: no result, because the utilisation or maintenance factor was not entered. It is not assumed to be 1.");
  assert.equal(electricalIssueSentence({ kind: "reference-average-lux-outside-tolerance", roomId: "R1", averageLux: 384, measuredAverageLux: 390, toleranceLux: 5 }), "Room R1: the calculated average is 384 lux, which differs from the supplied measured average of 390 lux by more than the supplied tolerance of 5 lux.");
  assert.equal(electricalIssueSentence({ kind: "reference-average-lux-result-unknown", roomId: "R1" }), "Room R1: the supplied measured average cannot be compared because the lumen-method average is unknown. Enter the missing fixture and calculation inputs first.");
});

test("the protection issues read as plain sentences too", () => {
  assert.equal(electricalIssueSentence({ kind: "fault-assumption-set-not-recorded" }), "No revisioned fault assumption set is attached. Add the supplied set id, revision and source reference before treating this comparison as version-bound.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-circuit-id", circuitId: "C1" }), "Circuit C1 is listed more than once. Only the first entry is used.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-device-id", deviceId: "D1" }), "Device D1 is listed more than once. Only the first entry is used.");
  assert.equal(electricalIssueSentence({ kind: "device-for-unknown-circuit", deviceId: "D1", circuitId: "C9" }), "Device D1 protects circuit C9, which is not in the list of circuits.");
  assert.equal(electricalIssueSentence({ kind: "circuit-has-no-device", circuitId: "C2" }), "Circuit C2 has no protective device listed.");
  assert.equal(electricalIssueSentence({ kind: "unknown-upstream-device", deviceId: "D1", upstreamDeviceId: "X" }), "Device D1 names X as its upstream device, which is not in the list of devices.");
  assert.equal(electricalIssueSentence({ kind: "device-is-its-own-upstream", deviceId: "D1" }), "Device D1 is listed as its own upstream device.");
  assert.equal(electricalIssueSentence({ kind: "upstream-chain-loops", deviceId: "D1" }), "Device D1 is part of a loop: following its upstream devices leads back to itself.");
  assert.equal(electricalIssueSentence({ kind: "rating-below-design-current", deviceId: "D1", ratingA: 10, designCurrentA: 16 }), "Device D1 is rated 10 A, below the circuit design current of 16 A.");
  assert.equal(electricalIssueSentence({ kind: "rating-above-cable-capacity", deviceId: "D1", ratingA: 32, cableCapacityA: 25 }), "Device D1 is rated 32 A, above the cable capacity of 25 A.");
  assert.equal(electricalIssueSentence({ kind: "breaking-capacity-below-fault-level", deviceId: "D1", breakingCapacityKa: 4.5, prospectiveFaultKa: 6 }), "Device D1 has a breaking capacity of 4.5 kA, below the stated fault level of 6 kA.");
  assert.equal(electricalIssueSentence({ kind: "downstream-rating-not-below-upstream", deviceId: "D", ratingA: 20, upstreamDeviceId: "U", upstreamRatingA: 20 }), "Device D (20 A) is not rated below its upstream device U (20 A).");
});

test("the earthing issues read as plain sentences too", () => {
  assert.equal(electricalIssueSentence({ kind: "duplicate-electrode-id", electrodeId: "E1" }), "Electrode E1 is listed more than once. Only the first entry is used.");
  assert.equal(electricalIssueSentence({ kind: "no-protective-conductor-recorded", circuitId: "C1" }), "Circuit C1 has no protective conductor recorded. It is not taken as adequate.");
  assert.equal(electricalIssueSentence({ kind: "protective-conductor-below-minimum", circuitId: "C1", mm2: 1.5, requiredMinimumMm2: 2.5 }), "Circuit C1: the protective conductor is 1.5 mm2, below your required minimum of 2.5 mm2.");
  assert.equal(electricalIssueSentence({ kind: "electrode-resistance-above-limit", electrodeId: "E1", resistanceOhm: 12, limitOhm: 10 }), "Electrode E1: 12 ohm is above your limit of 10 ohm.");
  assert.equal(electricalIssueSentence({ kind: "required-bond-not-recorded", item: "gas" }), "gas is on your list of required bonds but is not recorded as bonded.");
  assert.equal(electricalIssueSentence({ kind: "recorded-bond-not-required", item: "Gas" }), "Gas is recorded as bonded but is not on your list of required bonds.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-required-bond", item: "water" }), "water is listed more than once among the required bonds.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-recorded-bond", item: "water" }), "water is listed more than once among the recorded bonds.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-conductor-id", conductorId: "CPC-1" }), "Conductor CPC-1 is listed more than once. Only the first entry is linked.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-test-point-id", testPointId: "TP-1" }), "Test point TP-1 is listed more than once. Only the first entry is linked.");
  assert.equal(electricalIssueSentence({ kind: "test-point-conductor-not-found", testPointId: "TP-2", conductorId: "CPC-X" }), "Test point TP-2 links conductor CPC-X, which is not in the conductor list.");
});

test("earthing criteria document findings say which link or review detail to fix", () => {
  assert.equal(electricalIssueSentence({ kind: "duplicate-criteria-document-id", documentId: "EL-1" }), "Criteria document EL-1 is listed more than once. Only the first entry is used.");
  assert.equal(electricalIssueSentence({ kind: "criteria-document-not-linked", targetKind: "conductor", targetId: "C1" }), "The conductor minimum for circuit C1 has no linked design criteria document. Add a document id and revision with its source reference.");
  assert.equal(electricalIssueSentence({ kind: "criteria-document-not-found", targetKind: "electrode", targetId: "E1", documentId: "EL-9" }), "The limit for electrode E1 links design criteria document EL-9, which is not listed. Add that document record or choose a listed id.");
  assert.equal(electricalIssueSentence({ kind: "criteria-document-not-user-reported-reviewed", targetKind: "test point", targetId: "TP-1", documentId: "EL-2" }), "Design criteria document EL-2 linked to test point TP-1 is not marked as reviewed by you. Update its review status or choose another document.");
  assert.equal(electricalIssueSentence({ kind: "criteria-document-review-details-incomplete", targetKind: "conductor", targetId: "C1", documentId: "EL-2" }), "Design criteria document EL-2 linked to the conductor minimum for circuit C1 is marked reviewed but needs a reviewer reference and review date.");
});

test("an unrequired test result that looks like a required test says how the two differ", () => {
  assert.equal(
    electricalIssueSentence({ kind: "result-for-unrequired-test", resultId: "R1", circuitId: "c1", testType: "insulation", looksLike: { circuitId: "C1", testType: "insulation" } }),
    "Test result R1 is for the insulation test on circuit c1, which is not on your list of required tests. It differs from the required insulation test on circuit C1 only in letter case or invisible characters.",
  );
  assert.equal(
    electricalIssueSentence({ kind: "result-for-unrequired-test", resultId: "R1", circuitId: "C1", testType: "Insulation", looksLike: { circuitId: "C1", testType: "insulation" } }),
    "Test result R1 is for the Insulation test on circuit C1, which is not on your list of required tests. It differs from the required insulation test on circuit C1 only in letter case or invisible characters.",
  );
  assert.equal(
    electricalIssueSentence({ kind: "result-for-unrequired-test", resultId: "R9", circuitId: "C2", testType: "loop" }),
    "Test result R9 is for the loop test on circuit C2, which is not on your list of required tests.",
  );
});

test("the test record issues read as plain sentences too", () => {
  assert.equal(electricalIssueSentence({ kind: "duplicate-requirement", circuitId: "C1", testType: "insulation" }), "The insulation test on circuit C1 is listed as required more than once. Only the first entry is used.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-result-id", resultId: "R1" }), "Test result R1 is listed more than once. Only the first entry is used.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-instrument-id", instrumentId: "I1" }), "Instrument I1 is listed more than once. Only the first entry is used.");
  assert.equal(electricalIssueSentence({ kind: "result-for-unrequired-test", resultId: "R9", circuitId: "C2", testType: "loop" }), "Test result R9 is for the loop test on circuit C2, which is not on your list of required tests.");
  assert.equal(electricalIssueSentence({ kind: "required-test-has-no-result", circuitId: "C1", testType: "loop" }), "The loop test on circuit C1 is required but has no result.");
  assert.equal(electricalIssueSentence({ kind: "unit-differs-from-limit", resultId: "R1", resultUnit: "kOhm", limitUnit: "MOhm" }), "Test result R1 is in kOhm but your limit is in MOhm. It is not converted.");
  assert.equal(electricalIssueSentence({ kind: "result-fails-limit", resultId: "R1", measured: 0.5, direction: "at-least", limit: 1 }), "Test result R1: 0.5 is not at least your limit of 1.");
  assert.equal(electricalIssueSentence({ kind: "result-fails-limit", resultId: "R2", measured: 1.6, direction: "at-most", limit: 1.5 }), "Test result R2: 1.6 is not at most your limit of 1.5.");
  assert.equal(electricalIssueSentence({ kind: "unknown-instrument", resultId: "R1", instrumentId: "I9" }), "Test result R1 used instrument I9, which is not in the list of instruments.");
  assert.equal(electricalIssueSentence({ kind: "instrument-calibration-expired-at-test", resultId: "R1", instrumentId: "I1", calibrationDueOn: "2026-10-19", testedOn: "2026-10-20" }), "Test result R1: instrument I1 was due for calibration on 2026-10-19, before the test on 2026-10-20.");
});

test("the solar, battery and charging issues read as plain sentences too", () => {
  assert.equal(electricalIssueSentence({ kind: "duplicate-inverter-id", inverterId: "INV1" }), "Inverter INV1 is listed more than once. Only the first entry is used.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-string-id", stringId: "S1" }), "String S1 is listed more than once. Only the first entry is used.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-battery-id", batteryId: "B1" }), "Battery B1 is listed more than once. Only the first entry is used.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-charger-id", chargerId: "EV1" }), "Charger EV1 is listed more than once. Only the first entry is used.");
  assert.equal(electricalIssueSentence({ kind: "string-for-unknown-inverter", stringId: "S1", inverterId: "INV9" }), "String S1 is connected to inverter INV9, which is not in the list of inverters.");
  assert.equal(electricalIssueSentence({ kind: "string-voltage-above-inverter-limit", stringId: "S1", stringVocV: 630, maxDcInputV: 600 }), "String S1: 630 V at the coldest temperature is above the inverter maximum of 600 V.");
  assert.equal(electricalIssueSentence({ kind: "string-voltage-above-inverter-limit", stringId: "S1", stringVocV: 600.0012, maxDcInputV: 600 }), "String S1: 600.0012 V at the coldest temperature is above the inverter maximum of 600 V.");
  assert.equal(electricalIssueSentence({ kind: "array-power-above-inverter-dc-limit", inverterId: "INV1", arrayKw: 8, maxDcInputKw: 6.6 }), "Inverter INV1: the array is 8 kW, above its maximum DC input of 6.6 kW.");
  assert.equal(electricalIssueSentence({ kind: "array-power-above-inverter-dc-limit", inverterId: "INV1", arrayKw: 6.0000015, maxDcInputKw: 6 }), "Inverter INV1: the array is 6.0000015 kW, above its maximum DC input of 6 kW.");
  assert.equal(electricalIssueSentence({ kind: "inverter-has-no-strings", inverterId: "INV1" }), "Inverter INV1 has no strings listed, so its array power is unknown.");
  assert.equal(electricalIssueSentence({ kind: "charger-load-above-supply", chargerLoadKw: 7.4, chargerSupplyKw: 6 }), "The chargers need 7.4 kW at your simultaneity, above the supply of 6 kW.");
  assert.equal(electricalIssueSentence({ kind: "charger-load-above-supply", chargerLoadKw: 7.4001, chargerSupplyKw: 7.4 }), "The chargers need 7.4001 kW at your simultaneity, above the supply of 7.4 kW.");
});

test("a way used twice still reads sensibly when the circuit list is missing", () => {
  assert.equal(electricalIssueSentence({ kind: "way-used-twice", boardId: "DB-1", wayNumber: 2 }), "Board DB-1 way 2 is used by two circuits.");
});

test("an issue this does not know is still shown by its kind and fields, never hidden or blank", () => {
  assert.equal(electricalIssueSentence({ kind: "something-new", circuitId: "C7", value: 3 }), "something-new (circuitId: C7, value: 3)");
  assert.equal(electricalIssueSentence({ kind: "something-bare" }), "something-bare");
});

test("no known sentence contains raw JSON or the issue kind", () => {
  const kinds = ["duplicate-circuit", "declared-total-mismatch", "declared-total-unknown-board", "duplicate-declared-total", "duplicate-board", "unknown-board", "way-out-of-range", "way-used-twice", "circuit-on-several-ways"];
  for (const kind of kinds) {
    const text = electricalIssueSentence({ kind, circuitId: "C1", boardId: "DB-1", wayNumber: 1, totalWays: 6, declaredKw: 1, computedKw: 2, circuitIds: ["C1", "C2"] });
    assert.ok(!text.includes(kind) && !text.includes("{"), `${kind}: ${text}`);
  }
});

test("each circuit-to-board join issue reads as one plain sentence", () => {
  assert.equal(electricalIssueSentence({ kind: "assigned-circuit-not-in-registry", circuitId: "C7", boardId: "DB-1", wayNumber: 3 }), "Way 3 on board DB-1 is given to circuit C7, which is not in the load schedule.");
  assert.equal(electricalIssueSentence({ kind: "assigned-to-other-board", circuitId: "C2", registryBoardId: "DB-1", assignedBoardId: "DB-9", wayNumber: 2 }), "Circuit C2 belongs to board DB-1 in the load schedule, but way 2 on board DB-9 is given to it.");
  assert.equal(electricalIssueSentence({ kind: "circuit-has-no-way", circuitId: "C2", boardId: "DB-1" }), "Circuit C2 is on board DB-1 in the load schedule but has no way in the board schedule.");
});

test("each circuit identity issue reads as one plain sentence", () => {
  assert.equal(electricalIssueSentence({ kind: "duplicate-reference", documentId: "E-01", circuitId: "C1" }), "E-01 mentions circuit C1 more than once. Only the first mention is used.");
  assert.equal(electricalIssueSentence({ kind: "unknown-circuit", documentId: "E-01", circuitId: "C9" }), "E-01 mentions circuit C9, which is not in the circuit list.");
  assert.equal(electricalIssueSentence({ kind: "unknown-circuit", documentId: "E-01", circuitId: "C9", sourceReference: "Imported from stale.csv, line 8" }), "E-01 mentions circuit C9, which is not in the circuit list. Source: Imported from stale.csv, line 8.");
  assert.equal(electricalIssueSentence({ kind: "board-mismatch", documentId: "S-01", circuitId: "C1", registryBoardId: "DB-1", documentBoardId: "DB-2" }), "S-01 puts circuit C1 on board DB-2, but the circuit list puts it on board DB-1.");
  assert.equal(electricalIssueSentence({ kind: "duplicate-alias", documentId: "E-01", aliasId: "LEGACY" }), "Document E-01 lists circuit alias LEGACY more than once, so references using it cannot be matched. Keep one mapping for that document.");
  assert.equal(electricalIssueSentence({ kind: "unknown-alias-document", documentId: "UNKNOWN", aliasId: "OLD-C1" }), "Circuit alias OLD-C1 names document UNKNOWN, which is not listed as a drawing or schedule. Add the document or remove the alias.");
  assert.equal(electricalIssueSentence({ kind: "unknown-alias-circuit", documentId: "E-01", aliasId: "ORPHAN", circuitId: "MISSING" }), "Document E-01 maps circuit alias ORPHAN to MISSING, which is not in the circuit list.");
  assert.equal(electricalIssueSentence({ kind: "alias-collides-with-circuit", documentId: "E-01", aliasId: "C2", circuitId: "C1", registeredCircuitId: "C2" }), "Document E-01 alias C2 reuses listed circuit id C2, so it cannot map to C1. Remove or rename the alias.");
  assert.equal(electricalIssueSentence({ kind: "not-on-any-drawing", circuitId: "C2" }), "Circuit C2 does not appear on any drawing.");
  assert.equal(electricalIssueSentence({ kind: "not-on-any-schedule", circuitId: "C2" }), "Circuit C2 does not appear on any schedule.");
});


test("phase reconciliation issues name the circuit, board, way and phase in one sentence", () => {
  assert.equal(
    electricalIssueSentence({ kind: "way-phase-mismatch", circuitId: "C1", boardId: "DB-1", wayNumber: 4, circuitPhase: "L1", wayPhase: "L2" }),
    "Circuit C1 is marked L1, but DB-1 way 4 is marked L2.",
  );
  assert.equal(
    electricalIssueSentence({ kind: "three-phase-way-missing", circuitId: "C3", boardId: "DB-1", missingPhase: "L2" }),
    "Three-phase circuit C3 has no way recorded for phase L2 on board DB-1.",
  );
  assert.equal(
    electricalIssueSentence({ kind: "equipment-details-incomplete", circuitId: "C1", boardId: "DB-1", wayNumber: 4 }),
    "Circuit C1 on DB-1 way 4 needs a device, a cited rating and a revision together.",
  );
});

test("instrumentation schedule findings read as actionable sentences", () => {
  const issues = [
    { kind: "incomplete-instrumentation-tag", tagId: "LT-101", missingFields: ["device"], sourceReference: "Synthetic list, row 2" },
    { kind: "missing-instrumentation-tag-source", tagId: "LT-101" },
    { kind: "duplicate-instrumentation-tag", tagId: "LT-101", sourceReferences: ["Synthetic list, row 2", "Synthetic list, row 3"] },
    { kind: "incomplete-instrumentation-loop", loopId: "L-101", missingFields: ["to tag"] },
    { kind: "missing-instrumentation-loop-source", loopId: "L-101" },
    { kind: "duplicate-instrumentation-loop", loopId: "L-101", sourceReferences: ["Synthetic loop sheet, row 1"] },
    { kind: "unresolved-instrumentation-loop-tag", loopId: "L-101", tagId: "UNKNOWN-1", endpoint: "to" },
    { kind: "incomplete-instrumentation-document-reference", tagId: "LT-101", documentId: "PID-01", missingFields: ["revision"] },
    { kind: "missing-instrumentation-document-source", tagId: "LT-101", documentId: "PID-01" },
    { kind: "duplicate-instrumentation-document-line", tagId: "LT-101", documentId: "PID-01", revision: "A", lineNumber: "12" },
    { kind: "unresolved-instrumentation-document-tag", tagId: "LT-101", documentId: "PID-01", revision: "A", lineNumber: "12" },
    { kind: "instrumentation-document-line-missing-tag", tagId: "LT-101", documentId: "PID-01", revision: "A", lineNumber: "12" },
  ];
  for (const issue of issues) {
    const sentence = electricalIssueSentence(issue);
    assert.ok(sentence.length > 20, sentence);
    assert.ok(!sentence.includes(issue.kind) && !sentence.includes("{"), `${issue.kind}: ${sentence}`);
  }
});

test("a reused controls terminal identifies its device, terminal, mappings, sources and next step", () => {
  assert.equal(
    electricalIssueSentence({
      kind: "duplicate-control-terminal",
      device: "PLC-SYN-1",
      terminal: "TB-SYN-1",
      tags: ["AI-101", "AI-102"],
      channels: ["AI-SYN-01", "AI-SYN-02"],
      sourceReferences: ["Synthetic I/O table, row 2", "Synthetic I/O table, row 3"],
    }),
    "Device PLC-SYN-1 terminal TB-SYN-1 is mapped more than once to tags AI-101, AI-102 on channels AI-SYN-01, AI-SYN-02 in Synthetic I/O table, row 2; Synthetic I/O table, row 3. Check the supplied mapping.",
  );
});
