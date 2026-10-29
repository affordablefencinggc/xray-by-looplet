import assert from "node:assert/strict";
import { test } from "node:test";
import { buildDesignedScene } from "./architect/designedScene.ts";
import { roofFaces } from "./architect/geometry.ts";
import { demonstration, emptyProject } from "./architect/model.ts";
import { analyzeModelIntegrity } from "./modelIntegrity.ts";

type MeshInput = { id: string; label: string; positions: number[]; indices: number[] };

function quad(id: string, z = 0): MeshInput {
  return { id, label: id, positions: [0, 0, z, 1, 0, z, 1, 1, z, 0, 1, z], indices: [0, 1, 2, 0, 2, 3] };
}

test("a detached face in a mesh is reported with its owning object and face number", () => {
  const mesh: MeshInput = {
    id: "wall-with-stray-face",
    label: "Wall with stray face",
    positions: [
      0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0,
      2, 2, 2, 2.1, 2, 2, 2, 2.1, 2,
    ],
    indices: [0, 1, 2, 0, 2, 3, 4, 5, 6],
  };
  const result = analyzeModelIntegrity([mesh], { tolerance: 0.001 });
  const finding = result.findings.find(item => item.kind === "floating-face");
  assert.ok(finding, "the separated triangle is listed for review");
  assert.deepEqual(finding.objectIds, [mesh.id]);
  assert.deepEqual(finding.faceIndices, [2]);
});

test("coplanar overlapping triangles across duplicate wall meshes are reported within tolerance", () => {
  const result = analyzeModelIntegrity([quad("wall-a"), quad("wall-b", 0.0005)], { tolerance: 0.001 });
  const duplicates = result.findings.filter(item => item.kind === "duplicate-surface");
  assert.ok(duplicates.length > 0, "overlapping coplanar wall faces are identified");
  assert.ok(duplicates.every(item => item.objectIds.includes("wall-a") && item.objectIds.includes("wall-b")));
});

test("adjacent triangles in one wall face are not reported as a duplicate surface", () => {
  const result = analyzeModelIntegrity([quad("one-wall")], { tolerance: 0.001 });
  assert.equal(result.findings.filter(item => item.kind === "duplicate-surface").length, 0);
});

test("opposite-facing coplanar faces at a solid interface are not reported as duplicate surfaces", () => {
  const wall = quad("wall-a"), reverseWall = { ...quad("wall-b"), indices: [0, 2, 1, 0, 3, 2] };
  const result = analyzeModelIntegrity([wall, reverseWall], { tolerance: 0.001 });
  assert.equal(result.findings.filter(item => item.kind === "duplicate-surface").length, 0);
});

test("the authored demonstration assembly does not flag joined wall and frame faces as duplicate surfaces", () => {
  const scene = buildDesignedScene(demonstration("integrity-demo-baseline"));
  const result = analyzeModelIntegrity(scene.objects.map(part => ({ id: part.id, label: part.label, positions: part.positions, indices: part.indices })));
  assert.equal(result.findings.filter(item => item.kind === "duplicate-surface").length, 0);
});

test("the gable roof produced by architect geometry joins its slopes without floating or duplicate faces", () => {
  const project = emptyProject("integrity-gable-roof"), levelId = project.levels[0]!.id;
  project.roofs.push({
    id: "gable-roof", revision: 1, levelId, name: "Gable roof", points: [[0, 0], [8000, 0], [8000, 5000], [0, 5000]],
    offset: 2700, eaves: 450, fasciaHeight: 140, fasciaThickness: 20, gutterEnabled: false,
    gutterWidth: 125, gutterDepth: 90, gutterThickness: 1.2,
    edges: [{ pitch: 25, gable: true }, { pitch: 25, gable: false }, { pitch: 25, gable: true }, { pitch: 25, gable: false }],
  });
  assert.equal(roofFaces(project.roofs[0]!).length, 2, "the roof geometry joins two pitched faces at the gable ridge");
  const roof = buildDesignedScene(project).objects.find(part => part.id === "roof-gable-roof");
  assert.ok(roof, "the gable roof from architect geometry is present in the designed scene");
  const result = analyzeModelIntegrity([{ id: roof.id, label: roof.label, positions: roof.positions, indices: roof.indices }], { tolerance: 0.001 });
  assert.deepEqual(result.findings, []);
});

test("invalid mesh inputs fail closed with a named warning", () => {
  const result = analyzeModelIntegrity([{ id: "bad", label: "Bad mesh", positions: [0, 0, Number.NaN], indices: [0, 1, 2] }]);
  assert.equal(result.findings.length, 0);
  assert.ok(result.warnings.some(message => /bad/i.test(message)));
});

// R-06 (w-services, 2026-10-29): the bundled Caroline reconstruction is the model in the app with real gables. Its gable ends must meet the roof
// slopes (every gable vertex above the wall plate lies in a main roof plane), and the whole model must scan clean. It did not: each pair of roof
// planes sharing a ridge or hip emitted its own flashing strip along it, 8 duplicate-surface findings (engine/python/xray/caroline_building.py).
test("Caroline: the gables meet the main roof slopes exactly, and the whole model has no floating faces or duplicate surfaces", async () => {
  const { readFileSync } = await import("node:fs");
  const model = JSON.parse(readFileSync(new URL("../../public/models/caroline/source-building.json", import.meta.url), "utf8")) as { objects: { id: string; label: string; positions: number[]; indices: number[] }[] };
  const byId = new Map(model.objects.map((o) => [o.id, o]));
  const vertices = (id: string) => { const o = byId.get(id)!; const out: number[][] = []; for (let i = 0; i < o.positions.length; i += 3) out.push(o.positions.slice(i, i + 3)); return out; };
  const plane = (id: string) => {
    const [a, b, c] = vertices(id);
    const u = b!.map((v, i) => v - a![i]!), w = c!.map((v, i) => v - a![i]!);
    const n = [u[1]! * w[2]! - u[2]! * w[1]!, u[2]! * w[0]! - u[0]! * w[2]!, u[0]! * w[1]! - u[1]! * w[0]!], len = Math.hypot(...n);
    return (p: number[]) => Math.abs(n.reduce((s, v, i) => s + v * (p[i]! - a![i]!), 0) / len);
  };
  const roofs = ["main-roof-north", "main-roof-south"].map(plane);
  for (const gable of ["gable-west", "gable-east"]) {
    const above = vertices(gable).filter((p) => p[1]! > 5.21);
    assert.ok(above.length >= 3, `${gable} has its raking edges`);
    for (const p of above) assert.ok(Math.min(...roofs.map((distance) => distance(p))) < 0.001, `${gable} vertex ${p.join(",")} lies in a main roof plane`);
  }
  const report = analyzeModelIntegrity(model.objects.map((o) => ({ id: o.id, label: o.label, positions: o.positions, indices: o.indices })));
  assert.ok(report.scannedFaces > 15000);
  assert.deepEqual(report.findings.map((f) => `${f.kind}:${f.objectIds.join("+")}`), [], "no floating faces or duplicate surfaces in Caroline");
});
