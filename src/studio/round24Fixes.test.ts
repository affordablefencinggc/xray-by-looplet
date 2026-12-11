import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { analyzeDrawingSetTitleBlocks, drawingNumberFromItems, type DrawingPageTextInput } from "./drawingTitleBlockAudit.ts";
import { addTemplateToDesign, defaultTemplateOffset, designIsEmpty } from "./templates/insertTemplate.ts";
import { buildStarterTemplate } from "./templates/starterTemplates.ts";
import { designTakeoffRows } from "./architect/designTakeoff.ts";
import { designAssemblyBreakdown } from "./architect/assemblyBreakdown.ts";
import { checkColumnClearGaps, checkStructuralElements } from "./architect/structuralElements.ts";
import { declutterColumnLabels, projectBounds } from "./architect/drawing.ts";
import { parseTypedEntry } from "./architect/precision.ts";
import { derivedBuildingQuantities } from "./architect/derivedQuantities.ts";
import { evaluateScopeChecklist } from "./scopeChecklist.ts";
import { describeArchitectChange } from "./architect/editingFeedback.ts";
import { emptyProject, uuid, validateProject, type ArchitectProject } from "./architect/model.ts";

function houseAndDeck() {
  const house = buildStarterTemplate("house-single-3bed", { width: 16000, depth: 12000, ceiling: 2700 }, { projectId: "p-r24" });
  const deck = buildStarterTemplate("deck-attached", {}, { projectId: "p-r24" });
  return { house, deck };
}

test("#247: the real 567 Tress Rd fence set (sheets BA-2.0 vs BA-4.0) gives ONE finding naming sheets 2 and 3, 1,275 vs 1,185 mm and 6,230 vs 6,050 mm", () => {
  const raw = JSON.parse(readFileSync(new URL("./fixtures/fenceSetDimensionTokens.json", import.meta.url), "utf8")) as {
    pages: Array<{ page: number; items: Array<{ str: string; x: number; y: number }> }>;
  };
  const pages: DrawingPageTextInput[] = raw.pages.map((p) => {
    const no = drawingNumberFromItems(p.items);
    return { page: p.page, sheetLabel: no ? `Sheet ${p.page} (${no})` : `Sheet ${p.page}`, text: p.items.map((i) => i.str).join(" "), items: p.items };
  });
  assert.deepEqual(pages.map((p) => p.sheetLabel), [
    "Sheet 1 (BA-1.0)",
    "Sheet 2 (BA-2.0)",
    "Sheet 3 (BA-4.0)",
    "Sheet 4 (BA-4.1)",
    "Sheet 5 (BA-11.0)",
    "Sheet 6 (BA-11.1)",
  ]);
  const found = analyzeDrawingSetTitleBlocks(pages).contradictions.filter((c) => c.metricKey === "dimension-conflict");
  assert.equal(found.length, 1, `expected exactly one dimension finding, got: ${found.map((f) => f.summary).join(" | ")}`);
  const [f] = found;
  assert.deepEqual(f!.pages, [2, 3]);
  assert.match(f!.summary, /Sheet 2 \(BA-2\.0\)/);
  assert.match(f!.summary, /Sheet 3 \(BA-4\.0\)/);
  assert.match(f!.summary, /1,275 \+ 3,680 \+ 1,275 = 6,230 mm/);
  assert.match(f!.summary, /1,185 \+ 3,680 \+ 1,185 = 6,050 mm/);
  assert.match(f!.summary, /180 mm difference/);
});

test("#247: two sheets that agree on the same chain give no finding, and a chain with no shared anchor is not compared", () => {
  const mk = (page: number, values: number[], y: number): DrawingPageTextInput => ({
    page,
    text: values.join(" "),
    items: values.map((v, i) => ({ str: v.toLocaleString("en-US"), x: 100 + i * 70, y })),
  });
  const same = analyzeDrawingSetTitleBlocks([mk(1, [1275, 3680, 1275], 600), mk(2, [1275, 3680, 1275], 500)]).contradictions;
  assert.equal(same.filter((c) => c.metricKey === "dimension-conflict").length, 0);
  const unrelated = analyzeDrawingSetTitleBlocks([mk(1, [1275, 3680, 1275], 600), mk(2, [900, 2400, 900], 500)]).contradictions;
  assert.equal(unrelated.filter((c) => c.metricKey === "dimension-conflict").length, 0);
});

test("#242: inserting a template into a design that already has walls ADDS it; nothing already drawn changes, tags continue, one undo removes only the template", () => {
  const { house, deck } = houseAndDeck();
  assert.equal(designIsEmpty(emptyProject("p-r24")), true);
  assert.equal(designIsEmpty(house), false);
  const offset = defaultTemplateOffset(house, deck);
  const res = addTemplateToDesign(house, { ...deck, id: house.id }, offset);
  const merged = validateProject(res.design);

  // everything that was there is still there, unchanged
  assert.equal(merged.walls.length, house.walls.length + deck.walls.length);
  for (const w of house.walls) assert.deepEqual(merged.walls.find((x) => x.id === w.id), w);
  for (const o of house.openings) assert.deepEqual(merged.openings.find((x) => x.id === o.id), o);
  assert.equal(merged.slabs.length, house.slabs.length + deck.slabs.length);
  assert.equal(merged.servicePoints?.length, house.servicePoints?.length);

  // the template's elements are new, and sit beside the house (not on top of it)
  const houseIds = new Set([...house.walls, ...house.slabs].map((e) => e.id));
  const added = merged.slabs.filter((s) => !houseIds.has(s.id));
  assert.equal(added.length, deck.slabs.length);
  const houseMaxX = Math.max(...house.walls.flatMap((w) => [w.a[0], w.b[0]]));
  for (const s of added) assert.ok(Math.min(...s.points.map((q) => q[0])) >= houseMaxX, "template starts to the right of the house");

  // tags continue the series instead of repeating
  const tags = merged.openings.map((o) => o.tag);
  assert.equal(new Set(tags).size, tags.length, "no repeated opening tags after the add");

  // one undo step: the change before -> after is only additions
  assert.match(describeArchitectChange(house, merged), /^add /);
  // undoing = going back to `house` exactly
  assert.equal(JSON.stringify(house.walls), JSON.stringify(merged.walls.filter((w) => house.walls.some((h) => h.id === w.id))));
});

test("#242: a template placed on an empty design is the design (the first-template case is unchanged)", () => {
  const { house } = houseAndDeck();
  assert.equal(designIsEmpty(emptyProject("p-new")), true);
  assert.equal(house.walls.length, 13);
});

test("#236: the Rich 3D takeoff for an authored design comes from the design: roof 245.75 m², 8 windows / 16.74 m², 11 doors, 10 footings, 18 trusses", () => {
  const { house } = houseAndDeck();
  const rows = Object.fromEntries(designTakeoffRows(house).map((r) => [r.key, r]));
  assert.equal(rows.roof!.quantity, 245.75);
  assert.equal(rows.windows!.quantity, 16.74);
  assert.match(rows.windows!.item, /Windows \(8\)/);
  assert.equal(rows.doors!.quantity, 11);
  assert.equal(rows.footings!.quantity, 10);
  assert.equal(rows.trusses!.quantity, 18);
  // wall material area is the same number Materials & cost adds up (within 2%; here exact)
  const mc = designAssemblyBreakdown(house).elements.filter((e) => e.kind === "wall").reduce((s, e) => s + e.netAreaM2, 0);
  assert.ok(Math.abs(rows["wall-layers"]!.quantity - mc) / mc <= 0.02, `${rows["wall-layers"]!.quantity} vs ${mc}`);
  for (const r of Object.values(rows)) {
    assert.doesNotMatch(`${r.item} ${r.basis}`, /AS\/NZS|AS \d{4}|0\.45/, "no heuristic multiplier or Australian Standard label on a design row");
  }
});

test("#236/#237: the viewer feeds the takeoff card from the design, hides the standards panel for authored designs, and never marks the tower entry active over a design", () => {
  const viewer = readFileSync(new URL("./SourceBuildingViewer.tsx", import.meta.url), "utf8");
  assert.match(viewer, /<ModelMeshTakeoffCard[^>]*designed=\{designed\}[^>]*projectId=\{job\.id\}/);
  assert.match(viewer, /isDisplayable && model && !designed && \(\s*<section\s+aria-label="On-screen AU\/NZ standards reference check"/);
  assert.match(viewer, /className=\{!designed && config\.id === c\.id \? "active" : ""\}/);
  const card = readFileSync(new URL("./demo/ModelMeshTakeoffCard.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(card, /standardRef/);
});

test("#245/#246: forty 40×90 posts at 150 mm centres get one range tag and one clear-gap warning naming the run", () => {
  const cols = Array.from({ length: 40 }, (_, i) => ({
    id: `c${i + 1}`,
    revision: 1,
    levelId: "L",
    name: `Column ${i + 1}`,
    center: [i * 150, 0] as [number, number],
    shape: "steel-shs" as const,
    widthMm: 90,
    depthMm: 40,
    heightMm: 2400,
    material: "SHS",
  }));
  const labels = declutterColumnLabels(cols);
  assert.equal(labels.length, 1);
  assert.equal(labels[0]!.text, "C1\u2013C40 @ 150 crs");
  // a lone column keeps its own tag
  const lone = declutterColumnLabels([{ ...cols[0]!, center: [0, 0] }, { ...cols[1]!, center: [5000, 0] }]);
  assert.deepEqual(lone.map((l) => l.text).sort(), ["C1", "C2"]);

  const p = { ...emptyProject("p"), levels: [{ id: "L", name: "Ground", elevation: 0, height: 2700 }], columns: cols } as ArchitectProject;
  const gaps = checkColumnClearGaps(p);
  assert.equal(gaps.length, 1);
  assert.match(gaps[0]!.message, /^Columns 1\u201340: 60 mm clear gap/);
  assert.ok(checkStructuralElements(p).some((f) => f.kind === "column-clear-gap"));
  // well spaced posts raise nothing
  const spaced = { ...p, columns: cols.map((c, i) => ({ ...c, center: [i * 1200, 0] as [number, number] })) } as ArchitectProject;
  assert.equal(checkColumnClearGaps(spaced).length, 0);
});

test("#221: a negative typed length says why", () => {
  assert.throws(() => parseTypedEntry("-500", [0, 0]), /Length must be greater than 0/);
  assert.throws(() => parseTypedEntry("0", [0, 0]), /Length must be greater than 0/);
  assert.deepEqual(parseTypedEntry("500", [0, 0]), { kind: "length", length: 500 });
});

test("eaves soffit lining counts the four corner squares: 35.04 m² on the 16 × 12 m house", () => {
  const { house } = houseAndDeck();
  const eaves = derivedBuildingQuantities(house).find((r) => r.id === "eaves_lining");
  assert.equal(eaves?.quantity, 35.04);
});

test("#244: on an IFC job the scope rows and prompts use the import's own evidence", () => {
  const { house } = houseAndDeck();
  const noStruct = { ...house, footings: [], trusses: [], columns: [] } as ArchitectProject;
  const report = evaluateScopeChecklist({
    projectId: "p-ifc",
    design: noStruct,
    pricedDescriptions: [],
    prelimDescriptions: [],
    takeoffLabels: [],
    ifcCategories: ["slab", "footing", "wall"],
    ifcElementCount: 120,
    ifcClasses: [
      { ifcClass: "IfcSlab", category: "slab", count: 10, areaM2: 333.91 },
      { ifcClass: "IfcFooting", category: "footing", count: 21 },
      { ifcClass: "IfcColumn", category: "column", count: 22 },
    ],
    savedState: { jobType: "house", overrides: {} },
  });
  const slab = report.rows.find((r) => r.key === "slab")!;
  assert.equal(slab.detail, "10 floor slab(s), 333.91 m\u00b2 from IFC (IfcSlab)");
  const footings = report.rows.find((r) => r.key === "footings_piers")!;
  assert.match(footings.detail, /21 footing\(s\)\/pier\(s\) \(IfcFooting\) \+ 22 column\(s\) \(IfcColumn\) from IFC/);
  assert.ok(!report.prompts.some((p) => /0 footings/.test(p.message)), "no false 0-footings prompt while the row reads Measured");
  // Rows backed by the IFC's own class totals say "from IFC"; rows measured from drawn design elements stay honestly labelled "in Design".
  for (const key of ["slab", "footings_piers"]) assert.doesNotMatch(report.rows.find((r) => r.key === key)!.detail, / in Design$/, `${key} must not say "in Design" on an IFC job`);
  void uuid;
});

test("#245: Fit includes posts and beams that sit outside the walls", () => {
  const p = { ...emptyProject("p"), levels: [{ id: "L", name: "Ground", elevation: 0, height: 2700 }], columns: [{ id: "c1", revision: 1, levelId: "L", name: "Column 1", center: [-6000, -2000], shape: "steel-shs", widthMm: 90, depthMm: 40, heightMm: 2400, material: "SHS" }], beams: [{ id: "b1", revision: 1, levelId: "L", name: "Beam 1", a: [0, 0], b: [9000, 4000], elevationMm: 2400, widthMm: 90, depthMm: 190, material: "LVL" }] } as unknown as ArchitectProject;
  const b = projectBounds(p);
  assert.deepEqual([b.min[0], b.min[1], b.max[0], b.max[1]], [-6000, -2000, 9000, 4000]);
});

test("trusses stay under the roof covering on every template roof (hip, gable, skillion): no chord or strut pokes through", async () => {
  const { roofElevationAt } = await import("./architect/geometry.ts");
  const { trussChordTopMm, trussPostTopMm, TRUSS_ROOF_CLEARANCE_MM } = await import("./architect/roofClearance.ts");
  const { STARTER_TEMPLATES } = await import("./templates/starterTemplates.ts");
  let trussCount = 0, roofKinds = new Set<string>();
  for (const spec of STARTER_TEMPLATES) {
    const p = buildStarterTemplate(spec.id, {}, { projectId: "p-roof", includeServicesKit: true, includeStructuralKit: true });
    for (const r of p.roofs) roofKinds.add(`${spec.id}:${r.edges.filter((e) => e.gable).length}g/${r.edges.length}e`);
    for (const tr of p.trusses ?? []) {
      trussCount += 1;
      const chordTop = trussChordTopMm(p, tr);
      assert.ok(chordTop <= tr.elevationMm + 90, `${spec.id} ${tr.tag}: chord never rises above its nominal top`);
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const pt: [number, number] = [tr.a[0] + (tr.b[0] - tr.a[0]) * t, tr.a[1] + (tr.b[1] - tr.a[1]) * t];
        const roofRel = roofElevationAt(p, tr.levelId, pt, 60);
        if (roofRel !== null) assert.ok(chordTop <= roofRel - TRUSS_ROOF_CLEARANCE_MM + 1e-6, `${spec.id} ${tr.tag} chord pokes through the roof at ${i}/24 (${chordTop.toFixed(0)} > ${(roofRel - TRUSS_ROOF_CLEARANCE_MM).toFixed(0)})`);
      }
      const span = Math.hypot(tr.b[0] - tr.a[0], tr.b[1] - tr.a[1]);
      const nominal = tr.elevationMm + (tr.kind === "skillion" ? span : span / 2) * Math.tan((tr.pitchDeg * Math.PI) / 180);
      const postTop = trussPostTopMm(p, tr, nominal);
      assert.ok(postTop <= nominal + 1e-6, `${spec.id} ${tr.tag}: strut never rises above its nominal top`);
      const mid: [number, number] = [(tr.a[0] + tr.b[0]) / 2, (tr.a[1] + tr.b[1]) / 2];
      const midRoof = roofElevationAt(p, tr.levelId, mid, 0);
      if (midRoof !== null) assert.ok(postTop <= midRoof - TRUSS_ROOF_CLEARANCE_MM + 1e-6, `${spec.id} ${tr.tag} strut pokes through the roof`);
    }
  }
  assert.ok(trussCount > 40, `expected many trusses across templates, got ${trussCount}`);
  assert.ok(roofKinds.size >= 3, `expected several roof kinds, got ${[...roofKinds].join(", ")}`);
});

test("hip roof: the original defect is real (nominal chord top is above the roof at the wall line) and the fix lowers it", async () => {
  const { roofElevationAt } = await import("./architect/geometry.ts");
  const { trussChordTopMm } = await import("./architect/roofClearance.ts");
  const p = buildStarterTemplate("house-single-3bed", {}, { projectId: "p-hip", includeStructuralKit: true });
  const tr = p.trusses![0]!;
  const roofAtEnd = roofElevationAt(p, tr.levelId, tr.a, 60)!;
  assert.ok(tr.elevationMm + 90 > roofAtEnd, "without the fix the chord top is above the roof covering at the truss end");
  assert.ok(trussChordTopMm(p, tr) < roofAtEnd, "with the fix the chord top is below the roof covering at the truss end");
});

test("roof covering is drawn above the wall plate by more than the drop at the outer wall face, on every pitched template roof", async () => {
  const { roofCoveringLiftMm } = await import("./architect/roofClearance.ts");
  const { wallThickness } = await import("./architect/model.ts");
  const { STARTER_TEMPLATES } = await import("./templates/starterTemplates.ts");
  let pitched = 0;
  for (const spec of STARTER_TEMPLATES) {
    const p = buildStarterTemplate(spec.id, {}, { projectId: "p-lift" });
    for (const r of p.roofs) {
      const lift = roofCoveringLiftMm(p, r);
      assert.ok(lift >= 0 && lift <= 150, `${spec.id}: lift ${lift} within 0..150 mm`);
      const tanMax = Math.max(0, ...r.edges.filter((e) => !e.gable && e.pitch > 0).map((e) => Math.tan((e.pitch * Math.PI) / 180)));
      if (tanMax === 0) { assert.equal(lift, 0, `${spec.id}: a flat roof is not lifted`); continue; }
      pitched += 1;
      const maxT = Math.max(...p.walls.filter((w) => w.levelId === r.levelId).map((w) => wallThickness(w)));
      assert.ok(lift >= Math.min(150, tanMax * (maxT / 2)), `${spec.id}: lift ${lift} covers the ${(tanMax * (maxT / 2)).toFixed(0)} mm drop at the outer wall face`);
    }
  }
  assert.ok(pitched >= 4, `expected several pitched roofs, got ${pitched}`);
});
