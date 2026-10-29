import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyProject,
  demonstration,
  newWall,
  validateProject,
  revise,
  removeEntity,
  distance,
  area,
  type ArchitectProject,
} from "./model.ts";
import { describeDesignError } from "./designProblems.ts";
import {
  wallSolids,
  rooms,
  roofFaces,
  designQuantities,
  polygonArea,
  wallAtHeight,
  union,
  wallOutline,
} from "./geometry.ts";
import {
  snapPoint,
  constrainPoint,
  fillet,
  trimSegment,
  extendSegment,
  mirrorPoint,
  offsetSegment,
  shownMm,
} from "./precision.ts";
import { loadArchitect, saveArchitect, architectKey } from "./persistence.ts";
import { connectedPrecisionFixture } from "./precisionSession.fixture.ts";
import { exportDxf, importDxf, csv } from "./exchange.ts";
import { exportIfc } from "./ifc.ts";
import { primitives } from "./drawing.ts";
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-7, `${a} != ${b}`),
  single = () => {
    const p = emptyProject("job");
    p.walls = [
      newWall(
        p,
        p.levels[0].id,
        [0, 0],
        [4000, 0],
        [
          {
            id: "solid",
            name: "Concrete",
            thickness: 200,
            kind: "solid",
            hatch: "concrete",
            densityKgM3: 2400,
            rateM2: 100,
            supplierReference: "Supplier quote 42",
            rateRevision: "A",
            wastePercent: 10,
          },
        ],
      ),
    ];
    return p;
  };
const storage = () => {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
};
test("hosted opening removes exact material volume; deletion heals wall; unrelated IDs survive", () => {
  const p = single(),
    w = p.walls[0],
    base = wallSolids(p).reduce((s, v) => s + v.volumeM3, 0);
  close(base, 2.16);
  p.openings.push({
    id: "door",
    revision: 1,
    wallId: w.id,
    tag: "D01",
    kind: "door",
    offset: 2000,
    width: 1000,
    height: 2100,
    sill: 0,
    hinge: "left",
    swing: "in",
  });
  validateProject(p);
  close(
    wallSolids(p).reduce((s, v) => s + v.volumeM3, 0),
    1.74,
  );
  const healed = removeEntity(p, "door");
  close(
    wallSolids(healed).reduce((s, v) => s + v.volumeM3, 0),
    base,
  );
  assert.equal(healed.walls[0].id, w.id);
});
test("invalid or overlapping hosted openings and duplicate physical identity rejected", () => {
  const p = demonstration("j");
  p.openings.push({ ...p.openings[0], id: "new", tag: "NEW" });
  assert.throws(() => validateProject(p), /overlap/);
  p.openings.pop();
  p.openings[0].width = 99999;
  assert.throws(() => validateProject(p), /fit/);
  const q = single();
  q.walls.push({ ...q.walls[0] });
  assert.throws(() => validateProject(q), /Duplicate/);
});
test("layer and geometry changes increment entity revision; no-op keeps revision", () => {
  const p = single(),
    q = structuredClone(p);
  q.walls[0].layers[0].thickness = 250;
  const r = revise(p, q);
  assert.equal(r.walls[0].revision, 2);
  assert.equal(revise(r, r).walls[0].revision, 2);
  assert.equal(r.walls[0].id, p.walls[0].id);
});
test("joined rectangular room has exact internal net area and no double-counted corner volume", () => {
  const p = emptyProject("j"),
    pts: [[number, number], [number, number], [number, number], [number, number]] = [
      [0, 0],
      [4000, 0],
      [4000, 3000],
      [0, 3000],
    ],
    layer = single().walls[0].layers;
  for (let i = 0; i < 4; i++)
    p.walls.push(newWall(p, p.levels[0].id, pts[i], pts[(i + 1) % 4], layer));
  const rs = rooms(p, p.levels[0].id);
  assert.equal(rs.length, 1);
  close(rs[0].areaM2, 3.8 * 2.8);
  close(
    wallSolids(p).reduce((a, s) => a + s.volumeM3, 0),
    (4.2 * 3.2 - 3.8 * 2.8) * 2.7,
  );
  p.walls.pop();
  assert.equal(rooms(p, p.levels[0].id).length, 0);
});
test("T intersection volume is union, not sum", () => {
  const p = single();
  p.walls.push(newWall(p, p.levels[0].id, [2000, 0], [2000, 2000], p.walls[0].layers));
  close(
    wallSolids(p).reduce((a, s) => a + s.volumeM3, 0),
    (4 * 0.2 + 2 * 0.2 - 0.2 * 0.1) * 2.7,
  );
});
test("roof planes cover footprint exactly and bear at the wall elevation", () => {
  const p = demonstration("j"),
    r = p.roofs[0];
  r.eaves = 0;
  const faces = roofFaces(r);
  close(
    faces.reduce((s, f) => s + area(f.points), 0),
    54e6,
  );
  close(Math.max(...faces.flatMap((f) => f.heights)), 3000 * Math.tan((22.5 * Math.PI) / 180));
  r.edges = r.edges.map((e) => ({ ...e, pitch: 0 }));
  assert.equal(roofFaces(r).length, 1);
  close(roofFaces(r)[0].heights[0], 0);
});
test("quantity and cost use net geometry, explicit density, rate revision and waste", () => {
  const p = single(),
    q = designQuantities(p);
  close(q.knownVolumeM3, 2.16);
  close(q.knownWeightKg, 5184);
  close(q.knownCost, 1188);
  p.walls[0].layers[0].kind = "assembly";
  assert.equal(designQuantities(p).rows[0].materialVolumeM3, null);
  p.walls[0].layers[0].rateRevision = "";
  assert.throws(() => validateProject(p), /revision/);
});
test("future schema restore cannot be bypassed by ordinary edits; explicit recovery preserves original", () => {
  const s = storage(),
    raw = '{"schema":"xray.architect/v99"}';
  s.map.set(architectKey("j"), raw);
  const session = loadArchitect("j", s);
  assert.equal(session.blocked, true);
  const rejected = saveArchitect(session, demonstration("j"), s);
  assert.equal(rejected.blocked, true);
  assert.equal(s.getItem(architectKey("j")), raw);
  const recovered = saveArchitect(session, demonstration("j"), s, true);
  assert.equal(recovered.error, null);
  assert.ok([...s.map.entries()].some(([k, v]) => k.includes(":recovery:") && v === raw));
});
test("failed writes preserve prior design and concurrent updates block stale overwrites", () => {
  const s = storage(),
    a = loadArchitect("j", s),
    b = saveArchitect(a, demonstration("j"), s),
    raw = b.raw;
  const fail = saveArchitect(b, b.value, {
    getItem: s.getItem,
    setItem: () => {
      throw Error("quota");
    },
  });
  assert.equal(fail.raw, raw);
  assert.equal(s.getItem(architectKey("j")), raw);
  s.map.set(architectKey("j"), "changed");
  assert.equal(saveArchitect(b, b.value, s).blocked, true);
  assert.equal(s.getItem(architectKey("j")), "changed");
});
test("precision exact length, mirror, offset, trim, extend and tangential fillet", () => {
  close(distance([0, 0], constrainPoint([0, 0], [3, 2], "polar", 30, 4500)), 4500);
  assert.deepEqual(mirrorPoint([3, 4], [0, 0], [0, 1]), [-3, 4]);
  assert.deepEqual(offsetSegment([0, 0], [10, 0], 2), { a: [0, 2], b: [10, 2] });
  assert.deepEqual(trimSegment([0, 0], [10, 0], [6, -1], [6, 1], [0, 0]).b, [6, 0]);
  assert.deepEqual(extendSegment([0, 0], [10, 0], [12, -1], [12, 1]).b, [12, 0]);
  const f = fillet([0, 0], [1000, 0], [0, 0], [0, 1000], 100);
  close(distance(f.center, f.b), 100);
  close(distance(f.center, f.c), 100);
  close(f.center[0], 100);
  close(f.center[1], 100);
});
test("precision refusals state their reason and leave the saved design unchanged", () => {
  const p = emptyProject("c09-refusal");
  const level = p.levels[0].id;
  const line = (id: string, a: [number, number], b: [number, number]) => ({
    id,
    revision: 1,
    levelId: level,
    a,
    b,
  });
  p.lines.push(
    line("horizontal", [-4000, 0], [0, 0]),
    line("vertical", [0, 0], [0, 3000]),
    line("parallel", [0, 300], [1000, 300]),
  );
  const store = storage();
  const saved = saveArchitect(loadArchitect(p.id, store), p, store);
  assert.equal(saved.error, null);
  const raw = store.getItem(architectKey(p.id));
  const attempt = (operation: (draft: ArchitectProject) => void) => {
    const draft = structuredClone(p);
    try {
      operation(draft);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  };
  const radius = attempt((draft) => {
    const f = fillet(
      draft.lines[0].a,
      draft.lines[0].b,
      draft.lines[1].a,
      draft.lines[1].b,
      5000,
    );
    Object.assign(draft.lines[0], { a: f.a, b: f.b });
  });
  assert.match(radius ?? "", /Radius is too large for these segments\./);
  const parallel = attempt((draft) => {
    Object.assign(
      draft.lines[2],
      extendSegment(draft.lines[2].a, draft.lines[2].b, draft.lines[0].a, draft.lines[0].b),
    );
  });
  assert.match(parallel ?? "", /Parallel segments cannot meet\./);
  const inside = attempt((draft) => {
    Object.assign(
      draft.lines[0],
      extendSegment(draft.lines[0].a, draft.lines[0].b, [-2000, -500], [-2000, 500]),
    );
  });
  assert.match(inside ?? "", /The intersection is already inside the selected segment\./);
  assert.deepEqual(p, loadArchitect(p.id, store).value);
  assert.equal(store.getItem(architectKey(p.id)), raw);
});

function arcPoint(arc: ArchitectProject["arcs"][number], angle: number): [number, number] {
  return [
    arc.center[0] + arc.radius * Math.cos(angle),
    arc.center[1] + arc.radius * Math.sin(angle),
  ];
}

test("connected precision geometry survives a multi-operation drawing session and reload", () => {
  const p = connectedPrecisionFixture("c09-session");
  const byId = (id: string) => {
    const entry = p.lines.find((candidate) => candidate.id === id);
    if (!entry) throw Error("Missing fixture line " + id);
    return entry;
  };
  const arc = p.arcs.find((entry) => entry.id === "corner-arc");
  assert.ok(arc, "fixture has the fillet arc");
  const connected = (a: [number, number], b: [number, number]) => distance(a, b) < 1e-6;
  assert.ok(connected(byId("stem").b, byId("base-left").a), "stem meets base-left");
  assert.ok(connected(byId("base-left").b, byId("corner-h").a), "base-left meets corner-h");
  assert.ok(connected(byId("corner-h").b, arcPoint(arc, arc.startAngle)), "corner-h meets the arc");
  assert.ok(connected(arcPoint(arc, arc.endAngle), byId("corner-v").a), "the arc meets corner-v");
  assert.ok(connected(byId("corner-v").b, byId("top").a), "corner-v meets top");
  assert.ok(connected(byId("top").b, byId("return").a), "top meets return");
  assert.ok(connected(byId("return").b, byId("mirror-return").b), "return meets the mirror");
  assert.ok(connected(byId("offset-base").a, [-8000, 500]), "offset keeps its parallel start");
  assert.ok(connected(byId("offset-base").b, [-4000, 500]), "offset keeps its parallel end");
  assert.ok(connected(byId("mirror-return").a, [7000, 3000]), "mirror keeps its far end");
  assert.equal(arc.radius, 800);
  assert.ok(
    p.lines.every((entry) =>
      [entry.a[0], entry.a[1], entry.b[0], entry.b[1]].every(Number.isFinite),
    ),
  );

  const store = storage();
  const saved = saveArchitect(loadArchitect(p.id, store), p, store);
  assert.equal(saved.error, null);
  assert.equal(saved.blocked, false);
  const loaded = loadArchitect(p.id, store);
  assert.equal(loaded.error, null);
  assert.equal(loaded.blocked, false);
  assert.deepEqual(loaded.value, saved.value);
  assert.equal(loaded.raw, saved.raw);

  const reloadedById = (id: string) => {
    const entry = loaded.value.lines.find((candidate) => candidate.id === id);
    if (!entry) throw Error("Missing reloaded line " + id);
    return entry;
  };
  const reloadedArc = loaded.value.arcs.find((entry) => entry.id === "corner-arc");
  assert.ok(reloadedArc, "the fillet arc survives the reload");
  assert.ok(connected(reloadedById("stem").b, reloadedById("base-left").a));
  assert.ok(connected(reloadedById("base-left").b, reloadedById("corner-h").a));
  assert.ok(connected(reloadedById("corner-h").b, arcPoint(reloadedArc, reloadedArc.startAngle)));
  assert.ok(connected(arcPoint(reloadedArc, reloadedArc.endAngle), reloadedById("corner-v").a));
  assert.ok(connected(reloadedById("corner-v").b, reloadedById("top").a));
  assert.ok(connected(reloadedById("top").b, reloadedById("return").a));
  assert.ok(connected(reloadedById("return").b, reloadedById("mirror-return").b));
});
test("snap candidates resolve endpoint, midpoint, intersection, perpendicular, extension, centre and tangent", () => {
  const p = single(),
    l = p.levels[0].id;
  p.lines.push({ id: "line", revision: 1, levelId: l, a: [2000, -2000], b: [2000, 2000] });
  p.circles.push({ id: "circle", revision: 1, levelId: l, center: [0, 3000], radius: 1000 });
  for (const [pt, kind, anchor] of [
    [[1, 0], "endpoint", null],
    [[2001, 0], "midpoint", null],
    [[2000, 1], "intersection", null],
    [[1000, 1], "perpendicular", [1000, 1000]],
    [[4500, 1], "extension", null],
    [[1, 3000], "center", null],
    [[500, 3866.0254], "tangent", [2000, 3000]],
  ] as const)
    assert.equal(snapPoint([...pt], p, l, 5, [kind], anchor ? [...anchor] : null).kind, kind);
});
test("plan, elevations, sections and associative dimensions regenerate after editing", () => {
  const p = single(),
    l = p.levels[0].id;
  p.dimensions.push({ id: "dim", revision: 1, wallId: p.walls[0].id, offset: 600 });
  assert.ok(primitives(p, l).some((i) => i.text === "4000"));
  p.walls[0].b = [5000, 0];
  assert.ok(primitives(p, l).some((i) => i.text === "5000"));
  assert.ok(primitives(p, l, "south").some((i) => i.kind === "path"));
  p.section = { a: [2500, -1000], b: [2500, 1000] };
  assert.ok(primitives(p, l, "section").some((i) => i.kind === "path"));
});
test("DXF parametric round trip preserves stable IDs and manual properties", async () => {
  const p = demonstration("j"),
    dxf = await exportDxf(p),
    result = await importDxf(dxf, "j");
  assert.equal(result.parametric, true);
  assert.deepEqual(result.project, p);
});
test("edited DXF never restores stale embedded design and undeclared units rejected", async () => {
  const p = single(),
    dxf = await exportDxf(p),
    edited = dxf.replace(
      "2\nENTITIES\n",
      "2\nENTITIES\n0\nLINE\n8\nNEW\n10\n100\n20\n100\n11\n200\n21\n100\n",
    ),
    result = await importDxf(edited, "j");
  assert.equal(result.parametric, false);
  assert.equal(result.project.walls.length, 0);
  assert.ok(result.project.lines.length > 0);
  await assert.rejects(
    () => importDxf(edited.replace("9\n$INSUNITS\n70\n4", "9\n$INSUNITS\n70\n0"), "j"),
    /declare/,
  );
});
test("IFC exports semantic void/fill and spatial containment; CSV prevents formula execution", () => {
  const p = demonstration("j"),
    ifc = exportIfc(p);
  assert.equal((ifc.match(/=IFCRELVOIDSELEMENT\(/g) ?? []).length, 3);
  assert.equal((ifc.match(/=IFCRELFILLSELEMENT\(/g) ?? []).length, 3);
  assert.ok(ifc.includes("IFCMATERIALLAYERSETUSAGE"));
  assert.ok(csv([['=HYPERLINK("bad")']]).startsWith("\"'"));
});
import { layoutRequestSchema, validateLayoutProposal } from "./layoutAi.ts";
import { createProjectMaterials } from "../construction/projectMaterials.ts";
import { syncDesignMaterials, designSyncSummary } from "./materialBridge.ts";
test("design material sync is idempotent, preserves physical rows, invalidates changed review and retires deletions", () => {
  const p = single(),
    source = {
      sha256: "a".repeat(64),
      name: "Authored design.pdf",
      pageCount: 2,
      discipline: "Architectural" as const,
    };
  let r = syncDesignMaterials(p, createProjectMaterials(p.id), source);
  assert.equal(r.materials.length, 1);
  assert.equal(r.materials[0].stock.quantity, 10.8);
  const originalId = r.materials[0].stock.id;
  r.materials[0].review = "reviewed";
  r.materials[0].reviewNote = "Checked";
  assert.deepEqual(designSyncSummary(p, r), { add: 0, update: 0, retire: 0 });
  r = syncDesignMaterials(p, r, source);
  assert.equal(r.materials[0].review, "reviewed");
  const q = structuredClone(p);
  q.walls[0].height = 3000;
  const changed = revise(p, q);
  r = syncDesignMaterials(changed, r, source);
  assert.equal(r.materials[0].stock.id, originalId);
  assert.equal(r.materials[0].review, "pending");
  close(r.materials[0].stock.quantity!, 12);
  r = syncDesignMaterials(removeEntity(changed, changed.walls[0].id), r, source);
  assert.equal(r.materials[0].stock.quantity, 0);
});
const aiFixture = () => {
  const p = emptyProject("j"),
    request = {
      schema: "xray.architect-ai-request/v1" as const,
      requestId: crypto.randomUUID(),
      projectId: "j",
      designRevision: 1,
      levelId: p.levels[0].id,
      width: 6000,
      depth: 4000,
      height: 2700,
      brief: "A single studio with an entrance.",
    },
    result = {
      name: "Studio proposal",
      assumptions: ["Review egress"],
      walls: [
        { a: [0, 0], b: [6000, 0] },
        { a: [6000, 0], b: [6000, 4000] },
        { a: [6000, 4000], b: [0, 4000] },
        { a: [0, 4000], b: [0, 0] },
      ],
      openings: [{ wallIndex: 0, kind: "door", offset: 3000, width: 900, height: 2100, sill: 0 }],
      rooms: [{ name: "Studio", point: [3000, 2000] }],
    };
  return { p, request, result };
};
test("AI proposal requires review-time revision binding and validates bounds, room closure and hosted doors", () => {
  const { p, request, result } = aiFixture(),
    valid = validateLayoutProposal(p, request, result);
  assert.equal(valid.project.walls.length, 4);
  assert.equal(p.walls.length, 0);
  assert.throws(() => validateLayoutProposal({ ...p, revision: 2 }, request, result), /changed/);
  const bad = structuredClone(result);
  bad.walls[0].a = [-100, 0];
  assert.throws(() => validateLayoutProposal(p, request, bad), /footprint/);
  bad.walls = result.walls.slice(0, 3);
  assert.throws(() => validateLayoutProposal(p, request, bad));
  const opening = structuredClone(result);
  opening.openings[0].width = 10000;
  assert.throws(() => validateLayoutProposal(p, request, opening), /fit/);
});
import { roofTrims } from "./geometry.ts";
test("fascia and gutter profiles share real mitered geometry with finite volume; disabled gutters disappear", () => {
  const p = demonstration("j"),
    roof = p.roofs[0],
    trims = roofTrims(roof);
  assert.equal(trims.filter((t) => t.kind === "fascia").length, 4);
  assert.equal(trims.filter((t) => t.kind === "gutter").length, 12);
  const fascia = trims.filter((t) => t.kind === "fascia").reduce((s, t) => s + t.volumeM3, 0);
  close(fascia, 2 * (9.9 + 6.9) * 0.14 * 0.02);
  assert.ok(trims.every((t) => t.volumeM3 > 0 && t.faces.flat(2).every(Number.isFinite)));
  roof.gutterEnabled = false;
  assert.equal(roofTrims(roof).filter((t) => t.kind === "gutter").length, 0);
  assert.ok(!designQuantities(p).rows.some((r) => r.layerId === "gutter"));
});
test("design sync preserves user stock names and supplied unit weights when no design density is specified", () => {
  const p = single();
  p.walls[0].layers[0].kind = "assembly";
  const source = {
    sha256: "b".repeat(64),
    name: "Design.pdf",
    pageCount: 2,
    discipline: "Architectural" as const,
  };
  let r = syncDesignMaterials(p, createProjectMaterials(p.id), source);
  r.materials[0].stock.description = "My custom stock name";
  r.materials[0].stock.specifiedWeightKg = 12;
  r.materials[0].specification = "Supplier unit weight";
  const q = structuredClone(p);
  q.walls[0].height = 3000;
  r = syncDesignMaterials(revise(p, q), r, source);
  assert.equal(r.materials[0].stock.description, "My custom stock name");
  assert.equal(r.materials[0].stock.specifiedWeightKg, 12);
  assert.equal(r.materials[0].review, "pending");
});

test('overlapping return walls and a short closing segment do not create cyclic clipping rings', () => {
  const p = emptyProject('overlapping-return');
  const points: [number, number][] = [[-20.168,236.349],[9047.201,236.349],[-26.676,236.349],[-26.676,6286.036],[8940.314,6286.036],[9063.77,236.349],[9047.201,236.349]];
  const ids = ['27883449','4cb51d97','075cbeb5','bfff72ba','9d64b742','24baa342'];
  p.walls = ids.map((id, i) => ({ ...newWall(p, p.levels[0].id, points[i], points[i + 1]), id }));
  const before = JSON.stringify(p);
  const solids = wallSolids(p);
  assert.ok(solids.length > 0 && solids.every(s => Number.isFinite(s.volumeM3) && s.volumeM3 > 0));
  const envelope = polygonArea(union(...p.walls.map(w => wallOutline(w, p)))) * 2700 / 1e9;
  const layered = solids.reduce((sum, s) => sum + s.volumeM3, 0);
  assert.ok(Math.abs(layered - envelope) < 0.0001, `layered ${layered}, envelope ${envelope}`);
  assert.equal(rooms(p, p.levels[0].id).length, 1);
  assert.equal(JSON.stringify(p), before, 'clipping must not modify saved wall coordinates');
});

test('near-aligned layered walls remain closed and subtract hosted openings without clipping crashes', () => {
  for (const drift of [0.001, -0.001, 0.002, 0.017]) {
    for (const order of [[0,1,2,3], [1,2,3,0], [2,3,0,1], [3,0,1,2], [1,0,3,2], [3,2,1,0]]) {
      const p = emptyProject('near-aligned'), level = p.levels[0].id;
      const points: [number, number][] = [[0, drift], [4500, drift], [4500, 3000], [0, 3000]];
      p.walls = points.map((a, i) => ({ ...newWall(p, level, a, points[(i + 1) % 4]), id: 'wall-' + order[i] }));
      p.openings = [{ ...demonstration('fixture').openings[0], wallId: p.walls[0].id, offset: 2250, width: 900, height: 2100 }];
      const solids = wallSolids(p), net = solids.reduce((sum, solid) => sum + solid.volumeM3, 0);
      assert.ok(solids.length > 0 && solids.every(s => Number.isFinite(s.volumeM3) && s.volumeM3 > 0));
      const interior = rooms(p, level);
      assert.equal(interior.length, 1);
      assert.ok(Math.abs(interior[0].areaM2 - 4.24 * 2.74) < 0.001);
      p.openings = [];
      const healed = wallSolids(p).reduce((sum, solid) => sum + solid.volumeM3, 0);
      assert.ok(Math.abs(healed - net - .9 * 2.1 * .26) < 1e-6);
    }
  }
});

// U-09: a refused design edit says what was refused, not a JSON dump of the schema issue.
function refusal(edit: (p: ArchitectProject) => void): { message: string; draft: ArchitectProject } {
  const draft = structuredClone(demonstration("u09"));
  edit(draft);
  try { validateProject(draft); } catch (error) { return { message: describeDesignError(error, draft), draft }; }
  assert.fail("the edit was meant to be refused");
}

test('a refused design edit is named in words with the object as the inspector names it, the limit and its unit', () => {
  const wall = demonstration("u09").walls[0], opening = demonstration("u09").openings[0], roof = demonstration("u09").roofs[0], slab = demonstration("u09").slabs[0];
  assert.equal(refusal(p => { p.walls[0].height = -5; }).message, `${wall.name} height must be greater than 0 mm. The design was not changed.`);
  assert.equal(refusal(p => { p.walls[0].height = 0; }).message, `${wall.name} height must be greater than 0 mm. The design was not changed.`);
  assert.equal(refusal(p => { p.walls[0].height = 99999999; }).message, `${wall.name} height must be 1,000,000 mm or less. The design was not changed.`);
  assert.equal(refusal(p => { p.openings[0].width = 0; }).message, `Opening ${opening.tag} width must be greater than 0 mm. The design was not changed.`);
  assert.equal(refusal(p => { p.openings[1].sill = -5; }).message, `Opening ${demonstration("u09").openings[1].tag} sill height cannot be below 0 mm. The design was not changed.`);
  assert.equal(refusal(p => { p.slabs[0].thickness = -5; }).message, `${slab.name} thickness must be greater than 0 mm. The design was not changed.`);
  assert.equal(refusal(p => { p.roofs[0].eaves = 99999999; }).message, `${roof.name} eave overhang must be 3,000 mm or less. The design was not changed.`);
  assert.equal(refusal(p => { p.levels[0].height = -5; }).message, `Level ${demonstration("u09").levels[0].name} default ceiling height must be greater than 0 mm. The design was not changed.`);
  assert.equal(refusal(p => { p.walls[0].a[0] = 99999999; }).message, `${wall.name} start X must be 1,000,000 mm or less. The design was not changed.`);
  assert.equal(refusal(p => { p.walls[0].b[1] = Infinity; }).message, `${wall.name} end Y must be a number. The design was not changed.`);
});

test('a roof pitch is named by its edge and given in degrees', () => {
  const roof = demonstration("u09").roofs[0];
  assert.equal(refusal(p => { p.roofs[0].edges[2].pitch = 99999999; }).message, `${roof.name} edge 3 pitch must be 89.9 degrees or less. The design was not changed.`);
  assert.equal(refusal(p => { p.roofs[0].edges[0].pitch = -5; }).message, `${roof.name} edge 1 pitch cannot be below 0 degrees. The design was not changed.`);
});

test('a refused design edit never shows the schema dump, and says when there are more problems', () => {
  for (const edit of [(p: ArchitectProject) => { p.walls[0].height = -5; }, (p: ArchitectProject) => { p.openings[0].width = 0; }, (p: ArchitectProject) => { p.roofs[0].edges[1].pitch = -1; }]) {
    const { message } = refusal(edit);
    assert.doesNotMatch(message, /origin|too_small|too_big|"code"|\[ \{|Too small|Too big|expected number/);
  }
  const two = refusal(p => { p.walls[0].height = -5; p.openings[0].width = 0; }).message;
  assert.match(two, /\(1 more problem after this\)\./);
});

test('an error that is not a schema refusal keeps its own message', () => {
  assert.equal(describeDesignError(new Error("A wall must be at least 1 mm long.")), "A wall must be at least 1 mm long.");
  assert.equal(describeDesignError("plain"), "plain");
});

// ---- C-07: selection (selection.ts) ---------------------------------------------------------------------------------------------------------------------------------------

import {
  KIND_NAMES,
  combineSelection,
  describeSelection,
  designObjects,
  entityLabel,
  groupByKind,
  idsOfKind,
  idsOnLevel,
  kindOf,
  rectOf,
  selectInRect,
  type Rect,
} from "./selection.ts";

/** What a selection took, as the words a person sees, sorted so the order the plan draws them in does not matter. */
const labelsOf = (p: ArchitectProject, ids: string[]) => ids.map((id) => entityLabel(p, id)).sort();
const WHOLE_PLAN: Rect = { x0: -3000, y0: -3000, x1: 12000, y1: 9000 };

test("C-07: every stored object has a kind, a label and a level; the Design objects list holds all of them and its count is its length", () => {
  const p = demonstration("sel-kinds");
  const level = p.levels[0].id;
  assert.equal(designObjects(p).length, p.walls.length + p.openings.length + p.slabs.length + p.roofs.length + p.dimensions.length + p.grids.length + p.roomTags.length, "the demonstration has no lines, circles, curves or free dimensions");
  assert.equal(designObjects(p).length, 20, "5 walls, 3 openings, 1 slab, 1 roof, 4 dimensions, 4 grid lines and 2 room tags");
  assert.equal(new Set(designObjects(p).map((o) => o.id)).size, 20, "no object is listed twice");
  for (const o of designObjects(p)) assert.equal(kindOf(p, o.id), o.kind);
  assert.equal(kindOf(p, "section"), "section", "the section line has the id 'section'");
  assert.equal(kindOf(p, "no-such-id"), null);
  assert.deepEqual(labelsOf(p, p.walls.map((w) => w.id)), ["Wall 1", "Wall 2", "Wall 3", "Wall 4", "Wall 5"]);
  assert.deepEqual(labelsOf(p, p.openings.map((o) => o.id)), ["D01", "D02", "W01"]);
  assert.equal(idsOnLevel(p, level).length, 21, "the 20 objects and the section line are all on the one level");
  for (const kind of Object.keys(KIND_NAMES)) assert.equal(KIND_NAMES[kind as keyof typeof KIND_NAMES].length, 2, "every kind has a singular and a plural");
});

test("C-07: a window takes what the plan draws wholly inside the rectangle, a crossing takes what touches it, and neither takes a roof (the plan does not draw one)", () => {
  const p = demonstration("sel-window");
  const level = p.levels[0].id;
  const rightHalf: Rect = { x0: 5500, y0: -400, x1: 9400, y1: 6400 };
  assert.deepEqual(labelsOf(p, selectInRect(p, level, rightHalf, "window")), ["D02", "WORKSHOP", "Wall 2", "Wall 5"], "wall 2 (x 9000), wall 5 (x 6000), the door in wall 5 and the WORKSHOP tag are wholly inside; the dimension drawn beyond wall 2 is not");
  const crossing = labelsOf(p, selectInRect(p, level, rightHalf, "crossing"));
  assert.deepEqual(crossing, ["D02", "Dimension", "Dimension", "Dimension", "Grid 1", "Grid 2", "Grid B", "Ground slab", "Section line", "WORKSHOP", "Wall 1", "Wall 2", "Wall 3", "Wall 5"],
    "the same rectangle as a crossing also takes what only reaches into it: walls 1 and 3 run through it, three dimensions, three grid lines, the slab and the section line");
  assert.ok(!crossing.includes("Wall 4") && !crossing.includes("STUDIO") && !crossing.includes("D01") && !crossing.includes("W01"), "wall 4 (x 0), the STUDIO tag and the door and window in the left half are not touched");
  assert.ok(!labelsOf(p, selectInRect(p, level, WHOLE_PLAN, "window")).includes("Main roof") && !labelsOf(p, selectInRect(p, level, WHOLE_PLAN, "crossing")).includes("Main roof"), "no rectangle takes the roof");
  assert.equal(selectInRect(p, level, WHOLE_PLAN, "window").length, 20, "a window round the whole plan takes the 19 other objects and the section line");
  assert.deepEqual(labelsOf(p, selectInRect(p, level, { x0: 1500, y0: -300, x1: 4500, y1: 300 }, "window")), ["W01"], "only the window opening is wholly inside a strip along wall 1");
  assert.deepEqual(labelsOf(p, selectInRect(p, level, { x0: 1500, y0: -300, x1: 4500, y1: 300 }, "crossing")), ["Grid 1", "Ground slab", "W01", "Wall 1"], "and the strip touches wall 1, the slab edge and a grid line besides");
  assert.deepEqual(labelsOf(p, selectInRect(p, level, { x0: 100, y0: 100, x1: 200, y1: 200 }, "crossing")), [], "a rectangle inside the slab that reaches none of its outline takes nothing: a slab is its outline");
  // An object drawn in several parts is wholly inside only when every part is. Grid A is a line from y -1000 to y 7000 with a bubble at its top end, and a dimension is its lines and two ticks.
  const bubbleOnly: Rect = { x0: -300, y0: -1300, x1: 300, y1: -700 };
  assert.deepEqual(labelsOf(p, selectInRect(p, level, bubbleOnly, "window")), [], "this rectangle holds Grid A's bubble and the tick of a dimension but not the rest of either, so a window takes neither");
  assert.deepEqual(labelsOf(p, selectInRect(p, level, bubbleOnly, "crossing")), ["Dimension", "Grid A"], "and a crossing takes both, because part of each touches it");
  const gridA: Rect = { x0: -300, y0: -1300, x1: 300, y1: 7300 };
  const takenWhole = labelsOf(p, selectInRect(p, level, gridA, "window"));
  assert.ok(takenWhole.includes("Grid A") && !takenWhole.includes("Grid B"), "a window round the whole of Grid A, bubble and line, takes it and not Grid B: " + takenWhole.join(", "));
});

test("C-07: a room tag is its label's anchor point, so a rectangle takes it when the point is inside", () => {
  const p = demonstration("sel-room");
  const level = p.levels[0].id;
  assert.deepEqual(labelsOf(p, selectInRect(p, level, { x0: 2500, y0: 2500, x1: 3500, y1: 3500 }, "crossing")), ["STUDIO"]);
  assert.deepEqual(labelsOf(p, selectInRect(p, level, { x0: 2500, y0: 2500, x1: 3500, y1: 3500 }, "window")), ["STUDIO"]);
  assert.deepEqual(selectInRect(p, level, { x0: 3100, y0: 2500, x1: 3500, y1: 3500 }, "window"), [], "the tag's point is at x 3000, outside this rectangle");
});

test("C-07: reference lines, circles and curves: a boundary touch counts, and a curve is taken where it is drawn", () => {
  const p = demonstration("sel-reference");
  const level = p.levels[0].id;
  p.lines.push({ id: "line-ref", revision: 1, levelId: level, a: [100, 7000], b: [900, 7000] });
  p.circles.push({ id: "circle-ref", revision: 1, levelId: level, center: [5000, 8000], radius: 500 });
  // 0 to 90 degrees the way the plan draws it (counterclockwise: the sweep runs through the positive angles), and the same ends clockwise (the long way round through the negative angles).
  p.arcs.push({ id: "arc-ccw", revision: 1, levelId: level, center: [-4000, 0], radius: 1000, startAngle: 0, endAngle: Math.PI / 2, clockwise: false });
  p.arcs.push({ id: "arc-cw", revision: 1, levelId: level, center: [-4000, 4000], radius: 1000, startAngle: 0, endAngle: Math.PI / 2, clockwise: true });
  const take = (rect: Rect, mode: "window" | "crossing") => selectInRect(p, level, rect, mode);
  assert.deepEqual(take({ x0: 900, y0: 6900, x1: 1500, y1: 7100 }, "crossing"), ["line-ref"], "a rectangle whose edge is exactly at the line's end touches it");
  assert.deepEqual(take({ x0: 900.001, y0: 6900, x1: 1500, y1: 7100 }, "crossing"), [], "and one a thousandth of a millimetre beyond does not");
  assert.deepEqual(take({ x0: 100, y0: 6900, x1: 900, y1: 7100 }, "window"), ["line-ref"], "a window with the line's ends on its edges takes it");
  assert.deepEqual(take({ x0: 100.5, y0: 6900, x1: 900, y1: 7100 }, "window"), [], "but not when one end is outside");
  assert.deepEqual(take({ x0: 4800, y0: 7800, x1: 5200, y1: 8200 }, "crossing"), [], "a rectangle wholly inside a circle does not touch its outline");
  assert.deepEqual(take({ x0: 5300, y0: 7800, x1: 5700, y1: 8200 }, "crossing"), ["circle-ref"], "one straddling the outline does");
  assert.deepEqual(take({ x0: 4500, y0: 7500, x1: 5500, y1: 8500 }, "window"), ["circle-ref"], "a window round the circle's bounding square takes it");
  assert.deepEqual(take({ x0: 4600, y0: 7600, x1: 5400, y1: 8400 }, "window"), [], "a window smaller than the circle does not");
  assert.deepEqual(take({ x0: -3400, y0: 600, x1: -3200, y1: 800 }, "crossing"), ["arc-ccw"], "the counterclockwise curve runs through 45 degrees from its centre, up and to the right (centre -4000, 0, radius 1000: about -3293, 707)");
  assert.deepEqual(take({ x0: -3400, y0: -800, x1: -3200, y1: -600 }, "crossing"), [], "and not through minus 45 degrees");
  assert.deepEqual(take({ x0: -3400, y0: 3200, x1: -3200, y1: 3400 }, "crossing"), ["arc-cw"], "the clockwise curve with the same end angles takes the long way round: through minus 45 degrees (about -3293, 3293)");
  assert.deepEqual(take({ x0: -3400, y0: 4600, x1: -3200, y1: 4800 }, "crossing"), [], "and not through plus 45 degrees");
});

test("C-07: Select all of a kind takes every object of that kind on the level, the grid lines and the section line on every level, and a roof though no rectangle can", () => {
  const p = demonstration("sel-kind");
  const level = p.levels[0].id, upper = "level-upper";
  p.levels.push({ id: upper, name: "Upper", elevation: 2700, height: 2700 });
  const wall = newWall(p, upper, [0, 0], [3000, 0]);
  p.walls.push(wall);
  assert.equal(idsOfKind(p, "wall", level).length, 5, "the wall on the upper level is not taken from the ground level");
  assert.deepEqual(idsOfKind(p, "wall", upper), [wall.id]);
  assert.equal(idsOfKind(p, "grid", upper).length, 4, "grid lines belong to every level");
  assert.deepEqual(idsOfKind(p, "section", upper), ["section"]);
  assert.deepEqual(labelsOf(p, idsOfKind(p, "roof", level)), ["Main roof"]);
  assert.deepEqual(labelsOf(p, idsOfKind(p, "opening", level)), ["D01", "D02", "W01"]);
  assert.equal(idsOfKind(p, "arc", level).length, 0, "a kind with no objects gives an empty list");
});

test("C-07: shift adds, control toggles, a plain pick replaces; the order is the order the objects joined and nothing is held twice", () => {
  assert.deepEqual(combineSelection(["a", "b"], ["c"], "replace"), ["c"]);
  assert.deepEqual(combineSelection(["a", "b"], ["b", "c", "c"], "add"), ["a", "b", "c"]);
  assert.deepEqual(combineSelection(["a", "b"], ["b", "c"], "toggle"), ["a", "c"], "b was in and goes out, c was out and comes in");
  assert.deepEqual(combineSelection(["a"], [], "toggle"), ["a"], "a marquee that took nothing changes nothing");
  assert.deepEqual(combineSelection(["a", "b"], [], "replace"), [], "but a plain empty pick clears the selection");
  const p = demonstration("sel-group");
  const ids = [p.walls[0].id, p.openings[0].id, p.walls[1].id, "no-such-id"];
  assert.deepEqual(groupByKind(p, ids).map((g) => [g.kind, g.ids.length]), [["wall", 2], ["opening", 1]], "grouped in kind order; an id that is not in the design is dropped");
  assert.equal(describeSelection(p, ids), "2 walls, 1 opening");
  assert.equal(describeSelection(p, []), "");
  assert.deepEqual(rectOf([10, 40], [-5, 20]), { x0: -5, y0: 20, x1: 10, y1: 40 }, "corners in any order");
});

// ---- C-07 and U-10: batch edit and the affected-items preview (batchEdit.ts) --------------------------------------------------------------------------------------------------

import {
  BATCH_FIELDS,
  deleteSelection,
  describeEdit,
  diffDesigns,
  editSelection,
  fieldSummary,
  previewDelete,
  previewDraft,
  previewEdit,
} from "./batchEdit.ts";

const ARROW = String.fromCharCode(0x2192);
/** The preview's list as "label: what" sorted, so the order of the design's lists does not matter. */
const affected = (items: { label: string; effect: string; detail: string }[]) => items.map((i) => `${i.label}: ${i.effect}${i.effect === "changed" ? " " + i.detail : ""}`).sort();

test("U-10: a field shows the value the selected objects share, or 'mixed' when they differ, and counts only the objects of that kind", () => {
  const p = demonstration("batch-summary");
  const walls = p.walls.map((w) => w.id), everything = [...walls, ...p.openings.map((o) => o.id)];
  assert.deepEqual(fieldSummary(p, walls, "wall", "height"), { count: 5, mixed: false, value: 2700 });
  p.walls[1].height = 3000;
  assert.deepEqual(fieldSummary(p, walls, "wall", "height"), { count: 5, mixed: true, value: null });
  assert.deepEqual(fieldSummary(p, [walls[0], walls[2]], "wall", "height"), { count: 2, mixed: false, value: 2700 }, "two walls that agree are not mixed");
  assert.equal(fieldSummary(p, everything, "wall", "height").count, 5, "the openings in the selection are not counted as walls");
  assert.deepEqual(fieldSummary(p, everything, "opening", "width"), { count: 3, mixed: true, value: null });
  assert.deepEqual(fieldSummary(p, [], "wall", "height"), { count: 0, mixed: false, value: null });
  p.slabs[0].material = "Concrete";
  assert.deepEqual(fieldSummary(p, [p.slabs[0].id], "slab", "material"), { count: 1, mixed: false, value: "Concrete" }, "a text field reads the same way");
  assert.ok(Object.entries(BATCH_FIELDS).every(([, fields]) => fields!.every((f) => f.label && f.key)), "every batch field has a key and a label");
});

test("U-10: the preview of a batch edit lists exactly the objects it changes, with what changes, and the design given is not touched", () => {
  const p = demonstration("batch-edit");
  const before = JSON.stringify(p);
  const ids = [p.walls[0].id, p.walls[2].id, p.walls[4].id, p.openings[0].id];
  const preview = previewEdit(p, ids, "wall", "height", 3000);
  assert.equal(preview.refusal, null);
  assert.deepEqual(affected(preview.items), [`Wall 1: changed height 2700 ${ARROW} 3000`, `Wall 3: changed height 2700 ${ARROW} 3000`, `Wall 5: changed height 2700 ${ARROW} 3000`], "the three walls and nothing else: the opening in the selection has no wall height, and the walls left out are not listed");
  assert.deepEqual(preview.items.map((i) => i.id).sort(), [p.walls[0].id, p.walls[2].id, p.walls[4].id].sort(), "by id");
  assert.equal(JSON.stringify(p), before, "making the preview changed nothing in the design");
  assert.equal(JSON.stringify(editSelection(p, ids, "wall", "height", 3000)) === before, false, "the draft is a copy");
  assert.equal(JSON.stringify(p), before);
  const same = previewEdit(p, ids, "wall", "height", 2700);
  assert.deepEqual(same.items, [], "setting the value they already have changes nothing, and the preview says so by listing nothing");
  assert.equal(describeEdit(p, ids, "wall", BATCH_FIELDS.wall![0], 3000), "Set Wall height mm to 3000 on 3 walls");
  assert.equal(describeEdit(p, [p.walls[0].id], "wall", BATCH_FIELDS.wall![0], 3000), "Set Wall height mm to 3000 on 1 wall");
  const text = previewEdit(p, [p.slabs[0].id], "slab", "material", "Timber");
  assert.deepEqual(affected(text.items), [`Ground slab: changed material "Concrete" ${ARROW} "Timber"`]);
});

test("U-10: a batch the design refuses is previewed with the reason in words, and cannot be applied", () => {
  const p = demonstration("batch-refused");
  const preview = previewEdit(p, p.openings.map((o) => o.id), "opening", "width", 0);
  assert.ok(preview.refusal && /width/i.test(preview.refusal) && /was not changed/.test(preview.refusal), "the refusal names the field and says nothing was changed: " + preview.refusal);
  assert.equal(preview.items.length, 3, "the preview still lists the three openings the batch would have changed");
  assert.equal(previewEdit(p, p.openings.map((o) => o.id), "opening", "width", 900).refusal, null, "a width the design accepts is not refused");
});

test("U-10: deleting a selection lists what depends on it: a wall takes the openings and dimensions it hosts, and nothing is listed twice", () => {
  const p = demonstration("batch-delete");
  const wall1 = p.walls[0], wall5 = p.walls[4];
  assert.deepEqual(affected(previewDelete(p, [wall5.id]).items), ["D02: removed", "Wall 5: removed"], "wall 5 hosts the door D02");
  assert.deepEqual(affected(previewDelete(p, [wall1.id]).items), ["Dimension: removed", "W01: removed", "Wall 1: removed"], "wall 1 hosts the window W01 and carries a dimension");
  assert.deepEqual(affected(previewDelete(p, [wall5.id, p.openings[2].id, wall1.id]).items), ["D02: removed", "Dimension: removed", "W01: removed", "Wall 1: removed", "Wall 5: removed"], "the door was selected as well as its wall and is listed once");
  const both = previewDelete(p, [wall5.id, "section"]);
  assert.deepEqual(both.notes, ["The section line stays: a design always has one."]);
  assert.deepEqual(affected(both.items), ["D02: removed", "Wall 5: removed"], "the section line is never removed");
  assert.equal(both.refusal, null);
  const draft = deleteSelection(p, [wall5.id]);
  assert.equal(draft.walls.length, 4);
  assert.equal(draft.openings.length, 2);
  assert.equal(p.walls.length, 5, "the design given is not touched");
  const gone = previewDelete(p, [p.roofs[0].id, p.roomTags[0].id, p.grids[0].id, p.slabs[0].id]);
  assert.deepEqual(affected(gone.items), ["Grid A: removed", "Ground slab: removed", "Main roof: removed", "STUDIO: removed"].sort(), "a roof, a room tag, a grid line and a slab are removed too");
});

test("U-10: the comparison ignores the revision number, and lists an added object as added", () => {
  const p = demonstration("batch-diff");
  const q = structuredClone(p);
  q.walls[0].revision += 5;
  assert.deepEqual(diffDesigns(p, q), []);
  q.lines.push({ id: "line-new", revision: 1, levelId: p.levels[0].id, a: [0, 0], b: [10, 10] });
  assert.deepEqual(diffDesigns(p, q).map((i) => [i.id, i.effect, i.label]), [["line-new", "added", "Reference line"]]);
});

// ---- C-08: move, rotate, scale and copy (transforms.ts) -----------------------------------------------------------------------------------------------------------------------

import {
  checkCopyPlan,
  copySelection,
  describeCopy,
  describeTransform,
  selectionCentre,
  transformSelection,
  type TransformResult,
} from "./transforms.ts";

/** The demonstration design with a reference line, a circle, a curve and a free dimension picked on the ends of the first wall (not attached to it). */
function c08Design(): ArchitectProject {
  const p = demonstration("job-c08"), level = p.levels[0].id;
  p.lines.push({ id: "c08-line", revision: 1, levelId: level, a: [1000, 1000], b: [3000, 1000] });
  p.circles.push({ id: "c08-circle", revision: 1, levelId: level, center: [2000, 4000], radius: 500 });
  p.arcs.push({ id: "c08-arc", revision: 1, levelId: level, center: [7000, 4000], radius: 800, startAngle: 0, endAngle: Math.PI / 2, clockwise: false });
  p.freeDimensions = [{ id: "c08-free", revision: 1, levelId: level, a: [0, 0], b: [9000, 0], offset: 650 }];
  return validateProject(p);
}
const within = (actual: number, expected: number, message: string, tolerance = 1e-5) => assert.ok(Math.abs(actual - expected) <= tolerance, `${message}: ${actual} is not ${expected}`);

test("C-08: a move shifts what is selected by exactly the amount typed, keeps every id, leaves the doors, windows and dimensions a wall hosts with their wall, and does not touch the design given", () => {
  const p = c08Design(), before = structuredClone(p);
  const result = transformSelection(p, [p.walls[0].id, "c08-line", "c08-circle", "c08-arc", p.roomTags[0].id, p.slabs[0].id, "section"], { kind: "move", dx: 500, dy: -250 });
  assert.equal(result.refusal, null);
  assert.deepEqual(p, before, "the design given is not changed");
  const q = validateProject(result.draft);
  assert.deepEqual([q.walls[0].a, q.walls[0].b], [[500, -250], [9500, -250]]);
  assert.deepEqual(q.walls.map((w) => w.id), p.walls.map((w) => w.id), "every wall keeps its id");
  assert.deepEqual(q.walls.slice(1), p.walls.slice(1), "the walls that were not selected are as they were");
  assert.deepEqual([q.lines[0].a, q.lines[0].b], [[1500, 750], [3500, 750]]);
  assert.deepEqual(q.circles[0], { ...p.circles[0], center: [2500, 3750] });
  assert.deepEqual(q.arcs[0], { ...p.arcs[0], center: [7500, 3750] }, "a move does not turn a curve");
  assert.deepEqual(q.roomTags[0].point, [3500, 2750]);
  assert.deepEqual(q.slabs[0].points, p.slabs[0].points.map(([x, y]) => [x + 500, y - 250]));
  assert.deepEqual(q.section, { a: [500, 1550], b: [9500, 1550] });
  assert.deepEqual(q.openings, p.openings, "the window the wall hosts is stored against the wall, so it comes with it untouched");
  assert.deepEqual(q.dimensions, p.dimensions, "and so is the dimension the wall hosts");
  assert.deepEqual(result.notes, ["Free dimension is not attached to Wall 1 and stays where it is.", "The closed rooms on Ground change: 2 before, 0 after."], "what to tell: a free dimension that was picked on the wall's ends is fixed numbers, and moving the top wall alone opens both rooms");
  assert.deepEqual(q.freeDimensions, p.freeDimensions);
});

test("C-08: a grid line moves only across itself, scales its position about the base point, and turns only by a half turn", () => {
  const p = c08Design(), grids = p.grids.map((g) => g.id);
  const at = (r: TransformResult) => r.draft.grids.map((g) => `${g.label}=${g.position}`);
  assert.deepEqual(at(transformSelection(p, grids, { kind: "move", dx: 300, dy: 700 })), ["A=300", "B=9300", "1=700", "2=6700"], "a line across X moves by the X step, a line across Y by the Y step");
  assert.deepEqual(at(transformSelection(p, grids, { kind: "scale", about: [1000, 1000], factor: 2 })), ["A=-1000", "B=17000", "1=-1000", "2=11000"]);
  assert.deepEqual(at(transformSelection(p, grids, { kind: "rotate", about: [4500, 3000], degrees: 180 })), ["A=9000", "B=0", "1=6000", "2=0"], "a half turn about the middle of the plan swaps the sides");
  const quarter = transformSelection(p, grids, { kind: "rotate", about: [0, 0], degrees: 90 });
  assert.deepEqual(at(quarter), ["A=0", "B=9000", "1=0", "2=6000"], "a grid line stays square to the sheet, so a quarter turn leaves it where it is");
  assert.equal(quarter.notes.filter((n) => /stays square to the sheet/.test(n)).length, 4, "and says so for each");
});

test("C-08: a turn about a point is exact for quarter turns and right for any other angle: lengths kept, direction turned by the angle, curves turned with their angles, hosted openings left on their walls", () => {
  const p = c08Design();
  const quarter = transformSelection(p, [p.walls[0].id, p.walls[1].id], { kind: "rotate", about: [0, 0], degrees: 90 }).draft;
  assert.deepEqual([quarter.walls[0].a, quarter.walls[0].b], [[0, 0], [0, 9000]], "9000 along X turned a quarter about the origin is exactly 9000 along Y");
  assert.deepEqual([quarter.walls[1].a, quarter.walls[1].b], [[0, 9000], [-6000, 9000]]);
  assert.deepEqual(quarter.openings, p.openings, "the doors and windows stay on their walls: nothing about them is a position");
  const degrees = 30, about: [number, number] = [1000, 1000];
  const turned = transformSelection(p, [p.walls[4].id, "c08-arc", "c08-line"], { kind: "rotate", about, degrees }).draft;
  const was = p.walls[4], now = turned.walls[4], radians = (degrees * Math.PI) / 180;
  within(distance(now.a, now.b), distance(was.a, was.b), "the wall's length");
  within(Math.atan2(now.b[1] - now.a[1], now.b[0] - now.a[0]) - Math.atan2(was.b[1] - was.a[1], was.b[0] - was.a[0]), radians, "the wall's direction turns by the angle", 1e-8);
  within(now.a[0], 1000 + 5000 * Math.cos(radians) + 1000 * Math.sin(radians), "the wall's start, x");
  within(now.a[1], 1000 + 5000 * Math.sin(radians) - 1000 * Math.cos(radians), "the wall's start, y");
  const arc = turned.arcs[0];
  within(arc.startAngle, p.arcs[0].startAngle + radians, "the curve's start angle turns with it", 1e-12);
  within(arc.endAngle, p.arcs[0].endAngle + radians, "and its end angle", 1e-12);
  assert.equal(arc.radius, 800);
  within(distance(arc.center, about), distance(p.arcs[0].center, about), "the curve's centre stays as far from the point it turns about");
  assert.equal(turned.walls[0].a[0], 0, "a wall that was not selected is where it was");
});

test("C-08: scaling changes where things are, not what they are: positions and curve radii scale, openings keep their size and their place along the wall in proportion, wall thickness stays, and a wall too short for its opening is refused", () => {
  const p = c08Design();
  const draft = transformSelection(p, [p.walls[4].id, "c08-circle", "c08-arc", "c08-line"], { kind: "scale", about: [0, 0], factor: 1.5 }).draft;
  assert.deepEqual([draft.walls[4].a, draft.walls[4].b], [[9000, 0], [9000, 9000]]);
  assert.deepEqual(draft.walls[4].layers, p.walls[4].layers, "wall thickness is not scaled");
  const door = draft.openings.find((o) => o.tag === "D02")!, was = p.openings.find((o) => o.tag === "D02")!;
  assert.deepEqual([door.offset, door.width, door.height, door.sill], [4500, was.width, was.height, was.sill], "the door keeps its place along the wall in proportion (3000 of 6000 becomes 4500 of 9000) and its size");
  assert.deepEqual(draft.circles[0], { ...p.circles[0], center: [3000, 6000], radius: 750 });
  assert.deepEqual(draft.arcs[0], { ...p.arcs[0], center: [10500, 6000], radius: 1200 });
  assert.deepEqual([draft.lines[0].a, draft.lines[0].b], [[1500, 1500], [4500, 1500]]);
  assert.doesNotThrow(() => validateProject(draft));
  const tooShort = previewDraft(p, transformSelection(p, [p.walls[0].id], { kind: "scale", about: [0, 0], factor: 0.2 }).draft);
  assert.equal(tooShort.refusal, "Opening must fit within its host wall.", "a 9000 mm wall scaled to 1800 mm cannot hold a 2400 mm window");
});

test("C-08: a door, a window or a hosted dimension selected without its wall stays where it is and is named, and a selection of nothing else is refused in words", () => {
  const p = c08Design(), door = p.openings.find((o) => o.tag === "D01")!, dimension = p.dimensions[0];
  const alone = transformSelection(p, [door.id], { kind: "move", dx: 100, dy: 0 });
  assert.match(alone.refusal ?? "", /^Nothing selected can be changed on its own\./);
  assert.ok(alone.notes.some((n) => /^D01 moves with its wall, Wall 3, which is not selected, so it stays where it is\.$/.test(n)), alone.notes.join(" | "));
  const mixed = transformSelection(p, [door.id, dimension.id, p.walls[4].id], { kind: "move", dx: 100, dy: 0 });
  assert.equal(mixed.refusal, null);
  assert.equal(mixed.draft.walls[4].a[0], 6100);
  assert.deepEqual(mixed.draft.openings, p.openings);
  assert.equal(mixed.notes.length, 3, "the door and the dimension are each named, and the rooms that change: " + mixed.notes.join(" | "));
  assert.deepEqual(mixed.notes.filter((n) => /moves with its wall/.test(n)).map((n) => n.split(" moves")[0]).sort(), ["D01", "Dimension"]);
  const withItsWall = transformSelection(p, [door.id, p.walls[2].id], { kind: "move", dx: 100, dy: 0 });
  assert.ok(!withItsWall.notes.some((n) => /D01/.test(n)), "a door selected with its wall needs no note: it comes with the wall: " + withItsWall.notes.join(" | "));
  assert.deepEqual(withItsWall.draft.walls[2].a, [9100, 6000]);
});

test("C-08: a request that is not a request is refused in words: nothing typed, a factor of 0 or less, a turn or a move of nothing, nothing selected, a step of nothing, too many copies", () => {
  const p = c08Design(), one = [p.walls[0].id];
  const move = (dx: number, dy: number) => transformSelection(p, one, { kind: "move", dx, dy }).refusal ?? "";
  assert.match(move(0, 0), /changes nothing/);
  assert.match(move(Number.NaN, 1), /two numbers/);
  assert.match(move(2e6, 0), /1,000,000/);
  assert.match(transformSelection(p, one, { kind: "scale", about: [0, 0], factor: 0 }).refusal ?? "", /greater than 0/);
  assert.match(transformSelection(p, one, { kind: "scale", about: [0, 0], factor: -2 }).refusal ?? "", /greater than 0/);
  assert.match(transformSelection(p, one, { kind: "scale", about: [0, 0], factor: 1 }).refusal ?? "", /changes nothing/);
  assert.match(transformSelection(p, one, { kind: "scale", about: [0, 0], factor: 5000 }).refusal ?? "", /at most 1000/);
  assert.match(transformSelection(p, one, { kind: "rotate", about: [0, 0], degrees: 360 }).refusal ?? "", /changes nothing/);
  assert.match(transformSelection(p, one, { kind: "rotate", about: [0, 0], degrees: Number.NaN }).refusal ?? "", /angle in degrees/);
  assert.match(transformSelection(p, [], { kind: "move", dx: 5, dy: 0 }).refusal ?? "", /Select something first/);
  assert.match(transformSelection(p, ["no-such-id"], { kind: "move", dx: 5, dy: 0 }).refusal ?? "", /Select something first/);
  const plan = (over: Record<string, unknown>) => checkCopyPlan({ kind: "line", dx: 10, dy: 0, copies: 1, ...over } as never) ?? "";
  assert.match(plan({ dx: 0, dy: 0 }), /on top of the original/);
  assert.match(plan({ copies: 101 }), /1 to 100/);
  assert.match(plan({ copies: 1.5 }), /whole number/);
  assert.match(plan({ copies: 0 }), /whole number/);
  const grid = (columns: number, rows: number, dx = 10, dy = 10) => checkCopyPlan({ kind: "grid", dx, dy, columns, rows }) ?? "";
  assert.match(grid(1, 1), /no copies/);
  assert.match(grid(11, 10), /most at a time/);
  assert.match(grid(3, 1, 0, 10), /on top of each other/);
  assert.match(grid(1, 3, 10, 0), /on top of each other/);
  assert.equal(grid(3, 2), "");
  assert.match(checkCopyPlan({ kind: "around", about: [0, 0], copies: 3, degrees: 360 }) ?? "", /on top of the original/);
  assert.equal(copySelection(p, one, { kind: "line", dx: 0, dy: 0, copies: 1 }).refusal, plan({ dx: 0, dy: 0 }), "a copy refuses with the same words");
});

test("C-08: a copy is new objects: new ids, the next free name and tag, the doors, windows and dimensions of a copied wall come with it, new layer ids, no existing or demolished status, and the original is untouched", () => {
  const p = c08Design();
  p.walls[0].lifecycle = { status: "existing", reference: "Survey 1" };
  const before = structuredClone(p), result = copySelection(p, [p.walls[0].id], { kind: "line", dx: 0, dy: 7000, copies: 1 });
  assert.equal(result.refusal, null);
  assert.deepEqual(p, before, "the design given is not changed");
  const q = validateProject(result.draft), copy = q.walls[5];
  assert.deepEqual([q.walls.length, q.openings.length, q.dimensions.length], [6, 4, 5], "one wall, its window and its dimension are added");
  assert.deepEqual(result.created, [copy.id], "the copy that corresponds to the wall selected");
  assert.ok(!p.walls.some((w) => w.id === copy.id), "a new id");
  assert.equal(copy.name, "Wall 6", "the next free name");
  assert.deepEqual([copy.a, copy.b], [[0, 7000], [9000, 7000]]);
  assert.equal(copy.revision, 1);
  assert.equal(copy.lifecycle, undefined, "a copy is new work, not another existing wall");
  assert.match(result.notes.join(" "), /Copies start as new work/);
  assert.deepEqual(copy.layers.map((l) => [l.name, l.thickness]), p.walls[0].layers.map((l) => [l.name, l.thickness]), "the same build-up");
  assert.ok(copy.layers.every((l, i) => l.id !== p.walls[0].layers[i].id), "with new layer ids");
  const window = q.openings.find((o) => o.wallId === copy.id)!;
  assert.deepEqual([window.tag, window.offset, window.width], ["W02", 3000, 2400], "the window comes with the wall, with the next free tag");
  assert.ok(!p.openings.some((o) => o.id === window.id));
  assert.equal(q.dimensions.filter((d) => d.wallId === copy.id).length, 1, "and so does the dimension the wall hosts");
  assert.deepEqual(q.walls.slice(0, 5), p.walls, "the originals are as they were");
  assert.deepEqual(q.openings.slice(0, 3), p.openings);
  assert.deepEqual(previewDraft(p, result.draft).items.map((i) => i.effect + ":" + i.kind).sort(), ["added:dimension", "added:opening", "added:wall"]);
});

test("C-08: a row of copies, a rectangular array and copies round a point place every copy exactly and number the names and tags on", () => {
  const p = c08Design();
  const row = copySelection(p, [p.walls[0].id], { kind: "line", dx: 0, dy: 7000, copies: 3 });
  const q = validateProject(row.draft);
  assert.deepEqual(q.walls.slice(5).map((w) => [w.name, w.a[1]]), [["Wall 6", 7000], ["Wall 7", 14000], ["Wall 8", 21000]]);
  assert.deepEqual(q.openings.slice(3).map((o) => o.tag), ["W02", "W03", "W04"]);
  assert.equal(row.created.length, 3);
  assert.equal(new Set([...q.walls, ...q.openings, ...q.dimensions].map((e) => e.id)).size, q.walls.length + q.openings.length + q.dimensions.length, "every id is different");
  const grid = copySelection(p, ["c08-circle"], { kind: "grid", dx: 1000, dy: 2000, columns: 3, rows: 2 });
  assert.deepEqual(grid.draft.circles.slice(1).map((c) => c.center), [[3000, 4000], [4000, 4000], [2000, 6000], [3000, 6000], [4000, 6000]], "the original is the first corner; the five others follow, across and then down");
  assert.deepEqual(grid.draft.circles.slice(1).map((c) => c.radius), [500, 500, 500, 500, 500]);
  const around = copySelection(p, ["c08-line", "c08-arc"], { kind: "around", about: [0, 0], copies: 3, degrees: 90 });
  assert.deepEqual(around.draft.lines.slice(1).map((l) => [l.a, l.b]), [[[-1000, 1000], [-1000, 3000]], [[-1000, -1000], [-3000, -1000]], [[1000, -1000], [1000, -3000]]], "each copy is the line turned a quarter more");
  const curves = around.draft.arcs.slice(1);
  assert.deepEqual(curves.map((a) => a.center), [[-4000, 7000], [-7000, -4000], [4000, -7000]], "a curve's centre turns about the point");
  curves.forEach((a, i) => within(a.startAngle, (Math.PI / 2) * (i + 1), "and its start angle turns with it", 1e-12));
  curves.forEach((a, i) => within(a.endAngle, Math.PI / 2 + (Math.PI / 2) * (i + 1), "and its end angle", 1e-12));
});

test("C-08: grid lines are copied across or by a half turn only and take the next free label, a section line is not copied, and a window or a hosted dimension selected without its wall is not copied", () => {
  const p = c08Design();
  const across = copySelection(p, [p.grids[0].id, p.grids[2].id], { kind: "line", dx: 1500, dy: 800, copies: 1 });
  assert.deepEqual(across.draft.grids.slice(4).map((g) => [g.label, g.axis, g.position]), [["C", "x", 1500], ["3", "y", 800]], "the copy of A is C (B is taken) and the copy of 1 is 3 (2 is taken); each moves across itself only");
  assert.equal(across.refusal, null);
  const turned = copySelection(p, [p.grids[0].id], { kind: "around", about: [0, 0], copies: 1, degrees: 90 });
  assert.match(turned.refusal ?? "", /^Nothing selected could be copied: .*stays square to the sheet/, "a grid line is not copied by a quarter turn");
  const section = copySelection(p, [p.walls[4].id, "section"], { kind: "line", dx: 0, dy: 100, copies: 1 });
  assert.deepEqual(section.notes, ["The section line was not copied: a design has one."]);
  assert.equal(validateProject(section.draft).walls.length, 6);
  const door = p.openings.find((o) => o.tag === "D01")!, dimension = p.dimensions[0];
  const hosted = copySelection(p, [door.id, dimension.id, p.walls[4].id], { kind: "line", dx: 0, dy: 100, copies: 1 });
  assert.equal(hosted.draft.walls.length, 6, "only the wall that was selected is copied");
  assert.equal(hosted.draft.openings.length, 4, "with the door it hosts (D02), not the door that was selected without its wall");
  assert.equal(hosted.draft.dimensions.length, 4, "and without the dimension that was selected without its wall");
  assert.equal(hosted.notes.length, 2, hosted.notes.join(" | "));
  assert.match(hosted.notes.join(" "), /D01 is copied with its wall, Wall 3, which is not selected, so it was not copied\./);
});

test("C-08: a dimension that follows an element is moved only with it, and a copy of one follows the copy of the element when both are copied and otherwise keeps fixed points", () => {
  const p = c08Design();
  type Followed = { id: string; a: [number, number]; b: [number, number]; aRef?: unknown; bRef?: unknown };
  const free = p.freeDimensions![0] as unknown as Followed;
  free.aRef = { id: p.walls[0].id, end: "a" };
  free.bRef = { id: p.walls[0].id, end: "b" };
  const alone = transformSelection(p, [free.id], { kind: "move", dx: 100, dy: 0 });
  assert.match(alone.refusal ?? "", /^Nothing selected can be changed on its own\./);
  assert.match(alone.notes[0], /^Free dimension follows Wall 1, which is not selected, so it stays where it is\./);
  const together = transformSelection(p, [free.id, p.walls[0].id], { kind: "move", dx: 100, dy: 0 });
  assert.equal(together.refusal, null);
  assert.deepEqual([together.draft.freeDimensions![0].a, together.draft.freeDimensions![0].b], [[100, 0], [9100, 0]], "moved with its wall, so it stays on the wall's ends");
  assert.ok(!together.notes.some((n) => /not attached/.test(n)), "an attached dimension is not 'loose': " + together.notes.join(" | "));
  const both = copySelection(p, [free.id, p.walls[0].id], { kind: "line", dx: 0, dy: 7000, copies: 1 });
  const copied = both.draft.freeDimensions![1] as unknown as Followed;
  assert.deepEqual(copied.aRef, { id: both.draft.walls[5].id, end: "a" }, "the copy follows the copy of the wall");
  assert.deepEqual([copied.a, copied.b], [[0, 7000], [9000, 7000]]);
  assert.deepEqual(both.draft.freeDimensions![0], p.freeDimensions![0], "the original still follows the original wall");
  const only = copySelection(p, [free.id], { kind: "line", dx: 0, dy: 7000, copies: 1 });
  const kept = only.draft.freeDimensions![1] as unknown as Followed;
  assert.ok(!("aRef" in kept) && !("bRef" in kept), "copied without its wall, it has no references");
  assert.deepEqual([kept.a, kept.b], [[0, 7000], [9000, 7000]]);
  assert.match(only.notes.join(" "), /copied as fixed points, because the element it follows was not copied/);
});

test("C-08: the centre of a selection is the centre of the box round it, the words of a preview say what is done, and moving and moving back (or turning and turning back) returns the design to what it was", () => {
  const p = c08Design();
  assert.deepEqual(selectionCentre(p, [p.walls[0].id]), [4500, 0]);
  assert.deepEqual(selectionCentre(p, [p.walls[0].id, p.walls[2].id]), [4500, 3000]);
  assert.deepEqual(selectionCentre(p, ["c08-circle"]), [2000, 4000], "a circle counts by its radius");
  assert.equal(selectionCentre(p, [p.grids[0].id]), null, "a grid line has no position of its own to turn about");
  assert.equal(describeTransform("3 walls", { kind: "move", dx: 500, dy: -250 }), "Move 3 walls by 500, -250 mm");
  assert.equal(describeTransform("a wall", { kind: "rotate", about: [0, 0], degrees: 37.5 }), "Rotate a wall by 37.5 degrees about 0, 0");
  assert.equal(describeTransform("2 lines", { kind: "scale", about: [10, 20], factor: 1.5 }), "Scale 2 lines by 1.5 about 10, 20");
  assert.equal(describeCopy("a wall", { kind: "line", dx: 0, dy: 7000, copies: 1 }), "Copy a wall 1 time, 0, 7000 mm apart");
  assert.equal(describeCopy("a wall", { kind: "grid", dx: 1000, dy: 2000, columns: 3, rows: 2 }), "Copy a wall into 3 columns by 2 rows, 1000 by 2000 mm apart");
  assert.equal(describeCopy("a wall", { kind: "around", about: [0, 0], copies: 3, degrees: 90 }), "Copy a wall 3 times round 0, 0, 90 degrees apart");
  const ids = [p.walls[1].id, "c08-line", "c08-circle", "c08-arc", p.slabs[0].id];
  const there = transformSelection(p, ids, { kind: "move", dx: 123.456, dy: -78.9 }).draft;
  const back = transformSelection(there, ids, { kind: "move", dx: -123.456, dy: 78.9 }).draft;
  assert.deepEqual(back, p, "a move and its opposite give back the design, ids and all");
  const spun = transformSelection(p, ids, { kind: "rotate", about: [1234, 567], degrees: 37 }).draft;
  const unspun = transformSelection(spun, ids, { kind: "rotate", about: [1234, 567], degrees: -37 }).draft;
  assert.deepEqual(unspun.walls.map((w) => w.id), p.walls.map((w) => w.id));
  p.walls.forEach((w, i) => { within(unspun.walls[i].a[0], w.a[0], "a wall start x after a turn and its opposite"); within(unspun.walls[i].b[1], w.b[1], "a wall end y after a turn and its opposite"); });
  within(unspun.arcs[0].center[0], p.arcs[0].center[0], "a curve's centre after a turn and its opposite");
  within(unspun.arcs[0].startAngle, p.arcs[0].startAngle, "and its start angle", 1e-12);
});

test("C-08: the takeoff rows keep their ids when the design is moved, turned or scaled, a move keeps every quantity, a scale changes the quantity by the scale, and a copy adds rows of its own", () => {
  const p = c08Design();
  const rowsOf = (design: ArchitectProject) => designQuantities(design).rows.map((row) => [row.id, Math.round(row.areaM2 * 1e6) / 1e6, row.materialVolumeM3 === null ? null : Math.round(row.materialVolumeM3 * 1e6) / 1e6]);
  const base = rowsOf(p), everything = [...p.walls.map((w) => w.id), p.slabs[0].id, p.roofs[0].id];
  const notWallRow = (r: (string | number | null)[]) => !String(r[0]).includes("/") || String(r[0]).endsWith("/fascia") || String(r[0]).endsWith("/gutter"); // a wall layer's row is keyed wallId/layerId; the slab, the roof and its trims are not
  const material = p.walls.reduce((n, w) => n + w.layers.filter((l) => l.kind !== "void").length, 0);
  assert.ok(base.length >= material + p.slabs.length + p.roofs.length, "the demonstration has a row for every wall layer that holds material, the slab and the roof: " + base.length);
  assert.deepEqual(rowsOf(transformSelection(p, everything, { kind: "move", dx: 1234.5, dy: -678.9 }).draft), base, "moving everything (the roof too: the roof trims the wall tops) keeps every row, id and quantity");
  const turned = rowsOf(transformSelection(p, everything, { kind: "rotate", about: [4500, 3000], degrees: 90 }).draft);
  assert.deepEqual(turned.map((r) => r[0]), base.map((r) => r[0]), "a turn keeps every row's id, so a price or a takeoff line bound to it stays bound");
  assert.deepEqual(turned.filter(notWallRow), base.filter(notWallRow), "and the slab and roof quantities are the same (the wall quantities are not quite: where two walls meet, the overlap goes to the wall that comes first in plan order, which a turn can change; that is how the design already counts)");
  const scaled = rowsOf(transformSelection(p, [p.slabs[0].id], { kind: "scale", about: [0, 0], factor: 2 }).draft);
  assert.deepEqual(scaled.map((r) => r[0]), base.map((r) => r[0]), "scaling keeps the ids");
  const slabBefore = base.find((r) => r[0] === p.slabs[0].id)!, slabAfter = scaled.find((r) => r[0] === p.slabs[0].id)!;
  within(slabAfter[1] as number, (slabBefore[1] as number) * 4, "and a slab scaled by 2 has four times the area", 1e-5);
  const copied = copySelection(p, [p.walls[0].id], { kind: "line", dx: 0, dy: 7000, copies: 1 }).draft;
  const afterCopy = rowsOf(copied);
  assert.ok(base.every((row) => JSON.stringify(afterCopy.find((r) => r[0] === row[0])) === JSON.stringify(row)), "the original rows are untouched by a copy");
  assert.equal(afterCopy.length, base.length + p.walls[0].layers.filter((l) => l.kind !== "void").length, "and the copy adds a row for each of its layers that holds material");
  assert.ok(afterCopy.filter((r) => !base.some((b) => b[0] === r[0])).length === afterCopy.length - base.length, "each with an id of its own");
});

test("the inspector shows a worked-out length to a thousandth of a millimetre: 4676.225999999999 reads 4676.226, whole lengths stay whole, and a turned wall of 6000 reads 6000", () => {
  assert.equal(shownMm(4676.225999999999), 4676.226);
  assert.equal(shownMm(9000), 9000);
  assert.equal(shownMm(0.0004), 0);
  assert.equal(shownMm(-12.3456), -12.346);
  const p = c08Design(), turned = transformSelection(p, [p.walls[4].id], { kind: "rotate", about: [1000, 1000], degrees: 30 }).draft.walls[4];
  assert.equal(shownMm(distance(turned.a, turned.b)), 6000, "the arithmetic of a 30 degree turn leaves noise beyond the sixth decimal; the screen must not show it");
});

test("C-08: the preview says where each end of a moved object was and where it will be, and the notes say when the closed rooms change and stay quiet when they do not", () => {
  const p = c08Design();
  const preview = previewDraft(p, transformSelection(p, [p.walls[4].id, "c08-circle", p.roomTags[1].id], { kind: "move", dx: 500, dy: 250 }).draft);
  const detail = (label: string) => preview.items.find((i) => i.label === label)?.detail;
  assert.equal(detail("Wall 5"), "a 6000, 0 → 6500, 250, b 6000, 6000 → 6500, 6250");
  assert.equal(detail("Reference circle"), "center 2000, 4000 → 2500, 4250");
  assert.equal(detail("WORKSHOP"), "point 7500, 3000 → 8000, 3250");
  const notes = (ids: string[], t: Parameters<typeof transformSelection>[2]) => transformSelection(p, ids, t).notes.filter((n) => /closed rooms/.test(n));
  assert.deepEqual(notes([p.walls[1].id], { kind: "move", dx: 500, dy: 0 }), ["The closed rooms on Ground change: 2 before, 1 after."], "moving the east wall alone opens the WORKSHOP");
  assert.deepEqual(notes([p.walls[4].id], { kind: "move", dx: 500, dy: 0 }), ["The areas of the closed rooms on Ground change."], "moving the inner wall keeps both rooms closed but changes their areas");
  assert.deepEqual(notes(p.walls.map((w) => w.id), { kind: "move", dx: 500, dy: 250 }), [], "moving every wall together changes no room");
  assert.deepEqual(notes(p.walls.map((w) => w.id), { kind: "rotate", about: [4500, 3000], degrees: 30 }), [], "nor does turning them all");
  assert.deepEqual(notes(p.walls.map((w) => w.id), { kind: "scale", about: [0, 0], factor: 1.5 }), ["The areas of the closed rooms on Ground change."], "scaling them all changes the areas");
  assert.deepEqual(notes(["c08-line"], { kind: "move", dx: 10, dy: 10 }), [], "moving a line touches no room");
  const turned = transformSelection(p, p.walls.map((w) => w.id), { kind: "rotate", about: [4500, 3000], degrees: 30 }).notes;
  assert.ok(turned.includes("3 doors and windows hosted by the walls turn with them."), turned.join(" | "));
  const one = transformSelection(p, [p.walls[4].id], { kind: "rotate", about: [4500, 3000], degrees: 30 }).notes;
  assert.ok(one.includes("1 door or window hosted by the walls turns with them."), one.join(" | "));
  const scaledOne = transformSelection(p, [p.walls[4].id], { kind: "scale", about: [0, 0], factor: 1.2 }).notes;
  assert.ok(scaledOne.includes("1 door or window hosted by the walls keeps its size and its place along the wall in proportion."), scaledOne.join(" | "));
});
