import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { unzipSync, strFromU8 } from "fflate";
import { heightFieldToNormalRgba } from "./pbrTextures.ts";
import { compositeStudioSsaoBuffer, computeStudioAoTint } from "./presentStudioRender.ts";
import {
  GEOMETRY_LOCK_PACK_SCHEMA,
  MATERIAL_ID_PALETTE,
  buildDepthAndEdgePixels,
  buildGeometryLockPackZip,
  buildMaterialIdLegend,
  materialIdColorForSurface,
  type GeometryLockPassBundle,
} from "./renderPasses.ts";

function packLinearDepth(d: number, near: number, far: number): [number, number, number] {
  const norm = Math.max(0, Math.min(1, (d - near) / (far - near)));
  const s = norm * 255;
  const r = Math.floor(s);
  const rem1 = (s - r) * 255;
  const g = Math.floor(rem1);
  const b = Math.floor((rem1 - g) * 255);
  return [r, g, b];
}

describe("Step 1–4 rendering pipeline: PBR normals, Studio SSAO & Geometry-Lock Passes", () => {
  it("converts a stepped heightfield into valid unit tangent-space normals with seamless wrap-around", () => {
    const size = 16;
    const flat = new Float32Array(size * size).fill(0.5);
    const flatNorms = heightFieldToNormalRgba(flat, size, 2.0);
    // Flat heightfield must emit exact neutral tangent normal (128, 128, 255)
    assert.equal(flatNorms[0], 128);
    assert.equal(flatNorms[1], 128);
    assert.equal(flatNorms[2], 255);
    assert.equal(flatNorms[3], 255);

    // Ramp along X produces negative X tilt on the normal
    const ramp = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) ramp[y * size + x] = x / (size - 1);
    }
    const rampNorms = heightFieldToNormalRgba(ramp, size, 3.0);
    const midIdx = (8 * size + 8) * 4;
    assert.ok(rampNorms[midIdx]! < 120, `expected negative X normal tilt (<120), got ${rampNorms[midIdx]}`);
    assert.ok(rampNorms[midIdx + 2]! > 150, "Z component stays strongly positive");
  });

  it("composites Studio SSAO contact shadows without black crush while keeping unoccluded sky bright", () => {
    const [rFull, gFull, bFull] = computeStudioAoTint(1.0, 0.72);
    assert.deepEqual([rFull, gFull, bFull], [1, 1, 1]);

    const [rDark, gDark, bDark] = computeStudioAoTint(0.0, 0.72);
    assert.ok(rDark >= 0.28 && rDark < 0.4, `warm-cool AO shadow floor (${rDark})`);
    assert.ok(bDark > rDark, "daylight crevice shadow retains subtle sky-blue fill over red");

    // 2x1 image: left pixel occluded (ao=0), right pixel open (ao=255)
    const img = new Uint8ClampedArray([200, 200, 200, 255, 200, 200, 200, 255]);
    const ao = new Uint8Array([0, 0, 0, 255, 255, 255, 255, 255]);
    compositeStudioSsaoBuffer(img, 2, 1, ao, 2, 1, 0.72);
    assert.ok(img[0]! < img[4]! - 90, `occluded pixel (${img[0]}) must darken sharply vs open (${img[4]})`);
    assert.ok(img[4]! >= 195, "unoccluded bright pixel stays crisp");
  });

  it("decodes 24-bit depth into auto-ranged near-white depth + sharp silhouette edges at object boundaries", () => {
    const w = 16;
    const h = 16;
    const near = 0.5;
    const far = 100;
    const packed = new Uint8Array(w * h * 4);
    // Left half = wall at 10 m, Right half = sky at 100 m
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const d = x < 8 ? 10 : 100;
        const [r, g, b] = packLinearDepth(d, near, far);
        const o = (y * w + x) * 4;
        packed[o] = r;
        packed[o + 1] = g;
        packed[o + 2] = b;
        packed[o + 3] = 255;
      }
    }

    const { depthRgba, edgeRgba } = buildDepthAndEdgePixels(packed, w, h, near, far);
    // Near wall (x=3) should be bright white; sky (x=12) should be pure black
    assert.ok(depthRgba[(8 * w + 3) * 4]! > 200, "foreground wall is near-white in depth map");
    assert.equal(depthRgba[(8 * w + 12) * 4], 0, "sky pixels are pure black in depth map");
    // Boundary seam (x=7/8) must ignite crisp white edge; interior flat wall (x=2) must be 0
    assert.ok(edgeRgba[(8 * w + 7) * 4]! > 200, "silhouette edge detected cleanly at wall/sky seam");
    assert.equal(edgeRgba[(8 * w + 2) * 4], 0, "flat interior wall has zero spurious edge noise");
  });

  it("maps semantic architectural surfaces to distinct Material-ID colors and builds a valid 6-file ZIP pack", () => {
    assert.equal(materialIdColorForSurface("glass-coastal-smoked", "window").hex, MATERIAL_ID_PALETTE.glass.hex);
    assert.equal(materialIdColorForSurface("brick", "wall").hex, MATERIAL_ID_PALETTE.brick.hex);
    assert.equal(materialIdColorForSurface("timber", "trim").hex, MATERIAL_ID_PALETTE.timber.hex);
    assert.notEqual(MATERIAL_ID_PALETTE.glass.hex, MATERIAL_ID_PALETTE.render.hex);

    const tinyPng = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=";
    const bundle: GeometryLockPassBundle = {
      schema: GEOMETRY_LOCK_PACK_SCHEMA,
      projectId: "proj-coastal-villa",
      projectName: "Coastal Villa",
      width: 1280,
      height: 720,
      capturedAt: "2026-12-14T08:00:00.000Z",
      camera: { position: [12, 3.2, 16], target: [0, 2.2, 0], fov: 38, tiltShift: true },
      legend: buildMaterialIdLegend(["render", "brick", "timber", "glass"]),
      beautyDataUrl: tinyPng,
      depthDataUrl: tinyPng,
      edgesDataUrl: tinyPng,
      materialMaskDataUrl: tinyPng,
      contactSheetDataUrl: tinyPng,
    };

    const { fileName, bytes } = buildGeometryLockPackZip(bundle);
    assert.equal(fileName, "coastal-villa-geometry-lock-passes.zip");
    const entries = unzipSync(bytes);
    assert.deepEqual(
      Object.keys(entries).sort(),
      ["01-beauty.png", "02-depth.png", "03-edges.png", "04-material-id.png", "05-contact-sheet.png", "manifest.json"],
    );
    const manifest = JSON.parse(strFromU8(entries["manifest.json"]!));
    assert.equal(manifest.schema, GEOMETRY_LOCK_PACK_SCHEMA);
    assert.equal(manifest.camera.tiltShift, true);
    assert.ok(manifest.materialIdLegend.some((m: { kind: string }) => m.kind === "glass"));
    assert.match(manifest.provenance, /Illustration — geometry locked to X-Ray camera/);
  });
});
