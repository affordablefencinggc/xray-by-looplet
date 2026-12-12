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
  fallbackLevelAfterDelete,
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
import { slabWallGaps } from "./slabWallGaps.ts";
import { ENTITY_KINDS, KIND_NAMES, idsOfKind } from "./selection.ts";
import { fieldSummary, previewEdit } from "./batchEdit.ts";
import { copySelection, transformSelection } from "./transforms.ts";
import { openingScheduleMatchNote, openingScheduleReconciliationNote, untracedScopeNote } from "../planTraceNotes.ts";
import { describeArchitectChange } from "./editingFeedback.ts";
import { formatIfcImportSummary, ifcToArchitectProject, parseIfc } from "../formats/ifcImport.ts";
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

  // Regression (#160): deleting the lowest level (idx === 0, e.g. Basement B7 at -21 m) must select the next remaining level, never the deleted level itself
  const withBasement = [
    { id: "lvl-b7", name: "Basement B7", elevation: -21000 },
    { id: "lvl-g", name: "Ground", elevation: 0 },
    { id: "lvl-1", name: "Level 1", elevation: 3000 },
  ];
  assert.equal(fallbackLevelAfterDelete(withBasement, "lvl-b7")?.id, "lvl-g");
  assert.equal(fallbackLevelAfterDelete(withBasement, "lvl-g")?.id, "lvl-b7");
  assert.equal(fallbackLevelAfterDelete(withBasement, "lvl-1")?.id, "lvl-g");

  const inspectorSrc = read("ArchitectInspector.tsx");
  assert.match(inspectorSrc, /p\.levels\.find\(\(l\) => l\.id === levelId\) \?\? p\.levels\[0\]!/);
  const modelViewerSrc = read("../SourceModelViewer.tsx");
  assert.doesNotMatch(modelViewerSrc, /framing-role-legend[\s\S]{0,80}text-\[0\.7rem\]/);
  assert.match(modelViewerSrc, /text-xs" aria-label="Framing role colour key" data-testid="framing-role-legend"/);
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
  assert.equal(
    untracedScopeNote(mockScene),
    "Not traced from 2D floor plan: deck, posts/columns, railing, overhangs, site slope. Measure in Takeoff or model in Design.",
  );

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
  assert.ok(warn && warn.includes("8 doors, 6 windows traced vs 10 doors, 7 windows scheduled"), `expected breakdown in warning, got: ${warn}`);
  assert.equal(openingScheduleMatchNote(summaryMismatch), null);

  const summaryMatch: SourceBuilding["summary"] = {
    ...summaryMismatch,
    openings: 17,
  };
  assert.equal(openingScheduleReconciliationNote(summaryMatch), null);
  assert.match(openingScheduleMatchNote(summaryMatch) ?? "", /17 traced vs 17 scheduled \(sheet 9\)/);

  const viewer = read("../LiveWireframeViewer.tsx");
  assert.match(viewer, /data-testid="live-trace-untraced-scope"/);
  assert.match(viewer, /data-testid="live-trace-opening-reconciliation"/);
  assert.match(viewer, /sideDisclosure=\{sideDisclosure\}/);

  const floorLab = read("../ProjectFloorLab.tsx");
  assert.match(floorLab, /data-testid="floor-lab-untraced-scope"/);
  assert.match(floorLab, /data-testid="floor-lab-opening-reconciliation"/);

  const sourceViewer = read("../SourceBuildingViewer.tsx");
  assert.match(sourceViewer, /data-testid="source-building-untraced-scope"/);
  assert.match(sourceViewer, /data-testid="source-building-opening-reconciliation"/);
});

test("#168 Design status line counts skylights in openings and shows columns when present; #154 column undo labels & #159 lazy draw-panel guards", () => {
  const workspace = read("ArchitectWorkspace.tsx");
  assert.match(
    workspace,
    /\{p\.walls\.length\} walls · \{p\.openings\.length \+ \(p\.skylights\?\.length \?\? 0\)\} openings\{\(p\.columns\?\.length \?\? 0\) > 0 \? ` · \$\{p\.columns!\.length\} columns` : ""\} · \{p\.levels\.length\} levels/,
  );
  // #159 lazy quantities & assemblies when not on Materials & cost tab
  assert.match(workspace, /panel === "materials" \? designQuantities\(p\) : null/);
  assert.match(workspace, /panel === "materials" \? designAssemblyBreakdown\(p\) : null/);

  const clashPanel = read("ClashCheckPanel.tsx");
  assert.match(clashPanel, /onToggle=\{\(e\) => setIsOpen\(e\.currentTarget\.open\)\}/);

  // #154 column array undo label names columns accurately
  const before = emptyProject("col-undo-label");
  const lvl = before.levels[0]!.id;
  before.columns = [{
    id: "c1",
    revision: 1,
    levelId: lvl,
    name: "Column 1",
    center: [0, 0],
    shape: "square",
    widthMm: 1500,
    depthMm: 1500,
    heightMm: 3000,
    material: "1500×1500 Square Column",
  }];
  const base = validateProject(before);
  const arrayed = copySelection(base, ["c1"], { kind: "grid", columns: 6, rows: 6, dx: 11480, dy: 11480 });
  const after = revise(base, arrayed.draft);
  assert.equal(describeArchitectChange(base, after), "add 35 columns");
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

test("Revit LT 2026 IFC4 real-world edge cases: NetArea precedence, shared coordinates, centroid volume, Floor:PIER/Pad classification, and full Architect transfer", () => {
  // Compact synthetic IFC4 matching exact Revit LT 2026 patterns uncovered on RP20_039_DA00_25.06.23.ifc:
  // - IfcSite at shared survey coords (-31319, -135222, +81625)
  // - Qto_RoofBaseQuantities with NetArea (145.35) followed by ProjectedArea (145.53)
  // - 5° monopitch skillion roof as IFCPOLYGONALFACESET
  // - Revit feet-unit slab Perimeter (22.97) on Floor:Decking + Floor:PIER footing + Pad:Pad 1
  // - Wall-hosted stacker door + awning window via IFCRELVOIDSELEMENT / IFCRELFILLSELEMENT + roof VELUX skylight + column + railing
  const ifc = [
    "ISO-10303-21;",
    "HEADER;",
    "FILE_DESCRIPTION(('ViewDefinition [ReferenceView_V1.2]'),'2;1');",
    "FILE_NAME('revit-lt-2026-edge.ifc','2026-12-09T23:10:59+10:00',(''),(''),'ODA SDAI 25.12','Autodesk - Revit 26.5.0.55','');",
    "FILE_SCHEMA(('IFC4'));",
    "ENDSEC;",
    "DATA;",
    "#1=IFCPROJECT('0Proj',$,'RP20_039',$,$,$,$,$,#2);",
    "#2=IFCUNITASSIGNMENT((#3,#4,#5));",
    "#3=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);",
    "#4=IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.);",
    "#5=IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.);",
    "#10=IFCCARTESIANPOINT((0.,0.,0.));",
    "#11=IFCAXIS2PLACEMENT3D(#10,$,$);",
    "#12=IFCDIRECTION((0.,0.,1.));",
    // Shared survey coordinate site placement (+81,625 mm Z!)
    "#20=IFCCARTESIANPOINT((-31319.,-135222.,81625.));",
    "#21=IFCAXIS2PLACEMENT3D(#20,$,$);",
    "#22=IFCLOCALPLACEMENT($,#21);",
    "#23=IFCSITE('SITE1',$,'Surface',$,$,#22,$,$,.ELEMENT.,$,$,0.,$,$);",
    "#24=IFCLOCALPLACEMENT(#22,#11);",
    "#25=IFCBUILDING('BLDG1',$,'',$,$,#24,$,'',.ELEMENT.,$,$,$);",
    // Storey FFL 90.5 at local +3375 mm -> world Z = 85,000 mm
    "#26=IFCCARTESIANPOINT((0.,0.,3375.));",
    "#27=IFCAXIS2PLACEMENT3D(#26,$,$);",
    "#28=IFCLOCALPLACEMENT(#24,#27);",
    "#29=IFCBUILDINGSTOREY('ST_FFL',$,'FFL 90.5',$,$,#28,$,$,.ELEMENT.,3375.);",
    // Storey CFL 93.0 at local +5775 mm -> world Z = 87,400 mm
    "#30=IFCCARTESIANPOINT((0.,0.,5775.));",
    "#31=IFCAXIS2PLACEMENT3D(#30,$,$);",
    "#32=IFCLOCALPLACEMENT(#24,#31);",
    "#33=IFCBUILDINGSTOREY('ST_CFL',$,'CFL 93.0',$,$,#32,$,$,.ELEMENT.,5775.);",
    // External wall 10,000 x 136 x 2,700 on FFL 90.5
    "#40=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,10000.,136.);",
    "#41=IFCCARTESIANPOINT((5000.,68.,0.));",
    "#42=IFCAXIS2PLACEMENT3D(#41,$,$);",
    "#43=IFCEXTRUDEDAREASOLID(#40,#42,#12,2700.);",
    "#44=IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#43));",
    "#45=IFCPRODUCTDEFINITIONSHAPE($,$,(#44));",
    "#46=IFCWALL('WALL_EXT_1',$,'Basic Wall:Scyon Axon:645049',$,$,#28,#45,'645049',.NOTDEFINED.);",
    "#47=IFCQUANTITYLENGTH('Length',$,$,10000.,$);",
    "#48=IFCQUANTITYAREA('NetSideArea',$,$,27.,$);",
    "#49=IFCELEMENTQUANTITY('QW1',$,'Qto_WallBaseQuantities',$,$,(#47,#48));",
    "#50=IFCRELDEFINESBYPROPERTIES('RW1',$,$,$,(#46),#49);",
    // Hosted stacker door (3,000 x 2,100) + hosted awning window (1,800 x 857)
    "#60=IFCOPENINGELEMENT('OPEN_D1',$,'Opening D1',$,$,#28,$,$);",
    "#61=IFCRELVOIDSELEMENT('RV_D1',$,$,$,#46,#60);",
    "#62=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,3000.,100.);",
    "#63=IFCCARTESIANPOINT((2500.,68.,0.));",
    "#64=IFCAXIS2PLACEMENT3D(#63,$,$);",
    "#65=IFCEXTRUDEDAREASOLID(#62,#64,#12,2100.);",
    "#66=IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#65));",
    "#67=IFCPRODUCTDEFINITIONSHAPE($,$,(#66));",
    "#68=IFCDOOR('DOOR_1',$,'DC_Bradnams_SIG_SD_(100mm)_FSSF_VIC:2100 x 3000:1100937',$,$,#28,#67,'1100937',2100.,3000.,.DOOR.,$,$);",
    "#69=IFCRELFILLSELEMENT('RF_D1',$,$,$,#60,#68);",
    "#70=IFCQUANTITYLENGTH('Width','',$,3000.,$);",
    "#71=IFCQUANTITYLENGTH('Height','',$,2100.,$);",
    "#72=IFCQUANTITYLENGTH('Perimeter','',$,10200.,$);",
    "#73=IFCQUANTITYAREA('Area','',$,6.3,$);",
    "#74=IFCELEMENTQUANTITY('QD1',$,'Qto_DoorBaseQuantities',$,$,(#70,#71,#72,#73));",
    "#75=IFCRELDEFINESBYPROPERTIES('RD1',$,$,$,(#68),#74);",
    "#80=IFCOPENINGELEMENT('OPEN_W1',$,'Opening W1',$,$,#28,$,$);",
    "#81=IFCRELVOIDSELEMENT('RV_W1',$,$,$,#46,#80);",
    "#82=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,1800.,100.);",
    "#83=IFCCARTESIANPOINT((7500.,68.,1200.));",
    "#84=IFCAXIS2PLACEMENT3D(#83,$,$);",
    "#85=IFCEXTRUDEDAREASOLID(#82,#84,#12,857.);",
    "#86=IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#85));",
    "#87=IFCPRODUCTDEFINITIONSHAPE($,$,(#86));",
    "#88=IFCWINDOW('WIN_1',$,'Awning - 2L:AW_857x1800:1116861',$,$,#28,#87,'1116861',857.,1800.,.WINDOW.,$,$);",
    "#89=IFCRELFILLSELEMENT('RF_W1',$,$,$,#80,#88);",
    // Roof-mounted VELUX skylight (unhosted)
    "#90=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,800.,1000.);",
    "#91=IFCCARTESIANPOINT((4000.,3000.,200.));",
    "#92=IFCAXIS2PLACEMENT3D(#91,$,$);",
    "#93=IFCEXTRUDEDAREASOLID(#90,#92,#12,150.);",
    "#94=IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#93));",
    "#95=IFCPRODUCTDEFINITIONSHAPE($,$,(#94));",
    "#96=IFCWINDOW('SKY_1',$,'VELUX FS   deck mounted   fixed:M04:1205797',$,$,#32,#95,'1205797',1000.,800.,.WINDOW.,$,$);",
    // 5° Skillion Roof via IFCPOLYGONALFACESET (at shared coords +87,400 mm Z) + Qto NetArea 145.35 followed by ProjectedArea 145.53
    "#100=IFCCARTESIANPOINTLIST3D(((0.,0.,0.),(14582.,0.,0.),(14582.,9980.,873.14),(0.,9980.,873.14),(0.,0.,120.),(14582.,0.,120.),(14582.,9980.,993.14),(0.,9980.,993.14)));",
    "#101=IFCINDEXEDPOLYGONALFACE((1,4,3,2));",
    "#102=IFCINDEXEDPOLYGONALFACE((5,6,7,8));",
    "#103=IFCINDEXEDPOLYGONALFACE((1,2,6,5));",
    "#104=IFCINDEXEDPOLYGONALFACE((2,3,7,6));",
    "#105=IFCINDEXEDPOLYGONALFACE((3,4,8,7));",
    "#106=IFCINDEXEDPOLYGONALFACE((4,1,5,8));",
    "#107=IFCPOLYGONALFACESET(#100,.T.,(#101,#102,#103,#104,#105,#106),$);",
    "#108=IFCSHAPEREPRESENTATION($,'Body','Tessellation',(#107));",
    "#109=IFCPRODUCTDEFINITIONSHAPE($,$,(#108));",
    "#110=IFCROOF('ROOF_SK5',$,'Basic Roof:New Roof:646093',$,$,#32,#109,'646093',.NOTDEFINED.);",
    "#111=IFCQUANTITYAREA('GrossArea','',$,145.3497,$);",
    "#112=IFCQUANTITYAREA('NetArea','',$,145.3497,$);",
    "#113=IFCQUANTITYAREA('ProjectedArea','',$,145.5284,$);",
    "#114=IFCELEMENTQUANTITY('QR1',$,'Qto_RoofBaseQuantities',$,$,(#111,#112,#113));",
    "#115=IFCRELDEFINESBYPROPERTIES('RR1',$,$,$,(#110),#114);",
    // Timber floor slab (122 m²) + Revit LT Floor:PIER (footing) + Pad:Pad 1 (10 mm site pad) + Revit feet-unit Perimeter
    "#120=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,14510.,8410.);",
    "#121=IFCCARTESIANPOINT((7255.,4205.,-209.));",
    "#122=IFCAXIS2PLACEMENT3D(#121,$,$);",
    "#123=IFCEXTRUDEDAREASOLID(#120,#122,#12,209.);",
    "#124=IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#123));",
    "#125=IFCPRODUCTDEFINITIONSHAPE($,$,(#124));",
    "#126=IFCSLAB('SLAB_TIMBER',$,'Floor:Standard Timber-Wood Finish:857198',$,$,#28,#125,'857198',.FLOOR.);",
    "#127=IFCQUANTITYLENGTH('Perimeter','',$,150.32,$);",
    "#128=IFCQUANTITYAREA('NetArea','',$,122.0,$);",
    "#129=IFCQUANTITYVOLUME('NetVolume','',$,25.5,$);",
    "#130=IFCELEMENTQUANTITY('QS1',$,'Qto_SlabBaseQuantities',$,$,(#127,#128,#129));",
    "#131=IFCRELDEFINESBYPROPERTIES('RS1',$,$,$,(#126),#130);",
    "#140=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,450.,450.);",
    "#141=IFCCARTESIANPOINT((1000.,1000.,-1000.));",
    "#142=IFCAXIS2PLACEMENT3D(#141,$,$);",
    "#143=IFCEXTRUDEDAREASOLID(#140,#142,#12,1000.);",
    "#144=IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#143));",
    "#145=IFCPRODUCTDEFINITIONSHAPE($,$,(#144));",
    "#146=IFCSLAB('SLAB_PIER',$,'Floor:PIER:1119035',$,$,#28,#145,'1119035',.FLOOR.);",
    "#150=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,18000.,26000.);",
    "#151=IFCCARTESIANPOINT((9000.,13000.,-10.));",
    "#152=IFCAXIS2PLACEMENT3D(#151,$,$);",
    "#153=IFCEXTRUDEDAREASOLID(#150,#152,#12,10.);",
    "#154=IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#153));",
    "#155=IFCPRODUCTDEFINITIONSHAPE($,$,(#154));",
    "#156=IFCSLAB('SLAB_PAD',$,'Pad:Pad 1:1241256',$,$,#28,#155,'1241256',.FLOOR.);",
    "#157=IFCQUANTITYAREA('NetArea','',$,148.57,$);",
    "#158=IFCELEMENTQUANTITY('QPAD',$,'Qto_SlabBaseQuantities',$,$,(#157));",
    "#159=IFCRELDEFINESBYPROPERTIES('RPAD',$,$,$,(#156),#158);",
    // Column (89x89) & Wire Railing (17.33 m)
    "#160=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,89.,89.);",
    "#161=IFCCARTESIANPOINT((1000.,1000.,-3741.));",
    "#162=IFCAXIS2PLACEMENT3D(#161,$,$);",
    "#163=IFCEXTRUDEDAREASOLID(#160,#162,#12,3741.);",
    "#164=IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#163));",
    "#165=IFCPRODUCTDEFINITIONSHAPE($,$,(#164));",
    "#166=IFCCOLUMN('COL_1',$,'Rectangular Column (AUS):89x89:1118444',$,$,#28,#165,'1118444',.COLUMN.);",
    "#170=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,50.,14500.);",
    "#171=IFCCARTESIANPOINT((10500.,7250.,0.));",
    "#172=IFCAXIS2PLACEMENT3D(#171,$,$);",
    "#173=IFCEXTRUDEDAREASOLID(#170,#172,#12,900.);",
    "#174=IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#173));",
    "#175=IFCPRODUCTDEFINITIONSHAPE($,$,(#174));",
    "#176=IFCRAILING('RAIL_1',$,'Railing:900mm Steel Wire W Pipe:1119234',$,$,#28,#175,'1119234',.NOTDEFINED.);",
    "#177=IFCQUANTITYLENGTH('Length','',$,17330.,$);",
    "#178=IFCELEMENTQUANTITY('QRAIL',$,'Qto_RailingBaseQuantities',$,$,(#177));",
    "#179=IFCRELDEFINESBYPROPERTIES('RRAIL',$,$,$,(#176),#178);",
    "#200=IFCRELCONTAINEDINSPATIALSTRUCTURE('C_FFL',$,$,$,(#46,#126,#146,#156,#166,#176),#29);",
    "#201=IFCRELCONTAINEDINSPATIALSTRUCTURE('C_CFL',$,$,$,(#96,#110),#33);",
    "ENDSEC;",
    "END-ISO-10303-21;",
  ].join("\n");

  const parsed = parseIfc(ifc);

  // 1. NetArea (145.35) must NOT be overwritten by trailing ProjectedArea (145.53), and centroid volume must NOT explode
  const roofRow = parsed.classQuantities.find((r) => r.ifcClass === "IfcRoof");
  assert.equal(roofRow?.areaM2, 145.35);
  assert.ok((roofRow?.volumeM3 ?? 999) > 10 && (roofRow?.volumeM3 ?? 999) < 30, `expected realistic roof solid volume ~17.5 m³, got ${roofRow?.volumeM3}`);

  // 2. Revit LT Floor:PIER reclassified to IfcFooting; Pad:Pad 1 separated into IfcSlab (Site Pad); structural IfcSlab = 122.0 m²
  assert.equal(parsed.elementCounts.footings, 1);
  assert.equal(parsed.elementCounts.slabs, 1);
  const slabRow = parsed.classQuantities.find((r) => r.ifcClass === "IfcSlab");
  assert.equal(slabRow?.areaM2, 122);
  assert.equal(slabRow?.lengthM, 0, "Revit feet-unit slab Perimeter must never leak into lengthM");

  // 3. Door/window perimeters must never leak into lengthM
  const doorRow = parsed.classQuantities.find((r) => r.ifcClass === "IfcDoor");
  assert.equal(doorRow?.lengthM, 0);

  // 4. Breakdown by Revit Type / Assembly populated cleanly
  const timberType = parsed.typeQuantities.find((t) => t.typeName === "Floor:Standard Timber-Wood Finish");
  assert.equal(timberType?.areaM2, 122);

  // 5. ifcToArchitectProject normalizes shared coords, keeps slab/roof offsets aligned to worldElevationMm (not +81,625 mm!),
  //    transfers hosted openings, roof skylight, column, wire balustrade, and 5° skillion roof!
  const arch = ifcToArchitectProject(parsed, "revit-lt-edge");
  assert.equal(arch.walls.length, 1);
  assert.equal(arch.openings.length, 2);
  assert.equal(arch.openings.find((o) => o.kind === "door")?.openingType, "stacker");
  assert.equal(arch.openings.find((o) => o.kind === "window")?.openingType, "awning");
  assert.equal(arch.skylights?.length, 1);
  assert.equal(arch.columns?.length, 1);
  assert.equal(arch.columns?.[0]?.shape, "steel-shs");
  assert.equal(arch.balustrades?.length, 1);
  assert.equal(arch.balustrades?.[0]?.style, "wire");
  // Pad:Pad 1 excluded from Architect CAD slabs; timber slab offset is 0 mm (not 81,625 mm!)
  const timberSlab = arch.slabs.find((s) => s.name.includes("Standard Timber"));
  assert.ok(timberSlab);
  assert.equal(timberSlab.slabType, "timber-floor");
  assert.ok(Math.abs(timberSlab.offset) < 10, `expected slab offset near 0 mm, got ${timberSlab.offset}`);
  // Roof offset near 0 mm on CFL 93.0 and pitched at 5° skillion (1 sloped edge + 3 gable edges)
  assert.equal(arch.roofs.length, 1);
  assert.ok(Math.abs(arch.roofs[0]!.offset) < 10, `expected roof offset near 0 mm, got ${arch.roofs[0]!.offset}`);
  assert.equal(arch.roofs[0]!.edges.filter((e) => !e.gable && Math.abs(e.pitch - 5) < 0.5).length, 1);
  assert.equal(arch.roofs[0]!.edges.filter((e) => e.gable).length, 3);
});

test("#28/#30 UniversalModelImportPanel renders ifc-vs-pdf-area-crosscheck once and universalModelLoader reports building-only Envelope excluding terrain", async () => {
  const { readFileSync } = await import("node:fs");
  const { loadUniversalModelFile } = await import("../formats/universalModelLoader.ts");

  const panelSrc = readFileSync(new URL("../formats/UniversalModelImportPanel.tsx", import.meta.url), "utf8");
  const crossCheckMatches = panelSrc.match(/data-testid="ifc-vs-pdf-area-crosscheck"/g) ?? [];
  assert.equal(
    crossCheckMatches.length,
    1,
    `expected exactly 1 ifc-vs-pdf-area-crosscheck card in UniversalModelImportPanel.tsx, found ${crossCheckMatches.length}`,
  );
  assert.match(panelSrc, /data-testid="universal-model-site-dimensions"/);

  // Synthetic IFC with a 10 x 8 x 3 m building box AND a 90 x 80 x 20 m site terrain mesh.
  const ifcWithTerrain = [
    "ISO-10303-21;",
    "HEADER;",
    "FILE_DESCRIPTION(('ViewDefinition [DesignTransferView_V1.0]'),'2;1');",
    "FILE_NAME('terrain-envelope.ifc','2026-01-01T00:00:00',(''),(''),'','','');",
    "FILE_SCHEMA(('IFC4'));",
    "ENDSEC;",
    "DATA;",
    "#1=IFCPROJECT('P1',$,'Envelope Test',$,$,$,$,$,#2);",
    "#2=IFCUNITASSIGNMENT((#3));",
    "#3=IFCSIUNIT(*,.LENGTHUNIT.,.MILLI.,.METRE.);",
    "#10=IFCCARTESIANPOINT((0.,0.,0.));",
    "#11=IFCDIRECTION((1.,0.,0.));",
    "#12=IFCDIRECTION((0.,0.,1.));",
    "#13=IFCAXIS2PLACEMENT3D(#10,#12,#11);",
    "#20=IFCLOCALPLACEMENT($,#13);",
    "#21=IFCBUILDINGSTOREY('S1',$,'Ground',$,$,#20,$,$,.ELEMENT.,0.);",
    // Building slab 10,000 x 8,000 x 3,000 mm (10 x 8 x 3 m)
    "#30=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,10000.,8000.);",
    "#31=IFCCARTESIANPOINT((5000.,4000.,0.));",
    "#32=IFCAXIS2PLACEMENT3D(#31,$,$);",
    "#33=IFCEXTRUDEDAREASOLID(#30,#32,#12,3000.);",
    "#34=IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#33));",
    "#35=IFCPRODUCTDEFINITIONSHAPE($,$,(#34));",
    "#36=IFCSLAB('SLAB_B1',$,'Building Slab',$,$,#20,#35,$,.FLOOR.);",
    // Huge site terrain mesh 90,000 x 80,000 x 20,000 mm (90 x 80 x 20 m)
    "#40=IFCRECTANGLEPROFILEDEF(.AREA.,$,$,90000.,80000.);",
    "#41=IFCCARTESIANPOINT((0.,0.,-10000.));",
    "#42=IFCAXIS2PLACEMENT3D(#41,$,$);",
    "#43=IFCEXTRUDEDAREASOLID(#40,#42,#12,20000.);",
    "#44=IFCSHAPEREPRESENTATION($,'Body','SweptSolid',(#43));",
    "#45=IFCPRODUCTDEFINITIONSHAPE($,$,(#44));",
    "#46=IFCSITE('SITE_1',$,'Site Terrain',$,$,#20,#45,$,.ELEMENT.,$,$,$,$,$);",
    "#50=IFCRELCONTAINEDINSPATIALSTRUCTURE('C1',$,$,$,(#36),#21);",
    "ENDSEC;",
    "END-ISO-10303-21;",
  ].join("\n");

  const file = new File([ifcWithTerrain], "terrain-envelope.ifc", { type: "application/x-step" });
  const loaded = await loadUniversalModelFile(file);
  assert.equal(loaded.stats.dimensionsM.width, 10);
  assert.equal(loaded.stats.dimensionsM.depth, 8);
  assert.equal(loaded.stats.dimensionsM.height, 3);
  assert.ok(loaded.stats.siteDimensionsM, "expected separate siteDimensionsM when terrain extends beyond building");
  assert.equal(loaded.stats.siteDimensionsM!.width, 90);
  assert.equal(loaded.stats.siteDimensionsM!.depth, 80);
  assert.equal(loaded.stats.siteDimensionsM!.height, 20);
});

test("#36 Design header Backup button uses brushed metallic silver styling in both Light and Charcoal Dark Mode (>= 12px)", async () => {
  const { readFileSync } = await import("node:fs");
  const ws = readFileSync(new URL("./ArchitectWorkspace.tsx", import.meta.url), "utf8");
  const css = readFileSync(new URL("./architect.css", import.meta.url), "utf8");

  assert.match(ws, /className="arch-backup-btn"[\s\S]*?data-testid="arch-backup-btn"[\s\S]*?<Save size=\{15\} \/> Backup/);
  assert.match(css, /\.architect-workspace \.arch-button-row button\.arch-backup-btn\s*\{[\s\S]*?linear-gradient\(180deg, #eceff2 0%, #cfd5dc 100%\)[\s\S]*?border:\s*1px solid #9aa3ae[\s\S]*?color:\s*#1b1d1b[\s\S]*?font-size:\s*12\.5px/);
  assert.match(css, /\.workbench\[data-skin="navy"\] \.architect-workspace \.arch-button-row button\.arch-backup-btn\s*\{[\s\S]*?linear-gradient\(180deg, #eceff2 0%, #cfd5dc 100%\)[\s\S]*?border:\s*1px solid #9aa3ae[\s\S]*?color:\s*#1b1d1b/);
  assert.match(css, /button:not\(\.top-row-expand\):not\(\.top-row-toggle\):not\(\.arch-backup-btn\):nth-child\(even\)/);
});

test("#39 Open canvas focus mode clears .studio-main containment, fills full width up to Live Assistant, keeps 2D/3D canvases generous & resizable, and parks Exit canvas in a non-overlapping dock bar", async () => {
  const { readFileSync } = await import("node:fs");
  const focusCss = readFileSync(new URL("../canvasFocus.css", import.meta.url), "utf8");
  const sheetsCss = readFileSync(new URL("../sheetsLayout.css", import.meta.url), "utf8");
  const splitTsx = readFileSync(new URL("./PlanModelSplit.tsx", import.meta.url), "utf8");

  // 1. Disables `contain: layout style` on .studio-main so position:fixed never double-offsets top/right.
  assert.match(focusCss, /\.workspace-rails\[data-canvas-focus="true"\] \.studio-main\s*\{[\s\S]*?contain:\s*none !important;/);
  // Aligns flush to right: 0 when undocked/collapsed and flush to Live Assistant when docked.
  assert.match(focusCss, /right:\s*0;/);
  assert.match(focusCss, /:root\[data-assistant-rail="true"\] \.workspace-rails\[data-canvas-focus="true"\]\[data-assistant-open="true"\]:not\(\[data-right-collapsed="true"\]\) \.architect-workspace[\s\S]*?right:\s*var\(--assistant-rail-width, var\(--right-menu-track\)\);/);

  // 2. Hides bottom non-canvas reference/clash/CAD siblings so .architect-body fills the screen,
  //    keeps 2D/3D canvases generous & resizable (never height: 0), scrollable body, both resize handles intact.
  assert.doesNotMatch(focusCss, /(?<![a-z-])height:\s*0;/);
  assert.match(focusCss, /\.architect-workspace > \[data-arch-jurisdiction-aid\][\s\S]*?\.architect-workspace > \.arch-clash-check[\s\S]*?\.architect-workspace > \.arch-exchange[\s\S]*?display:\s*none !important;/);
  assert.match(focusCss, /\.workspace-rails\[data-canvas-focus="true"\] \.architect-body\s*\{[\s\S]*?overflow-y:\s*auto;/);
  assert.match(focusCss, /\.workspace-rails\[data-canvas-focus="true"\] \.arch-canvases-shell > \.arch-canvases\s*\{[\s\S]*?--arch-canvases-height[\s\S]*?min-height:\s*280px;/);
  assert.match(sheetsCss, /\.arch-canvases-shell > \.arch-canvases\s*\{[^}]*min-height:\s*280px;/);
  assert.match(splitTsx, /ResizeObserver/);
  assert.match(splitTsx, /className="arch-view-divider"/);
  assert.match(splitTsx, /<SizeHandle/);

  // 3. Dedicated non-overlapping bottom dock bar clearing --workspace-bottom-bar-height (45px) + 56px tray for Exit canvas in Light & Charcoal Dark Mode.
  assert.match(focusCss, /bottom:\s*calc\(var\(--workspace-bottom-bar-height, 45px\) \+ 56px\);/);
  assert.match(focusCss, /\.workspace-rails\[data-canvas-focus="true"\]::after\s*\{[\s\S]*?bottom:\s*var\(--workspace-bottom-bar-height, 45px\);[\s\S]*?height:\s*56px;/);
  assert.match(focusCss, /\.canvas-focus-exit\s*\{[\s\S]*?bottom:\s*calc\(var\(--workspace-bottom-bar-height, 45px\) \+ 6px\);[\s\S]*?min-height:\s*44px;[\s\S]*?font-size:\s*13px;/);
  assert.match(focusCss, /\.workbench\[data-skin="navy"\] \.canvas-focus-exit/);
});

test("#170 sloped slabs carry per-vertex elevations, render continuous sloped 3D prisms, compute sloped area/volume, and validate length", async () => {
  const { designQuantities, slabHasSlope, slabSurfaceMetrics, slabTopElevationAt } = await import("./geometry.ts");
  const { buildDesignedScene } = await import("./designedScene.ts");

  const p = emptyProject("sloped-driveway");
  const lid = p.levels[0]!.id;
  // Two connected 150 mm sloped driveway sections rising 0 -> 2000 -> 4000 mm across 2 x 8 m runs (~14° slope)
  p.slabs.push(
    {
      id: "ramp-lower",
      revision: 1,
      levelId: lid,
      name: "Driveway Lower",
      points: [[0, 0], [4000, 0], [4000, 8000], [0, 8000]],
      vertexElevationsMm: [0, 0, 2000, 2000],
      thickness: 150,
      offset: 1000,
      material: "Generic 150mm (sloped 14.0°)",
      slabType: "concrete",
    },
    {
      id: "ramp-upper",
      revision: 1,
      levelId: lid,
      name: "Driveway Upper",
      points: [[0, 8000], [4000, 8000], [4000, 16000], [0, 16000]],
      vertexElevationsMm: [2000, 2000, 4000, 4000],
      thickness: 150,
      offset: 3000,
      material: "Generic 150mm (sloped 14.0°)",
      slabType: "concrete",
    },
  );
  const valid = validateProject(p);
  assert.equal(slabHasSlope(valid.slabs[0]!), true);
  assert.equal(slabTopElevationAt(valid.slabs[0]!, 0)([2000, 4000]), 1000);
  // Sloped area = 4 m * sqrt(8^2 + 2^2) = 4 * 8.2462 = 32.985 m²; vertical-thickness prism volume = 32 * 0.15 = 4.80 m³
  const metrics = slabSurfaceMetrics(valid.slabs[0]!, valid);
  assert.ok(Math.abs(metrics.areaM2 - 32.985) < 0.05, `expected sloped area ~32.985 m², got ${metrics.areaM2}`);
  assert.ok(Math.abs(metrics.volumeM3 - 4.8) < 0.01, `expected prism volume 4.80 m³, got ${metrics.volumeM3}`);

  const qty = designQuantities(valid);
  assert.ok(Math.abs(qty.rows[0]!.areaM2 - 32.985) < 0.05);
  assert.ok(Math.abs((qty.rows[0]!.materialVolumeM3 ?? 0) - 4.8) < 0.01);

  const scene = buildDesignedScene(valid);
  const lowerMesh = scene.objects.find((o) => o.id === "slab-ramp-lower")!;
  const upperMesh = scene.objects.find((o) => o.id === "slab-ramp-upper")!;
  const ySpan = (obj: typeof lowerMesh) => {
    let lo = Infinity, hi = -Infinity;
    for (let i = 1; i < obj.positions.length; i += 3) {
      lo = Math.min(lo, obj.positions[i]!);
      hi = Math.max(hi, obj.positions[i]!);
    }
    return { lo, hi };
  };
  const ly = ySpan(lowerMesh);
  const uy = ySpan(upperMesh);
  assert.ok(Math.abs(ly.lo - -0.15) < 0.01 && Math.abs(ly.hi - 2.0) < 0.01, `lower ramp Y [${ly.lo}, ${ly.hi}]`);
  assert.ok(Math.abs(uy.lo - 1.85) < 0.01 && Math.abs(uy.hi - 4.0) < 0.01, `upper ramp Y [${uy.lo}, ${uy.hi}]`);

  // Mismatched vertexElevationsMm length must fail validation cleanly
  const bad = structuredClone(valid);
  bad.slabs[0]!.vertexElevationsMm = [0, 100, 200];
  assert.throws(() => validateProject(bad), /vertex elevations must match/i);
});

test("#170 & #198 Ebden IFC import preserves genuinely sloped continuous driveway ramps (92.71 m², 13.57 m³) and reconciles internal & external wall net side areas within ±2%", async () => {
  const { existsSync, readFileSync } = await import("node:fs");
  const { designQuantities, slabHasSlope } = await import("./geometry.ts");
  const { buildDesignedScene } = await import("./designedScene.ts");
  const ifcPath = "C:\\Users\\danie\\Videos\\RP20_039_DA00_25.06.23.ifc";
  if (!existsSync(ifcPath)) return;

  const parsed = parseIfc(readFileSync(ifcPath, "utf8"));
  const arch = ifcToArchitectProject(parsed, "ebden-170-198");
  const qty = designQuantities(arch);

  // #198: Internal walls within ±2% of IFC 93.84 m²; External walls within ±2% of IFC 113.38 m²; doors keep full >= 2040 mm height
  let ifcExt = 0, ifcInt = 0, desExt = 0, desInt = 0, desWallVol = 0;
  for (const w of arch.walls) {
    const part = parsed.parts.find((p) => p.globalId === w.layers[0]!.supplierReference)!;
    const row = qty.rows.find((r) => r.wallId === w.id)!;
    desWallVol += row.materialVolumeM3 ?? 0;
    if (/internal/i.test(part.typeName)) {
      ifcInt += part.takeoffAreaM2;
      desInt += row.areaM2;
    } else {
      ifcExt += part.takeoffAreaM2;
      desExt += row.areaM2;
    }
  }
  assert.ok(Math.abs(desInt - ifcInt) / ifcInt <= 0.02, `internal wall net area ${desInt.toFixed(2)} m² vs IFC ${ifcInt.toFixed(2)} m² (> ±2%)`);
  assert.ok(Math.abs(desExt - ifcExt) / ifcExt <= 0.02, `external wall net area ${desExt.toFixed(2)} m² vs IFC ${ifcExt.toFixed(2)} m² (> ±2%)`);
  assert.ok(Math.abs(desWallVol - 24.78) / 24.78 <= 0.02, `total wall volume ${desWallVol.toFixed(2)} m³ vs 24.78 m³ (> ±2%)`);
  assert.ok(arch.openings.filter((o) => o.kind === "door").every((o) => o.height >= 2040), "imported doors must preserve full architectural height");

  // #170: Two 150 mm sloped driveway sections slope continuously with 0 mm vertical seam gap, 92.71 m² ±1%, 13.57 m³ ±1%
  const upper = arch.slabs.find((s) => s.name.includes("1168113"))!;
  const lower = arch.slabs.find((s) => s.name.includes("1242629"))!;
  assert.ok(upper && lower, "expected both Ebden 150 mm driveway ramps");
  assert.equal(slabHasSlope(upper), true);
  assert.equal(slabHasSlope(lower), true);
  assert.equal(upper.thickness, 150);
  assert.equal(lower.thickness, 150);
  const upperRow = qty.rows.find((r) => r.wallId === upper.id)!;
  const lowerRow = qty.rows.find((r) => r.wallId === lower.id)!;
  const combinedArea = upperRow.areaM2 + lowerRow.areaM2;
  const combinedVol = (upperRow.materialVolumeM3 ?? 0) + (lowerRow.materialVolumeM3 ?? 0);
  assert.ok(Math.abs(combinedArea - 92.71) / 92.71 <= 0.01, `driveway area ${combinedArea.toFixed(2)} m² vs 92.71 m²`);
  assert.ok(Math.abs(combinedVol - 13.57) / 13.57 <= 0.01, `driveway volume ${combinedVol.toFixed(2)} m³ vs 13.57 m³`);

  // Verify shared seam vertices meet with < 1 mm vertical gap
  let sharedCount = 0;
  for (let i = 0; i < upper.points.length; i++) {
    for (let j = 0; j < lower.points.length; j++) {
      if (Math.hypot(upper.points[i]![0] - lower.points[j]![0], upper.points[i]![1] - lower.points[j]![1]) < 5) {
        sharedCount++;
        assert.ok(Math.abs(upper.vertexElevationsMm![i]! - lower.vertexElevationsMm![j]!) < 1);
      }
    }
  }
  assert.ok(sharedCount >= 2, `expected shared seam between upper & lower driveway ramps, found ${sharedCount}`);

  // Designed 3D scene builds valid sloped driveway meshes spanning > 2 m vertical climb
  const scene = buildDesignedScene(arch);
  const lower3d = scene.objects.find((o) => o.label.includes("1242629"))!;
  let minY = Infinity, maxY = -Infinity;
  for (let i = 1; i < lower3d.positions.length; i += 3) {
    minY = Math.min(minY, lower3d.positions[i]!);
    maxY = Math.max(maxY, lower3d.positions[i]!);
  }
  assert.ok(maxY - minY > 2.5, `expected sloped 3D lower driveway ramp spanning > 2.5 m, got ${(maxY - minY).toFixed(3)} m`);
});

function twoFloorSlab() {
  const p = emptyProject("slab-gap-test");
  const lower = p.levels[0]!;
  p.levels.unshift({ id: "loft", name: "Loft", elevation: 3000, height: 2700 });
  const wall = newWall(p, lower.id, [500, 1000], [3500, 1000]);
  p.walls.push(wall);
  p.slabs.push({
    id: "floor", levelId: "loft", revision: 1, name: "Floor", thickness: 150, offset: 0, material: "Concrete",
    points: [[0, 0], [4000, 0], [4000, 2000], [0, 2000]],
  });
  return { p, wall, slab: p.slabs[0]! };
}

test("slab clearance uses actual wall height and slab underside once per wall without changing the design", () => {
  const { p, slab, wall } = twoFloorSlab();
  const before = structuredClone(p);
  assert.deepEqual(slabWallGaps(p, slab), [{ wallId: wall.id, wallName: wall.name, gapMm: 150 }]);
  assert.deepEqual(p, before);
  p.levels.reverse();
  slab.offset = 50;
  wall.height = 2750;
  assert.equal(slabWallGaps(p, slab)[0]?.gapMm, 150);
  wall.height = 2900;
  assert.deepEqual(slabWallGaps(p, slab), []);
  wall.height = 3000;
  assert.deepEqual(slabWallGaps(p, slab), []);
});

test("slab clearance only checks flat walls on the immediately lower level in elevation order", () => {
  const { p, slab, wall } = twoFloorSlab();
  wall.attachTopToRoof = true;
  assert.deepEqual(slabWallGaps(p, slab), []);
  wall.attachTopToRoof = false;
  slab.vertexElevationsMm = [0, 50, 50, 0];
  assert.deepEqual(slabWallGaps(p, slab), []);
  delete slab.vertexElevationsMm;
  p.levels.push({ id: "mezz", name: "Mezzanine", elevation: 1000, height: 1500 });
  assert.deepEqual(slabWallGaps(p, slab), []);
  slab.levelId = wall.levelId;
  assert.deepEqual(slabWallGaps(p, slab), []);
});

test("slab clearance requires positive area over solid wall material, excluding stairs, cavities and edge contact", () => {
  const { p, slab, wall } = twoFloorSlab();
  p.stairs = [{ id: "stairs", revision: 1, name: "Stairs", layout: "straight", levelId: wall.levelId,
    toLevelId: slab.levelId, origin: [250, 500], width: 1000, length: 3500, riseMm: 3000 }];
  assert.deepEqual(slabWallGaps(p, slab), []);
  p.stairs[0]!.cutUpperSlab = false;
  assert.equal(slabWallGaps(p, slab).length, 1);
  slab.points = [[0, 990], [4000, 990], [4000, 1020], [0, 1020]];
  assert.deepEqual(slabWallGaps(p, slab), []);
  for (const z of [1130, 1400]) {
    slab.points = [[0, z], [4000, z], [4000, 2000], [0, 2000]];
    assert.deepEqual(slabWallGaps(p, slab), []);
  }
  slab.points = [[0, 1125], [4000, 1125], [4000, 2000], [0, 2000]];
  assert.equal(slabWallGaps(p, slab).length, 1);
});
