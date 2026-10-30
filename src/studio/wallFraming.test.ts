import assert from "node:assert/strict";
import { test } from "node:test";
import { researchedFramingDefaults } from "./framingDefaults.ts";
import {
  WALL_FRAMING_REQUEST_SCHEMA,
  requestWallFraming,
  roundUp,
  wallFramingRequestSchema,
  type WallFramingRequest,
} from "./wallFraming.ts";

test("the default user framing rules are explicit in a strict engine request", () => {
  const defaults = researchedFramingDefaults();
  assert.equal(defaults.doubleTopPlate, true);
  assert.equal(defaults.staggerStuds, true);
  assert.equal(defaults.staggerNoggings, true);
  const request: WallFramingRequest = {
    schema: WALL_FRAMING_REQUEST_SCHEMA,
    walls: [{ id: "synthetic-wall-1", label: "Synthetic wall", lengthM: 3.6, frameDepthM: 0.14 }],
    heightM: 2.565,
    studSize: "90x45",
    doubleTopPlate: defaults.doubleTopPlate,
    staggerStuds: defaults.staggerStuds,
    staggerNoggings: defaults.staggerNoggings,
    noggingRows: 1,
    kerfM: 0,
  };
  assert.ok(wallFramingRequestSchema.safeParse(request).success);
  assert.equal(wallFramingRequestSchema.safeParse({ ...request, doubleTopPlate: false }).success, false);
  assert.equal(wallFramingRequestSchema.safeParse({ ...request, staggerStuds: false }).success, false);
  assert.equal(wallFramingRequestSchema.safeParse({ ...request, walls: [{ ...request.walls[0], frameDepthM: 0.09 }] }).success, false);
  assert.equal(wallFramingRequestSchema.safeParse({ ...request, walls: [{ ...request.walls[0], frameDepthM: 0.12 }] }).success, false);
  assert.equal(wallFramingRequestSchema.safeParse({ ...request, studSize: "70x35", walls: [{ ...request.walls[0], frameDepthM: 0.12 }] }).success, true);
  assert.equal(wallFramingRequestSchema.safeParse({ ...request, staggerNoggings: false }).success, false);
  assert.equal(wallFramingRequestSchema.safeParse({ ...request, staggerNoggings: "yes" }).success, false);
  assert.equal(wallFramingRequestSchema.safeParse({ ...request, staggerNoggings: undefined }).success, false);
});

test("measured runs still round up so a stud bay cannot be shorter than the evidence", () => {
  assert.equal(roundUp(3.6, 3), 3.6);
  assert.equal(roundUp(3.6001, 3), 3.601);
});

test("Z-08: the engine's own error words are shown with any credential-shaped piece in them replaced", async () => {
  const request: WallFramingRequest = {
    schema: WALL_FRAMING_REQUEST_SCHEMA,
    walls: [{ id: "synthetic-wall-1", label: "Synthetic wall", lengthM: 3.6, frameDepthM: 0.14 }],
    heightM: 2.565, studSize: "90x45", doubleTopPlate: true, staggerStuds: true, staggerNoggings: true, noggingRows: 1, kerfM: 0,
  };
  await assert.rejects(
    requestWallFraming(request, async () => Response.json({ error: "Framing failed: api_key=PlantedEngineKey0123456789abcdef" }, { status: 500 })),
    (e: unknown) => e instanceof Error && e.message === "Framing failed: api_key=[redacted]",
  );
});
