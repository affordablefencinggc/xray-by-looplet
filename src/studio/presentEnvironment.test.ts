import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { computeSiteContextLayout, skyAtmosphereForPreset } from "./presentEnvironment.ts";
import { halton, haltonSubpixelJitter, sunDiskJitterOffset } from "./presentStudioRender.ts";

describe("Present Mode V2: physical sky, architectural site context & studio multi-sample renderer", () => {
  it("computes physically valid Preetham sky parameters for all 4 time presets", () => {
    for (const id of ["morning", "midday", "golden", "dusk"] as const) {
      const p = skyAtmosphereForPreset(id);
      assert.ok(p.turbidity >= 1 && p.turbidity <= 12);
      assert.ok(p.rayleigh >= 0.5 && p.rayleigh <= 5);
      assert.ok(p.elevationDeg > 0 && p.elevationDeg < 90);
      assert.ok(p.envIntensity > 0 && p.envIntensity <= 2);
    }
    assert.ok(skyAtmosphereForPreset("midday").elevationDeg > skyAtmosphereForPreset("morning").elevationDeg);
    assert.ok(skyAtmosphereForPreset("morning").elevationDeg > skyAtmosphereForPreset("golden").elevationDeg);
    assert.ok(skyAtmosphereForPreset("golden").elevationDeg > skyAtmosphereForPreset("dusk").elevationDeg);
  });

  it("places driveway, pool, fence, trees, and entourage strictly outside any building footprint", () => {
    const cases = [
      { name: "house", min: { x: -7, y: 0, z: -5 }, max: { x: 7, y: 5.5, z: 5 } },
      { name: "tower", min: { x: -20, y: 0, z: -15 }, max: { x: 20, y: 180, z: 15 } },
    ];
    for (const c of cases) {
      const layout = computeSiteContextLayout(c);
      assert.equal(layout.groundY, c.min.y);
      // Driveway starts cleanly outside +Z wall
      assert.ok(layout.driveway.z - layout.driveway.d * 0.5 >= c.max.z, `${c.name} driveway clears +Z wall`);
      // Pool sits cleanly outside -Z wall
      assert.ok(layout.pool.z + layout.pool.d * 0.5 <= c.min.z, `${c.name} pool clears -Z wall`);
      // Left privacy fence clears -X wall
      assert.ok(layout.fence.x < c.min.x, `${c.name} fence clears -X wall`);
      // Every canopy tree sits cleanly outside the building footprint
      for (const tree of layout.trees) {
        const insideX = tree.x > c.min.x && tree.x < c.max.x;
        const insideZ = tree.z > c.min.z && tree.z < c.max.z;
        assert.equal(insideX && insideZ, false, `${c.name} tree (${tree.x},${tree.z}) must not intersect building`);
      }
      // Car & scale figures stand outside the building
      assert.ok(layout.car.z > c.max.z);
      for (const f of layout.figures) assert.ok(f.z > c.max.z);
    }
  });

  it("Halton low-discrepancy sequence produces well-distributed sub-pixel jitter and exact-distance soft sun disk jitter", () => {
    assert.equal(halton(1, 2), 0.5);
    assert.equal(halton(2, 2), 0.25);
    assert.equal(halton(3, 2), 0.75);
    for (let i = 1; i <= 16; i++) {
      const [jx, jy] = haltonSubpixelJitter(i);
      assert.ok(jx >= -0.5 && jx < 0.5);
      assert.ok(jy >= -0.5 && jy < 0.5);
    }
    const base: [number, number, number] = [30, 22, 18];
    const baseDist = Math.hypot(...base);
    assert.deepEqual(sunDiskJitterOffset(base, 1, 1.4), base);
    for (let s = 2; s <= 16; s++) {
      const j = sunDiskJitterOffset(base, s, 1.4);
      const d = Math.hypot(...j);
      assert.ok(Math.abs(d - baseDist) < 1e-6, "solar disk jitter keeps exact sun distance");
      const dot = (j[0] * base[0] + j[1] * base[1] + j[2] * base[2]) / (d * baseDist);
      const deg = (Math.acos(Math.min(1, Math.max(-1, dot))) * 180) / Math.PI;
      assert.ok(deg <= 1.41, `solar cone jitter ${deg.toFixed(3)} deg <= 1.4 deg`);
    }
  });
});
