import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";
import {
  classifyPbrSurface,
  createPresentPbrLibrary,
  ensureWorldBoxUVs,
  heightFieldToNormalRgba,
  type PbrSurfaceKind,
} from "./pbrTextures.ts";

describe("pbrTextures surface classification, world-box UVs, normal baker & library (#23)", () => {
  it("classifies every architectural material key and category into the expected PBR surface family", () => {
    const cases: ReadonlyArray<[string, string, PbrSurfaceKind]> = [
      ["glass-clear", "window", "glass"],
      ["curtain-wall", "glazing", "glass"],
      ["pool-water", "site", "glass"],
      ["mullion", "frame", "dark-frame"],
      ["batten-black", "screen", "dark-frame"],
      ["steel-beam", "beam", "dark-frame"],
      ["breeze-block", "wall", "breeze-block"],
      ["hit-and-miss", "masonry", "breeze-block"],
      ["face-brick", "wall", "brick"],
      ["terracotta-tile", "cladding", "brick"],
      ["spotted-gum", "timber", "timber"],
      ["cedar-soffit", "eave", "timber"],
      ["axon-cladding", "fluted", "fluted"],
      ["colorbond-fence", "fence", "fluted"],
      ["standing-seam", "roof", "metal-roof"],
      ["fascia-trim", "roof", "metal-roof"],
      ["road-asphalt", "roadway", "asphalt"],
      ["bitumen-seal", "street", "asphalt"],
      ["honed-slab", "slab", "concrete"],
      ["driveway-paving", "concrete", "concrete"],
      ["site-lawn", "terrain", "ground"],
      ["coastal-ground", "landscape", "ground"],
      ["lime-plaster", "wall", "render"],
    ];
    for (const [mat, cat, expected] of cases) {
      assert.equal(classifyPbrSurface(mat, cat), expected, `${mat} (${cat}) -> ${expected}`);
    }
  });

  it("generates deterministic 1m world-box UVs without overwriting existing UVs or throwing on empty geometry", () => {
    // Empty geometry is a safe no-op
    const empty = new THREE.BufferGeometry();
    ensureWorldBoxUVs(empty);
    assert.equal(empty.getAttribute("uv"), undefined);
    empty.dispose();

    // Horizontal quad at y=2 -> uses (x, z)
    const floor = new THREE.BufferGeometry();
    floor.setAttribute("position", new THREE.Float32BufferAttribute([
      1, 2, 3,
      4, 2, 3,
      4, 2, 7,
    ], 3));
    floor.setAttribute("normal", new THREE.Float32BufferAttribute([
      0, 1, 0,
      0, 1, 0,
      0, 1, 0,
    ], 3));
    ensureWorldBoxUVs(floor);
    const floorUv = floor.getAttribute("uv") as THREE.BufferAttribute;
    assert.ok(floorUv);
    assert.deepEqual([floorUv.getX(0), floorUv.getY(0)], [1, 3]);
    assert.deepEqual([floorUv.getX(2), floorUv.getY(2)], [4, 7]);

    // Existing UVs are preserved untouched
    floorUv.setXY(0, 99, 88);
    ensureWorldBoxUVs(floor);
    assert.deepEqual([floorUv.getX(0), floorUv.getY(0)], [99, 88]);
    floor.dispose();

    // East/West wall (normal +/-X) -> uses (z, y); North/South wall (normal +/-Z) -> uses (x, y)
    const walls = new THREE.BufferGeometry();
    walls.setAttribute("position", new THREE.Float32BufferAttribute([
      5, 1.5, 2.5,
      3.5, 2.25, 6,
    ], 3));
    walls.setAttribute("normal", new THREE.Float32BufferAttribute([
      1, 0, 0,
      0, 0, -1,
    ], 3));
    ensureWorldBoxUVs(walls);
    const wallUv = walls.getAttribute("uv") as THREE.BufferAttribute;
    assert.deepEqual([wallUv.getX(0), wallUv.getY(0)], [2.5, 1.5]);
    assert.deepEqual([wallUv.getX(1), wallUv.getY(1)], [3.5, 2.25]);
    walls.dispose();
  });

  it("converts periodic heightfields into seamless unit-length Sobel normal RGBA buffers", () => {
    const size = 16;
    const flat = new Float32Array(size * size).fill(0.5);
    const flatNormals = heightFieldToNormalRgba(flat, size, 2.5);
    assert.equal(flatNormals.length, size * size * 4);
    for (let i = 0; i < flatNormals.length; i += 4) {
      assert.equal(flatNormals[i], 128);
      assert.equal(flatNormals[i + 1], 128);
      assert.equal(flatNormals[i + 2], 255);
      assert.equal(flatNormals[i + 3], 255);
    }

    // Periodic wave heightfield wraps seamlessly across edges and encodes valid tangent normals
    const wave = new Float32Array(size * size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        wave[y * size + x] = 0.5 + 0.4 * Math.sin((x / size) * Math.PI * 2) * Math.cos((y / size) * Math.PI * 2);
      }
    }
    const waveNormals = heightFieldToNormalRgba(wave, size, 2.0);
    let minNx = 255, maxNx = 0;
    for (let i = 0; i < waveNormals.length; i += 4) {
      const r = waveNormals[i]!;
      const g = waveNormals[i + 1]!;
      const b = waveNormals[i + 2]!;
      const a = waveNormals[i + 3]!;
      assert.equal(a, 255);
      const nx = (r / 255) * 2 - 1;
      const ny = (g / 255) * 2 - 1;
      const nz = (b / 255) * 2 - 1;
      const len = Math.hypot(nx, ny, nz);
      assert.ok(Math.abs(len - 1) < 0.03, `Expected unit normal, got length ${len}`);
      assert.ok(nz > 0, "Tangent normal Z must face outward");
      if (r < minNx) minNx = r;
      if (r > maxNx) maxNx = r;
    }
    assert.ok(maxNx - minNx > 40, `Expected normal slope contrast, got ${minNx}..${maxNx}`);
  });

  it("generates deterministic PBR texture pairs with caching and full disposal", () => {
    // In headless Node without document, library degrades cleanly to null
    const headlessLib = createPresentPbrLibrary();
    assert.equal(headlessLib.get("brick"), null);
    headlessLib.dispose();

    const prevDoc = (globalThis as { document?: unknown }).document;
    const makeFakeCanvas = () => {
      let width = 0;
      let height = 0;
      let lastPixels: Uint8ClampedArray | null = null;
      return {
        get width() { return width; },
        set width(v: number) { width = v; },
        get height() { return height; },
        set height(v: number) { height = v; },
        getContext: () => ({
          createImageData: (w: number, h: number) => ({
            width: w,
            height: h,
            data: new Uint8ClampedArray(w * h * 4),
          }),
          putImageData: (img: { data: Uint8ClampedArray }) => {
            lastPixels = img.data;
          },
        }),
        __getPixels: () => lastPixels,
      };
    };

    (globalThis as { document?: unknown }).document = {
      createElement: (tag: string) => {
        assert.equal(tag, "canvas");
        return makeFakeCanvas();
      },
    };

    try {
      const libA = createPresentPbrLibrary();
      const libB = createPresentPbrLibrary();

      assert.equal(libA.get("glass"), null);
      assert.equal(libA.get("dark-frame"), null);

      const brick1 = libA.get("brick");
      const brick2 = libA.get("brick");
      const brickB = libB.get("brick");
      assert.ok(brick1 && brick2 && brickB);
      assert.equal(brick1, brick2, "Library caches generated texture pair by kind");

      // Deterministic pixel output across independent library instances
      const pixelsA = (brick1.map.image as unknown as { __getPixels: () => Uint8ClampedArray }).__getPixels();
      const pixelsB = (brickB.map.image as unknown as { __getPixels: () => Uint8ClampedArray }).__getPixels();
      assert.equal(pixelsA.length, 512 * 512 * 4);
      assert.equal(pixelsA[0], pixelsB[0]);
      assert.equal(pixelsA[4096], pixelsB[4096]);
      assert.equal(brick1.map.colorSpace, THREE.SRGBColorSpace);
      assert.equal(brick1.normalMap.colorSpace, THREE.NoColorSpace);

      // Generate remaining surface kinds to ensure zero runtime errors
      for (const kind of ["render", "breeze-block", "timber", "fluted", "metal-roof", "concrete", "asphalt", "ground"] as const) {
        const pair = libA.get(kind);
        assert.ok(pair, `Expected generated PBR pair for ${kind}`);
        assert.equal(pair.map.wrapS, THREE.RepeatWrapping);
        assert.equal(pair.map.wrapT, THREE.RepeatWrapping);
      }

      // Track dispose calls on all 4 textures of a cached entry
      let disposedCount = 0;
      for (const tex of [brick1.map, brick1.normalMap, brick1.roughnessMap, brick1.bumpMap]) {
        const orig = tex.dispose.bind(tex);
        tex.dispose = () => {
          disposedCount++;
          orig();
        };
      }
      libA.dispose();
      libB.dispose();
      assert.equal(disposedCount, 4);
    } finally {
      if (prevDoc === undefined) delete (globalThis as { document?: unknown }).document;
      else (globalThis as { document?: unknown }).document = prevDoc;
    }
  });
});
