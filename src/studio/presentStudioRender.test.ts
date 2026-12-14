import assert from "node:assert/strict";
import { describe, it } from "node:test";
import * as THREE from "three";
import {
  PATH_TRACE_UPSTREAM_NOTICE,
  compositeStudioSsaoBuffer,
  computeGeometryLockDiff,
  computeStudioAoTint,
  halton,
  haltonSubpixelJitter,
  hemisphereGiBounceOffset,
  renderProgressivePathTraceStill,
  sunDiskJitterOffset,
} from "./presentStudioRender.ts";

describe("presentStudioRender Halton AA, sun-disk penumbra & SSAO compositing (#23)", () => {
  it("computes deterministic Halton low-discrepancy sequences and subpixel jitter in [-0.5, 0.5)", () => {
    assert.equal(halton(1, 2), 0.5);
    assert.equal(halton(2, 2), 0.25);
    assert.equal(halton(3, 2), 0.75);
    assert.equal(halton(4, 2), 0.125);
    assert.ok(Math.abs(halton(1, 3) - 1 / 3) < 1e-12);
    assert.ok(Math.abs(halton(2, 3) - 2 / 3) < 1e-12);
    // Clamps non-positive indices cleanly to index 1
    assert.equal(halton(0, 2), 0.5);
    assert.equal(halton(-5, 2), 0.5);

    const seen = new Set<string>();
    for (let s = 1; s <= 32; s++) {
      const [jx, jy] = haltonSubpixelJitter(s);
      assert.ok(jx >= -0.5 && jx < 0.5, `jx=${jx} out of range`);
      assert.ok(jy >= -0.5 && jy < 0.5, `jy=${jy} out of range`);
      seen.add(`${jx.toFixed(6)},${jy.toFixed(6)}`);
    }
    assert.equal(seen.size, 32, "Every Halton subpixel sample must be unique");
  });

  it("jitters solar-disk direction within coneDegrees while preserving exact sun distance and handling vertical/zero vectors", () => {
    const zero: [number, number, number] = [0, 0, 0];
    assert.deepEqual(sunDiskJitterOffset(zero, 4, 1.5), [0, 0, 0]);

    const zenith: [number, number, number] = [0, 50, 0];
    assert.deepEqual(sunDiskJitterOffset(zenith, 1, 1.4), zenith);
    for (let s = 2; s <= 16; s++) {
      const j = sunDiskJitterOffset(zenith, s, 1.4);
      const dist = Math.hypot(...j);
      assert.ok(Math.abs(dist - 50) < 1e-6, `Expected distance 50 for zenith sun, got ${dist}`);
      const angleDeg = (Math.acos(Math.min(1, Math.max(-1, j[1] / dist))) * 180) / Math.PI;
      assert.ok(angleDeg <= 1.41 && angleDeg > 0, `Zenith jitter angle=${angleDeg}`);
    }

    const oblique: [number, number, number] = [24, 18, -16];
    const obliqueDist = Math.hypot(...oblique);
    for (let s = 2; s <= 16; s++) {
      const j = sunDiskJitterOffset(oblique, s, 2.0);
      const dist = Math.hypot(...j);
      assert.ok(Math.abs(dist - obliqueDist) < 1e-6);
      const dot = (j[0] * oblique[0] + j[1] * oblique[1] + j[2] * oblique[2]) / (dist * obliqueDist);
      const deg = (Math.acos(Math.min(1, Math.max(-1, dot))) * 180) / Math.PI;
      assert.ok(deg <= 2.01, `Oblique jitter ${deg} deg exceeds cone`);
    }
  });

  it("computes photographic warm-cool AO crevice tinting with safe bounds clamping", () => {
    assert.deepEqual(computeStudioAoTint(1, 0.72), [1, 1, 1]);
    assert.deepEqual(computeStudioAoTint(0.2, 0), [1, 1, 1]);

    // Deep cavity preserves cool sky-lit blue bias (b > g > r) and clamps at floor
    const [rMin, gMin, bMin] = computeStudioAoTint(0, 1);
    assert.deepEqual([rMin, gMin, bMin], [0.28, 0.3, 0.34]);

    const [rMid, gMid, bMid] = computeStudioAoTint(0.5, 0.72);
    assert.ok(rMid < gMid && gMid < bMid, "Daylight cavity absorbs slightly more red than blue");
    assert.ok(rMid > 0.28 && bMid < 1);

    // Out-of-range inputs clamp safely without NaN
    assert.deepEqual(computeStudioAoTint(2.5, 5), [1, 1, 1]);
    assert.deepEqual(computeStudioAoTint(-1, 5), [0.28, 0.3, 0.34]);
  });

  it("composites WebGL bottom-up half-res SSAO buffer into top-down RGBA output with subtle S-curve finish", () => {
    // Without AO buffer: preserves pure black/white endpoints, sets alpha=255, applies subtle S-curve
    const noAo = new Uint8ClampedArray([
      0, 0, 0, 0,
      64, 128, 192, 10,
      255, 255, 255, 0,
    ]);
    compositeStudioSsaoBuffer(noAo, 3, 1, null, 0, 0, 0.72);
    assert.deepEqual(Array.from(noAo.slice(0, 4)), [0, 0, 0, 255]);
    assert.deepEqual(Array.from(noAo.slice(8, 12)), [255, 255, 255, 255]);
    assert.equal(noAo[7], 255);
    // Mid-tone 128 stays near 128, shadow 64 slightly deepens, highlight 192 slightly lifts
    assert.ok(noAo[4]! < 64 && noAo[5]! === 128 && noAo[6]! > 192);

    // With 2x2 half-res WebGL bottom-up AO buffer on a 4x4 white image:
    // WebGL row ay=0 is the BOTTOM of the image; ay=1 is the TOP of the image.
    const aoW = 2;
    const aoH = 2;
    const aoBuf = new Uint8Array(aoW * aoH * 4).fill(255);
    // Occlude bottom-left WebGL pixel (ax=0, ay=0) -> maps to top-down y in {2,3}, x in {0,1}
    aoBuf[0] = 0;
    aoBuf[1] = 0;
    aoBuf[2] = 0;

    const img = new Uint8ClampedArray(4 * 4 * 4).fill(220);
    compositeStudioSsaoBuffer(img, 4, 4, aoBuf, aoW, aoH, 0.72);

    // Top-left pixel (x=0, y=0) reads ay=1 -> unoccluded (bright)
    const topLeftIdx = 0;
    // Bottom-left pixel (x=0, y=3) reads ay=0, ax=0 -> occluded (darker, cool tint b > g > r)
    const bottomLeftIdx = (3 * 4 + 0) * 4;
    assert.ok(img[topLeftIdx]! > img[bottomLeftIdx]! + 60, "Bottom-left must be darkened by bottom-left WebGL AO texel");
    assert.ok(img[bottomLeftIdx + 2]! > img[bottomLeftIdx + 1]! && img[bottomLeftIdx + 1]! > img[bottomLeftIdx]!,
      "Occluded neutral white receives subtle cool sky-cavity tint");
    // Bottom-right pixel (x=3, y=3) reads ay=0, ax=1 -> unoccluded (matches top-left)
    const bottomRightIdx = (3 * 4 + 3) * 4;
    assert.equal(img[bottomRightIdx], img[topLeftIdx]);
  });

  it("computes cosine-weighted Halton hemisphere GI bounce vectors with exact radius (#27)", () => {
    assert.deepEqual(hemisphereGiBounceOffset(0, 1), [0, 0, 0]);
    assert.deepEqual(hemisphereGiBounceOffset(-5, 2), [0, 0, 0]);
    const seen = new Set<string>();
    for (let s = 1; s <= 32; s++) {
      const sky = hemisphereGiBounceOffset(20, s, 1);
      const ground = hemisphereGiBounceOffset(20, s, -1);
      assert.ok(Math.abs(Math.hypot(...sky) - 20) < 1e-6);
      assert.ok(Math.abs(Math.hypot(...ground) - 20) < 1e-6);
      assert.ok(sky[1] >= 0, "sky hemisphere Y >= 0");
      assert.ok(ground[1] <= 0, "ground hemisphere Y <= 0");
      seen.add(sky.map((v) => v.toFixed(3)).join(","));
    }
    assert.equal(seen.size, 32, "32 GI bounce directions must be unique");
  });

  it("computes Geometry-Lock edge/depth diff metrics and green/amber alignment overlay (#27)", () => {
    const w = 16;
    const h = 16;
    const rendered = new Uint8ClampedArray(w * h * 4);
    const edges = new Uint8ClampedArray(w * h * 4);
    const depth = new Uint8ClampedArray(w * h * 4);
    // Left half dark building (luma=20), right half bright sky (luma=240); sharp edge at x=7..8
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const o = (y * w + x) * 4;
        const val = x < 8 ? 20 : 240;
        rendered[o] = val;
        rendered[o + 1] = val;
        rendered[o + 2] = val;
        rendered[o + 3] = 255;

        const isEdge = x === 7 || x === 8;
        edges[o] = isEdge ? 255 : 0;
        edges[o + 1] = isEdge ? 255 : 0;
        edges[o + 2] = isEdge ? 255 : 0;
        edges[o + 3] = 255;

        const dVal = x < 8 ? 200 : 0;
        depth[o] = dVal;
        depth[o + 1] = dVal;
        depth[o + 2] = dVal;
        depth[o + 3] = 255;
      }
    }

    const aligned = computeGeometryLockDiff({
      renderedRgba: rendered,
      width: w,
      height: h,
      geometryEdgesRgba: edges,
      geometryDepthRgba: depth,
    });
    assert.equal(aligned.metrics.geometryEdgeCount, 32);
    assert.equal(aligned.metrics.matchedEdgeCount, 32);
    assert.equal(aligned.metrics.edgeMatchRatio, 1);
    const seamPx = (8 * w + 7) * 4;
    assert.ok(aligned.overlayRgba[seamPx + 1]! > aligned.overlayRgba[seamPx]!, "aligned edge is highlighted green");

    // Flat rendered image missing geometry edge -> divergence flagged amber with depth discontinuity
    const flat = new Uint8ClampedArray(w * h * 4).fill(128);
    for (let i = 3; i < flat.length; i += 4) flat[i] = 255;
    const diverged = computeGeometryLockDiff({
      renderedRgba: flat,
      width: w,
      height: h,
      geometryEdgesRgba: edges,
      geometryDepthRgba: depth,
    });
    assert.equal(diverged.metrics.matchedEdgeCount, 0);
    assert.equal(diverged.metrics.edgeMatchRatio, 0);
    assert.ok(diverged.metrics.maxDepthEdgeDivergence > 0.5);
    assert.ok(diverged.overlayRgba[seamPx]! > diverged.overlayRgba[seamPx + 2]!, "missing edge is highlighted amber");
  });

  it("accumulates 32/64 path-trace samples with GI bounce, progress callbacks, and immediate AbortSignal cancel (#27)", async () => {
    const prevDoc = Object.getOwnPropertyDescriptor(globalThis, "document");
    const width = 4;
    const height = 4;
    const samplePixelData = new Uint8ClampedArray(width * height * 4).fill(180);
    for (let i = 3; i < samplePixelData.length; i += 4) samplePixelData[i] = 255;
    const fakeCanvas = {
      width,
      height,
      getContext: () => ({
        drawImage() {},
        getImageData: () => ({ data: samplePixelData }),
        createImageData: (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }),
        putImageData() {},
        measureText: (txt: string) => ({ width: txt.length * 8 }),
        fillRect() {},
        fillText() {},
        fillStyle: "",
        font: "",
        textBaseline: "alphabetic",
      }),
      toDataURL: () => "data:image/png;base64,iVBORw0KGgo=",
    };
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: { createElement: () => fakeCanvas },
    });

    try {
      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
      camera.position.set(10, 5, 10);
      const sun = new THREE.DirectionalLight("#ffffff", 3);
      sun.position.set(10, 20, 10);
      scene.add(sun);
      const center = new THREE.Vector3(0, 0, 0);

      let renderCalls = 0;
      const renderer = {
        domElement: fakeCanvas as unknown as HTMLCanvasElement,
        getSize: (v: THREE.Vector2) => v.set(width, height),
        getPixelRatio: () => 1,
        setPixelRatio() {},
        setSize() {},
        render() {
          renderCalls++;
        },
        getRenderTarget: () => null,
        setRenderTarget() {},
        getClearColor: (c: THREE.Color) => c.set(0xffffff),
        getClearAlpha: () => 1,
        setClearColor() {},
        clear() {},
        readRenderTargetPixels() {},
      } as unknown as THREE.WebGLRenderer;

      const progressLog: Array<[number, number]> = [];
      const previews: number[] = [];
      const res32 = await renderProgressivePathTraceStill({
        renderer,
        scene,
        camera,
        sun,
        center,
        width,
        height,
        samples: 32,
        enableSsao: false,
        metadataStamp: "Rev 4 · Morning",
        onProgress: (done, total) => progressLog.push([done, total]),
        onPreview: (_url, done) => previews.push(done),
      });

      assert.ok(res32);
      assert.equal(res32.samples, 32);
      assert.equal(res32.giSamples, 32);
      assert.equal(res32.engine, "Path-Trace Accumulation");
      assert.equal(res32.upstreamNotice, PATH_TRACE_UPSTREAM_NOTICE);
      assert.equal(progressLog.length, 32);
      assert.deepEqual(progressLog[0], [1, 32]);
      assert.deepEqual(progressLog[31], [32, 32]);
      assert.ok(previews.includes(1) && previews.includes(32));
      // Temporary GI bounce light was removed cleanly in finally (only original sun remains)
      assert.equal(scene.children.length, 1);
      assert.equal(renderCalls, 33); // 32 samples + 1 final restore render

      // Immediate AbortSignal cancellation mid-run stops before completing all 64 samples
      const abort = new AbortController();
      const cancelledLog: number[] = [];
      const cancelled = await renderProgressivePathTraceStill({
        renderer,
        scene,
        camera,
        sun,
        center,
        width,
        height,
        samples: 64,
        enableSsao: false,
        metadataStamp: "Rev 4",
        onProgress: (done) => {
          cancelledLog.push(done);
          if (done >= 3) abort.abort();
        },
        signal: abort.signal,
      });
      assert.equal(cancelled, null);
      assert.deepEqual(cancelledLog, [1, 2, 3]);
      assert.equal(scene.children.length, 1);
    } finally {
      if (prevDoc) Object.defineProperty(globalThis, "document", prevDoc);
      else Reflect.deleteProperty(globalThis, "document");
    }
  });
});
