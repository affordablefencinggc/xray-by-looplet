import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { demonstration, revise, validateProject, type ArchitectProject, type Layer } from "./model.ts";
import {
  decodeArchitectHistory,
  encodeArchitectHistoryDiff,
  MAX_IDB_HISTORY_CHARS,
  MAX_IDB_HISTORY_STEPS,
} from "./history.ts";

function buildMultiStoreyBase(projectId: string): ArchitectProject {
  const base = demonstration(projectId);
  const draft = structuredClone(base);
  const level2Id = "level-upper-2";
  draft.levels.push({
    id: level2Id,
    name: "First Floor",
    elevation: 3000,
    height: 2700,
  });
  draft.slabs.push({
    id: "slab-upper-2",
    revision: 1,
    levelId: level2Id,
    name: "First floor suspended timber slab",
    points: [
      [0, 0],
      [8000, 0],
      [8000, 6000],
      [0, 6000],
    ],
    thickness: 220,
    offset: 0,
    material: "Particleboard 22mm on LVL joists",
    slabType: "timber-floor",
  });
  draft.stairs = [
    {
      id: "stair-main-1",
      revision: 1,
      levelId: draft.levels[0]!.id,
      toLevelId: level2Id,
      name: "Internal Timber Stair",
      layout: "straight",
      origin: [1200, 1200],
      width: 1000,
      length: 3600,
      riseMm: 3000,
      goingMm: 250,
      riserCount: 16,
      angleDeg: 0,
      cutUpperSlab: true,
    },
  ];
  return validateProject(draft);
}

describe("50-step deep Undo/Redo stress test on multi-storey ArchitectProject (#5)", () => {
  it("preserves exact initial and final revision & JSON across 50 mixed edits, diff encoding/decoding, 50 undos, and 50 redos", () => {
    assert.equal(MAX_IDB_HISTORY_STEPS, 60);

    const initial = buildMultiStoreyBase("deep-undo-multi-storey");
    const initialJson = JSON.stringify(initial);
    const groundId = initial.levels[0]!.id;
    const upperId = initial.levels[1]!.id;

    const snapshots: ArchitectProject[] = [initial];
    let current = initial;

    const pushEdit = (mutate: (draft: ArchitectProject) => void) => {
      const draft = structuredClone(current);
      mutate(draft);
      current = revise(current, draft);
      snapshots.push(current);
    };

    const defaultLayer: Layer = structuredClone(initial.walls[0]!.layers[0]!);

    // 1..10: Draw walls across ground & upper storeys (including curved wall)
    for (let i = 0; i < 10; i++) {
      const levelId = i % 2 === 0 ? groundId : upperId;
      pushEdit((d) => {
        d.walls.push({
          id: `stress-wall-${i}`,
          revision: 1,
          levelId,
          name: `Stress Wall ${i}`,
          a: [500 * i, 1000],
          b: [500 * i + 2400, 1000 + (i % 3) * 400],
          height: 2700,
          ...(i === 4 ? { bulgeMm: -450 } : {}),
          layers: [structuredClone(defaultLayer)],
        });
      });
    }

    // 11..18: Move / resize walls across both storeys
    for (let i = 0; i < 8; i++) {
      const wallId = `stress-wall-${i}`;
      pushEdit((d) => {
        const w = d.walls.find((entry) => entry.id === wallId)!;
        w.a = [w.a[0] + 150, w.a[1] + 200];
        w.b = [w.b[0] + 300, w.b[1] + 200];
        w.revision += 1;
      });
    }

    // 19..26: Add doors & windows across walls on both storeys
    for (let i = 0; i < 8; i++) {
      const isDoor = i % 2 === 0;
      const wallId = `stress-wall-${i}`;
      pushEdit((d) => {
        d.openings.push({
          id: `stress-opening-${i}`,
          revision: 1,
          wallId,
          tag: isDoor ? `SD${i}` : `SW${i}`,
          kind: isDoor ? "door" : "window",
          openingType: isDoor ? "hinged" : "sliding-window",
          glazed: !isDoor,
          offset: 1200,
          width: isDoor ? 920 : 1500,
          height: isDoor ? 2100 : 1200,
          sill: isDoor ? 0 : 900,
          hinge: "left",
          swing: "in",
        });
      });
    }

    // 27..32: Remove door/window & delete elements (walls, lines, openings)
    pushEdit((d) => {
      d.openings = d.openings.filter((o) => o.id !== "stress-opening-6");
    });
    pushEdit((d) => {
      d.openings = d.openings.filter((o) => o.id !== "stress-opening-7");
    });
    pushEdit((d) => {
      d.walls = d.walls.filter((w) => w.id !== "stress-wall-8");
    });
    pushEdit((d) => {
      d.walls = d.walls.filter((w) => w.id !== "stress-wall-9");
    });
    pushEdit((d) => {
      d.lines.push({
        id: "stress-temp-line",
        revision: 1,
        levelId: upperId,
        a: [0, 0],
        b: [4000, 0],
      });
    });
    pushEdit((d) => {
      d.lines = d.lines.filter((l) => l.id !== "stress-temp-line");
    });

    // 33..40: Insert template / block definitions, block instances, and structural elements
    pushEdit((d) => {
      d.blockDefinitions = [
        ...(d.blockDefinitions ?? []),
        {
          id: "blk-def-wc",
          revision: 1,
          name: "WC Suite Template",
          members: [
            { kind: "polyline", points: [[0, 0], [400, 0], [400, 650], [0, 650]], closed: true },
            { kind: "circle", center: [200, 420], radius: 140 },
          ],
          attributes: [{ tag: "FIXTURE_CODE", defaultValue: "WC-01" }],
        },
      ];
    });
    for (let i = 0; i < 4; i++) {
      const levelId = i % 2 === 0 ? groundId : upperId;
      pushEdit((d) => {
        d.blockInstances = [
          ...(d.blockInstances ?? []),
          {
            id: `blk-inst-${i}`,
            revision: 1,
            levelId,
            definitionId: "blk-def-wc",
            at: [1200 + i * 900, 2400],
            rotation: i * 90,
            scale: 1,
            values: { FIXTURE_CODE: `WC-0${i + 1}` },
          },
        ];
      });
    }
    pushEdit((d) => {
      d.columns = [
        ...(d.columns ?? []),
        {
          id: "stress-col-1",
          revision: 1,
          levelId: groundId,
          name: "Steel Post C1",
          center: [3500, 3500],
          shape: "steel-shs",
          widthMm: 100,
          depthMm: 100,
          heightMm: 2700,
          material: "Galvanised SHS 100x100",
        },
      ];
    });
    pushEdit((d) => {
      d.beams = [
        ...(d.beams ?? []),
        {
          id: "stress-beam-1",
          revision: 1,
          levelId: upperId,
          name: "LVL Ridge Beam",
          a: [0, 3000],
          b: [8000, 3000],
          elevationMm: 2650,
          widthMm: 90,
          depthMm: 300,
          material: "LVL 300x90",
        },
      ];
    });
    pushEdit((d) => {
      d.roomTags.push({
        id: "stress-room-upper",
        revision: 1,
        levelId: upperId,
        point: [3000, 2000],
        name: "Master Suite",
      });
    });

    // 41..50: Assembly & finish changes across walls, openings, slabs, and notes
    for (let i = 0; i < 5; i++) {
      const wallId = `stress-wall-${i}`;
      pushEdit((d) => {
        const w = d.walls.find((entry) => entry.id === wallId)!;
        w.layers.push({
          id: `cladding-layer-${i}`,
          name: "Weathertex Cladding 9.5mm",
          thickness: 10 + i,
          kind: "solid",
          hatch: "timber",
          densityKgM3: 950,
          rateM2: 68.5 + i,
          supplierReference: `SUP-${100 + i}`,
          rateRevision: "2026-12",
          wastePercent: 8,
        });
        w.revision += 1;
      });
    }
    for (let i = 0; i < 3; i++) {
      const openingId = `stress-opening-${i}`;
      pushEdit((d) => {
        const op = d.openings.find((entry) => entry.id === openingId)!;
        op.frameFinish = "monument-black";
        op.glassStyle = "coastal-smoked";
        op.revision += 1;
      });
    }
    pushEdit((d) => {
      const slab = d.slabs.find((s) => s.id === "slab-upper-2")!;
      slab.material = "Spotted Gum Tongue & Groove 19mm";
      slab.revision += 1;
    });
    pushEdit((d) => {
      d.notes = "50-step multi-storey stress test final state";
      d.designRevision = "REV-50";
    });

    assert.equal(snapshots.length, 51, "initial + 50 mixed edits");
    const final = current;
    const finalJson = JSON.stringify(final);
    assert.equal(final.revision, initial.revision + 50);

    // Encode & decode via diff-compressed history (MAX_IDB_HISTORY_STEPS = 60)
    const undoStack = snapshots.slice(0, 50);
    const encoded = encodeArchitectHistoryDiff(final, undoStack, [], {
      maxSteps: MAX_IDB_HISTORY_STEPS,
      maxChars: MAX_IDB_HISTORY_CHARS,
    });
    assert.ok(encoded, "50-step diff history fits comfortably inside IDB budget");
    assert.ok(encoded.length < 1_000_000, `diff payload (${encoded.length} chars) stays compact`);

    const decoded = decodeArchitectHistory(encoded, final, { maxSteps: MAX_IDB_HISTORY_STEPS });
    assert.equal(decoded.undo.length, 50);
    assert.equal(decoded.redo.length, 0);

    // Execute 50 undos back to initial
    let cursor = final;
    const undo = [...decoded.undo];
    const redo = [...decoded.redo];
    for (let step = 49; step >= 0; step--) {
      const prev = undo.pop()!;
      redo.push(cursor);
      cursor = prev;
      assert.equal(cursor.revision, snapshots[step]!.revision, `undo step ${50 - step} revision`);
      assert.equal(JSON.stringify(cursor), JSON.stringify(snapshots[step]!), `undo step ${50 - step} exact JSON`);
    }
    assert.equal(undo.length, 0);
    assert.equal(redo.length, 50);
    assert.equal(cursor.revision, initial.revision);
    assert.equal(JSON.stringify(cursor), initialJson);
    assert.deepEqual(validateProject(cursor), initial);

    // Re-encode at initial with 50 redo steps, decode, and replay all 50 redos
    const encodedAtInitial = encodeArchitectHistoryDiff(cursor, undo, redo, {
      maxSteps: MAX_IDB_HISTORY_STEPS,
      maxChars: MAX_IDB_HISTORY_CHARS,
    });
    assert.ok(encodedAtInitial);
    const decodedAtInitial = decodeArchitectHistory(encodedAtInitial, cursor, {
      maxSteps: MAX_IDB_HISTORY_STEPS,
    });
    assert.equal(decodedAtInitial.undo.length, 0);
    assert.equal(decodedAtInitial.redo.length, 50);

    const replayUndo = [...decodedAtInitial.undo];
    const replayRedo = [...decodedAtInitial.redo];
    for (let step = 1; step <= 50; step++) {
      const next = replayRedo.pop()!;
      replayUndo.push(cursor);
      cursor = next;
      assert.equal(cursor.revision, snapshots[step]!.revision, `redo step ${step} revision`);
      assert.equal(JSON.stringify(cursor), JSON.stringify(snapshots[step]!), `redo step ${step} exact JSON`);
    }
    assert.equal(replayUndo.length, 50);
    assert.equal(replayRedo.length, 0);
    assert.equal(cursor.revision, final.revision);
    assert.equal(JSON.stringify(cursor), finalJson);
    assert.deepEqual(validateProject(cursor), final);
  });
});
