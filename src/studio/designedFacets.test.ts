import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyProject, validateProject, type ArchitectProject, type Point } from "./architect/model.ts";
import { buildDesignedScene } from "./architect/designedScene.ts";
import { designedFacetsFor, designedPartFacets, registerDesignedFacets } from "./designedFacets.ts";
import { collectVisibilityFacets, normaliseModelVisibility, visibilityFacet, visibleObjectIds, type VisibilityFacet, type VisibilityObject } from "./modelVisibility.ts";
import { parseStoredModelViewRecord, publishModelView, recordModelView, invalidateModelViews, readStoredModelView } from "./modelViewSnapshot.ts";
import type { SourceBuilding } from "./sourceBuilding.ts";

/** R-04: the saved view of an authored design shown in Model carries the design's own layer and alteration-phase filters, not only the object kinds. */

const square = (x: number, y: number, s = 2000): Point[] => [[x, y], [x + s, y], [x + s, y + s], [x, y + s]];
const layer = (id: string, name: string, hatch: "brick" | "timber" | "concrete") => ({ id, name, thickness: 200, kind: "solid" as const, hatch, densityKgM3: null, rateM2: null, supplierReference: "", rateRevision: "", wastePercent: 0 });
const life = (status: "existing" | "new" | "demolished" | "repaired") => ({ status, reference: `synthetic ${status}` });

/** Four walls (existing brick, new timber, demolished brick, untagged concrete), a door and a window, a new slab and a new roof. */
function design(revision = 1): ArchitectProject {
  const p = emptyProject("r04-designed-facets"), l = p.levels[0].id;
  const wall = (id: string, a: Point, b: Point, lifecycle: ReturnType<typeof life> | undefined, layers: ReturnType<typeof layer>[]) =>
    ({ id, revision: 1, ...(lifecycle ? { lifecycle } : {}), levelId: l, name: id, a, b, height: 2700, layers });
  p.walls = [
    wall("wall-a", [0, 0], [3000, 0], life("existing"), [layer("la", "Brickwork", "brick")]),
    wall("wall-b", [0, 3000], [3000, 3000], life("new"), [layer("lb1", "Timber cladding", "timber"), layer("lb2", "Brickwork", "brick")]),
    wall("wall-c", [6000, 0], [6000, 3000], life("demolished"), [layer("lc", "Brickwork", "brick")]),
    wall("wall-d", [9000, 0], [9000, 3000], undefined, [layer("ld", "Concrete panel", "concrete")]),
  ];
  p.openings = [
    { id: "door-1", revision: 1, lifecycle: life("existing"), wallId: "wall-a", tag: "D1", kind: "door", offset: 1500, width: 900, height: 2100, sill: 0, hinge: "left", swing: "in" },
    { id: "window-1", revision: 1, lifecycle: life("new"), wallId: "wall-b", tag: "W1", kind: "window", offset: 1500, width: 1000, height: 1000, sill: 900, hinge: "left", swing: "in" },
  ];
  p.slabs = [{ id: "slab-1", revision: 1, lifecycle: life("new"), levelId: l, name: "New slab", points: square(0, 6000), thickness: 150, offset: 0, material: "Concrete" }];
  p.roofs = [{ id: "roof-1", revision: 1, lifecycle: life("new"), levelId: l, name: "Roof", points: square(5000, 6000), offset: 2700, eaves: 0, fasciaHeight: 0, fasciaThickness: 20, gutterEnabled: false, gutterWidth: 125, gutterDepth: 90, gutterThickness: 1.2,
    edges: [{ pitch: 15, gable: false }, { pitch: 0, gable: true }, { pitch: 0, gable: true }, { pitch: 0, gable: true }] }];
  p.revision = revision;
  return validateProject(JSON.parse(JSON.stringify(p)));
}

const keys = (facets: readonly VisibilityFacet[]) => facets.map((f) => f.key).sort();
/** What Model's viewer lists for a part: its kind from the part's category, then whatever the design registered for it (the same merge SourceBuildingViewer does). */
function viewerObjects(scene: SourceBuilding): VisibilityObject[] {
  return scene.objects.map((part) => ({ id: part.id, facets: [visibilityFacet("kind", part.category, part.category)!, ...designedFacetsFor(scene.source.sha256, part.id)] }));
}

test("a designed scene registers the layers and alteration phases of the object each part belongs to", () => {
  const scene = buildDesignedScene(design());
  const byPart = Object.fromEntries(scene.objects.map((part) => [part.id, keys(designedFacetsFor(scene.source.sha256, part.id))]));
  const wallA = scene.objects.find((p) => p.category === "wall" && p.label.startsWith("wall-a"))!, wallB = scene.objects.filter((p) => p.category === "wall" && p.label.startsWith("wall-b"));
  assert.deepEqual(byPart[wallA.id], ["layer:Brickwork", "phase:before", "phase:proposed"], "existing brick wall: its layer, in both phases");
  assert.ok(wallB.length >= 1 && wallB.every((p) => JSON.stringify(byPart[p.id]) === JSON.stringify(["layer:Brickwork", "layer:Timber cladding", "phase:proposed"])), "a new wall of two layers: both layers, proposed only, on every part it is drawn in");
  assert.deepEqual(byPart["wall-wall-c-brick"], ["layer:Brickwork", "phase:before"], "demolished wall: before only");
  assert.deepEqual(byPart["wall-wall-d-concrete"], ["layer:Concrete panel", "phase:unassigned"], "untagged wall: Unassigned");
  assert.deepEqual(byPart["door-1"], ["phase:before", "phase:proposed"]);
  assert.deepEqual(byPart["door-1-frame"], ["phase:before", "phase:proposed"], "a frame follows its door");
  assert.deepEqual(byPart["window-1"], ["phase:proposed"]);
  assert.deepEqual(byPart["window-1-frame"], ["phase:proposed"]);
  assert.deepEqual(byPart["slab-slab-1"], ["phase:proposed"]);
  assert.deepEqual(byPart["roof-roof-1"], ["phase:proposed"]);
});

test("the Model viewer's filters over a designed scene select the object sets the design implies", () => {
  const scene = buildDesignedScene(design()), objects = viewerObjects(scene);
  const ids = (hidden: string[]) => [...visibleObjectIds(objects, normaliseModelVisibility({ hidden }))].sort();
  const all = scene.objects.map((p) => p.id).sort();
  assert.deepEqual(ids([]), all);
  const proposedHidden = ids(["phase:proposed"]);
  assert.ok(!proposedHidden.includes("window-1") && !proposedHidden.includes("slab-slab-1") && !proposedHidden.includes("roof-roof-1"), "new objects go with the Proposed phase");
  assert.ok(proposedHidden.includes("door-1") && proposedHidden.includes("wall-wall-c-brick") && proposedHidden.includes("wall-wall-d-concrete"), "existing, demolished and untagged objects stay");
  assert.deepEqual(ids(["phase:before"]).filter((id) => !all.includes(id)), []);
  assert.ok(!ids(["phase:before"]).includes("wall-wall-c-brick"), "hiding Before removes the demolished wall");
  assert.ok(ids(["phase:before"]).includes("door-1"), "an existing door is also Proposed, so it stays");
  assert.ok(!ids(["layer:Brickwork"]).some((id) => /^wall-wall-[abc]-brick$/.test(id)), "a layer filter hides every wall that has the layer");
  assert.ok(ids(["layer:Brickwork"]).includes("door-1"), "an opening has no layer");
  assert.deepEqual(ids(["phase:before", "phase:proposed", "phase:unassigned"]), [], "all three phases hide everything");
  assert.deepEqual(ids(["kind:slab", "phase:unassigned"]).filter((id) => id === "slab-slab-1" || id === "wall-wall-d-concrete"), []);
});

test("the viewer lists the design's layer and phase facets next to the part kinds", () => {
  const scene = buildDesignedScene(design());
  const facets = collectVisibilityFacets(viewerObjects(scene));
  assert.deepEqual(facets.filter((f) => f.group === "layer").map((f) => f.key), ["layer:Brickwork", "layer:Concrete panel", "layer:Timber cladding"]);
  assert.deepEqual(facets.filter((f) => f.group === "phase").map((f) => f.key), ["phase:before", "phase:proposed", "phase:unassigned"]);
  assert.deepEqual(facets.filter((f) => f.group === "kind").map((f) => f.key), ["kind:door", "kind:roof", "kind:slab", "kind:wall", "kind:window"]);
});

test("facets belong to one scene digest: another scene and an unknown part have none", () => {
  const scene = buildDesignedScene(design(3));
  assert.ok(designedFacetsFor(scene.source.sha256, "slab-slab-1").length > 0);
  assert.deepEqual(designedFacetsFor("0".repeat(64), "slab-slab-1"), []);
  assert.deepEqual(designedFacetsFor(scene.source.sha256, "no-such-part"), []);
  assert.deepEqual(designedFacetsFor(null, "slab-slab-1"), []);
  assert.deepEqual(designedFacetsFor(undefined, "slab-slab-1"), []);
  const later = buildDesignedScene(design(4));
  assert.notEqual(later.source.sha256, scene.source.sha256);
  assert.ok(designedFacetsFor(later.source.sha256, "slab-slab-1").length > 0, "a later revision registers its own");
  assert.ok(designedFacetsFor(scene.source.sha256, "slab-slab-1").length > 0, "and the earlier one is still known while it is recent");
});

test("the registry stays small: only the most recent scenes are kept", () => {
  const first = buildDesignedScene(design(100));
  for (let revision = 101; revision < 130; revision++) buildDesignedScene(design(revision));
  assert.deepEqual(designedFacetsFor(first.source.sha256, "slab-slab-1"), [], "an old digest is forgotten rather than kept for ever");
  const last = buildDesignedScene(design(130));
  assert.ok(designedFacetsFor(last.source.sha256, "slab-slab-1").length > 0);
});

test("designedPartFacets reads only objects the design really has", () => {
  const p = design();
  const facets = designedPartFacets(p, new Map([["part-a", { id: "wall-a", kind: "wall" as const }], ["part-ghost", { id: "wall-missing", kind: "wall" as const }], ["part-slab", { id: "slab-1", kind: "slab" as const }]]));
  assert.deepEqual([...facets.keys()].sort(), ["part-a", "part-slab"]);
  registerDesignedFacets("f".repeat(64), facets);
  assert.deepEqual(keys(designedFacetsFor("f".repeat(64), "part-slab")), ["phase:proposed"]);
});

test("a view recorded with a phase and a layer hidden is stored and read back with exactly those filters", () => {
  const scene = buildDesignedScene(design(7)), store = new Map<string, string>();
  const hidden = ["layer:Brickwork", "phase:proposed"];
  const published = publishModelView({
    projectId: "r04-designed-facets", documentId: "designed", sourceSha256: scene.source.sha256, sceneId: "designed", sceneSha256: "a".repeat(64),
    view: { wireframe: false, roof: true, cutaway: false, explode: false, plan: false, level: "ground" }, visibility: normaliseModelVisibility({ hidden }),
    selection: null, camera: { projection: "perspective", position: [10, 8, 10], target: [0, 1, 0], up: [0, 1, 0], zoom: 1, near: 0.05, far: 500, projectionMatrix: Array.from({ length: 16 }, (_, i) => (i % 5 === 0 ? 1 : 0)) },
  });
  assert.deepEqual([...published.visibility!.hidden], hidden);
  const g = globalThis as unknown as { localStorage?: Storage };
  const before = g.localStorage;
  g.localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k), key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size; }, clear: () => store.clear() } as Storage;
  try {
    const recorded = recordModelView("r04-designed-facets", "designed", scene.source.sha256, "");
    assert.deepEqual([...recorded.visibility!.hidden], hidden);
    const raw = [...store.values()][0]!;
    const back = parseStoredModelViewRecord(raw, "r04-designed-facets", "designed", scene.source.sha256);
    assert.deepEqual([...back!.visibility!.hidden], hidden);
    assert.deepEqual([...readStoredModelView(g.localStorage as Storage, "r04-designed-facets", "designed", scene.source.sha256)!.visibility!.hidden], hidden);
    // restored onto the same scene the filters select the same object set as before they were saved
    const objects = viewerObjects(scene);
    assert.deepEqual([...visibleObjectIds(objects, back!.visibility!)].sort(), [...visibleObjectIds(objects, normaliseModelVisibility({ hidden }))].sort());
  } finally { if (before === undefined) delete g.localStorage; else g.localStorage = before; invalidateModelViews(null, null, null); }
});

test("SourceBuildingViewer asks the registry for each part and says what the filters keep", () => {
  const source = readFileSync(new URL("./SourceBuildingViewer.tsx", import.meta.url), "utf8");
  assert.match(source, /from "\.\/designedFacets(\.ts)?"/);
  assert.match(source, /designedFacetsFor\(model\??\.source\.sha256, part\.id\)/);
  assert.match(source, /data-testid="designed-filters-note"/);
  const scene = readFileSync(new URL("./architect/designedScene.ts", import.meta.url), "utf8");
  assert.match(scene, /registerDesignedFacets\(/);
});
