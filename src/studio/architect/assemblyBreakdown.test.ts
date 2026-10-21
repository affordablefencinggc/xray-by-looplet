import { test } from "node:test";
import assert from "node:assert/strict";
import { demonstration, emptyProject, newWall, type ArchitectProject } from "./model.ts";
import { designQuantities } from "./geometry.ts";
import { designAssemblyBreakdown } from "./assemblyBreakdown.ts";

const single = (): ArchitectProject => {
  const p = emptyProject("job");
  p.walls = [
    newWall(p, p.levels[0].id, [0, 0], [4000, 0], [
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
    ]),
  ];
  return p;
};

test("T-07: an element decomposes into material lines whose totals equal the design quantities", () => {
  const p = demonstration("job");
  const breakdown = designAssemblyBreakdown(p);
  const rows = designQuantities(p).rows;
  assert.equal(breakdown.lineCount, rows.length);
  assert.ok(breakdown.elements.length >= 5, "walls and the other authored elements each appear");
  const area = breakdown.elements.reduce((s, e) => s + e.netAreaM2, 0);
  assert.ok(Math.abs(area - rows.reduce((s, r) => s + r.areaM2, 0)) < 1e-9);
  for (const element of breakdown.elements) {
    assert.ok(element.lines.length > 0);
    assert.ok(element.lines.every((line) => line.assumptions.length >= 2), "every line states its assumptions");
  }
});

test("T-07: a priced solid layer states thickness, density, waste and rate source with nothing unresolved", () => {
  const [element] = designAssemblyBreakdown(single()).elements;
  assert.equal(element.kind, "wall");
  const [line] = element.lines;
  assert.equal(line.thicknessMm, 200);
  assert.equal(line.densityKgM3, 2400);
  assert.equal(line.wastePercent, 10);
  assert.equal(line.rate, "Supplier quote 42 A");
  assert.deepEqual(line.unresolved, []);
  assert.ok(line.assumptions.some((text) => /Waste 10% is added for ordering and excluded from the net quantity/.test(text)));
  assert.ok(line.assumptions.some((text) => /openings deducted/.test(text)));
  assert.ok(Math.abs(line.orderAreaM2 - line.netAreaM2 * 1.1) < 1e-9);
});

test("T-07: unspecified contents, density and rate are listed as unresolved rather than invented", () => {
  const p = single();
  p.walls[0].layers[0].kind = "assembly";
  p.walls[0].layers[0].densityKgM3 = null;
  p.walls[0].layers[0].rateM2 = null;
  p.walls[0].layers[0].supplierReference = "";
  p.walls[0].layers[0].rateRevision = "";
  p.walls[0].layers[0].wastePercent = 0;
  const breakdown = designAssemblyBreakdown(p);
  const [line] = breakdown.elements[0].lines;
  assert.equal(line.materialVolumeM3, null);
  assert.equal(line.weightKg, null);
  assert.equal(line.rate, "Unpriced");
  assert.equal(line.unresolved.length, 3);
  assert.match(line.unresolved.join(" "), /Volume unspecified/);
  assert.match(line.unresolved.join(" "), /Weight unspecified/);
  assert.match(line.unresolved.join(" "), /Unpriced/);
  assert.ok(line.assumptions.some((text) => /No waste allowance is declared/.test(text)));
  assert.ok(line.assumptions.some((text) => /contents are not decomposed/.test(text)));
  assert.equal(breakdown.unresolvedCount, 3);
});

test("T-07: two loads of the same plan give identical per-wall areas whatever ids they generate", () => {
  const figures = () => designQuantities(demonstration("job")).rows.map((row) => `${row.name}: ${row.areaM2.toFixed(9)}`).sort();
  const first = figures();
  for (let load = 0; load < 25; load++) assert.deepEqual(figures(), first, `load ${load + 2} differs from the first`);
  const total = designQuantities(demonstration("job")).rows.reduce((sum, row) => sum + row.areaM2, 0);
  assert.ok(Math.abs(total - designQuantities(demonstration("other")).rows.reduce((sum, row) => sum + row.areaM2, 0)) < 1e-9);
});
