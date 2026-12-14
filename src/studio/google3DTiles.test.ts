import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {
  GLTF_YUP_TO_ZUP_F64,
  buildEcefToLocalFrame,
  distanceToBoundingVolume,
  geodeticToEcef,
  mulMat4f64,
  resolveGoogleTileUrl,
} from "./google3DTiles.ts";

describe("Slice 12: Google Photorealistic 3D Tiles geometry, framing, and session routing", () => {
  it("converts WGS84 Mermaid Beach coordinates to ECEF and right-handed local ENU (East/+Y Up/South)", () => {
    const lat = -28.0416;
    const lng = 153.4352;
    const ecef = geodeticToEcef(lat, lng, 0);
    const radius = Math.hypot(ecef[0], ecef[1], ecef[2]);
    assert.ok(radius > 6_365_000 && radius < 6_379_000, `Expected Earth radius, got ${radius}`);

    const frame = buildEcefToLocalFrame(lat, lng, 0);
    // Determinant must be +1 (strictly right-handed, zero mirror flip)
    const det = frame.matrix.determinant();
    assert.ok(Math.abs(det - 1) < 1e-6, `Expected det=+1, got ${det}`);

    // Origin maps to (0, 0, 0)
    const o = new T.Vector3(...ecef).applyMatrix4(frame.matrix);
    assert.ok(o.length() < 1e-3, `Expected origin near 0, got ${o.toArray()}`);

    // Moving +10 m altitude maps straight along +Y (Up)
    const high = new T.Vector3(...geodeticToEcef(lat, lng, 10)).applyMatrix4(frame.matrix);
    assert.ok(Math.abs(high.x) < 0.05 && Math.abs(high.y - 10) < 0.05 && Math.abs(high.z) < 0.05);

    // Moving slightly North maps along -Z (X-Ray North)
    const north = new T.Vector3(...geodeticToEcef(lat + 0.0001, lng, 0)).applyMatrix4(frame.matrix);
    assert.ok(north.z < -10 && north.z > -12, `Expected ~-11.1 m North along -Z, got ${north.z}`);
  });

  it("maps glTF Y-up (+Y) cleanly onto 3D Tiles Z-up (+Z) without inversion", () => {
    const m = new T.Matrix4().fromArray(GLTF_YUP_TO_ZUP_F64);
    assert.ok(Math.abs(m.determinant() - 1) < 1e-6);
    const up = new T.Vector3(0, 1, 0).applyMatrix4(m);
    assert.ok(Math.abs(up.x) < 1e-6 && Math.abs(up.y) < 1e-6 && Math.abs(up.z - 1) < 1e-6);
  });

  it("computes OBB and sphere bounding volume distances accurately for tile pruning", () => {
    const id = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    // Box centred at (100, 0, 0) with half-extents (20, 20, 20)
    const bv = { box: [100, 0, 0, 20, 0, 0, 0, 20, 0, 0, 0, 20] };
    assert.equal(distanceToBoundingVolume(bv, id, [105, 5, -5]), 0);
    assert.ok(Math.abs(distanceToBoundingVolume(bv, id, [150, 0, 0]) - 30) < 1e-6);

    const sphereBv = { sphere: [0, 0, 0, 50] };
    assert.equal(distanceToBoundingVolume(sphereBv, id, [30, 0, 0]), 0);
    assert.ok(Math.abs(distanceToBoundingVolume(sphereBv, id, [90, 0, 0]) - 40) < 1e-6);

    // Float64 matrix multiply preserves exact translation
    const t1 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 20, 30, 1];
    const t2 = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -10, -20, -25, 1];
    const prod = mulMat4f64(t1, t2);
    assert.equal(prod[12], 0);
    assert.equal(prod[13], 0);
    assert.equal(prod[14], 5);
  });

  it("extracts and propagates Google 3D Tiles session tokens and API keys across relative child URIs", () => {
    const first = resolveGoogleTileUrl(
      "https://tile.googleapis.com/v1/3dtiles/root.json?key=AIzaTestKey",
      "/v1/3dtiles/datasets/CgA/files/sub.json?session=sess_abc123",
      "AIzaTestKey",
      null,
    );
    assert.equal(first.session, "sess_abc123");
    assert.match(first.url, /session=sess_abc123/);
    assert.match(first.url, /key=AIzaTestKey/);

    const second = resolveGoogleTileUrl(
      first.url,
      "/v1/3dtiles/datasets/CgA/files/tile_01.glb",
      "AIzaTestKey",
      first.session,
    );
    assert.equal(second.session, "sess_abc123");
    assert.match(second.url, /tile_01\.glb\?session=sess_abc123&key=AIzaTestKey/);
  });
});
