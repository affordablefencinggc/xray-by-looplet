import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  MAX_ARCHITECT_LEVELS,
  countElementsOnLevel,
  deleteLevel,
  emptyProject,
  formatColumnMaterial,
  newWall,
  resolveColumnMaterialOnEdit,
  revise,
  slabCopyName,
  sortLevelsByElevation,
  uuid,
  validateProject,
  type ArchitectProject,
} from "./model.ts";
import { saveArchitect, loadArchitect } from "./persistence.ts";
import { saveArchitectHistory } from "./history.ts";
import { ENTITY_KINDS, KIND_NAMES, idsOfKind } from "./selection.ts";
import { fieldSummary, previewEdit } from "./batchEdit.ts";
import { copySelection, transformSelection } from "./transforms.ts";
import { openingScheduleReconciliationNote, untracedScopeNote } from "../planTraceNotes.ts";
import { formatIfcImportSummary, parseIfc } from "../formats/ifcImport.ts";
import type { SourceBuilding } from "../sourceBuilding.ts";

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(join(here, rel), "utf8");

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

test("#151 copying the top level 30 times keeps every slab name under 40 chars without compounding", () => {
  let name = "Ground slab";
  for (let i = 1; i <= 30; i++) {
    name = slabCopyName(name, `Level ${i}`);
    assert.ok(name.length < 40, `Level ${i} slab name too long (${name.length}): ${name}`);
    assert.doesNotMatch(name, /\(L\d+\)/);
  }
  assert.equal(name, "Ground slab · Level 30");
  // Legacy compounded name also cleans cleanly
  assert.equal(slabCopyName("Tower Floor Slab (L1) (L2) (L3) (L4)", "Level 98"), "Tower Floor Slab · Level 98");
});

test("#152 level cap raised to at least 200 (250) and a 120-level design validates cleanly", () => {
  assert.ok(MAX_ARCHITECT_LEVELS >= 200);
  const p = emptyProject("tower-120");
  for (let i = 1; i < 120; i++) {
    p.levels.push({
      id: `lvl-${i}`,
      name: `Level ${i}`,
      elevation: i * 3660,
      height: 3660,
    });
  }
  const valid = validateProject(p);
  assert.equal(valid.levels.length, 120);

  const workspace = read("ArchitectWorkspace.tsx");
  assert.match(workspace, /data-testid="level-count-badge"/);
  assert.match(workspace, /Levels \{p\.levels\.length\} \/ \{MAX_ARCHITECT_LEVELS\}/);
  assert.match(workspace, /Maximum of \$\{MAX_ARCHITECT_LEVELS\} levels reached\./);
});

test("#153 multi-select wall height commits on Enter/blur as one undoable revision and clears mixed state", () => {
  const p = emptyProject("multi-wall-height");
  const lvl = p.levels[0]!.id;
  const w1 = newWall(p, lvl, [0, 0], [5000, 0]);
  w1.height = 2700;
  const w2 = newWall(p, lvl, [5000, 0], [5000, 5000]);
  w2.height = 3000;
  const w3 = newWall(p, lvl, [5000, 5000], [0, 5000]);
  w3.height = 3600;
  const w4 = newWall(p, lvl, [0, 5000], [0, 0]);
  w4.height = 2400;
  p.walls.push(w1, w2, w3, w4);
  const base = validateProject(p);
  const ids = [w1.id, w2.id, w3.id, w4.id];

  assert.equal(fieldSummary(base, ids, "wall", "height").mixed, true);
  const checked = previewEdit(base, ids, "wall", "height", 21000);
  assert.equal(checked.refusal, null);
  assert.equal(checked.items.length, 4);

  const next = revise(base, checked.draft);
  assert.equal(next.revision, base.revision + 1);
  assert.ok(next.walls.every((w) => w.height === 21000));
  const afterSummary = fieldSummary(next, ids, "wall", "height");
  assert.equal(afterSummary.mixed, false);
  assert.equal(afterSummary.value, 21000);

  const multiPanel = read("MultiSelectionPanel.tsx");
  assert.match(multiPanel, /const checked = previewEdit\(project, group, kind, field\.key, value\)/);
  assert.match(multiPanel, /if \(!checked\.refusal && checked\.items\.length > 0 && onChange\(checked\.draft\)\)/);
});

test("#154 & #156 columns are selectable via Select All and array 6x6 at 11,480 mm into 36 columns in one revision", () => {
  assert.ok(ENTITY_KINDS.includes("column"));
  assert.deepEqual(KIND_NAMES.column, ["column", "columns"]);

  const p = emptyProject("col-array-test");
  const lvl = p.levels[0]!.id;
  p.columns = [
    {
      id: "pier-1",
      revision: 1,
      levelId: lvl,
      name: "Pier 1",
      center: [0, 0],
      shape: "square",
      widthMm: 1500,
      depthMm: 1500,
      heightMm: 21000,
      material: "1500×1500 Square Column",
    },
  ];
  const base = validateProject(p);
  assert.deepEqual(idsOfKind(base, "column", lvl), ["pier-1"]);

  // Move column cleanly
  const moved = transformSelection(base, ["pier-1"], { kind: "move", dx: 1000, dy: 500 });
  assert.equal(moved.refusal, null);
  assert.deepEqual(moved.draft.columns![0]!.center, [1000, 500]);

  // 6 x 6 rectangular array at 11,480 mm spacing -> 36 total columns (35 copies + 1 original)
  const arrayed = copySelection(base, ["pier-1"], { kind: "grid", columns: 6, rows: 6, dx: 11480, dy: 11480 });
  assert.equal(arrayed.refusal, null);
  assert.equal(arrayed.created.length, 35);
  assert.equal(arrayed.draft.columns!.length, 36);

  const next = revise(base, arrayed.draft);
  assert.equal(next.columns!.length, 36);
  assert.equal(idsOfKind(next, "column", lvl).length, 36);
  // Check far corner pier sits at (5 * 11480, 5 * 11480) = (57400, 57400)
  assert.ok(next.columns!.some((c) => c.center[0] === 57400 && c.center[1] === 57400));

  // Verify 3-column Select All acceptance test
  const three = emptyProject("three-cols");
  const tlvl = three.levels[0]!.id;
  three.columns = [1, 2, 3].map((n) => ({
    id: `c-${n}`,
    revision: 1,
    levelId: tlvl,
    name: `Column ${n}`,
    center: [n * 3000, 0],
    shape: "square" as const,
    widthMm: 1500,
    depthMm: 1500,
    heightMm: 3000,
    material: "1500×1500 Square Column",
  }));
  assert.equal(idsOfKind(three, "column", tlvl).length, 3);
});

test("#155 column Material label updates dynamically on resize/shape change and never keeps stale 90x90", () => {
  const startMat = formatColumnMaterial("steel-shs", 90, 90);
  assert.equal(startMat, "90×90 SHS Steel Post");

  const toSquare = resolveColumnMaterialOnEdit(startMat, "steel-shs", 90, 90, "square", 90, 90);
  assert.equal(toSquare, "90×90 Square Column");

  const resized = resolveColumnMaterialOnEdit(toSquare, "square", 90, 90, "square", 1500, 1500);
  assert.equal(resized, "1500×1500 Square Column");
  assert.doesNotMatch(resized, /90×90/);

  // Custom prefixed material updates its dimension prefix cleanly
  const customPrefixed = resolveColumnMaterialOnEdit("90×90 Concrete Pier", "square", 90, 90, "square", 1500, 1500);
  assert.equal(customPrefixed, "1500×1500 Concrete Pier");

  // Unprefixed custom material is preserved verbatim
  const customPlain = resolveColumnMaterialOnEdit("Reinforced Concrete N40", "square", 90, 90, "square", 1500, 1500);
  assert.equal(customPlain, "Reinforced Concrete N40");

  const inspector = read("ArchitectInspector.tsx");
  assert.match(inspector, /resolveColumnMaterialOnEdit\(/);
});

test("#157 3D viewer places translucent grade plane at FFL 0 and allows orbiting below ground for basements", () => {
  const arch3d = read("Architect3D.tsx");
  assert.match(arch3d, /p\.levels\.some\(\(lv\) => lv\.elevation < -1\)/);
  assert.match(arch3d, /ground\.position\.y = -0\.01;/);
  assert.match(arch3d, /groundMat\.transparent = true;/);
  assert.match(arch3d, /controls\.maxPolarAngle = Math\.PI \* 0\.96;/);
  assert.match(arch3d, /dataset\.belowGradeMode/);
});

test("#158 levels are sorted ascending by FFL so basement at -21000 moves to the top of the list", () => {
  const p = emptyProject("sort-levels");
  p.levels.push(
    { id: "lvl-99", name: "Level 99", elevation: 362340, height: 3660 },
    { id: "lvl-b6", name: "B6", elevation: -21000, height: 21000 },
  );
  const revised = revise(emptyProject("sort-levels"), p);
  assert.deepEqual(
    revised.levels.map((l) => l.name),
    ["B6", "Ground", "Level 99"],
  );
  assert.equal(sortLevelsByElevation(p.levels)[0]!.elevation, -21000);
});

test("#159 editing a 100-level, 1,000-element design commits and persists history in under 150 ms", () => {
  const storage = memoryStorage();
  const base = emptyProject("wtc-perf");
  for (let i = 1; i < 100; i++) {
    base.levels.push({ id: `lvl-${i}`, name: `Level ${i}`, elevation: i * 3660, height: 3660 });
  }
  // 100 levels * 10 elements/level = 1,000 elements (400 walls + 100 slabs + 500 columns)
  for (let i = 0; i < 100; i++) {
    const lid = base.levels[i]!.id;
    base.walls.push(
      newWall(base, lid, [0, 0], [63400, 0]),
      newWall(base, lid, [63400, 0], [63400, 63400]),
      newWall(base, lid, [63400, 63400], [0, 63400]),
      newWall(base, lid, [0, 63400], [0, 0]),
    );
    base.slabs.push({
      id: uuid(),
      revision: 1,
      levelId: lid,
      name: slabCopyName("Tower slab", base.levels[i]!.name),
      points: [[0, 0], [63400, 0], [63400, 63400], [0, 63400]],
      thickness: 200,
      offset: 0,
      material: "Concrete",
    });
    for (let c = 0; c < 5; c++) {
      (base.columns ??= []).push({
        id: uuid(),
        revision: 1,
        levelId: lid,
        name: `Pier ${i}-${c}`,
        center: [c * 11480, 0],
        shape: "square",
        widthMm: 1500,
        depthMm: 1500,
        heightMm: 3660,
        material: "1500×1500 Square Column",
      });
    }
  }
  const initialSession = saveArchitect(loadArchitect("wtc-perf", storage), validateProject(base), storage, true);
  assert.equal(initialSession.error, null);

  // Simulate 25 snapshots already in undo stack
  const undoStack: ArchitectProject[] = Array.from({ length: 25 }, () => initialSession.value);
  const draft = structuredClone(initialSession.value);
  draft.columns![0]!.widthMm = 1800;

  const t0 = performance.now();
  const revised = revise(initialSession.value, draft);
  const saved = saveArchitect(initialSession, revised, storage, false, { prevalidated: true });
  saveArchitectHistory(saved.value, [...undoStack, initialSession.value], [], storage);
  const elapsedMs = performance.now() - t0;

  assert.equal(saved.error, null);
  assert.ok(elapsedMs < 150, `100-level 1,000-element edit + history save took ${elapsedMs.toFixed(1)} ms (must be < 150 ms)`);
});

test("#160 deleteLevel counts elements on level, removes them cleanly, refuses last level, and is 1-step undoable", () => {
  const p = emptyProject("del-level");
  const groundId = p.levels[0]!.id;
  const upperId = "lvl-upper";
  p.levels.push({ id: upperId, name: "Level 1", elevation: 3000, height: 2700 });
  const w = newWall(p, upperId, [0, 0], [4000, 0]);
  p.walls.push(w);
  p.columns = [{
    id: "col-u",
    revision: 1,
    levelId: upperId,
    name: "Column 1",
    center: [2000, 2000],
    shape: "square",
    widthMm: 200,
    depthMm: 200,
    heightMm: 2700,
    material: "200×200 Square Column",
  }];
  const valid = validateProject(p);
  assert.equal(countElementsOnLevel(valid, groundId).total, 0);
  const upperCounts = countElementsOnLevel(valid, upperId);
  assert.equal(upperCounts.total, 2);
  assert.match(upperCounts.breakdown, /1 wall/);
  assert.match(upperCounts.breakdown, /1 column/);

  const afterDel = revise(valid, deleteLevel(valid, upperId));
  assert.equal(afterDel.levels.length, 1);
  assert.equal(afterDel.walls.length, 0);
  assert.equal(afterDel.columns?.length ?? 0, 0);
  assert.throws(() => deleteLevel(afterDel, groundId), /at least one level/i);

  // Restoring previous snapshot (1 Undo) restores the deleted level and its 2 elements
  const undone = revise(afterDel, valid, { ignoreLocks: true });
  assert.equal(undone.levels.length, 2);
  assert.equal(undone.walls.length, 1);
  assert.equal(undone.columns?.length, 1);
});

test("#161 LiveAssistant walkthrough videos never autoplay or fullscreen without explicit user click", () => {
  const assistant = read("../LiveAssistant.tsx");
  assert.doesNotMatch(assistant, /walkthroughVideoRef\.current\.play\(\)/);
  assert.doesNotMatch(assistant, /modalVideo\.videoUrl[\s\S]{0,120}\bautoPlay\b/);
  assert.match(assistant, /document\.addEventListener\("fullscreenchange", onFullscreenChange\)/);
  assert.match(assistant, /lastWalkthroughPointerAtRef/);
});

test("#162 & #163 plan trace shows untraced scope note and reconciles traced vs scheduled opening count", () => {
  const mockScene: Pick<SourceBuilding, "objects"> = {
    objects: [
      { id: "w1", category: "wall", label: "Wall 1", positions: [0, 0, 0, 1, 0, 0, 1, 1, 0], indices: [0, 1, 2], material: "wall", sourceRefs: [{ page: 7, region: [0, 0, 1, 1], evidenceState: "traced", note: "" }], evidenceState: "traced" },
      { id: "r1", category: "roof", label: "Roof", positions: [0, 0, 0, 1, 0, 0, 1, 1, 0], indices: [0, 1, 2], material: "roof", sourceRefs: [{ page: 7, region: [0, 0, 1, 1], evidenceState: "inferred", note: "" }], evidenceState: "inferred" },
    ],
  };
  assert.equal(untracedScopeNote(mockScene), "Not traced: deck, posts, railing. Measure in Takeoff.");

  const summaryMismatch: SourceBuilding["summary"] = {
    wallRuns: 18,
    openings: 14,
    roofFaces: 2,
    doors: 8,
    windows: 6,
    unclassifiedOpenings: 0,
    openingSchedule: { total: 17, doors: 10, windows: 7, page: 9 },
    objects: 173,
    visibleNamedRooms: 0,
    method: "trace",
    status: "complete",
  };
  const warn = openingScheduleReconciliationNote(summaryMismatch);
  assert.ok(warn && warn.includes("14 traced vs 17 scheduled"), `expected '14 traced vs 17 scheduled', got: ${warn}`);

  const summaryMatch: SourceBuilding["summary"] = {
    ...summaryMismatch,
    openings: 17,
  };
  assert.equal(openingScheduleReconciliationNote(summaryMatch), null);

  const viewer = read("../LiveWireframeViewer.tsx");
  assert.match(viewer, /data-testid="live-trace-untraced-scope"/);
  assert.match(viewer, /data-testid="live-trace-opening-reconciliation"/);
});

test("IFC4 Importer (Ebden ground truth): reports 6 levels, 18 walls, 10 doors, 8 windows, 122 m² floor, 145.35 m² roof, 0 furniture in takeoff", () => {
  const lines: string[] = [
    "ISO-10303-21;",
    "HEADER;",
    "FILE_DESCRIPTION(('ViewDefinition [ReferenceView_V1.2]'),'2;1');",
    "FILE_NAME('RP20_039_DA00_25.06.23.ifc','2026-12-09T00:00:00',(''),(''),'Revit LT 2026','Revit LT 2026','');",
    "FILE_SCHEMA(('IFC4'));",
    "ENDSEC;",
    "DATA;",
    "#1=IFCPROJECT('0Proj',$,'27 Ebden Street',$,$,$,$,$,#2);",
    "#2=IFCUNITASSIGNMENT((#3,#4,#5));",
    "#3=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);",
    "#4=IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.);",
    "#5=IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.);",
    "#10=IFCCARTESIANPOINT((0.,0.,0.));",
    "#11=IFCAXIS2PLACEMENT3D(#10,$,$);",
    "#12=IFCLOCALPLACEMENT($,#11);",
    "#13=IFCDIRECTION((0.,0.,1.));",
  ];
  let nextId = 100;
  const alloc = () => nextId++;
  const push = (s: string) => lines.push(s);

  // 6 Building Storeys
  const storeyIds: number[] = [];
  const elevations = [-3000, -1500, 0, 2700, 3000, 4200];
  for (let i = 0; i < 6; i++) {
    const sid = alloc();
    storeyIds.push(sid);
    push(`#${sid}=IFCBUILDINGSTOREY('S${i}',$,'Level ${i}',$,$,#12,$,$,.ELEMENT.,${elevations[i]});`);
  }

  // Helper to create a simple box extrusion + Qto_Area/Length
  const makeBoxShape = (wMm: number, dMm: number, hMm: number) => {
    const profId = alloc();
    const solidId = alloc();
    const repId = alloc();
    const shapeId = alloc();
    push(`#${profId}=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,${wMm},${dMm});`);
    push(`#${solidId}=IFCEXTRUDEDAREASOLID(#${profId},#11,#13,${hMm});`);
    push(`#${repId}=IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#${solidId}));`);
    push(`#${shapeId}=IFCPRODUCTDEFINITIONSHAPE($,$,(#${repId}));`);
    return shapeId;
  };
  const attachQto = (elId: number, qtoName: string, qDefs: Array<{ type: "AREA" | "LENGTH" | "VOLUME"; name: string; val: number }>) => {
    const qIds: number[] = [];
    for (const q of qDefs) {
      const qid = alloc();
      qIds.push(qid);
      push(`#${qid}=IFCQUANTITY${q.type}('${q.name}',$,$,${q.val},$);`);
    }
    const eqId = alloc();
    const relId = alloc();
    push(`#${eqId}=IFCELEMENTQUANTITY('Q${eqId}',$,'${qtoName}',$,$,(${qIds.map((x) => `#${x}`).join(",")}));`);
    push(`#${relId}=IFCRELDEFINESBYPROPERTIES('R${relId}',$,$,$,(#${elId}),#${eqId});`);
  };

  const floorStoreyItems: number[] = [];

  // 18 walls (4 external 136 mm + 14 internal 110 mm)
  for (let i = 0; i < 18; i++) {
    const wid = alloc();
    const isExt = i < 4;
    const lenMm = isExt ? 12212.5 : 3290.7;
    const thkMm = isExt ? 136 : 110;
    const shapeId = makeBoxShape(lenMm, thkMm, 2700);
    push(`#${wid}=IFCWALLSTANDARDCASE('W${i}',$,'Wall ${i + 1}',$,$,#12,#${shapeId},$);`);
    attachQto(wid, "Qto_WallBaseQuantities", [
      { type: "LENGTH", name: "Length", val: lenMm },
      { type: "AREA", name: "NetSideArea", val: Number(((lenMm / 1000) * 2.7).toFixed(2)) },
    ]);
    floorStoreyItems.push(wid);
  }

  // 10 doors
  for (let i = 0; i < 10; i++) {
    const did = alloc();
    const shapeId = makeBoxShape(870, 90, 2040);
    push(`#${did}=IFCDOOR('D${i}',$,'Door ${i + 1}',$,$,#12,#${shapeId},$,2040.,870.);`);
    floorStoreyItems.push(did);
  }

  // 8 windows (7 awning + 1 VELUX skylight)
  for (let i = 0; i < 8; i++) {
    const winId = alloc();
    const shapeId = makeBoxShape(1500, 90, 1200);
    push(`#${winId}=IFCWINDOW('WIN${i}',$,'${i === 7 ? "VELUX Skylight" : `Awning Window ${i + 1}`}',$,$,#12,#${shapeId},$,1200.,1500.);`);
    floorStoreyItems.push(winId);
  }

  // Timber floor slab (122.0 m²) + deck slab (50.8 m²)
  const floorId = alloc();
  const floorShape = makeBoxShape(14510, 8408, 250);
  push(`#${floorId}=IFCSLAB('SLAB_FLOOR',$,'Timber Floor',$,$,#12,#${floorShape},$,.FLOOR.);`);
  attachQto(floorId, "Qto_SlabBaseQuantities", [{ type: "AREA", name: "NetArea", val: 122.0 }]);
  floorStoreyItems.push(floorId);

  const deckId = alloc();
  const deckShape = makeBoxShape(10000, 5080, 140);
  push(`#${deckId}=IFCSLAB('SLAB_DECK',$,'Timber Deck',$,$,#12,#${deckShape},$,.FLOOR.);`);
  attachQto(deckId, "Qto_SlabBaseQuantities", [{ type: "AREA", name: "NetArea", val: 50.8 }]);
  floorStoreyItems.push(deckId);

  // Roof (145.35 m²)
  const roofId = alloc();
  const roofShape = makeBoxShape(15300, 9500, 180);
  push(`#${roofId}=IFCROOF('ROOF_1',$,'Skillion Roof 5 deg',$,$,#12,#${roofShape},$,.SHED_ROOF.);`);
  attachQto(roofId, "Qto_RoofBaseQuantities", [{ type: "AREA", name: "NetArea", val: 145.35 }]);
  floorStoreyItems.push(roofId);

  // 22 posts + 20 footings + 17.33 m railing
  for (let i = 0; i < 22; i++) {
    const cid = alloc();
    push(`#${cid}=IFCCOLUMN('POST${i}',$,'Post ${i + 1}',$,$,#12,#${makeBoxShape(90, 90, 2400)},$);`);
    floorStoreyItems.push(cid);
  }
  for (let i = 0; i < 20; i++) {
    const fid = alloc();
    push(`#${fid}=IFCFOOTING('FTG${i}',$,'Pier Footing ${i + 1}',$,$,#12,#${makeBoxShape(450, 450, 600)},$);`);
    floorStoreyItems.push(fid);
  }
  const railId = alloc();
  push(`#${railId}=IFCRAILING('RAIL1',$,'Deck Railing',$,$,#12,#${makeBoxShape(17330, 50, 1000)},$);`);
  attachQto(railId, "Qto_RailingBaseQuantities", [{ type: "LENGTH", name: "Length", val: 17330 }]);
  floorStoreyItems.push(railId);

  // 29 furniture items (IfcFurniture + IfcFurnishingElement) & 13 proxies (cars, people, TV, trims)
  for (let i = 0; i < 29; i++) {
    const furId = alloc();
    const cls = i % 2 === 0 ? "IFCFURNITURE" : "IFCFURNISHINGELEMENT";
    push(`#${furId}=${cls}('FUR${i}',$,'Sofa / Bed ${i + 1}',$,$,#12,#${makeBoxShape(2000, 900, 800)},$);`);
    floorStoreyItems.push(furId);
  }
  for (let i = 0; i < 13; i++) {
    const prxId = alloc();
    push(`#${prxId}=IFCBUILDINGELEMENTPROXY('PRX${i}',$,'Car / Person / TV ${i + 1}',$,$,#12,#${makeBoxShape(1800, 4200, 1400)},$);`);
    floorStoreyItems.push(prxId);
  }

  const containId = alloc();
  push(`#${containId}=IFCRELCONTAINEDINSPATIALSTRUCTURE('CONT1',$,$,$,(${floorStoreyItems.map((x) => `#${x}`).join(",")}),#${storeyIds[2]});`);
  push("ENDSEC;");
  push("END-ISO-10303-21;");

  const parsed = parseIfc(lines.join("\n"));

  assert.equal(parsed.schema, "IFC4");
  assert.equal(parsed.elementCounts.levels, 6);
  assert.equal(parsed.elementCounts.walls, 18);
  assert.equal(parsed.elementCounts.doors, 10);
  assert.equal(parsed.elementCounts.windows, 8);
  assert.equal(parsed.elementCounts.slabs, 2);
  assert.equal(parsed.elementCounts.roofs, 1);
  assert.equal(parsed.elementCounts.columns, 22);
  assert.equal(parsed.elementCounts.footings, 20);
  assert.equal(parsed.elementCounts.railings, 1);
  assert.equal(parsed.elementCounts.furnitureInTakeoff, 0);

  // Non-building items strictly excluded from takeoff quantities
  assert.equal(parsed.excludedNonBuilding.furnitureCount, 29);
  assert.equal(parsed.excludedNonBuilding.proxyAndOtherCount, 13);
  assert.equal(parsed.excludedNonBuilding.total, 42);
  assert.equal(
    parsed.classQuantities.some((r) => /furniture|furnishing|proxy/i.test(r.ifcClass) || /furniture/i.test(r.category)),
    false,
  );
  assert.equal(
    parsed.categorySummary.some((r) => /furniture|building elements/i.test(r.category)),
    false,
  );

  // Exact class quantities match Ebden ground truth
  const slabRow = parsed.classQuantities.find((r) => r.ifcClass === "IfcSlab");
  const roofRow = parsed.classQuantities.find((r) => r.ifcClass === "IfcRoof");
  const railRow = parsed.classQuantities.find((r) => r.ifcClass === "IfcRailing");
  assert.equal(slabRow?.areaM2, 172.8); // 122.0 floor + 50.8 deck
  assert.equal(roofRow?.areaM2, 145.35);
  assert.equal(railRow?.lengthM, 17.33);

  const floorPart = parsed.parts.find((pt) => pt.name === "Timber Floor");
  assert.equal(floorPart?.takeoffAreaM2, 122.0);

  const summaryText = formatIfcImportSummary(parsed, "RP20_039_DA00_25.06.23.ifc");
  assert.match(summaryText, /6 levels/);
  assert.match(summaryText, /18 walls/);
  assert.match(summaryText, /10 doors/);
  assert.match(summaryText, /8 windows/);
  assert.match(summaryText, /145\.35 m²/);
  assert.match(summaryText, /0 furniture in takeoff/);
});
