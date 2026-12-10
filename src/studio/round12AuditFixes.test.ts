import test from "node:test";
import assert from "node:assert/strict";
import { createWorkPacket, checkPacketIntegrity, type ProjectSnapshot } from "./assistant/workPacket.ts";
import { describeToolReceipt, summariseReceipt } from "./assistant/toolReceipt.ts";
import { ASSISTANT_SAFETY_MANUAL } from "./assistant/skills.ts";
import { describeContext, CONTEXT_LIMIT_TOKENS, CONTEXT_WARN_TOKENS, applyContextFloor } from "./assistant/contextBudget.ts";
import {
  emptyProject,
  newWall,
  revise,
  validateProject,
  type ArchitectProject,
} from "./architect/model.ts";
import {
  WALL_TYPE_PRESETS,
  detectWallPresetId,
  layersForWallPreset,
} from "./architect/wallPresets.ts";
import { designQuantities } from "./architect/geometry.ts";
import { buildDesignedScene } from "./architect/designedScene.ts";
import {
  diffArchitectProjects,
  applyArchitectProjectDiff,
  encodeArchitectHistoryDiff,
  decodeArchitectHistory,
  ARCHITECT_HISTORY_DIFF_SCHEMA,
} from "./architect/history.ts";
import { designBackupPreview } from "./architect/importPreview.ts";
import { currentModelKind } from "./liveWireframe.ts";
import { BUILDING_CATALOG } from "./sourceBuilding.ts";
import { DEMO_REFERENCE_MODELS } from "./demoFolder.ts";
import { convertRasterPlanImageToPdf, isRasterConvertedDocument } from "./formats/rasterPlanToPdf.ts";
import { analyzeDrawingSetTitleBlocks } from "./drawingTitleBlockAudit.ts";
import { emptyWorkflow, nextToolStep, recordWorkflowResult, type RoutingContext, type WorkflowState } from "./assistant/workflowRouting.ts";

test("#224: authored-design tools skip unbound-source refusal while source-bound tools still enforce it", () => {
  const unboundSnapshot: ProjectSnapshot = {
    projectId: "blank-job",
    projectName: "Blank Architect Project",
    projectRevision: 1,
    designRevision: 1,
    site: null,
    activeDocumentId: "sample-doc",
    page: 1,
    activePlanProjectId: null,
    activePlanSha256: null,
    documentReadiness: "idle",
    activeSourceIdentityReady: false,
    sources: [],
    recoveryBlocked: false,
  };
  const packet = createWorkPacket("Build a 2-storey house from the attached sketch", unboundSnapshot);
  assert.doesNotThrow(() =>
    checkPacketIntegrity(packet, "draw_architect_elements", { expectedJobId: "blank-job" }, unboundSnapshot),
  );
  assert.doesNotThrow(() =>
    checkPacketIntegrity(packet, "edit_architect_elements", { expectedJobId: "blank-job" }, unboundSnapshot),
  );
  assert.doesNotThrow(() =>
    checkPacketIntegrity(packet, "undo_architect_change", { expectedJobId: "blank-job" }, unboundSnapshot),
  );
  assert.doesNotThrow(() =>
    checkPacketIntegrity(packet, "show_design_in_model", { expectedJobId: "blank-job" }, unboundSnapshot),
  );
  // Source-bound takeoff / calibration tools MUST still require activeSourceIdentityReady.
  assert.throws(
    () => checkPacketIntegrity(packet, "trace_takeoff_run", { expectedJobId: "blank-job" }, unboundSnapshot),
    /not ready and bound/,
  );
  assert.throws(
    () => checkPacketIntegrity(packet, "calibrate_source_sheet", { expectedJobId: "blank-job" }, unboundSnapshot),
    /not ready and bound/,
  );
});

test("#225: operating manual defaults to Sketch mode when Design is open, no PDF is loaded, or user says don't ask", () => {
  assert.match(ASSISTANT_SAFETY_MANUAL, /default directly to Sketch mode/i);
  assert.match(ASSISTANT_SAFETY_MANUAL, /without asking questions/i);
});

test("#226: diff-based history encodes large tower edits compactly and reconstructs exact snapshots", () => {
  let p = emptyProject("tower-idb");
  const lvl = p.levels[0]!;
  // Create a 60-level glass tower (~300 KB+)
  for (let i = 1; i < 60; i++) {
    p.levels.push({ id: `lvl-${i}`, name: `Level ${i + 1}`, elevation: i * 3200, height: 3200 });
  }
  const curtainLayers = layersForWallPreset("curtain-wall-150");
  for (const lv of p.levels) {
    p.walls.push(
      newWall(p, lv.id, [0, 0], [30000, 0], curtainLayers),
      newWall(p, lv.id, [30000, 0], [30000, 20000], curtainLayers),
      newWall(p, lv.id, [30000, 20000], [0, 20000], curtainLayers),
      newWall(p, lv.id, [0, 20000], [0, 0], curtainLayers),
    );
  }
  const v1 = revise(p, p, { ignoreLocks: true });
  const v2Draft = structuredClone(v1);
  v2Draft.walls[0]!.name = "North Facade Curtain Wall";
  const v2 = revise(v1, v2Draft, { ignoreLocks: true });
  const v3Draft = structuredClone(v2);
  v3Draft.walls.push(newWall(v3Draft, lvl.id, [5000, 5000], [15000, 5000], layersForWallPreset("timber-stud-90")));
  const v3 = revise(v2, v3Draft, { ignoreLocks: true });

  const fullSize = JSON.stringify([v1, v2]).length;
  const diffPayload = encodeArchitectHistoryDiff(v3, [v1, v2], [], { maxSteps: 30, maxChars: 20_000_000 });
  assert.ok(diffPayload, "diff payload produced");
  assert.ok(diffPayload.includes(ARCHITECT_HISTORY_DIFF_SCHEMA));
  assert.ok(
    diffPayload.length < fullSize * 0.2,
    `diff payload (${diffPayload.length} chars) should be <20% of full snapshot stack (${fullSize} chars)`,
  );

  const decoded = decodeArchitectHistory(diffPayload, v3);
  assert.equal(decoded.undo.length, 2);
  assert.deepEqual(decoded.undo[0], v1);
  assert.deepEqual(decoded.undo[1], v2);

  // Direct diff round-trip check
  const d = diffArchitectProjects(v3, v1);
  assert.deepEqual(applyArchitectProjectDiff(v3, d), v1);
});

test("#228 & #229: curtain-wall preset uses glass hatch, translucent glazing, and dedicated glazing m2 quantity", () => {
  const preset = WALL_TYPE_PRESETS.find((p) => p.id === "curtain-wall-150");
  assert.ok(preset, "curtain-wall-150 preset exists");
  const layers = layersForWallPreset("curtain-wall-150");
  assert.equal(detectWallPresetId(layers), "curtain-wall-150");
  assert.equal(layers[0]?.hatch, "glass");
  assert.equal(layers[0]?.name, "Curtain wall glazing");

  let p = emptyProject("curtain-test");
  const lv = p.levels[0]!;
  lv.height = 3000;
  p.walls.push(
    newWall(p, lv.id, [0, 0], [10000, 0], layers),
    newWall(p, lv.id, [10000, 0], [10000, 10000], layers),
    newWall(p, lv.id, [10000, 10000], [0, 10000], layers),
    newWall(p, lv.id, [0, 10000], [0, 0], layers),
  );
  p = validateProject(p);
  const q = designQuantities(p);
  const glazingRows = q.rows.filter((r) => r.name.endsWith("/ Curtain wall glazing"));
  assert.equal(glazingRows.length, 4);
  const totalGlazingM2 = glazingRows.reduce((s, r) => s + r.areaM2, 0);
  // Outer glazing layer sits on the exterior face of the 150 mm wall centerline: 4 × (10 + 0.126) × 3 = 121.512 m²
  assert.ok(totalGlazingM2 > 118 && totalGlazingM2 <= 123, `expected ~121.5 m² outer glazing, got ${totalGlazingM2}`);
});

test("#230: tool receipts never leak raw JSON or braces even on truncated read_architect_design payloads", () => {
  const fullDesignReceipt = JSON.stringify({
    project: {
      id: "tower-1",
      name: "Sky Towers",
      revision: 7,
      levels: new Array(60).fill({}),
      walls: new Array(240).fill({}),
      slabs: new Array(60).fill({}),
      columns: new Array(240).fill({}),
    },
  });
  const fullView = describeToolReceipt({ toolName: "read_architect_design", text: fullDesignReceipt });
  assert.ok(!fullView.summary.includes("{"), `summary must not contain '{': ${fullView.summary}`);
  assert.match(fullView.summary, /Sky Towers/);
  assert.match(fullView.summary, /60 levels/);
  assert.match(fullView.summary, /240 walls/);

  // Truncated JSON blob (what caused #230 on 1,014-element designs)
  const truncated = fullDesignReceipt.slice(0, 180);
  const truncView = describeToolReceipt({ toolName: "read_architect_design", text: truncated });
  assert.ok(!truncView.summary.includes("{"), `truncated summary must not contain '{': ${truncView.summary}`);
  assert.ok(!truncView.summary.includes("}"), `truncated summary must not contain '}': ${truncView.summary}`);
  assert.ok(!summariseReceipt("read_architect_design", '{"broken": [1, 2').includes("{"));
});

test("#231: context meter formats Context N% and transitions ok / warn (80%) / full (100%)", () => {
  const ok = describeContext(0);
  assert.equal(ok.label, "Context 0%");
  assert.equal(ok.state.level, "ok");

  const warn = describeContext(applyContextFloor(0, CONTEXT_WARN_TOKENS));
  assert.equal(warn.label, "Context 80%");
  assert.equal(warn.state.level, "warn");

  const full = describeContext(applyContextFloor(0, CONTEXT_LIMIT_TOKENS));
  assert.equal(full.label, "Context 100%");
  assert.equal(full.state.level, "full");
});

test("#232: buildDesignedScene emits glass glazing, mullions, round columns, and opens with no PDF", () => {
  let p = emptyProject("sky-towers");
  p.name = "Sky Towers";
  const lv = p.levels[0]!;
  lv.height = 3500;
  const cw = layersForWallPreset("curtain-wall-150");
  p.walls.push(
    newWall(p, lv.id, [0, 0], [12000, 0], cw),
    newWall(p, lv.id, [12000, 0], [12000, 10000], cw),
    newWall(p, lv.id, [12000, 10000], [0, 10000], cw),
    newWall(p, lv.id, [0, 10000], [0, 0], cw),
  );
  p.slabs.push({
    id: "slab-1",
    revision: 1,
    levelId: lv.id,
    name: "Floor slab",
    points: [[0, 0], [12000, 0], [12000, 10000], [0, 10000]],
    thickness: 250,
    offset: 0,
    material: "Concrete",
  });
  p.columns = [
    {
      id: "col-round-1",
      revision: 1,
      levelId: lv.id,
      name: "Pier 1",
      center: [3000, 3000],
      shape: "round",
      widthMm: 450,
      depthMm: 450,
      heightMm: 3500,
      material: "Concrete",
    },
  ];
  p = validateProject(p);
  const scene = buildDesignedScene(p);
  assert.ok(scene.objects.some((o) => o.material === "glass"), "scene contains translucent glass objects");
  assert.ok(scene.objects.some((o) => o.material === "mullion"), "scene contains aluminium mullion objects");
  assert.ok(scene.objects.some((o) => o.category === "column"), "scene contains column objects");
  // Without a PDF (source === null), designed === true MUST open in Rich 3D viewer ("designed"), not "waiting".
  assert.equal(currentModelKind(null, null, [], true), "designed");
  assert.equal(currentModelKind(null, null, [], false), "waiting");
});

test("VERIFY Backup/Restore: columns, beams, stairs, timber decks, and balustrades round-trip identically", () => {
  const base = emptyProject("roundtrip-job");
  const lv = base.levels[0]!;
  const project: ArchitectProject = {
    ...base,
    name: "Structural Round-Trip",
    slabs: [
      {
        id: "deck-1",
        revision: 1,
        levelId: lv.id,
        name: "Rear Timber Deck",
        points: [[0, 0], [6000, 0], [6000, 3500], [0, 3500]],
        thickness: 140,
        offset: -50,
        material: "Merbau Decking",
        slabType: "timber-deck",
        deckBoardWidthMm: 90,
        deckBoardGapMm: 5,
      },
    ],
    columns: [
      {
        id: "col-1",
        revision: 1,
        levelId: lv.id,
        name: "Post C1",
        center: [500, 500],
        shape: "steel-shs",
        widthMm: 100,
        depthMm: 100,
        heightMm: 2700,
        material: "100×100 SHS Steel Post",
      },
    ],
    beams: [
      {
        id: "beam-1",
        revision: 1,
        levelId: lv.id,
        name: "Primary Bearer B1",
        a: [500, 500],
        b: [5500, 500],
        elevationMm: 2400,
        widthMm: 150,
        depthMm: 250,
        material: "250UB31 Steel Beam",
      },
    ],
    stairs: [
      {
        id: "stair-1",
        revision: 1,
        levelId: lv.id,
        name: "Main Stair",
        layout: "straight",
        origin: [1000, 1000],
        width: 1100,
        length: 4000,
        riseMm: 3000,
        riserCount: 17,
        goingMm: 250,
      },
    ],
    balustrades: [
      {
        id: "bal-1",
        revision: 1,
        levelId: lv.id,
        name: "Deck Glass Balustrade",
        a: [0, 3500],
        b: [6000, 3500],
        heightMm: 1000,
        style: "glass",
        offsetMm: 0,
      },
    ],
  };
  const backupJson = JSON.stringify(project, null, 2);
  const restored = validateProject(JSON.parse(backupJson));
  assert.deepEqual(restored.columns, project.columns);
  assert.deepEqual(restored.beams, project.beams);
  assert.deepEqual(restored.stairs, project.stairs);
  assert.deepEqual(restored.slabs, project.slabs);
  assert.deepEqual(restored.balustrades, project.balustrades);

  const preview = designBackupPreview(emptyProject("other"), restored);
  for (const label of ["columns", "beams", "stairs", "balustrades"]) {
    assert.ok(
      preview.incoming.holds.some((h) => h.label === label && h.count === 1),
      `backup preview lists ${label}`,
    );
  }
});

test("Ruffles sample is explicitly labelled 'prepared sample' in catalog and Demo folder", () => {
  const catalogEntry = BUILDING_CATALOG.find((c) => c.id === "ruffles");
  assert.ok(catalogEntry);
  assert.match(catalogEntry.title, /prepared sample/i);
  assert.equal(catalogEntry.sample, true);
  const demoEntry = DEMO_REFERENCE_MODELS.find((d) => d.id === "ruffles");
  assert.ok(demoEntry);
  assert.match(demoEntry.label, /prepared sample/i);
});

test("#233: workflow routing stops retrying show_design_in_model after one retry (2 failures max)", () => {
  const ctx: RoutingContext = {
    projectId: "p1",
    projectRevision: 1,
    designRevision: 2,
    sourceKey: "src",
    sheet: 0,
    architectReady: true,
    pane: "sketch",
    renderedSceneSha256: null,
  };
  let state: WorkflowState = {
    ...emptyWorkflow(),
    selected: "architecture",
    context: JSON.stringify([ctx.projectId, ctx.projectRevision, ctx.sourceKey, ctx.sheet]),
    designRead: JSON.stringify([ctx.projectId, ctx.designRevision]),
    designChanged: true,
    mutationCount: 1,
  };
  // Before any failure, export asks to mount design in model
  assert.equal(nextToolStep(state, "export_design_file", { format: "ifc" }, ctx)?.tool, "show_design_in_model");
  // Fail once → 1 retry allowed
  state = recordWorkflowResult(state, "show_design_in_model", {}, { isError: true, content: [{ type: "text", text: "display mode not confirmed" }] }, ctx, ctx);
  assert.equal(state.showDesignFailures, 1);
  assert.equal(nextToolStep(state, "export_design_file", { format: "ifc" }, ctx)?.tool, "show_design_in_model");
  // Fail twice → stops demanding show_design_in_model (never loops 5x!)
  state = recordWorkflowResult(state, "show_design_in_model", {}, { isError: true, content: [{ type: "text", text: "display mode not confirmed" }] }, ctx, ctx);
  assert.equal(state.showDesignFailures, 2);
  assert.notEqual(nextToolStep(state, "export_design_file", { format: "ifc" }, ctx)?.tool, "show_design_in_model");
  assert.match(state.failure ?? "", /stop retrying/i);
});

test("#234: raster-converted image PDF is detected via marker and note so printed scale is blocked", async () => {
  const png1x1 = Uint8Array.from([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
    0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
    0xde, 0x00, 0x00, 0x00, 0x0c, 0x49, 0x44, 0x41,
    0x54, 0x08, 0xd7, 0x63, 0xf8, 0xcf, 0xc0, 0x00,
    0x00, 0x03, 0x01, 0x01, 0x00, 0x18, 0xdd, 0x8d,
    0xb0, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e,
    0x44, 0xae, 0x42, 0x60, 0x82,
  ]);
  const converted = await convertRasterPlanImageToPdf("New-Rooms-Screenshot.png", png1x1, "image/png");
  assert.equal(isRasterConvertedDocument(null, { name: converted.pdfName, bytes: converted.pdfBytes }), true);
  assert.equal(isRasterConvertedDocument({ name: "plan.pdf", note: "Converted raster image (1200×800 px) to a calibrated 1-page PDF." }, null), true);
  assert.equal(isRasterConvertedDocument({ name: "RP20_039_DA00.pdf", note: "Imported PDF." }, null), false);
});

test("Round 21 NEW CHECK: flags both within-sheet chain conflicts (6090 vs 6000) and cross-sheet conflicts (6230 vs 6050)", () => {
  const audit = analyzeDrawingSetTitleBlocks([
    {
      page: 1,
      sheetLabel: "Sheet 1 (Floor Plan)",
      text: "FLOOR PLAN NEW ROOMS Gate frontage 6,230 mm 3500 90 2500 6000",
      items: [
        { str: "3500", x: 100, y: 200 },
        { str: "90", x: 180, y: 200 },
        { str: "2500", x: 250, y: 200 },
        { str: "6000", x: 175, y: 235 },
      ],
    },
    {
      page: 2,
      sheetLabel: "Sheet 2 (Entry Elevation)",
      text: "ENTRY ELEVATION Gate frontage 6,050 mm",
      items: [],
    },
  ]);
  const chainConflict = audit.contradictions.find((c) => c.metricKey === "dimension-conflict" && c.summary.includes("6,090"));
  assert.ok(chainConflict, "within-sheet 3,500 + 90 + 2,500 = 6,090 vs 6,000 conflict flagged");
  assert.match(chainConflict.summary, /90 mm/);
  const crossConflict = audit.contradictions.find((c) => c.metricKey === "dimension-conflict" && c.summary.includes("6,230"));
  assert.ok(crossConflict, "cross-sheet gate frontage 6,230 vs 6,050 conflict flagged");
  assert.match(crossConflict.summary, /180 mm/);
  assert.deepEqual(crossConflict.pages, [1, 2]);
});
