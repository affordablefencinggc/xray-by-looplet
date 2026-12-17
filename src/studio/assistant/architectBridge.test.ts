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
