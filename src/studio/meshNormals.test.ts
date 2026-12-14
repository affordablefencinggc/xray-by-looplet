import { describe, it } from "node:test";
import assert from "node:assert/strict";
import * as THREE from "three";
import { computeCreaseNormals } from "./meshNormals.ts";

describe("computeCreaseNormals — crease-angle normal splitting for extruded & curved geometry", () => {
  it("splits shared 90-degree prism corners so flat slab tops and walls have exact axis-aligned normals (zero diagonal corner smears)", () => {
    // Build an 8-vertex shared-corner box (identical to designedScene extrude())
    const positions = [
      // Top ring (y = 0.3)
      0, 0.3, 0,
      4, 0.3, 0,
      4, 0.3, 2,
      0, 0.3, 2,
      // Bottom ring (y = 0)
      0, 0, 0,
      4, 0, 0,
      4, 0, 2,
      0, 0, 2,
    ];
    const indices = [
      // Top cap (+Y)
      0, 3, 2, 0, 2, 1,
      // Bottom cap (-Y)
      4, 5, 6, 4, 6, 7,
      // Side walls
      4, 1, 5, 4, 0, 1, // -Z face
      5, 2, 6, 5, 1, 2, // +X face
      6, 3, 7, 6, 2, 3, // +Z face
      7, 0, 4, 7, 3, 0, // -X face
    ];

    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geom.setIndex(indices);

    computeCreaseNormals(geom, 32);

    const norm = geom.getAttribute("normal");
    const pos = geom.getAttribute("position");
    const idx = geom.getIndex()!;
    assert.ok(norm && pos && idx);
    assert.equal(idx.count, 36);
    // 8 shared corners must split into 24 distinct (pos, normal) vertices
    assert.equal(pos.count, 24);

    // Every single vertex normal on the box must be strictly axis-aligned (|nx|+|ny|+|nz| === 1)
    for (let i = 0; i < norm.count; i++) {
      const nx = Math.abs(norm.getX(i));
      const ny = Math.abs(norm.getY(i));
      const nz = Math.abs(norm.getZ(i));
      const len = Math.hypot(nx, ny, nz);
      assert.ok(Math.abs(len - 1) < 1e-4, `unit normal length at ${i}`);
      assert.ok(Math.abs(nx + ny + nz - 1) < 1e-3, `strictly axis-aligned normal at ${i}: (${nx},${ny},${nz})`);
    }
  });

  it("keeps gentle curved drum facets smooth while keeping the top/bottom cap edges razor-sharp", () => {
    const segs = 32; // 11.25 deg per facet (well below 32 deg crease threshold)
    const r = 2;
    const h = 3;
    const positions: number[] = [];
    const indices: number[] = [];

    // Ring 0..segs-1 = top, segs..2*segs-1 = bottom, 2*segs = top center, 2*segs+1 = bottom center
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      positions.push(Math.cos(a) * r, h, Math.sin(a) * r);
    }
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      positions.push(Math.cos(a) * r, 0, Math.sin(a) * r);
    }
    const topCenter = segs * 2;
    const botCenter = segs * 2 + 1;
    positions.push(0, h, 0, 0, 0, 0);

    for (let i = 0; i < segs; i++) {
      const next = (i + 1) % segs;
      // Top cap (+Y)
      indices.push(topCenter, next, i);
      // Bottom cap (-Y)
      indices.push(botCenter, segs + i, segs + next);
      // Curved outer wall (outward radial)
      indices.push(segs + i, next, segs + next, segs + i, i, next);
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geom.setIndex(indices);

    computeCreaseNormals(geom, 32);

    const norm = geom.getAttribute("normal");
    const pos = geom.getAttribute("position");
    const idx = geom.getIndex()!;

    // Check curved side wall normals: strictly horizontal (|ny| < 0.01) AND radial (matching cos/sin smoothly)
    let checkedSideVerts = 0;
    let checkedTopVerts = 0;
    for (let i = 0; i < idx.count; i++) {
      const vi = idx.getX(i);
      const x = pos.getX(vi);
      const y = pos.getY(vi);
      const z = pos.getZ(vi);
      const nx = norm.getX(vi);
      const ny = norm.getY(vi);
      const nz = norm.getZ(vi);
      if (Math.abs(ny) > 0.99) {
        checkedTopVerts++;
      } else {
        checkedSideVerts++;
        assert.ok(Math.abs(ny) < 1e-3, `curved wall normal must have ny=0, got ${ny}`);
        const radialLen = Math.hypot(x, z);
        if (radialLen > 0.1) {
          const rx = x / radialLen;
          const rz = z / radialLen;
          const dot = Math.abs(nx * rx + nz * rz);
          assert.ok(dot > 0.995, `curved drum side normal must be radially smooth (dot=${dot})`);
        }
      }
    }
    assert.ok(checkedSideVerts > 0 && checkedTopVerts > 0);
  });

  it("handles degenerate zero-area triangles and preserves existing UV attributes without NaN", () => {
    const geom = new THREE.BufferGeometry();
    geom.setAttribute(
      "position",
      new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 0, 0, 1, 5, 5, 5, 5, 5, 5, 5, 5, 5], 3),
    );
    geom.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0], 2));
    computeCreaseNormals(geom, 32);

    const norm = geom.getAttribute("normal");
    const uv = geom.getAttribute("uv");
    assert.ok(norm && uv);
    assert.equal(geom.getIndex()!.count, 3);
    for (let i = 0; i < norm.count; i++) {
      assert.ok(Number.isFinite(norm.getX(i)) && Number.isFinite(norm.getY(i)) && Number.isFinite(norm.getZ(i)));
    }
  });
});
