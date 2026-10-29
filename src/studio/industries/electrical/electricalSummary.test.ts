import test from "node:test";
import assert from "node:assert/strict";
import {
  buildElectricalSummary,
  electricalSummaryCsv,
  electricalSummaryHtml,
  electricalSummaryJson,
} from "./electricalSummary.ts";
import {
  calculateElectricalForm,
  createEmptyElectricalAssignment,
  createEmptyElectricalBoard,
  createEmptyElectricalForm,
  createEmptyElectricalVoltageRun,
} from "./electricalForm.ts";

function fixture() {
  const form = createEmptyElectricalForm();
  form.boards = [
    { ...createEmptyElectricalBoard(), boardId: "MB-1", totalWays: "12", sourceReference: "synthetic board schedule", feedType: "supply" },
    { ...createEmptyElectricalBoard(), boardId: "SB-2", totalWays: "6", sourceReference: "synthetic sub-board schedule", feedType: "board", feedFromBoardId: "MB-1", feedDiversityFactor: { value: "0.8", sourceReference: "synthetic demand note" }, incomingSubmainDropV: { value: "1.25", sourceReference: "synthetic submain calc" } },
  ];
  form.loads = [{ circuitId: "RANGE", boardId: "SB-2", phase: "3-phase", connectedKw: { value: "7.2", sourceReference: "synthetic load schedule, row 4" }, diversityFactor: { value: "0.9", sourceReference: "synthetic demand note" } }];
  form.assignments = [{ ...createEmptyElectricalAssignment(), boardId: "SB-2", circuitId: "RANGE", wayNumber: "1", phase: "L1", deviceId: "CB-1", equipmentRatingA: { value: "32", sourceReference: "synthetic equipment list" }, equipmentRevision: "REV-A", sourceReference: "synthetic board schedule" }];
  form.identityCircuits = [{ circuitId: "RANGE", boardId: "SB-2", description: "Range", sourceReference: "synthetic single-line record" }];
  const run = createEmptyElectricalVoltageRun();
  run.circuitId = "RANGE";
  run.nominalVoltageV = { value: "400", sourceReference: "synthetic supply note" };
  run.loadCurrentA = { value: "10", sourceReference: "synthetic current calc" };
  run.routeLengthM = { value: "20", sourceReference: "synthetic route measurement" };
  run.cableMvPerAmpM = { value: "1.2", sourceReference: "synthetic cable data" };
  run.maxDropPercent = { value: "4", sourceReference: "synthetic project limit" };
  form.voltageRuns = [run];
  form.calculated = true;
  return { form, result: calculateElectricalForm(form) };
}

test("one summary snapshot carries the current project, boards, circuits, phase totals, sourced drop and SVG", () => {
  const { form, result } = fixture();
  const summary = buildElectricalSummary({
    jobName: "Synthetic electrical job",
    date: "2026-10-26",
    generatedAt: "2026-10-26T00:15:00.000Z",
    draftRevision: 9,
    form,
    result,
  });
  assert.equal(summary.jobName, "Synthetic electrical job");
  assert.equal(summary.date, "2026-10-26");
  assert.equal(summary.draftRevision, 9);
  const main = summary.boards.find((board) => board.boardId === "MB-1");
  assert.equal(main?.directConnectedKw, 0);
  assert.equal(main?.connectedKw, 7.2, "parent includes its fed board once");
  assert.equal(summary.total.connectedKw, 7.2, "the all-board total counts the circuit once");
  assert.deepEqual(main?.directPhaseConnectedKw, { L1: 0, L2: 0, L3: 0 });
  assert.deepEqual(main?.phaseConnectedKw, { L1: 2.4, L2: 2.4, L3: 2.4 });
  const subBoard = summary.boards.find((board) => board.boardId === "SB-2");
  assert.deepEqual(subBoard?.directPhaseConnectedKw, { L1: 2.4, L2: 2.4, L3: 2.4 });
  assert.deepEqual(subBoard?.phaseConnectedKw, { L1: 2.4, L2: 2.4, L3: 2.4 });
  assert.equal(summary.circuits.find((circuit) => circuit.circuitId === "RANGE")?.wayNumbers[0].equipmentRevision, "REV-A");
  assert.equal(summary.loads[0].sourceReference, "synthetic load schedule, row 4");
  assert.deepEqual(summary.phaseTotals, { L1: 2.4, L2: 2.4, L3: 2.4 });
  assert.equal(summary.voltageDropRuns[0].dropV, 0.24);
  assert.equal(summary.voltageDropRuns[0].totalDropV, 1.49);
  assert.deepEqual(summary.voltageDropRuns[0].sourceReferences, {
    nominalVoltage: "synthetic supply note",
    loadCurrent: "synthetic current calc",
    routeLength: "synthetic route measurement",
    cableCoefficient: "synthetic cable data",
    allowedDrop: "synthetic project limit",
  });
  assert.deepEqual(summary.voltageDropRuns[0].upstreamSubmains, [{ boardId: "SB-2", dropV: 1.25, sourceReference: "synthetic submain calc" }]);
  assert.equal(summary.diagram.status, "ready");
  assert.match(summary.diagram.svg ?? "", /RANGE/);
  assert.equal(summary.limitsStatement, "a record of the figures typed on this worksheet, not a design or a compliance check");
});

test("CSV and JSON are made from the same summary rows, preserve sources, and safely quote CSV fields", () => {
  const { form, result } = fixture();
  const summary = buildElectricalSummary({ jobName: "Synthetic job", date: "2026-10-26", generatedAt: "2026-10-26T00:15:00.000Z", draftRevision: 9, form, result });
  const csv = electricalSummaryCsv(summary);
  const json = JSON.parse(electricalSummaryJson(summary));
  assert.deepEqual(json.csvRecords, summary.csvRecords);
  assert.ok(summary.csvRecords.some((record) => record.recordType === "voltage-drop" && record.load_current_a === 10));
  assert.ok(summary.csvRecords.some((record) => record.recordType === "board" && record.board_id === "MB-1" && record.direct_connected_kw === 0 && record.connected_kw === 7.2));
  assert.match(csv, /"synthetic load schedule, row 4"/);
  assert.match(csv, /"synthetic submain calc"/);
  assert.match(csv, /diagram-svg/);
  assert.match(csv, /a record of the figures typed on this worksheet, not a design or a compliance check/);
  const circuitRecord = summary.csvRecords.find((record) => record.recordType === "circuit" && record.circuit_id === "RANGE");
  assert.deepEqual(circuitRecord?.equipment_revisions, [{
    boardId: "SB-2",
    wayNumber: 1,
    deviceId: "CB-1",
    equipmentRatingA: 32,
    equipmentRevision: "REV-A",
    sourceReference: "synthetic board schedule",
  }]);
  assert.equal(json.circuits.find((circuit: { circuitId: string }) => circuit.circuitId === "RANGE")?.wayNumbers[0].equipmentRevision, "REV-A");
  assert.match(csv, /equipment_revisions/);
  assert.match(csv, /REV-A/);
});

test("the print page escapes project labels and declares a single A4 landscape sheet", () => {
  const { form, result } = fixture();
  const summary = buildElectricalSummary({ jobName: "Synthetic <Site & Co>", date: "2026-10-26", generatedAt: "2026-10-26T00:15:00.000Z", draftRevision: 9, form, result });
  const html = electricalSummaryHtml(summary);
  assert.match(html, /@page\s*\{[^}]*size:\s*A4 landscape/);
  assert.match(html, /Synthetic &lt;Site &amp; Co&gt;/);
  assert.doesNotMatch(html, /<script>alert/);
  assert.match(html, /data-electrical-summary="true"/);
  assert.match(html, /RANGE/);
  assert.match(html, /equipment revision/i);
  assert.match(html, /CB-1/);
  assert.match(html, /REV-A/);
  assert.match(html, /synthetic board schedule/);
});

test("the manifest carries equipment revision and actionable diagram guidance when no circuit identity is supplied", () => {
  const populated = fixture();
  const savedSummary = buildElectricalSummary({ jobName: "Synthetic handover", date: "2026-10-29", generatedAt: "2026-10-29T00:00:00.000Z", draftRevision: 4, form: populated.form, result: populated.result });
  const manifest = JSON.stringify({ handover: { electrical: { status: savedSummary.status, draftRevision: savedSummary.draftRevision, summary: savedSummary, note: savedSummary.limitsStatement } } });
  assert.match(manifest, /equipmentRevision/);
  assert.match(manifest, /REV-A/);

  const form = createEmptyElectricalForm();
  const result = calculateElectricalForm(form);
  const summary = buildElectricalSummary({ jobName: "Synthetic handover", date: "2026-10-29", generatedAt: "2026-10-29T00:00:00.000Z", draftRevision: 4, form, result });
  const noCircuitManifest = JSON.stringify({ handover: { electrical: { status: summary.status, draftRevision: summary.draftRevision, summary, note: summary.limitsStatement } } });
  assert.match(noCircuitManifest, /Circuit identity/);
  assert.match(noCircuitManifest, /calculate/i);
  assert.match(summary.diagram.message ?? "", /Circuit identity/);
});
