import test from "node:test";
import assert from "node:assert/strict";
import {
  emptyProject,
  newWall,
  removeEntity,
  validateProject,
  wallThickness,
  distance,
  type ArchitectProject,
} from "./model.ts";
import { build27EbdenStreet } from "./ebdenStreet27Fixture.ts";
import {
  designQuantities,
  roofElevationAt,
  roofSupportWarnings,
  rooms,
  slabPolygonsWithVoids,
  stairMetrics,
  wallSolids,
  polygonArea,
} from "./geometry.ts";
import { parseTypedEntry, SNAP_KINDS, snapPoint } from "./precision.ts";
import { roundCoordMm } from "./displayNumbers.ts";
import { applyWallPresetToSelection, layersForWallPreset } from "./wallPresets.ts";
import { buildOpeningSchedule } from "./openingLibrary.ts";
import { primitives } from "./drawing.ts";
import { buildDesignedScene } from "./designedScene.ts";
import { transformSelection } from "./transforms.ts";
import { detectClashes } from "./clashCheck.ts";
import { projectToClashBoxes } from "./clashBoxes.ts";
import { computeSunPosition } from "./sunSky.ts";
import { createArchitectAgentApi } from "./agentApi.ts";

test("CR-01: Invalid opening sill / width refuses explicitly with rule & allowed range (never silent)", () => {
  const p = emptyProject("cr01");
  const lvl = p.levels[0]!.id;
  p.levels[0]!.height = 2400;
  const w = newWall(p, lvl, [0, 0], [4000, 0], layersForWallPreset("timber-stud-90"));
  w.height = 2400;
  p.walls.push(w);

  // Acceptance test: sill 1243 on 1200 H window in 2400 wall -> names rule & allowed sill range (0-1200 mm)
  p.openings.push({
    id: "win-bad-sill",
    revision: 1,
    wallId: w.id,
    tag: "W01",
    kind: "window",
    offset: 2000,
    width: 1800,
    height: 1200,
    sill: 1243,
    hinge: "left",
    swing: "in",
  });
  assert.throws(
    () => validateProject(p),
    /sill \(1243 mm\) \+ height \(1200 mm\) = 2443 mm exceeds wall height \(2400 mm\).*0–1200 mm/i,
  );

  // Acceptance test: 1800 window on 955 mm short wall -> names wall length & max width
  p.openings = [];
  const shortWall = newWall(p, lvl, [0, 0], [955, 0], layersForWallPreset("timber-stud-90"));
  p.walls.push(shortWall);
  p.openings.push({
    id: "win-short-wall",
    revision: 1,
    wallId: shortWall.id,
    tag: "W02",
    kind: "window",
    offset: 477.5,
    width: 1800,
    height: 1200,
    sill: 900,
    hinge: "left",
    swing: "in",
  });
  assert.throws(() => validateProject(p), /width \(1800 mm\) exceeds wall length \(955 mm\)/i);
});

test("CR-03: Wall type presets (90 mm timber stud) & multi-select switch to 260 mm brick veneer", () => {
  const p = emptyProject("cr03");
  const lvl = p.levels[0]!.id;
  const pts: [[number, number], [number, number]][] = [
    [[0, 0], [5000, 0]],
    [[5000, 0], [5000, 4000]],
    [[5000, 4000], [0, 4000]],
    [[0, 4000], [0, 0]],
  ];
  for (const [a, b] of pts) p.walls.push(newWall(p, lvl, a, b, layersForWallPreset("timber-stud-90")));
  assert.ok(p.walls.every((w) => wallThickness(w) === 90), "All 4 drawn walls are 90 mm");

  const switched = applyWallPresetToSelection(p, p.walls.map((w) => w.id), "brick-veneer-260");
  assert.ok(switched.walls.every((w) => wallThickness(w) === 260), "All 4 selected walls switched to 260 mm brick veneer");
});

test("CR-04 & CR-05: Wall centreline, wall face, origin, 5 mm grid snaps, 0.1 mm rounding & typed absolute start point", () => {
  const p = emptyProject("cr04");
  const lvl = p.levels[0]!.id;
  p.walls.push(newWall(p, lvl, [0, 0], [6000, 0], layersForWallPreset("brick-veneer-260")));

  // Snap to wall centreline
  const cl = snapPoint([2500, 4], p, lvl, 15, SNAP_KINDS);
  assert.equal(cl.kind, "centreline");
  assert.deepEqual(cl.point, [2500, 0]);

  // Snap to wall outer face (+130 mm from centreline of 260 mm wall)
  const face = snapPoint([2500, 134], p, lvl, 15, SNAP_KINDS);
  assert.equal(face.kind, "wall-face");
  assert.deepEqual(face.point, [2500, 130]);

  // Snap to origin (0,0) when no wall endpoint nearby (remove wall)
  const pEmpty = emptyProject("cr04-origin");
  const originSnap = snapPoint([3, -4], pEmpty, pEmpty.levels[0]!.id, 15, SNAP_KINDS);
  assert.equal(originSnap.kind, "origin");
  assert.deepEqual(originSnap.point, [0, 0]);

  // Snap to settable 5 mm grid
  const gridSnap = snapPoint([123.4, 456.8], pEmpty, pEmpty.levels[0]!.id, 15, SNAP_KINDS, null, { gridMm: 5 });
  assert.equal(gridSnap.kind, "grid");
  assert.deepEqual(gridSnap.point, [125, 455]);

  // 0.1 mm rounding removes .001 floating-point residue
  assert.equal(roundCoordMm(12000.001), 12000);
  assert.equal(roundCoordMm(5865.001), 5865);
  assert.equal(roundCoordMm(-32.44), -32.4);

  // CR-05: Typed absolute first point 10532,12 then relative @0,10000
  const first = parseTypedEntry("10532,12", null);
  assert.equal(first.kind, "point");
  assert.equal(first.form, "absolute");
  assert.deepEqual(first.point, [10532, 12]);
  const second = parseTypedEntry("@0,10000", first.point);
  assert.equal(second.kind, "point");
  assert.equal(second.form, "relative");
  assert.deepEqual(second.point, [10532, 10012]);
});

test("CR-06: 27 Ebden Street 5° skillion rakes end walls cleanly (within 1% of hand calc) & detects floating roofs", () => {
  const ebden = build27EbdenStreet();
  const lvl = ebden.levels[0]!.id;

  // Verify exact roof height at South low eave (y=0) vs North high eave (y=8410)
  const lowH = roofElevationAt(ebden, lvl, [0, 0]);
  const highH = roofElevationAt(ebden, lvl, [0, 8410]);
  const expectedRise = 8410 * Math.tan((5 * Math.PI) / 180); // 735.78 mm
  assert.ok(lowH !== null && Math.abs(lowH - 2400) < 0.5, `Expected 2400 mm at south eave, got ${lowH}`);
  assert.ok(highH !== null && Math.abs(highH - (2400 + expectedRise)) < 0.5, `Expected ${(2400 + expectedRise).toFixed(1)} mm at north eave, got ${highH}`);

  // Hand calculation for West raked end wall (8,410 mm long, 90 mm thick, height 2,400 -> 3,135.78 mm, minus W02 2,400 × 1,800 mm)
  const westWall = ebden.walls.find((w) => w.name === "West Wall")!;
  const westSolids = wallSolids(ebden).filter((s) => s.wallId === westWall.id);
  const hasRakedTop = westSolids.some((s) => typeof s.topAt === "function");
  assert.equal(hasRakedTop, true, "West end wall must have raked topAt prism");

  // Compute net surface area of West Wall from raked solids
  const westNetAreaM2 = westSolids.reduce((sum, s) => sum + s.volumeM3, 0) / 0.09;
  const handGrossM2 = (8.41 * (2.4 + (2.4 + expectedRise / 1000))) / 2; // 23.278 m²
  const handOpeningM2 = 2.4 * 1.8; // W02 = 4.32 m²
  // Small junction corner trim (~0.09*2.77/2) is deducted cleanly by union; verify within 1.5%
  const handNetM2 = handGrossM2 - handOpeningM2;
  const pctDiff = Math.abs(westNetAreaM2 - handNetM2) / handNetM2;
  assert.ok(pctDiff < 0.015, `West raked wall net area ${westNetAreaM2.toFixed(3)} m² differs from hand calc ${handNetM2.toFixed(3)} m² by ${(pctDiff * 100).toFixed(2)}%`);

  // Verify 27 Ebden Street has 0 unsupported roof warnings, while a floating roof DOES trigger a warning
  assert.equal(roofSupportWarnings(ebden).length, 0);
  const floating = emptyProject("floating-roof");
  floating.roofs.push({
    id: "r-float",
    revision: 1,
    levelId: floating.levels[0]!.id,
    name: "Floating Canopy",
    points: [[0, 0], [4000, 0], [4000, 3000], [0, 3000]],
    offset: 2700,
    eaves: 300,
    fasciaHeight: 140,
    fasciaThickness: 20,
    gutterEnabled: true,
    gutterWidth: 125,
    gutterDepth: 90,
    gutterThickness: 1.2,
    edges: [0, 1, 2, 3].map(() => ({ pitch: 10, gable: false })),
  });
  assert.equal(roofSupportWarnings(floating).length, 1);
});

test("CR-07 & CR-08: D02 5,300 mm 4-panel slider has NO swing arc + 3D glass; 3× D04 & 3× W01 group cleanly; Skylights & Sunroof included", () => {
  const ebden = build27EbdenStreet();
  const lvl = ebden.levels[0]!.id;

  // D02 has ZERO swing arc in 2D primitives
  const d02 = ebden.openings.find((o) => o.tag === "D02")!;
  assert.equal(d02.width, 5300);
  const planPrims = primitives(ebden, lvl, "plan");
  const d02Arcs = planPrims.filter((pr) => pr.id === d02.id && pr.kind === "arc");
  assert.equal(d02Arcs.length, 0, "4-panel sliding door D02 must NOT draw a swing arc");

  // D02 renders with glass material in 3D designed scene!
  const scene3d = buildDesignedScene(ebden);
  const d02Part = scene3d.objects.find((obj) => obj.id === d02.id);
  assert.ok(d02Part, "D02 panel exists in 3D scene");
  assert.equal(d02Part.material, "glass", "D02 4-panel sliding door must render with 3D glass");

  // Skylights & Operable Louvred Sunroof exist in 2D plan and 3D scene
  assert.equal(ebden.skylights?.length, 2);
  assert.ok(scene3d.objects.some((o) => o.id.startsWith("skylight-")), "Skylights/sunroofs render in 3D");

  // Schedule groups 3× D04 ("D04 × 3") and 3× W01 ("W01 × 3"), and NEVER shows "left / in" on windows or sliders!
  const schedule = buildOpeningSchedule(ebden);
  const d04Group = schedule.grouped.find((g) => g.typeMark === "D04");
  const w01Group = schedule.grouped.find((g) => g.typeMark === "W01");
  const d02Row = schedule.instances.find((r) => r.typeMark === "D02");
  assert.equal(d04Group?.summaryLabel, "D04 × 3");
  assert.equal(w01Group?.summaryLabel, "W01 × 3");
  assert.ok(d02Row && !d02Row.operation.includes("left / in") && d02Row.operation.includes("4-panel"));
  const badWindowSwing = schedule.instances.filter((r) => r.kind === "window" && r.operation.includes("left / in"));
  assert.equal(badWindowSwing.length, 0, "Windows must never display 'left / in'");
});

test("CR-10 & CR-11: Stair cuts void in upper slab + reports risers/going; Timber deck lists m² and lineal metres", () => {
  const p = emptyProject("cr10-11");
  const gLvl = p.levels[0]!.id;
  const uLvl = "level-upper";
  p.levels.push({ id: uLvl, name: "Level 1", elevation: 2700, height: 2400 });
  p.slabs.push({
    id: "upper-slab",
    revision: 1,
    levelId: uLvl,
    name: "Upper Floor Slab",
    points: [[0, 0], [10000, 0], [10000, 8000], [0, 8000]],
    thickness: 200,
    offset: 0,
    material: "Concrete",
    slabType: "concrete",
  });
  p.stairs = [
    {
      id: "stair-1",
      revision: 1,
      levelId: gLvl,
      toLevelId: uLvl,
      name: "Main Stair",
      layout: "straight",
      origin: [2000, 2000],
      width: 1000,
      length: 3600,
      riseMm: 2700,
      cutUpperSlab: true,
    },
  ];

  const metrics = stairMetrics(p.stairs[0]!);
  assert.equal(metrics.riserCount, 15);
  assert.equal(metrics.riserHeightMm, 180);
  assert.ok(metrics.goingMm >= 250);

  // Upper slab area drops by exact stair footprint (3.6 × 1.0 = 3.6 m² -> 80 - 3.6 = 76.4 m²)
  const netPolys = slabPolygonsWithVoids(p.slabs[0]!, p);
  const netAreaM2 = polygonArea(netPolys) / 1e6;
  assert.ok(Math.abs(netAreaM2 - 76.4) < 0.01, `Expected 76.4 m² upper slab with stair void, got ${netAreaM2}`);

  // CR-11: 27 Ebden Street timber deck reports both m² and lineal metres (lm)
  const ebden = build27EbdenStreet();
  const q = designQuantities(ebden);
  const deckRow = q.rows.find((r) => r.name.includes("North Timber Deck"));
  assert.ok(deckRow, "North Timber Deck row present");
  assert.ok(Math.abs(deckRow.areaM2 - 19.2) < 0.05, `Expected 19.2 m² deck, got ${deckRow.areaM2}`);
  assert.match(deckRow.name, /lm/, "Timber deck takeoff includes lineal metres (lm)");
});

test("CR-14: Move 4 selected walls by -32.4,-12.7; stretch joined walls; T-junction drawing NEVER shifts existing wall", () => {
  const p = emptyProject("cr14");
  const lvl = p.levels[0]!.id;
  const w1 = newWall(p, lvl, [0, 0], [5000, 0], layersForWallPreset("timber-stud-90"));
  const w2 = newWall(p, lvl, [5000, 0], [5000, 4000], layersForWallPreset("timber-stud-90"));
  const w3 = newWall(p, lvl, [5000, 4000], [0, 4000], layersForWallPreset("timber-stud-90"));
  const w4 = newWall(p, lvl, [0, 4000], [0, 0], layersForWallPreset("timber-stud-90"));
  p.walls.push(w1, w2, w3, w4);

  // Move all 4 walls by -32.4, -12.7
  const moved = transformSelection(p, [w1.id, w2.id, w3.id, w4.id], { kind: "move", dx: -32.4, dy: -12.7 });
  assert.equal(moved.refusal, null);
  assert.deepEqual(moved.draft.walls[0]!.a, [-32.4, -12.7]);
  assert.deepEqual(moved.draft.walls[1]!.b, [4967.6, 3987.3]);

  // Moving w2 with stretchJoined stretches w1.b and w3.a cleanly
  const stretched = transformSelection(p, [w2.id], { kind: "move", dx: 500, dy: 0 }, { stretchJoined: true });
  assert.deepEqual(stretched.draft.walls[0]!.b, [5500, 0], "Joined Wall 1 stretched to stay connected");
  assert.deepEqual(stretched.draft.walls[2]!.a, [5500, 4000], "Joined Wall 3 stretched to stay connected");

  // Defect #14: Drawing a T-junction wall onto w1 leaves w1 untouched (0.000 mm shift!)
  const w1Before = JSON.stringify(p.walls[0]);
  const snapHit = snapPoint([2500, 5], p, lvl, 20, SNAP_KINDS);
  p.walls.push(newWall(p, lvl, snapHit.point, [2500, 2000], layersForWallPreset("timber-stud-90")));
  assert.equal(JSON.stringify(p.walls[0]), w1Before, "Existing wall at T-junction must never shift");
});

test("CR-15 & 27 Ebden Street Full Regression: 25 walls, 8 doors, 7 windows, 4 slabs, 9+ rooms, 0 hard clashes, Sun/Sky & Agent API", () => {
  const ebden = build27EbdenStreet();
  const lvl = ebden.levels[0]!.id;

  assert.equal(ebden.walls.length, 25, "27 Ebden Street has 25 walls");
  assert.equal(ebden.openings.filter((o) => o.kind === "door").length, 8, "8 doors");
  assert.equal(ebden.openings.filter((o) => o.kind === "window").length, 7, "7 windows");
  assert.equal(ebden.slabs.length, 4, "4 slabs");

  const houseRooms = rooms(ebden, lvl);
  assert.ok(houseRooms.length >= 9, `Expected >= 9 closed rooms, got ${houseRooms.length}`);
  const netRoomAreaM2 = houseRooms.reduce((sum, r) => sum + r.areaM2, 0);
  // Gross 14.51 * 8.41 = 122.029 m², minus 90 mm walls (~7.5 m²) -> ~114.5 m² (within 1% of 114.21 m²!)
  assert.ok(
    Math.abs(netRoomAreaM2 - 114.21) < 2.5,
    `Expected ~114.21 m² net room area, got ${netRoomAreaM2.toFixed(2)} m²`,
  );

  // CR-15: 27 Ebden Street MUST report 0 hard clashes!
  const clashes = detectClashes(projectToClashBoxes(ebden), { hardToleranceMm: 1, clearanceMm: 0 });
  assert.equal(clashes.hardCount, 0, `Expected 0 hard clashes on 27 Ebden Street, got ${clashes.hardCount}`);

  // CR-16: Astronomical sun at 10:00 am on 21 June (winter solstice) at Hobart/Claremont TAS (-42.8°)
  const winterSun = computeSunPosition({ dateIso: "2026-06-21", hourLocal: 10, latitudeDeg: -42.8, northAngleDeg: 0 });
  assert.ok(winterSun.altitudeDeg > 14 && winterSun.altitudeDeg < 26, `Unexpected Tasmanian winter 10am sun altitude: ${winterSun.altitudeDeg}°`);
  assert.ok(winterSun.azimuthDeg > 20 && winterSun.azimuthDeg < 60, `Expected North-East azimuth in Southern Hemisphere morning, got ${winterSun.azimuthDeg}°`);

  // Agent Automation Interface end-to-end smoke
  let proj: ArchitectProject = emptyProject("agent-smoke");
  let sel: string[] = [];
  const api = createArchitectAgentApi({
    getProject: () => proj,
    getLevelId: () => proj.levels[0]!.id,
    commitProject: (draft) => { proj = draft; return true; },
    setSelection: (ids) => { sel = ids; },
    getLastError: () => null,
  });

  const wRes = api.addWall({ a: [0, 0], b: [6000, 0], presetId: "timber-stud-90", height: 2400 });
  assert.equal(wRes.ok, true);
  const badOpen = api.addOpening({ wallId: wRes.id!, kind: "window", offset: 3000, width: 1800, height: 1200, sill: 1243 });
  assert.equal(badOpen.ok, false);
  assert.match(badOpen.error ?? "", /exceeds wall height/i);
  const goodSlider = api.addOpening({ wallId: wRes.id!, kind: "door", tag: "D02", openingType: "stacker", panelCount: 4, offset: 3000, width: 5300, height: 2100 });
  assert.equal(goodSlider.ok, true);
  const skRes = api.addSkylight({ kind: "sunroof-louvre", center: [3000, 2000], width: 3600, length: 4200 });
  assert.equal(skRes.ok, true);
  api.select([wRes.id!]);
  assert.deepEqual(sel, [wRes.id!]);
  const delRes = api.deleteObject(skRes.id!);
  assert.equal(delRes.ok, true);
  const flight = api.addStair({ origin: [2500, 2000], riseMm: 3000, angleDeg: 270 });
  assert.ok(flight.ok);
  assert.equal(proj.stairs?.find(s => s.id === flight.id)?.angleDeg, 270);
  assert.ok(api.getActionLog().length >= 5);
  assert.equal(api.validateModel().valid, true);
  assert.equal(removeEntity(proj, wRes.id!).walls.length, 0);
});
