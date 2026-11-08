import assert from "node:assert/strict";
import test from "node:test";
import { buildElectricalSingleLineDiagram } from "./singleLineDiagram.ts";
import { createEmptyElectricalForm, createEmptyElectricalIdentityCircuit, createEmptyElectricalLoad, createEmptyElectricalAssignment, createEmptyElectricalBoard, createEmptyElectricalContainmentRoute } from "./electricalForm.ts";
import { electricalCircuitRenameError, renameElectricalCircuit } from "./electricalCircuitRename.ts";
import { calculateElectricalForm } from "./electricalForm.ts";
import { electricalIssueSentence } from "./electricalIssueText.ts";

const diagramInput = () => ({
  circuits: [{ circuitId: "L-01", boardId: "DB-1", description: "Kitchen lighting", sourceReference: "SYNTHETIC circuit list row 2" }],
  boards: [{ boardId: "DB-1", totalWays: 12, sourceReference: "SYNTHETIC board schedule row 1" }],
  assignments: [{ boardId: "DB-1", circuitId: "L-01", wayNumber: 3, sourceReference: "SYNTHETIC way schedule row 4" }],
  loads: [{ circuitId: "L-01", boardId: "DB-1", connectedKw: 1.25, sourceReference: "SYNTHETIC load schedule row 3" }],
});

test("single-line SVG contains sourced source, board, way, circuit and load nodes labelled by circuit id", () => {
  const result = buildElectricalSingleLineDiagram(diagramInput());
  if (result.status !== "ready") throw new Error(result.message);
  assert.equal(result.nodeCount, 5);
  for (const kind of ["source", "way", "circuit", "load"]) {
    assert.match(result.svg, new RegExp(`data-node-kind="${kind}" data-circuit-id="L-01"`));
  }
  assert.match(result.svg, /data-node-kind="board" data-board-id="DB-1"/);
  assert.match(result.svg, /SYNTHETIC circuit list row 2/);
  assert.match(result.svg, /SYNTHETIC board schedule row 1/);
  assert.match(result.svg, /SYNTHETIC way schedule row 4/);
  assert.match(result.svg, /SYNTHETIC load schedule row 3/);
  assert.match(result.svg, /Source reference - L-01/);
  assert.doesNotMatch(result.svg, /Source - L-01/);
  const sourceToBoard = result.svg.match(/<path data-circuit-id="L-01" d="([^"]+)"[^>]*marker-end="url\(#arrow\)"/);
  assert.ok(sourceToBoard, "the source reference path ends with its arrow at the board");
  assert.match(sourceToBoard[1], /^M218,\d+ H230 V\d+ H245$/);
  assert.match(result.svg, /1\.25 kW/);
  assert.match(result.svg, /<title id="electrical-diagram-title">Electrical single-line view from entered records<\/title>/);
});

test("single-line SVG draws the stated supply-to-main-to-sub-board path and preserves old board records", () => {
  const input = {
    ...diagramInput(),
    circuits: [
      { circuitId: "C1", boardId: "MB-1", description: "Synthetic main load", sourceReference: "Synthetic circuit list" },
      { circuitId: "RG1", boardId: "SB-2", description: "Synthetic range", sourceReference: "Synthetic circuit list" },
    ],
    boards: [
      { boardId: "MB-1", totalWays: 12, sourceReference: "Synthetic board schedule", feedType: "supply", feedFromBoardId: "" },
      { boardId: "SB-2", totalWays: 6, sourceReference: "Synthetic board schedule", feedType: "board", feedFromBoardId: "MB-1" },
    ],
    assignments: [],
    loads: [],
  };
  const result = buildElectricalSingleLineDiagram(input);
  assert.equal(result.status, "ready");
  if (result.status !== "ready") return;
  assert.equal(result.nodeCount, 13, "the supply and stated board-feed nodes are included in the diagram node count");
  assert.match(result.svg, /data-feed-node="supply"[^>]*><title>Supply<\/title>/);
  assert.match(result.svg, /data-feed-edge="supply-to-board"/);
  assert.match(result.svg, /data-feed-edge="board-to-board"/);
  assert.match(result.svg, /Supply<\/title>.*Board MB-1<\/title>.*Board SB-2<\/title>/);

  const legacy = diagramInput();
  const oldResult = buildElectricalSingleLineDiagram(legacy);
  assert.equal(oldResult.status, "ready", "board records saved before feed fields remain valid");
});

test("single-line SVG escapes user text and marks missing ways and loads as unknown", () => {
  const input = diagramInput();
  input.circuits[0].description = "Kitchen <lights> & outlets";
  input.circuits[0].sourceReference = "Sheet A & B";
  input.assignments = [];
  input.loads = [];
  const result = buildElectricalSingleLineDiagram(input);
  if (result.status !== "ready") throw new Error(result.message);
  assert.match(result.svg, /Kitchen &lt;lights&gt; &amp; outlets/);
  assert.match(result.svg, /Way not assigned - L-01/);
  assert.match(result.svg, /Load not supplied - L-01/);
  assert.doesNotMatch(result.svg, /<lights>/);
});

test("renaming a registry circuit updates locally owned schedules and typed mentions but preserves imported CSV mentions", () => {
  const form = createEmptyElectricalForm();
  form.identityCircuits = [{ ...createEmptyElectricalIdentityCircuit(), circuitId: "C1", boardId: "DB-1", description: "Lights", sourceReference: "Synthetic registry" }];
  form.identityDocuments = [{ kind: "drawing", documentId: "D-1", revision: "A" }, { kind: "schedule", documentId: "S-1", revision: "A" }];
  form.identityReferences = [
    { documentId: "D-1", circuitId: "C1", boardId: "DB-1" },
    { documentId: "S-1", circuitId: "C1", boardId: "DB-1", sourceReference: "Imported from old.csv, line 2", importedFromCsv: true },
    { documentId: "D-2", circuitId: "C1", boardId: "DB-1", sourceReference: "Imported from legacy.csv, line 6" },
  ];
  form.loads = [{ ...createEmptyElectricalLoad(), circuitId: "C1", boardId: "DB-1" }];
  form.assignments = [{ ...createEmptyElectricalAssignment(), circuitId: "C1", boardId: "DB-1", wayNumber: "3" }];
  form.voltageRuns[0].circuitId = "C1";
  form.protectionCircuits = [{ circuitId: "C1", designCurrentA: { value: "", sourceReference: "" }, cableCapacityA: { value: "", sourceReference: "" }, prospectiveFaultKa: { value: "", sourceReference: "" } }];
  form.protectionDevices = [{ deviceId: "CB-1", circuitId: "C1", upstreamDeviceId: "", ratingA: { value: "", sourceReference: "" }, breakingCapacityKa: { value: "", sourceReference: "" } }];
  form.earthingCircuits = [{ circuitId: "C1", conductorId: "", protectiveConductorMm2: { value: "", sourceReference: "" }, requiredMinimumMm2: { value: "", sourceReference: "" } }];
  form.testRequirements = [{ circuitId: "C1", testType: "Continuity", direction: "at-most", limit: { value: "", sourceReference: "" }, unit: "ohm" }];
  form.testResults = [{ resultId: "T-1", circuitId: "C1", testType: "Continuity", measured: "", unit: "ohm", testedOn: "", testedBy: "", instrumentId: "" }];
  form.containmentRoutes = [{ routeId: "R-1", circuitIds: "C1, C10", allowanceM: { value: "", sourceReference: "" } }];
  form.calculated = true;
  const before = structuredClone(form);
  const renamed = renameElectricalCircuit(form, 0, "C1", "C11");

  assert.equal(form.identityCircuits[0].circuitId, "C1");
  assert.equal(renamed.identityCircuits[0].circuitId, "C11");
  assert.equal(renamed.loads[0].circuitId, "C11");
  assert.equal(renamed.assignments[0].circuitId, "C11");
  assert.equal(renamed.voltageRuns[0].circuitId, "C11");
  assert.equal(renamed.protectionCircuits[0].circuitId, "C11");
  assert.equal(renamed.protectionDevices[0].circuitId, "C11");
  assert.equal(renamed.earthingCircuits[0].circuitId, "C11");
  assert.equal(renamed.testRequirements[0].circuitId, "C11");
  assert.equal(renamed.testResults[0].circuitId, "C11");
  assert.equal(renamed.identityReferences[0].circuitId, "C11");
  assert.equal(renamed.identityReferences[1].circuitId, "C1");
  assert.equal(renamed.identityReferences[1].sourceReference, "Imported from old.csv, line 2");
  assert.equal(renamed.identityReferences[2].circuitId, "C1", "legacy imported rows remain external even without the newer marker");
  assert.equal(renamed.containmentRoutes[0].circuitIds, "C11, C10");
  assert.equal(renamed.calculated, false);
  assert.deepEqual(form, before);
});

test("single-line diagram refuses more than 300 unique circuit or board rows with a plain limit", () => {
  const input = diagramInput();
  input.circuits = Array.from({ length: 301 }, (_, index) => ({
    circuitId: `C-${index + 1}`,
    boardId: "DB-1",
    description: `Synthetic circuit ${index + 1}`,
    sourceReference: `Synthetic circuit row ${index + 1}`,
  }));
  input.assignments = input.circuits.map((circuit, index) => ({ boardId: "DB-1", circuitId: circuit.circuitId, wayNumber: index + 1, sourceReference: "" }));
  input.loads = [];
  const result = buildElectricalSingleLineDiagram(input);
  assert.deepEqual(result, { status: "limit-exceeded", rowCount: 301, message: "The single-line view is limited to 300 circuit or board rows; 301 rows are listed." });
});

test("stale imported mention names its CSV source after registry rename and recalculation", () => {
  const form = createEmptyElectricalForm();
  form.identityCircuits = [{ ...createEmptyElectricalIdentityCircuit(), circuitId: "C1", boardId: "DB-1", description: "Lights", sourceReference: "Synthetic registry" }];
  form.identityDocuments = [{ kind: "schedule", documentId: "S-1", revision: "A" }];
  form.identityReferences = [{ documentId: "S-1", circuitId: "C1", boardId: "DB-1", sourceReference: "Imported from stale.csv, line 8", importedFromCsv: true }];
  form.boards = [{ ...createEmptyElectricalBoard(), boardId: "DB-1", totalWays: "12", sourceReference: "Synthetic board schedule" }];
  form.assignments = [{ ...createEmptyElectricalAssignment(), circuitId: "C1", boardId: "DB-1", wayNumber: "3" }];
  form.loads = [{ ...createEmptyElectricalLoad(), circuitId: "C1", boardId: "DB-1", phase: "L1", connectedKw: { value: "1.25", sourceReference: "Synthetic load schedule" } }];
  const renamed = renameElectricalCircuit(form, 0, "C1", "C9");
  const result = calculateElectricalForm(renamed);
  const stale = result.circuitIdentity!.issues.find(issue => issue.kind === "unknown-circuit");
  assert.deepEqual(stale, { kind: "unknown-circuit", documentId: "S-1", circuitId: "C1", sourceReference: "Imported from stale.csv, line 8" });
  assert.match(electricalIssueSentence(stale!), /Imported from stale\.csv, line 8/);
  assert.ok(result.singleLineDiagram?.status === "ready");
  assert.equal(result.boardSchedule!.assignments[0].circuitId, "C9");
  assert.deepEqual(result.loadSchedule!.boards[0].circuitIds, ["C9"]);
  assert.match(result.singleLineDiagram.svg, /C9/);
  assert.doesNotMatch(result.singleLineDiagram.svg, /C1/);
});

test("blank circuit rename is refused without changing the registry or linked records", () => {
  const form = createEmptyElectricalForm();
  form.identityCircuits = [{ ...createEmptyElectricalIdentityCircuit(), circuitId: "LGT-2", boardId: "DB-1", description: "Lights", sourceReference: "Synthetic registry" }];
  form.loads = [{ ...createEmptyElectricalLoad(), circuitId: "LGT-2", boardId: "DB-1", connectedKw: { value: "11.5", sourceReference: "Synthetic load" } }];
  form.assignments = [{ ...createEmptyElectricalAssignment(), circuitId: "LGT-2", boardId: "DB-1", wayNumber: "3" }];
  form.calculated = true;
  const before = structuredClone(form);

  const renamed = renameElectricalCircuit(form, 0, "LGT-2", "");

  assert.deepEqual(renamed, before);
});

test("duplicate circuit rename is refused without overwriting linked records or totals", () => {
  const form = createEmptyElectricalForm();
  form.identityCircuits = [
    { ...createEmptyElectricalIdentityCircuit(), circuitId: "LGT-2", boardId: "DB-1", description: "Lights", sourceReference: "Synthetic registry 1" },
    { ...createEmptyElectricalIdentityCircuit(), circuitId: "PMP-3", boardId: "DB-1", description: "Pump", sourceReference: "Synthetic registry 2" },
  ];
  form.loads = [
    { ...createEmptyElectricalLoad(), circuitId: "LGT-2", boardId: "DB-1", connectedKw: { value: "11.5", sourceReference: "Synthetic load 1" } },
    { ...createEmptyElectricalLoad(), circuitId: "PMP-3", boardId: "DB-1", connectedKw: { value: "3.2", sourceReference: "Synthetic load 2" } },
  ];
  form.boards = [{ ...createEmptyElectricalBoard(), boardId: "DB-1", totalWays: "12", sourceReference: "Synthetic board" }];
  form.assignments = [
    { ...createEmptyElectricalAssignment(), circuitId: "LGT-2", boardId: "DB-1", wayNumber: "1" },
    { ...createEmptyElectricalAssignment(), circuitId: "PMP-3", boardId: "DB-1", wayNumber: "2" },
  ];
  const before = structuredClone(form);

  const renamed = renameElectricalCircuit(form, 0, "LGT-2", "PMP-3");

  assert.deepEqual(renamed, before);
  const result = calculateElectricalForm(renamed);
  assert.equal(result.loadSchedule?.connectedKw, 14.7);
  assert.deepEqual(result.loadSchedule?.boards[0].circuitIds, ["LGT-2", "PMP-3"]);
});

test("ambiguous existing circuit id rename is refused without changing registry or linked records", () => {
  const form = createEmptyElectricalForm();
  form.identityCircuits = [
    { ...createEmptyElectricalIdentityCircuit(), circuitId: "DUP-1", boardId: "DB-1", description: "First circuit", sourceReference: "Synthetic registry row 1" },
    { ...createEmptyElectricalIdentityCircuit(), circuitId: "DUP-1", boardId: "DB-1", description: "Second circuit", sourceReference: "Synthetic registry row 2" },
  ];
  form.loads = [{ ...createEmptyElectricalLoad(), circuitId: "DUP-1", boardId: "DB-1", connectedKw: { value: "2.4", sourceReference: "Synthetic load row 1" } }];
  form.assignments = [{ ...createEmptyElectricalAssignment(), circuitId: "DUP-1", boardId: "DB-1", wayNumber: "4" }];
  form.containmentRoutes = [{ ...createEmptyElectricalContainmentRoute(), routeId: "R-1", circuitIds: "DUP-1, DUP-10" }];
  form.calculated = true;
  const before = structuredClone(form);
  const message = "Circuit id DUP-1 appears more than once in the circuit list (ids ignore case), so it cannot be renamed without ambiguity. Remove or rename one of the rows first.";

  assert.equal(electricalCircuitRenameError(form, 0, "DUP-1", "UNIQUE-1"), message);
  const renamed = renameElectricalCircuit(form, 0, "DUP-1", "UNIQUE-1");

  assert.equal(renamed, form);
  assert.deepEqual(form, before);
  assert.deepEqual(renamed, before);
});

test("diagram draws each circuit and load once, shows each board once, and names unlisted records", () => {
  const longId = "CIRCUIT-IDENTIFIER-01234567890123456789";
  const input = {
    circuits: [
      { circuitId: longId, boardId: "DB-1", description: "Synthetic lighting", sourceReference: "Synthetic circuit row 1" },
      { circuitId: "PMP-3", boardId: "DB-1", description: "Synthetic pump", sourceReference: "Synthetic circuit row 2" },
      { circuitId: "3PH-1", boardId: "DB-1", description: "Synthetic three phase", sourceReference: "Synthetic circuit row 3" },
    ],
    boards: [
      { boardId: "DB-1", totalWays: 12, sourceReference: "Synthetic board row 1" },
      { boardId: "DB-2", totalWays: 6, sourceReference: "Synthetic board row 2" },
    ],
    assignments: [
      { boardId: "DB-1", circuitId: longId, wayNumber: 1, phase: "L1", sourceReference: "Synthetic way row 1" },
      { boardId: "DB-1", circuitId: longId, wayNumber: 2, phase: "L2", sourceReference: "Synthetic way row 2" },
      { boardId: "DB-1", circuitId: "PMP-3", wayNumber: 3, phase: "L2", sourceReference: "Synthetic way row 3" },
      { boardId: "DB-1", circuitId: "3PH-1", wayNumber: 5, phase: "not stated", sourceReference: "Synthetic way row 4" },
      { boardId: "DB-1", circuitId: "X-9", wayNumber: 4, phase: "L3", sourceReference: "Synthetic way row 5" },
    ],
    loads: [
      { circuitId: longId, boardId: "DB-1", connectedKw: 11.5, sourceReference: "Synthetic load row 1", phase: "L1" },
      { circuitId: "PMP-3", boardId: "DB-1", connectedKw: 3.2, sourceReference: "Synthetic load row 2", phase: "L2" },
      { circuitId: "X-9", boardId: "DB-1", connectedKw: 2.4, sourceReference: "Synthetic load row 3", phase: "L3" },
      { circuitId: "3PH-1", boardId: "DB-1", connectedKw: 4, sourceReference: "Synthetic load row 4", phase: "3-phase" },
    ],
  };

  const result = buildElectricalSingleLineDiagram(input);

  assert.equal(result.status, "ready");
  if (result.status !== "ready") return;
  assert.equal((result.svg.match(/data-node-kind="load"/g) ?? []).length, 4);
  assert.equal((result.svg.match(/data-node-kind="board"/g) ?? []).length, 2);
  assert.equal((result.svg.match(/data-node-kind="circuit"/g) ?? []).length, 4);
  assert.equal(result.loadTotalKw, 21.1);
  assert.match(result.svg, /Unlisted circuit X-9 is not in the circuit list/);
  assert.match(result.svg, /Board DB-2 has no listed circuit/);
  assert.match(result.svg, /3PH-1[^<]*phase 3-phase/);
  assert.match(result.svg, new RegExp(`<title>[^<]*${longId}[^<]*<\/title>`));
  assert.match(result.svg, /CIRCUIT-IDENTIFIER-01234567890123456789/);
});

test("long diagram labels and details are clipped inside their node and retain the full SVG title", () => {
  const longId = "SYNTHETIC-CIRCUIT-" + "W".repeat(80);
  const result = buildElectricalSingleLineDiagram({
    circuits: [{ circuitId: longId, boardId: "DB-1", description: "Synthetic long id with a deliberately long description for a kitchen appliance circuit record", sourceReference: "Synthetic circuit register row with a deliberately long source reference" }],
    boards: [{ boardId: "DB-1", totalWays: 6, sourceReference: "Synthetic board schedule row with a deliberately long source reference" }],
    assignments: [{ boardId: "DB-1", circuitId: longId, wayNumber: 1, phase: "L1", sourceReference: "Synthetic way schedule row with a deliberately long source reference" }],
    loads: [{ circuitId: longId, boardId: "DB-1", connectedKw: 1, phase: "L1", sourceReference: "Synthetic load schedule row with a deliberately long source reference" }],
  });
  assert.equal(result.status, "ready");
  if (result.status !== "ready") return;
  const labels = [...result.svg.matchAll(/<text class="node-label"[^>]*>/g)].map(match => match[0]);
  const details = [...result.svg.matchAll(/<text class="node-detail"[^>]*>/g)].map(match => match[0]);
  assert.equal(labels.length, 5);
  assert.equal(details.length, 5);
  const nodeX: Record<string, number> = { source: 20, board: 245, way: 435, circuit: 652, load: 872 };
  const nodeWidth: Record<string, number> = { source: 198, board: 155, way: 200, circuit: 185, load: 220 };
  for (const textTag of [...labels, ...details]) {
    const clipId = textTag.match(/clip-path="url\(#([^)]+)\)"/)?.[1];
    assert.ok(clipId, "node label and detail text has a clip path");
    const kind = clipId.match(/^diagram-(?:label|detail)-([a-z]+)-/)?.[1];
    assert.ok(kind && nodeX[kind] !== undefined, `known node kind in ${clipId}`);
    const escapedId = clipId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const clip = result.svg.match(new RegExp(`<clipPath id="${escapedId}"><rect x="(\\d+)" y="(\\d+)" width="(\\d+)" height="(\\d+)"\\/><\\/clipPath>`));
    assert.ok(clip, `clip rectangle exists for ${clipId}`);
    const [, clipX, , clipWidth] = clip;
    assert.ok(Number(clipX) >= nodeX[kind], `${clipId} starts inside its node`);
    assert.ok(Number(clipX) + Number(clipWidth) <= nodeX[kind] + nodeWidth[kind], `${clipId} ends inside its node`);
  }
  const visibleLabels = [...result.svg.matchAll(/<text class="node-label"[^>]*>([^<]*)<\/text>/g)].map(match => match[1]);
  const visibleDetails = [...result.svg.matchAll(/<text class="node-detail"[^>]*>([^<]*)<\/text>/g)].map(match => match[1]);
  assert.ok(visibleLabels.some(text => text.includes("...")), "long node labels mark the identity section they shorten");
  assert.ok(visibleDetails.some(text => text.endsWith("...")), "long node details show their ellipsis");
  const titles = [...result.svg.matchAll(/<title>(.*?)<\/title>/g)].map(match => match[1]);
  assert.ok(titles.some(title => title.includes(longId)), "the full id remains available in an SVG title");
});

test("N-01 label shortening preserves labels that fit and drops a long board hint before the way identity", () => {
  const longBoardId = "BOARD-WITH-AN-OVERLONG-SYNTHETIC-NAME";
  const result = buildElectricalSingleLineDiagram({
    circuits: [
      { circuitId: "PMP-3", boardId: "SB-2", description: "Synthetic pump", sourceReference: "Synthetic registry row 1" },
      { circuitId: "SPR-4", boardId: "SB-2", description: "Synthetic spare", sourceReference: "Synthetic registry row 2" },
      { circuitId: "X-9", boardId: "SB-2", description: "Synthetic exhaust", sourceReference: "Synthetic registry row 3" },
      { circuitId: "LGT-2", boardId: "MB-1", description: "Synthetic lights", sourceReference: "Synthetic registry row 4" },
      { circuitId: "LONG-1", boardId: longBoardId, description: "Synthetic long way", sourceReference: "Synthetic registry row 5" },
    ],
    boards: [
      { boardId: "SB-2", totalWays: 16, sourceReference: "Synthetic board row 1" },
      { boardId: "MB-1", totalWays: 16, sourceReference: "Synthetic board row 2" },
      { boardId: longBoardId, totalWays: 16, sourceReference: "Synthetic board row 3" },
    ],
    assignments: [
      { boardId: "SB-2", circuitId: "PMP-3", wayNumber: 1, phase: "L1" },
      { boardId: "SB-2", circuitId: "X-9", wayNumber: 5, phase: "L1" },
      { boardId: "MB-1", circuitId: "LGT-2", wayNumber: 2, phase: "L1" },
      { boardId: "MB-1", circuitId: "LGT-2", wayNumber: 3, phase: "L2" },
      { boardId: longBoardId, circuitId: "LONG-1", wayNumber: 4, phase: "L1", sourceReference: "Synthetic long way row" },
    ],
    loads: [],
  });
  assert.equal(result.status, "ready");
  if (result.status !== "ready") return;

  const wayGroups = new Map(
    [...result.svg.matchAll(/<g data-node-kind="way" data-circuit-id="([^"]+)"[^>]*>([\s\S]*?)<\/g>/g)]
      .map(([, circuitId, content]) => [circuitId, content]),
  );
  const labelFor = (circuitId: string) =>
    wayGroups.get(circuitId)?.match(/<text class="node-label"[^>]*>([^<]*)<\/text>/)?.[1] ?? "";

  assert.equal(labelFor("PMP-3"), "Way 1 on SB-2 - PMP-3");
  assert.equal(labelFor("SPR-4"), "Way not assigned - SPR-4");
  assert.equal(labelFor("X-9"), "Way 5 on SB-2 - X-9");
  assert.equal(labelFor("LGT-2"), "Ways MB-1 2, MB-1 3 - LGT-2");

  const longLabel = "Way 4 on " + longBoardId + " - LONG-1";
  const shortened = labelFor("LONG-1");
  assert.equal(shortened, "Way 4 - LONG-1");
  assert.notEqual(shortened, longLabel);
  assert.ok(wayGroups.get("LONG-1")?.includes("<title>" + longLabel + "."), "the complete label remains in the SVG title");
});
test("a two-way label keeps its complete short circuit id", () => {
  const result = buildElectricalSingleLineDiagram({
    circuits: [{ circuitId: "LGT-2", boardId: "MB-1", description: "Kitchen lights", sourceReference: "Synthetic circuit row" }],
    boards: [{ boardId: "MB-1", totalWays: 16, sourceReference: "Synthetic board row" }],
    assignments: [
      { boardId: "MB-1", circuitId: "LGT-2", wayNumber: 2, phase: "L1", sourceReference: "Synthetic way row 1" },
      { boardId: "MB-1", circuitId: "LGT-2", wayNumber: 3, phase: "L1", sourceReference: "Synthetic way row 2" },
    ],
    loads: [{ circuitId: "LGT-2", boardId: "MB-1", connectedKw: 1, phase: "L1", sourceReference: "Synthetic load row" }],
  });
  assert.equal(result.status, "ready");
  if (result.status !== "ready") return;
  const wayGroup = result.svg.match(/<g data-node-kind="way"[^>]*>(.*?)<\/g>/s)?.[1] ?? "";
  const label = wayGroup.match(/<text class="node-label"[^>]*>([^<]*)<\/text>/)?.[1] ?? "";
  assert.equal(label, "Ways MB-1 2, MB-1 3 - LGT-2");
  assert.match(label, /LGT-2$/);

});

test("N-01 priority labels preserve load, way and distinct id details while retaining complete titles", () => {
  const sharedId = "WWWWWWWW-MMMM";
  const idA = `${sharedId}-A`;
  const idB = `${sharedId}-B`;
  const longDescription = "M".repeat(28);
  const result = buildElectricalSingleLineDiagram({
    circuits: [
      { circuitId: "KITCHEN-RANGE-OVEN-MAIN", boardId: "MB-1", description: "Kitchen range", sourceReference: "Synthetic circuit row 1" },
      { circuitId: sharedId, boardId: "SB-2", description: "Wide circuit", sourceReference: "Synthetic circuit row 2" },
      { circuitId: idA, boardId: "SB-2", description: "Same prefix A", sourceReference: "Synthetic circuit row 3" },
      { circuitId: idB, boardId: "SB-2", description: "Same prefix B", sourceReference: "Synthetic circuit row 4" },
      { circuitId: "LONG-M-DESCRIPTION", boardId: "SB-2", description: longDescription, sourceReference: "Synthetic circuit row 5" },
    ],
    boards: [
      { boardId: "MB-1", totalWays: 8, sourceReference: "Synthetic board row 1" },
      { boardId: "SB-2", totalWays: 6, sourceReference: "Synthetic board row 2" },
      { boardId: "WWWWWWWWWW", totalWays: 4, sourceReference: "Synthetic board row 3" },
    ],
    assignments: [
      { boardId: "SB-2", circuitId: sharedId, wayNumber: 3 },
      { boardId: "SB-2", circuitId: idA, wayNumber: 4 },
      { boardId: "SB-2", circuitId: idB, wayNumber: 5 },
    ],
    loads: [
      { circuitId: "KITCHEN-RANGE-OVEN-MAIN", boardId: "MB-1", connectedKw: 7.5, sourceReference: "Synthetic load row 1" },
      { circuitId: sharedId, boardId: "SB-2", connectedKw: 2, sourceReference: "Synthetic load row 2" },
      { circuitId: idA, boardId: "SB-2", connectedKw: 0.4, sourceReference: "Synthetic load row 3" },
      { circuitId: idB, boardId: "SB-2", connectedKw: 0.5, sourceReference: "Synthetic load row 4" },
    ],
  });
  assert.equal(result.status, "ready");
  if (result.status !== "ready") return;

  const groups = new Map(
    [...result.svg.matchAll(/<g data-node-kind="([^"]+)" data-(?:circuit|board)-id="([^"]+)"[^>]*>([\s\S]*?)<\/g>/g)]
      .map(([, kind, id, content]) => [`${kind}:${id}`, content]),
  );
  const textFor = (kind: string, id: string) =>
    groups.get(`${kind}:${id}`)?.match(/<text class="node-label"[^>]*>([^<]*)<\/text>/)?.[1] ?? "";
  const titleFor = (kind: string, id: string) =>
    groups.get(`${kind}:${id}`)?.match(/<title>(.*?)<\/title>/)?.[1] ?? "";

  assert.match(textFor("load", "KITCHEN-RANGE-OVEN-MAIN"), /^7\.5 kW/);
  assert.doesNotMatch(textFor("load", "KITCHEN-RANGE-OVEN-MAIN"), /^7\.\.\./);
  assert.match(textFor("way", sharedId), /^Way 3\b/);
  assert.doesNotMatch(textFor("way", sharedId), /^Way no\.\.\./i);
  assert.notEqual(textFor("way", idA), textFor("way", idB), "ids with different final characters remain distinguishable");
  assert.match(textFor("way", idA), /A$/);
  assert.match(textFor("way", idB), /B$/);
  assert.ok(titleFor("load", "KITCHEN-RANGE-OVEN-MAIN").includes("7.5 kW on MB-1"));
  assert.ok(titleFor("way", sharedId).includes(`Way 3 on SB-2 - ${sharedId}`));
  assert.ok(titleFor("board", "WWWWWWWWWW").includes("Board WWWWWWWWWW"));
  assert.ok(titleFor("circuit", "LONG-M-DESCRIPTION").includes(longDescription));
});

test("N-01 uses SVG textLength as the last clamp when every way number must remain visible", () => {
  const circuitId = "LONG-WAY-LIST";
  const ways = Array.from({ length: 80 }, (_, index) => ({ boardId: "SB-2", circuitId, wayNumber: index + 1 }));
  const result = buildElectricalSingleLineDiagram({
    circuits: [{ circuitId, boardId: "SB-2", description: "Synthetic long way list", sourceReference: "Synthetic circuit row" }],
    boards: [{ boardId: "SB-2", totalWays: 80, sourceReference: "Synthetic board row" }],
    assignments: ways,
    loads: [],
  });
  assert.equal(result.status, "ready");
  if (result.status !== "ready") return;

  const wayGroup = result.svg.match(/<g data-node-kind="way" data-circuit-id="LONG-WAY-LIST"[^>]*>([\s\S]*?)<\/g>/)?.[1] ?? "";
  const labelTag = wayGroup.match(/<text class="node-label"[^>]*>/)?.[0] ?? "";
  const visibleLabel = wayGroup.match(/<text class="node-label"[^>]*>([^<]*)<\/text>/)?.[1] ?? "";
  assert.match(labelTag, /textLength="180" lengthAdjust="spacingAndGlyphs"/);
  assert.match(visibleLabel, /^Ways 1, 2, 3/);
  assert.ok(wayGroup.includes(`Ways ${ways.map(way => `SB-2 ${way.wayNumber}`).join(", ")} - ${circuitId}.`), "the full way label remains available in the SVG title");
});

// ---- N-01 diagram label fit and export safety (2026-11-08, N-01 analysis findings (b) and (e)) --------------------------------------------------------------------------------------
// The node labels are drawn bold (.node-label is font-weight 700 in the SVG style) and the details regular, in Arial 12 px and 10 px. These two arrays are an INDEPENDENT oracle for the width of printable
// ASCII text in that face: the advance of each character from space (code 32) to tilde (code 126) at 1000 px, measured in headless Chromium by
// proof/growth/2026-11-08-n01-fix-labels/probe/bold-advances.mjs. Any other character counts 1000. The code under test carries its own table, so a wrong number there cannot hide in this test.
const ARIAL_REGULAR_ADVANCE_1000 = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const ARIAL_BOLD_ADVANCE_1000 = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
const oracleWidth = (text: string, fontSize: number, bold: boolean): number => {
  const table = bold ? ARIAL_BOLD_ADVANCE_1000 : ARIAL_REGULAR_ADVANCE_1000;
  return Array.from(text).reduce((sum, character) => {
    const code = character.codePointAt(0) ?? 0;
    return sum + (code >= 32 && code <= 126 ? table[code - 32]! : 1000);
  }, 0) * fontSize / 1000;
};
const unescapeXml = (value: string) => value.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, String.fromCharCode(34)).replace(/&apos;/g, String.fromCharCode(39)).replace(/&amp;/g, "&");

/** Every node text of the diagram whose drawn width (the oracle, or its textLength clamp) runs past the clip rectangle that cuts it. */
function textsPastTheirClip(svg: string): string[] {
  const clips = new Map([...svg.matchAll(/<clipPath id="([^"]+)"><rect x="([\d.]+)" y="[\d.]+" width="([\d.]+)" height="[\d.]+"\/><\/clipPath>/g)].map(([, id, x, width]) => [id!, Number(x) + Number(width)] as const));
  const failures: string[] = [];
  for (const match of svg.matchAll(/<text class="(node-label|node-detail)" clip-path="url\(#([^)]+)\)" x="([\d.]+)" y="[\d.]+"([^>]*)>([^<]*)<\/text>/g)) {
    const [, cls, clipId, x, rest, escaped] = match;
    const text = unescapeXml(escaped!);
    const textLength = /textLength="([\d.]+)"/.exec(rest!)?.[1];
    const width = textLength ? Number(textLength) : oracleWidth(text, cls === "node-label" ? 12 : 10, cls === "node-label");
    const available = (clips.get(clipId!) ?? Infinity) - Number(x);
    if (width > available) failures.push(`${cls} "${text}" is ${width.toFixed(1)} wide, ${available.toFixed(1)} is visible`);
  }
  return failures;
}

type LabelConfiguration = "listed" | "unlisted" | "no-load" | "no-way" | "two-ways";
const LABEL_CONFIGURATIONS: LabelConfiguration[] = ["listed", "unlisted", "no-load", "no-way", "two-ways"];
const rangeFrom1 = (count: number) => Array.from({ length: count }, (_, index) => index + 1);
const LABEL_ID_SETS: Record<string, string[]> = {
  short: [
    ...rangeFrom1(99).map(i => "C" + i), ...rangeFrom1(24).map(i => "L" + i), ...rangeFrom1(20).map(i => "X-" + i), ...rangeFrom1(10).map(i => "GPO-" + i),
    ...rangeFrom1(12).map(i => "A" + i), ...rangeFrom1(99).map(String), ...rangeFrom1(12).map(i => "SW" + i),
  ],
  medium: [
    ...rangeFrom1(20).map(i => "LGT-" + i), ...rangeFrom1(20).map(i => "PWR-" + i), ...rangeFrom1(8).map(i => "KITCHEN-GPO-" + i), ...rangeFrom1(5).map(i => "SYNTH-LGT-" + i),
    "AC-LIVING", "AC-BED-1", "AC-BED-2", "HWS-1", "COOKTOP", "OVEN-1", "SYNTH-PUMP-1", "SYNTH-PUMP-2", "POOL-PUMP-1", "GARAGE-DOOR", "EV-CHARGER-1", "SUBMAIN-A", "SUBMAIN-B",
    "LAUNDRY-GPO", "OUTDOOR-GPO", "SMOKE-ALARMS", "DATA-RACK-1", "ROOF-FAN-1", "BORE-PUMP", "SPARE-1", "SPARE-2", "SPARE-3", "SPARE-4",
  ],
};
function labelSweepDiagram(configuration: LabelConfiguration, ids: string[]) {
  const registered = configuration !== "unlisted";
  const way = (circuitId: string, boardId: string, wayNumber: number) => ({ boardId, circuitId, wayNumber, phase: "L1", sourceReference: "SYNTHETIC way note" });
  return buildElectricalSingleLineDiagram({
    circuits: registered
      ? ids.map(circuitId => ({ circuitId, boardId: "DB-1", description: "Synthetic circuit", sourceReference: "SYNTHETIC register row" }))
      : [{ circuitId: "ANCHOR-1", boardId: "DB-1", description: "Synthetic anchor so the circuit list is not empty", sourceReference: "SYNTHETIC register row" }],
    boards: ["DB-1", "DB-2"].map(boardId => ({ boardId, totalWays: 1000, sourceReference: "SYNTHETIC board note", feedType: "not stated", feedFromBoardId: "" })),
    assignments: configuration === "no-way" ? [] : configuration === "two-ways"
      ? ids.flatMap((circuitId, index) => [way(circuitId, "DB-1", index + 1), way(circuitId, "DB-2", index + 1)])
      : ids.map((circuitId, index) => way(circuitId, "DB-1", index + 1)),
    loads: configuration === "no-load" ? [] : ids.map(circuitId => ({ circuitId, boardId: "DB-1", connectedKw: 1, phase: "L1", sourceReference: "SYNTHETIC load note" })),
  });
}

// One test per set and record configuration, so a red run names the label family that is cut (the nodes carry different labels in each).
for (const [setName, ids] of Object.entries(LABEL_ID_SETS)) {
  for (const configuration of LABEL_CONFIGURATIONS) {
    test(`N-01 labels: no node label or detail runs past its clip (${setName} ids, ${configuration} records)`, () => {
      const result = labelSweepDiagram(configuration, ids);
      assert.equal(result.status, "ready");
      if (result.status !== "ready") return;
      const failures = textsPastTheirClip(result.svg);
      assert.deepEqual(failures.slice(0, 4), [], `${failures.length} texts run past their clip`);
      assert.ok(!result.svg.includes("textLength="), "no ordinary label is squeezed with the textLength clamp: a label that does not fit is shortened, and the clamp stays the last resort");
    });
  }
}

// The bold width table, tested at its boundary: a circuit id of one repeated character is cut short at exactly the length the oracle predicts (the circuit node's label text area is 185 - 20 = 165 wide
// and the code keeps 4 units back for browser rounding, so a label is kept whole while its bold width is at most 161). A character whose advance is wrong in the code's table moves that length.
const BOUNDARY_CHARACTERS: Array<[string, string]> = [["1", "1"], ["8", "8"], ["W", "W"], ["M", "M"], ["A", "A"], ["i", "i"], ["l", "l"], ["m", "m"], ["-", "a hyphen"], [".", "a full stop"], [String.fromCharCode(0x65e5), "a CJK character (not in the table, sized at a full em)"]];
for (const [character, name] of BOUNDARY_CHARACTERS) {
  test(`N-01 labels: a circuit id of repeated ${name} is shortened at the length the bold widths predict`, () => {
    const keptWhole = (count: number): boolean => {
      const id = character.repeat(count);
      const result = buildElectricalSingleLineDiagram({
        circuits: [{ circuitId: id, boardId: "DB-1", description: "Synthetic circuit", sourceReference: "SYNTHETIC register row" }],
        boards: [{ boardId: "DB-1", totalWays: 12, sourceReference: "SYNTHETIC board note" }],
        assignments: [],
        loads: [],
      });
      assert.equal(result.status, "ready");
      if (result.status !== "ready") return false;
      const group = result.svg.match(new RegExp(`<g data-node-kind="circuit" data-circuit-id="${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>([\\s\\S]*?)</g>`))?.[1] ?? "";
      const label = unescapeXml(group.match(/<text class="node-label"[^>]*>([^<]*)<\/text>/)?.[1] ?? "");
      assert.ok(label.startsWith("Circuit "), `circuit label found for ${count} x "${character}": "${label}"`);
      return label === `Circuit ${id}`;
    };
    let predicted = 0;
    while (oracleWidth(`Circuit ${character.repeat(predicted + 1)}`, 12, true) <= 161) predicted += 1;
    let actual = 0;
    while (actual < 80 && keptWhole(actual + 1)) actual += 1;
    assert.equal(actual, predicted, `the label is kept whole up to ${actual} characters, the bold widths predict ${predicted}`);
  });
}

test("N-01 labels: the source node of a circuit that is not in the circuit list keeps its whole id and says it is not listed", () => {
  const result = buildElectricalSingleLineDiagram({
    circuits: [{ circuitId: "C1", boardId: "DB-1", description: "Synthetic circuit", sourceReference: "SYNTHETIC register row" }],
    boards: [{ boardId: "DB-1", totalWays: 12, sourceReference: "SYNTHETIC board note" }],
    assignments: [{ boardId: "DB-1", circuitId: "X-9", wayNumber: 5, phase: "L1", sourceReference: "SYNTHETIC way note" }],
    loads: [{ circuitId: "X-9", boardId: "DB-1", connectedKw: 1, phase: "L1", sourceReference: "SYNTHETIC load note" }],
  });
  assert.equal(result.status, "ready");
  if (result.status !== "ready") return;
  const group = result.svg.match(/<g data-node-kind="source" data-circuit-id="X-9"[^>]*>([\s\S]*?)<\/g>/)?.[1] ?? "";
  const label = group.match(/<text class="node-label"[^>]*>([^<]*)<\/text>/)?.[1] ?? "";
  assert.match(label, /not listed/);
  assert.match(label, / - X-9$/, "the id is whole at the end of the label");
  assert.deepEqual(textsPastTheirClip(result.svg), []);
});

test("N-01 labels: the board labels of the supply-to-board path fit their boxes in the bold face", () => {
  const boardIds = ["MB-1", "SB-2", "SUBMAIN-A", "WWWWWWWWWW", "KITCHEN-WING-DB"];
  const result = buildElectricalSingleLineDiagram({
    circuits: [{ circuitId: "C1", boardId: "MB-1", description: "Synthetic circuit", sourceReference: "SYNTHETIC register row" }],
    boards: [
      { boardId: "MB-1", totalWays: 12, sourceReference: "SYNTHETIC board note", feedType: "supply" },
      { boardId: "SB-2", totalWays: 12, sourceReference: "SYNTHETIC board note", feedType: "board", feedFromBoardId: "MB-1" },
      { boardId: "SUBMAIN-A", totalWays: 12, sourceReference: "SYNTHETIC board note", feedType: "board", feedFromBoardId: "MB-1" },
      { boardId: "WWWWWWWWWW", totalWays: 12, sourceReference: "SYNTHETIC board note", feedType: "board", feedFromBoardId: "SB-2" },
      { boardId: "KITCHEN-WING-DB", totalWays: 12, sourceReference: "SYNTHETIC board note", feedType: "board", feedFromBoardId: "WWWWWWWWWW" },
    ],
    assignments: [{ boardId: "MB-1", circuitId: "C1", wayNumber: 1, phase: "L1", sourceReference: "SYNTHETIC way note" }],
    loads: [],
  });
  assert.equal(result.status, "ready");
  if (result.status !== "ready") return;
  const failures: string[] = [];
  for (const boardId of boardIds) {
    const group = result.svg.match(new RegExp(`<g data-feed-node="board" data-board-id="${boardId}"[^>]*>([\\s\\S]*?)</g>`))?.[1] ?? "";
    const boxWidth = Number(group.match(/<rect [^>]*?\swidth="([\d.]+)"/)?.[1]);
    const textTag = group.match(/<text [^>]*>/)?.[0] ?? "";
    const text = unescapeXml(group.match(/<text [^>]*>([^<]*)<\/text>/)?.[1] ?? "");
    const textLength = /textLength="([\d.]+)"/.exec(textTag)?.[1];
    const width = textLength ? Number(textLength) : oracleWidth(text, 11, true);
    assert.ok(boxWidth > 0, `feed box found for ${boardId}`);
    assert.ok(text.startsWith("Board"), `feed label found for ${boardId}: "${text}"`);
    if (width > boxWidth - 8) failures.push(`${boardId}: "${text}" is ${width.toFixed(1)} wide in a box ${boxWidth} wide`);
  }
  assert.deepEqual(failures, []);
});

/** The characters of a string that XML 1.0 cannot hold, as hex code points. */
function xmlIllegalCharacters(value: string): string[] {
  const found: string[] = [];
  for (const character of value) {
    const code = character.codePointAt(0)!;
    const legal = code === 9 || code === 10 || code === 13 || (code >= 0x20 && code <= 0xd7ff) || (code >= 0xe000 && code <= 0xfffd) || (code >= 0x10000 && code <= 0x10ffff);
    if (!legal) found.push(code.toString(16));
  }
  return found;
}
const diagramForId = (circuitId: string) => buildElectricalSingleLineDiagram({
  circuits: [{ circuitId, boardId: "DB-1", description: "Synthetic circuit", sourceReference: "SYNTHETIC register row" }],
  boards: [{ boardId: "DB-1", totalWays: 12, sourceReference: "SYNTHETIC board note" }],
  assignments: [{ boardId: "DB-1", circuitId, wayNumber: 1, phase: "L1", sourceReference: "SYNTHETIC way note" }],
  loads: [{ circuitId, boardId: "DB-1", connectedKw: 1, phase: "L1", sourceReference: "SYNTHETIC load note" }],
});

for (const [name, code] of [["a vertical tab", 11], ["a form feed", 12], ["a backspace", 8], ["a unit separator", 31], ["a lone surrogate", 0xd800]] as const) {
  test(`N-01 export: an id holding ${name} is drawn with the replacement character so the SVG file stays well-formed XML`, () => {
    const result = diagramForId("C" + String.fromCharCode(code) + "1");
    assert.equal(result.status, "ready");
    if (result.status !== "ready") return;
    assert.deepEqual(xmlIllegalCharacters(result.svg), [], "no character XML 1.0 cannot hold reaches the SVG text");
    assert.ok(result.svg.includes("C" + String.fromCharCode(0xfffd) + "1"), "the id stays recognisable, with a replacement mark where the bad character was");
  });
}

test("N-01 export: characters XML can hold are kept as typed (tab, accents, CJK, an emoji pair) and the five markup characters are still escaped", () => {
  const id = "A" + String.fromCharCode(9) + String.fromCharCode(0xc9) + String.fromCharCode(0x65e5) + String.fromCharCode(0xd83d, 0xdca1) + "&<>" + String.fromCharCode(34) + String.fromCharCode(39);
  const result = diagramForId(id);
  assert.equal(result.status, "ready");
  if (result.status !== "ready") return;
  assert.deepEqual(xmlIllegalCharacters(result.svg), []);
  assert.ok(result.svg.includes("A" + String.fromCharCode(9) + String.fromCharCode(0xc9) + String.fromCharCode(0x65e5) + String.fromCharCode(0xd83d, 0xdca1) + "&amp;&lt;&gt;&quot;&apos;"));
});
