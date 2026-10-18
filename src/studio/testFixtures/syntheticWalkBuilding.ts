import * as THREE from "three";
import { parseSourceBuilding } from "../sourceBuilding.ts";

/**
 * Invented, deliberately small building used only by source-walk regression
 * tests. It contains no coordinates or geometry from a customer drawing.
 */
export const SYNTHETIC_WALK_TEST = {
  groundElevation: 0.015,
  upperElevation: 3.135,
  groundSeam: { x: -8, z: 0 },
  upperSeam: { x: 11, z: 0 },
  stair: { id: "external-stairs", x: 29, lowerZ: 7 },
  bifoldDoorId: "synthetic-bifold",
} as const;

type BoxSpec = readonly [x: number, y: number, z: number, width: number, height: number, depth: number];
type FloorRoom = {
  id: string;
  label: string;
  level: "ground" | "upper";
  elevation: number;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
};

const ROOMS: FloorRoom[] = [
  { id: "synthetic-lounge", label: "Lounge", level: "ground", elevation: SYNTHETIC_WALK_TEST.groundElevation, x0: -12, x1: -4, z0: -5, z1: 5 },
  { id: "synthetic-entry", label: "Entry", level: "ground", elevation: SYNTHETIC_WALK_TEST.groundElevation, x0: -3, x1: 5, z0: -5, z1: 5 },
  { id: "synthetic-kitchen", label: "Kitchen", level: "ground", elevation: SYNTHETIC_WALK_TEST.groundElevation, x0: 6, x1: 14, z0: -5, z1: 5 },
  { id: "synthetic-bed1", label: "Bedroom 1", level: "upper", elevation: SYNTHETIC_WALK_TEST.upperElevation, x0: 7, x1: 15, z0: -5, z1: 5 },
  { id: "synthetic-bed2", label: "Bedroom 2", level: "upper", elevation: SYNTHETIC_WALK_TEST.upperElevation, x0: 16, x1: 24, z0: -5, z1: 5 },
  { id: "synthetic-bed3", label: "Bedroom 3", level: "upper", elevation: SYNTHETIC_WALK_TEST.upperElevation, x0: -23, x1: -15, z0: -5, z1: 5 },
];

function makePart(
  id: string,
  category: string,
  label: string,
  level: "ground" | "upper",
  positions: number[],
  indices: number[],
) {
  return {
    id,
    category,
    label,
    level,
    material: "synthetic-test-material",
    positions,
    indices,
    sourceRefs: [{ page: 1, region: [0, 0, 100, 100], evidenceState: "inferred", note: "Invented geometry for regression testing only." }],
    evidenceState: "inferred",
    note: "Synthetic regression fixture; not derived from a drawing.",
  };
}

function boxPart(id: string, category: string, label: string, level: "ground" | "upper", boxes: readonly BoxSpec[]) {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const [x, y, z, width, height, depth] of boxes) {
    const geometry = new THREE.BoxGeometry(width, height, depth);
    geometry.translate(x, y, z);
    const position = geometry.getAttribute("position");
    const offset = positions.length / 3;
    for (let index = 0; index < position.count; index += 1) {
      positions.push(position.getX(index), position.getY(index), position.getZ(index));
    }
    const geometryIndices = geometry.getIndex();
    if (geometryIndices) {
      for (let index = 0; index < geometryIndices.count; index += 1) {
        indices.push(offset + geometryIndices.getX(index));
      }
    }
    geometry.dispose();
  }
  return makePart(id, category, label, level, positions, indices);
}

function roomPart(room: FloorRoom) {
  const positions: number[] = [];
  const indices: number[] = [];
  const xCuts = [room.x0, (room.x0 + room.x1) / 2, room.x1];
  const zCuts = [room.z0, room.z1];
  for (let xIndex = 0; xIndex < xCuts.length - 1; xIndex += 1) {
    const x0 = xCuts[xIndex]!;
    const x1 = xCuts[xIndex + 1]!;
    for (let zIndex = 0; zIndex < zCuts.length - 1; zIndex += 1) {
      const z0 = zCuts[zIndex]!;
      const z1 = zCuts[zIndex + 1]!;
      const offset = positions.length / 3;
      positions.push(x0, room.elevation, z0, x0, room.elevation, z1, x1, room.elevation, z1, x1, room.elevation, z0);
      // X/Z winding produces upward-facing triangles in the Y-up scene.
      indices.push(offset, offset + 1, offset + 2, offset, offset + 2, offset + 3);
    }
  }
  return makePart(room.id, "room", room.label, room.level, positions, indices);
}

function roomWalls(room: FloorRoom) {
  const height = 3;
  const thickness = 0.12;
  const y = room.elevation + height / 2;
  const x = (room.x0 + room.x1) / 2;
  const z = (room.z0 + room.z1) / 2;
  const boxes: BoxSpec[] = [
    [room.x0 - thickness / 2, y, z, thickness, height, room.z1 - room.z0],
    [room.x1 + thickness / 2, y, z, thickness, height, room.z1 - room.z0],
    [x, y, room.z0 - thickness / 2, room.x1 - room.x0, height, thickness],
    [x, y, room.z1 + thickness / 2, room.x1 - room.x0, height, thickness],
  ];
  return boxPart(`${room.id}-walls`, "wall", `${room.label} walls`, room.level, boxes);
}

function syntheticDoorParts() {
  const doorKinds = [
    { id: "synthetic-swing-door-1", label: "Synthetic swing door" },
    { id: "synthetic-sliding-door-1", label: "Synthetic sliding door" },
    { id: SYNTHETIC_WALK_TEST.bifoldDoorId, label: "Synthetic bifold doorway" },
    { id: "synthetic-swing-door-2", label: "Synthetic swing door" },
    { id: "synthetic-sliding-door-2", label: "Synthetic sliding door" },
    { id: "garage-door", label: "Synthetic sectional panel lift" },
  ] as const;
  const output: ReturnType<typeof boxPart>[] = [];
  doorKinds.forEach((door, index) => {
    const x = 40 + index * 3;
    output.push(boxPart(door.id, "door", door.label, "ground", [[x, 1.05, 0, 0.96, 2.1, 0.05]]));
    output.push(boxPart(`${door.id}-frame`, "trim", `${door.label} frame`, "ground", [
      [x - 0.57, 1.05, 0, 0.06, 2.1, 0.1],
      [x + 0.57, 1.05, 0, 0.06, 2.1, 0.1],
      [x, 2.07, 0, 1.2, 0.06, 0.1],
      [x, 1.05, 0, 0.04, 1.98, 0.1],
      [x, 1.05, 0, 1.08, 0.035, 0.1],
    ]));
  });
  return output;
}

function stairPart() {
  const { x, id } = SYNTHETIC_WALK_TEST.stair;
  const base = SYNTHETIC_WALK_TEST.groundElevation;
  const rise = (SYNTHETIC_WALK_TEST.upperElevation - base) / 18;
  const depth = 0.3;
  const boxes: BoxSpec[] = [];
  for (let index = 0; index < 18; index += 1) {
    const top = base + rise * (index + 1);
    const z = 5.85 - index * depth;
    boxes.push([x, (base + top) / 2, z, 2, top - base, depth]);
  }
  return boxPart(id, "stair", "Synthetic 18-tread stair", "ground", boxes);
}

/** Return a newly parsed, schema-valid, generic two-level building. */
export function createSyntheticWalkBuilding() {
  const parts = [
    ...ROOMS.flatMap((room) => [roomPart(room), roomWalls(room)]),
    boxPart("synthetic-ignored-fixture", "fixture", "Synthetic ignored fixture", "ground", [[35, 0.5, 0, 0.5, 1, 0.5]]),
    boxPart("synthetic-ignored-roof", "roof", "Synthetic ignored roof", "ground", [[35, 3, 0, 2, 0.1, 2]]),
    boxPart("synthetic-ignored-fence", "fence", "Synthetic ignored fence", "ground", [[35, 1, 3, 0.1, 2, 1]]),
    boxPart("synthetic-ignored-solar", "solar", "Synthetic ignored solar panel", "ground", [[37, 3, 3, 1, 0.05, 1]]),
    boxPart("synthetic-window", "window", "Synthetic window", "ground", [[-8, 1.6, -5.08, 1.2, 1, 0.08]]),
    boxPart("synthetic-plan-door", "door", "Synthetic plan doorway", "ground", [[-4.8, 1.05, 0, 0.9, 2.1, 0.08]]),
    boxPart("synthetic-lower-landing", "slab", "Synthetic lower stair landing", "ground", [[29, -0.085, 7, 3, 0.2, 2]]),
    stairPart(),
    ...syntheticDoorParts(),
  ];
  return parseSourceBuilding({
    schema: "xray.source-building/v1",
    source: {
      name: "synthetic-walk-regression-fixture",
      sha256: "0".repeat(64),
      pageCount: 1,
      title: "Invented test geometry",
    },
    units: "m",
    coordinateSystem: "Synthetic X/Z floor plan with Y elevation",
    bounds: { min: [-25, -0.2, -7], max: [58, 7, 8] },
    floorElevations: {
      ground: SYNTHETIC_WALK_TEST.groundElevation,
      upper: SYNTHETIC_WALK_TEST.upperElevation,
    },
    materials: { "synthetic-test-material": { color: "#b8b3a5" } },
    objects: parts,
    sourceSheets: [{ page: 1, title: "Synthetic plan", width: 100, height: 100, role: "Regression fixture" }],
    assumptions: ["All coordinates and geometry in this fixture are invented for tests."],
    summary: {
      floors: 2,
      wallRuns: 4,
      openings: 7,
      roofFaces: 0,
      objects: parts.length,
      visibleNamedRooms: ROOMS.length,
      method: "Synthetic regression fixture",
      status: "Synthetic test data only",
    },
  });
}
