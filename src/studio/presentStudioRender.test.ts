import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compositeStudioSsaoBuffer,
  computeStudioAoTint,
  halton,
  haltonSubpixelJitter,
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
});
