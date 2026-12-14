import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as T from "three";
import {
  GLTF_YUP_TO_ZUP_F64,
  applyDemolitionCutoutShader,
  buildEcefToLocalFrame,
  distanceToBoundingVolume,
  geodeticToEcef,
  loadGooglePhotoreal3DTiles,
  mulMat4f64,
  resolveGoogleTileUrl,
} from "./google3DTiles.ts";
import { buildPresetParcelElevation, sampleTerrainHeightAt } from "./siteParcelElevation.ts";

function minimalBoxGlb(): ArrayBuffer {
  const positions = new Float32Array([
    -1, 0, -1, 1, 0, -1, 1, 2, -1, -1, 2, -1,
    -1, 0, 1, 1, 0, 1, 1, 2, 1, -1, 2, 1,
  ]);
  const indices = new Uint16Array([
    0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7,
    0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2,
    0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5,
  ]);
  const posBytes = new Uint8Array(positions.buffer);
  const idxBytes = new Uint8Array(indices.buffer);
  const binLen = Math.ceil((posBytes.length + idxBytes.length) / 4) * 4;
  const bin = new Uint8Array(binLen);
  bin.set(posBytes, 0);
  bin.set(idxBytes, posBytes.length);

  const jsonObj = {
    asset: { version: "2.0", copyright: "Google" },
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
    accessors: [
      { bufferView: 0, componentType: 5126, count: 8, type: "VEC3" },
      { bufferView: 1, componentType: 5123, count: 36, type: "SCALAR" },
    ],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posBytes.byteLength },
      { buffer: 0, byteOffset: posBytes.byteLength, byteLength: idxBytes.byteLength },
    ],
    buffers: [{ byteLength: bin.byteLength }],
  };
  const rawJson = new TextEncoder().encode(JSON.stringify(jsonObj));
  const jsonLen = Math.ceil(rawJson.length / 4) * 4;
  const jsonChunk = new Uint8Array(jsonLen).fill(0x20);
  jsonChunk.set(rawJson);

  const total = 12 + 8 + jsonLen + 8 + binLen;
  const out = new ArrayBuffer(total);
  const view = new DataView(out);
  view.setUint32(0, 0x46546c67, true);
  view.setUint32(4, 2, true);
  view.setUint32(8, total, true);
  view.setUint32(12, jsonLen, true);
  view.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(out, 20, jsonLen).set(jsonChunk);
  const binOffset = 20 + jsonLen;
  view.setUint32(binOffset, binLen, true);
  view.setUint32(binOffset + 4, 0x004e4942, true);
  new Uint8Array(out, binOffset + 8, binLen).set(bin);
  return out;
}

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

  it("clamps radiusM (40..150 m) and maxTiles (4..18) cleanly when streaming tiles", async () => {
    const lat = -28.1332;
    const lng = 153.4796;
    const frame = buildEcefToLocalFrame(lat, lng, 0);
    const localToEcef = frame.matrix.clone().invert();
    const glbBytes = minimalBoxGlb();

    // Build 24 candidate tiles placed along +X East at distances 10, 20, ..., 240 m
    const children = Array.from({ length: 24 }, (_, idx) => {
      const distM = (idx + 1) * 10;
      const worldPt = new T.Vector3(distM, 0, 0).applyMatrix4(localToEcef);
      return {
        boundingVolume: { sphere: [worldPt.x, worldPt.y, worldPt.z, 1] },
        geometricError: 1,
        content: { uri: `/v1/3dtiles/datasets/CgA/files/tile_${idx}.glb?session=s1` },
      };
    });
    const rootTileset = {
      asset: { version: "2.0", gltfUpAxis: "Y" as const },
      geometricError: 100,
      root: {
        boundingVolume: { sphere: [...frame.origin, 500] },
        geometricError: 50,
        children,
      },
    };

    const priorFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("root.json")) {
        return new Response(JSON.stringify(rootTileset), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(glbBytes.slice(0), {
        status: 200,
        headers: { "Content-Type": "model/gltf-binary" },
      });
    }) as typeof fetch;

    try {
      // 1) radiusM below 40 clamps up to 40 (so 4 tiles at 10..40 m match), maxTiles below 4 clamps up to 4
      const lowClamp = await loadGooglePhotoreal3DTiles({
        apiKey: "AIzaTestClampKey",
        lat,
        lng,
        padWidthM: 18,
        padDepthM: 22,
        radiusM: 5,
        maxTiles: 1,
      });
      assert.equal(lowClamp.tileCount, 4, "maxTiles=1 must clamp up to 4 tiles and radiusM=5 up to 40 m");
      lowClamp.dispose();

      // 2) radiusM above 150 clamps down to 150 (15 tiles in 10..150 m), maxTiles=99 clamps down to 18 (so <= 15)
      const highRadius = await loadGooglePhotoreal3DTiles({
        apiKey: "AIzaTestClampKey",
        lat,
        lng,
        padWidthM: 18,
        padDepthM: 22,
        radiusM: 500,
        maxTiles: 99,
      });
      assert.equal(highRadius.tileCount, 15, "radiusM=500 must clamp to 150 m (tiles at 160..240 m pruned)");
      highRadius.dispose();

      // 3) With 24 tiles inside 40 m and maxTiles=99, maxTiles clamps strictly to 18
      const denseChildren = Array.from({ length: 24 }, (_, idx) => ({
        boundingVolume: { sphere: [frame.origin[0] + idx * 0.5, frame.origin[1], frame.origin[2], 1] },
        geometricError: 1,
        content: { uri: `/v1/3dtiles/datasets/CgA/files/dense_${idx}.glb?session=s2` },
      }));
      const denseRoot = {
        asset: { version: "2.0", gltfUpAxis: "Y" as const },
        geometricError: 100,
        root: { boundingVolume: { sphere: [...frame.origin, 500] }, geometricError: 50, children: denseChildren },
      };
      globalThis.fetch = (async (input: RequestInfo | URL) => {
        if (String(input).includes("root.json")) {
          return new Response(JSON.stringify(denseRoot), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        return new Response(glbBytes.slice(0), { status: 200, headers: { "Content-Type": "model/gltf-binary" } });
      }) as typeof fetch;

      const maxClamp = await loadGooglePhotoreal3DTiles({
        apiKey: "AIzaTestClampKey",
        lat,
        lng,
        padWidthM: 18,
        padDepthM: 22,
        radiusM: 85,
        maxTiles: 99,
      });
      assert.equal(maxClamp.tileCount, 18, "maxTiles=99 must clamp down to 18");
      maxClamp.dispose();
    } finally {
      globalThis.fetch = priorFetch;
    }
  });

  it("aligns the Clear old house cutout matrix accurately with sloped terrain elevation", async () => {
    const lat = -28.1332;
    const lng = 153.4796;
    const frame = buildEcefToLocalFrame(lat, lng, 0);
    const glbBytes = minimalBoxGlb();
    const rootTileset = {
      asset: { version: "2.0", gltfUpAxis: "Y" as const },
      geometricError: 100,
      root: {
        boundingVolume: { sphere: [...frame.origin, 120] },
        geometricError: 1,
        content: { uri: "/v1/3dtiles/datasets/CgA/files/slope.glb?session=slope" },
      },
    };
    const priorFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      if (String(input).includes("root.json")) {
        return new Response(JSON.stringify(rootTileset), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      return new Response(glbBytes.slice(0), { status: 200, headers: { "Content-Type": "model/gltf-binary" } });
    }) as typeof fetch;

    try {
      const handle = await loadGooglePhotoreal3DTiles({
        apiKey: "AIzaSlopeCutoutKey",
        lat,
        lng,
        padWidthM: 16,
        padDepthM: 20,
        radiusM: 85,
        maxTiles: 8,
      });

      // Capture the DemolitionCutoutUniforms injected into the tile material shader
      let capturedUniforms: Record<string, { value: unknown }> = {};
      let captured = false;
      handle.group.traverse((obj) => {
        if ((obj as T.Mesh).isMesh && !captured) {
          const mat = (obj as T.Mesh).material as T.MeshStandardMaterial;
          const fakeShader = {
            uniforms: {} as Record<string, { value: unknown }>,
            vertexShader: "#include <common>\n#include <worldpos_vertex>",
            fragmentShader: "#include <common>\n#include <clipping_planes_fragment>",
          };
          mat.onBeforeCompile(fakeShader as never, {} as never);
          capturedUniforms = fakeShader.uniforms;
          captured = true;
        }
      });
      assert.equal(captured, true, "cutout uniforms must attach to tile mesh material");

      // Sloped lot (16.8% fall): sample terrain elevation at lot center and apply cutout at rotated pad
      const slopeParcel = buildPresetParcelElevation({
        lotPlan: "SLOPE-TEST",
        registeredAreaM2: 600,
        parcelSource: "Test",
        elevationSource: "Test 16.8% slope",
        boundaryLocalM: [[-10, 15], [10, 15], [10, -15], [-10, -15]],
        heightFn: (x, z) => 20 - z * 0.168 - x * 0.04,
      });
      const padCenterX = 2.5;
      const padCenterZ = -3.0;
      const slopeGroundRelY = sampleTerrainHeightAt(slopeParcel, padCenterX, padCenterZ) - slopeParcel.originElevationM;
      const elevationOffsetM = -0.35;

      handle.updateCutout({
        enabled: true,
        padWidthM: 16,
        padDepthM: 20,
        outerRadiusM: 120,
        rotationDeg: 30,
        originX: padCenterX,
        originY: slopeGroundRelY,
        originZ: padCenterZ,
        elevationOffsetM,
      });

      assert.equal(handle.group.position.x, padCenterX);
      assert.ok(Math.abs(handle.group.position.y - (slopeGroundRelY + elevationOffsetM)) < 1e-6);
      assert.equal(handle.group.position.z, padCenterZ);

      const invMatrix = capturedUniforms.uXrayCutInvMatrix!.value as T.Matrix4;
      const halfSize = capturedUniforms.uXrayCutHalfSize!.value as T.Vector2;
      const floorY = capturedUniforms.uXrayCutFloorY!.value as number;
      assert.equal(halfSize.x, 8);
      assert.equal(halfSize.y, 10);

      // Point inside the old house footprint on the sloped pad (4 m along rotated pad X, 2 m above pad grade)
      const rad = T.MathUtils.degToRad(-30);
      const insideWorld = new T.Vector3(
        padCenterX + 4 * Math.cos(rad),
        slopeGroundRelY + 2.0,
        padCenterZ - 4 * Math.sin(rad),
      );
      const insideLocal = insideWorld.clone().applyMatrix4(invMatrix);
      assert.ok(Math.abs(insideLocal.x) < halfSize.x && Math.abs(insideLocal.z) < halfSize.y && insideLocal.y > floorY);

      // Neighbouring house 18 m away sits outside the exclusion box (remains intact)
      const neighbourWorld = new T.Vector3(padCenterX + 18, slopeGroundRelY + 2.0, padCenterZ);
      const neighbourLocal = neighbourWorld.clone().applyMatrix4(invMatrix);
      assert.ok(Math.abs(neighbourLocal.x) >= halfSize.x || Math.abs(neighbourLocal.z) >= halfSize.y);

      handle.dispose();
    } finally {
      globalThis.fetch = priorFetch;
    }
  });
});
