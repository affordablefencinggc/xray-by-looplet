import test from "node:test";
import assert from "node:assert/strict";
import { emptyProject } from "../architect/model.ts";
import { prepareArchitectEdits, prepareArchitectElements } from "./architectBridge.ts";

test("draw_architect_elements natively creates columns, beams, balustrades, skylights, L-stairs, and non-hinged doors, and edit remove cleans them up", () => {
  const project = emptyProject("job-100pct");
  const gId = project.levels[0]!.id;
  let seq = 1;
  const makeId = () => `id-${seq++}`;

  const drawn = prepareArchitectElements(
    project,
    {
      expectedJobId: project.id,
      expectedRevision: project.revision,
      operations: [
        { kind: "level", ref: "L1", name: "Level 1", elevationMm: 2800, heightMm: 2700 },
        { kind: "wall", ref: "W1", levelId: gId, a: [0, 0], b: [14000, 0], heightMm: 2800, name: "North wall" },
        {
          kind: "door",
          ref: "D1",
          wallRef: "W1",
          centered: false,
          centerOffsetMm: 3000,
          widthMm: 5100,
          heightMm: 2200,
          tag: "D01-GARAGE",
          openingType: "garage-sectional",
          panelCount: 4,
          glazed: false,
          hinge: "left",
          swing: "in",
        },
        {
          kind: "door",
          ref: "D2",
          wallRef: "W1",
          centerOffsetMm: 10000,
          widthMm: 3600,
          heightMm: 2400,
          tag: "D02-STACKER",
          openingType: "stacker",
          panelCount: 3,
          glazed: true,
          hinge: "right",
          swing: "out",
        },
        {
          kind: "column",
          ref: "C1",
          levelId: gId,
          center: [4200, 13800],
          shape: "square",
          widthMm: 250,
          depthMm: 250,
          heightMm: 2800,
          material: "Reinforced concrete",
          name: "Alfresco Column 1",
        },
        {
          kind: "column",
          ref: "C2",
          levelId: gId,
          center: [8000, 13800],
          shape: "steel-shs",
          widthMm: 150,
          heightMm: 2800,
        },
        {
          kind: "beam",
          ref: "B1",
          levelId: gId,
          a: [4200, 13800],
          b: [11800, 13800],
          elevationMm: 2500,
          widthMm: 200,
          depthMm: 300,
          material: "250 PFC Galvanised Steel",
          name: "Alfresco Header Beam",
        },
        {
          kind: "balustrade",
          ref: "BAL1",
          levelId: "L1",
          a: [2000, 12400],
          b: [12000, 12400],
          heightMm: 1050,
          style: "glass",
          name: "South Balcony Glass Balustrade",
        },
        {
          kind: "roof",
          ref: "R1",
          levelId: "L1",
          points: [[0, 0], [14000, 0], [14000, 10000], [0, 10000]],
          pitchDeg: 20,
          eavesMm: 600,
          gableEdges: [1, 3],
        },
        {
          kind: "skylight",
          ref: "SK1",
          levelId: "L1",
          roofRef: "R1",
          center: [7000, 5000],
          widthMm: 1200,
          lengthMm: 1600,
          skylightKind: "skylight-pitched",
          operable: true,
          tag: "SK01",
        },
        {
          kind: "stair",
          ref: "ST1",
          levelId: gId,
          toLevelId: "L1",
          origin: [9000, 5000],
          widthMm: 1050,
          lengthMm: 3800,
          layout: "L",
        },
      ],
    },
    makeId,
  );

  assert.equal(drawn.draft.columns?.length, 2);
  assert.equal(drawn.draft.columns?.[0]?.widthMm, 250);
  assert.equal(drawn.draft.columns?.[1]?.shape, "steel-shs");
  assert.equal(drawn.draft.columns?.[1]?.depthMm, 150);
  assert.equal(drawn.draft.beams?.length, 1);
  assert.equal(drawn.draft.beams?.[0]?.name, "Alfresco Header Beam");
  assert.equal(drawn.draft.balustrades?.length, 1);
  assert.equal(drawn.draft.balustrades?.[0]?.style, "glass");
  assert.equal(drawn.draft.balustrades?.[0]?.heightMm, 1050);
  assert.equal(drawn.draft.skylights?.length, 1);
  assert.equal(drawn.draft.skylights?.[0]?.tag, "SK01");
  assert.equal(drawn.draft.stairs?.[0]?.layout, "L");
  assert.equal(drawn.draft.stairs?.[0]?.riseMm, 2800);
  assert.equal(drawn.draft.openings[0]?.openingType, "garage-sectional");
  assert.equal(drawn.draft.openings[1]?.openingType, "stacker");
  assert.equal(drawn.draft.openings[1]?.panelCount, 3);

  const colId = drawn.draft.columns![0]!.id;
  const beamId = drawn.draft.beams![0]!.id;
  const balId = drawn.draft.balustrades![0]!.id;
  const skId = drawn.draft.skylights![0]!.id;

  const edited = prepareArchitectEdits(
    drawn.draft,
    {
      expectedJobId: drawn.draft.id,
      expectedRevision: drawn.draft.revision,
      operations: [
        { kind: "remove", id: colId },
        { kind: "remove", id: beamId },
        { kind: "remove", id: balId },
        { kind: "remove", id: skId },
      ],
    },
    makeId,
  );
  assert.equal(edited.draft.columns?.length, 1);
  assert.equal(edited.draft.beams?.length, 0);
  assert.equal(edited.draft.balustrades?.length, 0);
  assert.equal(edited.draft.skylights?.length, 0);
  assert.equal(edited.removed.length, 4);
});

test("prepareArchitectElements and prepareArchitectEdits support footings, trusses, service points, and clash-resolving move-service-point", async () => {
  const { checkServicePoints } = await import("../architect/servicePoints.ts");
  const { unwrapTauriServiceEnvelope } = await import("../architect/serviceRouting.ts");

  let seq = 100;
  const makeId = () => `s-${seq++}`;
  const base = emptyProject("job-mep-struct");
  const gId = base.levels[0]!.id;

  const drawn = prepareArchitectElements(
    base,
    {
      expectedJobId: base.id,
      expectedRevision: base.revision,
      operations: [
        { kind: "wall", ref: "W1", levelId: gId, a: [0, 0], b: [8000, 0] },
        {
          kind: "footing",
          ref: "FT_PIER",
          levelId: gId,
          footingKind: "pier-footing",
          center: [3000, 3000],
          shape: "round",
          widthMm: 450,
          depthMm: 450,
          heightMm: 2400,
          tag: "BP1",
          name: "Bored Pier BP1",
          concreteGrade: "N32",
        },
        {
          kind: "footing",
          ref: "FT_EDGE",
          levelId: gId,
          footingKind: "edge-beam",
          a: [0, 0],
          b: [8000, 0],
          widthMm: 300,
          depthMm: 300,
          heightMm: 600,
          tag: "EB1",
        },
        {
          kind: "truss",
          ref: "TR1",
          levelId: gId,
          trussKind: "fink",
          a: [0, 0],
          b: [0, 6000],
          pitchDeg: 22.5,
          overhangMm: 450,
          spacingMm: 900,
          elevationMm: 2700,
          tag: "T1",
          name: "Fink Roof Truss T1",
        },
        {
          kind: "service-point",
          ref: "SP_HWU",
          levelId: gId,
          serviceType: "hot-water-unit",
          hostKind: "wall",
          hostRef: "W1",
          offsetMm: 2200,
          heightMm: 0,
          side: "outside",
          tag: "HWU1",
        },
        {
          kind: "service-point",
          ref: "SP_SW",
          levelId: gId,
          serviceType: "stormwater-outlet",
          hostKind: "free",
          point: [3050, 3000],
          heightMm: 0,
          tag: "SW1",
          name: "Stormwater Pit SW1",
        },
      ],
    },
    makeId,
  );

  assert.equal(drawn.draft.footings?.length, 2);
  assert.equal(drawn.draft.footings?.[0]?.tag, "BP1");
  assert.equal(drawn.draft.footings?.[1]?.kind, "edge-beam");
  assert.equal(drawn.draft.trusses?.length, 1);
  assert.equal(drawn.draft.trusses?.[0]?.pitchDeg, 22.5);
  assert.equal(drawn.draft.servicePoints?.length, 2);
  assert.equal(drawn.draft.servicePoints?.[0]?.hostId, drawn.draft.walls[0]!.id);

  // Confirm deterministic footing-clash detection catches SW1 overlapping BP1
  const clashesBefore = checkServicePoints(drawn.draft);
  assert.equal(
    clashesBefore.filter((f) => f.kind === "footing-clash").length,
    1,
    "SW1 at [3050,3000] must clash with BP1 at [3000,3000]",
  );

  // Relocate SW1 clear of BP1 via move-service-point
  const swId = drawn.draft.servicePoints!.find((s) => s.tag === "SW1")!.id;
  const moved = prepareArchitectEdits(
    drawn.draft,
    {
      expectedJobId: drawn.draft.id,
      expectedRevision: drawn.draft.revision,
      operations: [
        {
          kind: "move-service-point",
          id: swId,
          hostKind: "free",
          point: [4200, 3000],
          notes: "Relocated 1200 mm clear of BP1",
        },
      ],
    },
    makeId,
  );
  const clashesAfter = checkServicePoints(moved.draft);
  assert.equal(
    clashesAfter.filter((f) => f.kind === "footing-clash").length,
    0,
    "Relocating SW1 to [4200,3000] must clear BP1 footing clash",
  );

  // Remove footing, truss, and service point cleanly
  const removed = prepareArchitectEdits(
    moved.draft,
    {
      expectedJobId: moved.draft.id,
      expectedRevision: moved.draft.revision,
      operations: [
        { kind: "remove", id: moved.draft.footings![0]!.id },
        { kind: "remove", id: moved.draft.trusses![0]!.id },
        { kind: "remove", id: swId },
      ],
    },
    makeId,
  );
  assert.equal(removed.draft.footings?.length, 1);
  assert.equal(removed.draft.trusses?.length, 0);
  assert.equal(removed.draft.servicePoints?.length, 1);
  assert.equal(removed.removed.length, 3);

  // Confirm unwrapTauriServiceEnvelope unwraps Rust's `{ ok: true, mode, response }` envelope
  const unwrapped = unwrapTauriServiceEnvelope({
    ok: true,
    mode: "service-routing",
    response: { report: { status: "routed" }, files: {} },
  }) as { report?: { status?: string } };
  assert.equal(unwrapped.report?.status, "routed");
});

test("high-rise elevator and fire-stair-core draw ops build full 20-storey vertical cores in a compact batch and support removal", () => {
  const base = emptyProject("tower-cores");
  const gId = base.levels[0]!.id;
  let seq = 1;
  const makeId = () => `tc-${seq++}`;
  const drawn = prepareArchitectElements(
    base,
    {
      expectedJobId: base.id,
      expectedRevision: base.revision,
      operations: [
        {
          kind: "extrude",
          baseLevelId: gId,
          points: [[0, 0], [32000, 0], [32000, 26000], [0, 26000]],
          storeys: 20,
          storeyHeightMm: 3600,
          slabs: true,
          roof: { pitchDeg: 0, eavesMm: 0 },
        },
        {
          kind: "elevator",
          levelId: gId,
          center: [14000, 13000],
          elevatorKind: "passenger",
          tag: "L1",
          name: "Passenger Lift 1",
        },
        {
          kind: "elevator",
          levelId: gId,
          center: [17000, 13000],
          elevatorKind: "fire-fighter",
          tag: "FL1",
          name: "Firefighter Emergency Lift",
        },
        {
          kind: "fire-stair-core",
          levelId: gId,
          origin: [5000, 11000],
          name: "West Fire Escape Stair",
          doorSide: "south",
        },
        {
          kind: "fire-stair-core",
          levelId: gId,
          origin: [23000, 11000],
          name: "East Fire Escape Stair",
          doorSide: "north",
        },
      ],
    },
    makeId,
  );
  assert.equal(drawn.draft.levels.length, 20);
  assert.equal(drawn.draft.elevators?.length, 2);
  assert.equal(drawn.draft.elevators![1]!.kind, "fire-fighter");
  // 2 remote fire-stair cores x 19 floor-to-floor flights = 38 stacked concrete fire-isolated U-stairs
  assert.equal(drawn.draft.stairs?.length, 38);
  assert.ok(drawn.draft.stairs!.every((s) => s.stairKind === "fire-isolated" && s.layout === "U" && s.fireRating === "120/120/120"));

  const removed = prepareArchitectEdits(
    drawn.draft,
    {
      expectedJobId: drawn.draft.id,
      expectedRevision: drawn.draft.revision,
      operations: [{ kind: "remove", id: drawn.draft.elevators![0]!.id }],
    },
    makeId,
  );
  assert.equal(removed.draft.elevators?.length, 1);
  assert.equal(removed.removed[0]!.kind, "elevator");
});

test("extrude and set-wall support facade: curtain-wall glass glazing + aluminium mullion assemblies", () => {
  const base = emptyProject("glass-tower");
  const gId = base.levels[0]!.id;
  let seq = 1;
  const makeId = () => `gw-${seq++}`;
  const drawn = prepareArchitectElements(
    base,
    {
      expectedJobId: base.id,
      expectedRevision: base.revision,
      operations: [
        {
          kind: "extrude",
          baseLevelId: gId,
          points: [[0, 0], [20000, 0], [20000, 16000], [0, 16000]],
          storeys: 3,
          storeyHeightMm: 3600,
          slabs: true,
          facade: "curtain-wall",
          roof: false,
        },
        {
          kind: "wall",
          levelId: gId,
          a: [4000, 4000],
          b: [12000, 4000],
          wallPreset: "concrete",
          name: "Core wall",
        },
      ],
    },
    makeId,
  );
  const extrudedWalls = drawn.draft.walls.slice(0, 12);
  assert.equal(extrudedWalls.length, 12);
  assert.ok(extrudedWalls.every((w) => w.layers.some((l) => l.hatch === "glass")), "all curtain-wall extrude walls have glass layer");
  assert.ok(extrudedWalls.every((w) => w.layers.some((l) => /mullion/i.test(l.name))), "all curtain-wall extrude walls have aluminium mullions");

  const coreWall = drawn.draft.walls[12]!;
  assert.equal(coreWall.layers[0]!.hatch, "concrete");
  const upgraded = prepareArchitectEdits(
    drawn.draft,
    {
      expectedJobId: drawn.draft.id,
      expectedRevision: drawn.draft.revision,
      operations: [{ kind: "set-wall", id: coreWall.id, facade: "curtain-wall" }],
    },
    makeId,
  );
  assert.ok(upgraded.draft.walls[12]!.layers.some((l) => l.hatch === "glass"), "set-wall upgrades wall to curtain-wall glazing");
});
